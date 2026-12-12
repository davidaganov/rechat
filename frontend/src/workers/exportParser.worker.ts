import { JSONParser } from "@streamparser/json"
import { ExportAggregator } from "@/utils/exportAggregator"
import type {
  ChatRecapSnapshot,
  EmbeddedStickerAsset,
  ExportParseProgress,
  MediaFileEntry,
  PeriodDataSlice,
  RawTelegramMessage
} from "@/types"

interface WorkerInputMessage {
  resultFile: File
  mediaFiles: MediaFileEntry[]
}

type WorkerOutputMessage =
  | { type: "progress"; progress: ExportParseProgress }
  | { type: "done"; snapshot: ChatRecapSnapshot }
  | { type: "error"; message: string }

const MAX_EMBEDDED_ASSETS = 120
const MAX_VIDEO_ASSET_BYTES = 512 * 1024
const MAX_IMAGE_ASSET_BYTES = 1024 * 1024

const postMessageTyped = (msg: WorkerOutputMessage): void => {
  self.postMessage(msg)
}

const isRecord = (val: unknown): val is Record<string, unknown> =>
  typeof val === "object" && val !== null && !Array.isArray(val)

const normalizeRelPath = (rawPath: string): string => {
  return rawPath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase()
}

const bytesToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ""
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

const collectStickerPathsFromSlice = (slice: PeriodDataSlice, out: Set<string>): void => {
  for (const s of slice.group.top_stickers) {
    if (s.file) out.add(s.file)
  }
  for (const reactionKey of Object.keys(slice.group.top_reactions)) {
    if (reactionKey.startsWith("custom_emoji:")) {
      out.add(reactionKey.slice("custom_emoji:".length))
    }
  }
  for (const pair of slice.group.reaction_pairs) {
    if (pair.top_emoji.startsWith("custom_emoji:")) {
      out.add(pair.top_emoji.slice("custom_emoji:".length))
    }
  }
  for (const user of Object.values(slice.users)) {
    for (const s of user.top_stickers) {
      if (s.file) out.add(s.file)
    }
    for (const key of Object.keys(user.top_reactions_given)) {
      if (key.startsWith("custom_emoji:")) {
        out.add(key.slice("custom_emoji:".length))
      }
    }
    for (const key of Object.keys(user.top_reactions_received)) {
      if (key.startsWith("custom_emoji:")) {
        out.add(key.slice("custom_emoji:".length))
      }
    }
  }
}

const buildFileLookup = (mediaFiles: MediaFileEntry[]): Map<string, File> => {
  const exact = new Map<string, File>()
  for (const entry of mediaFiles) {
    const clean = normalizeRelPath(entry.relativePath)
    if (!clean) continue
    exact.set(clean, entry.file)
    // Strip leading export folder name when uploaded via webkitdirectory (e.g. "ChatExport_xxx/stickers/a.tgs")
    const slashIdx = clean.indexOf("/")
    if (slashIdx !== -1) {
      const withoutRoot = clean.slice(slashIdx + 1)
      if (!exact.has(withoutRoot)) {
        exact.set(withoutRoot, entry.file)
      }
    }
    const baseName = clean.split("/").pop()
    if (baseName && !exact.has(baseName)) {
      exact.set(baseName, entry.file)
    }
  }
  return exact
}

const decodeStickerAsset = async (
  relPath: string,
  file: File
): Promise<EmbeddedStickerAsset | null> => {
  const lower = relPath.toLowerCase()
  if (lower.endsWith(".tgs")) {
    if (file.size > MAX_IMAGE_ASSET_BYTES) return null
    try {
      const ds = new DecompressionStream("gzip")
      const decompressed = file.stream().pipeThrough(ds)
      const lottieJson: unknown = await new Response(decompressed).json()
      return { kind: "lottie", data: lottieJson }
    } catch {
      return null
    }
  }

  if (lower.endsWith(".webm") || lower.endsWith(".mp4")) {
    if (file.size > MAX_VIDEO_ASSET_BYTES) return null
    const mime = lower.endsWith(".mp4") ? "video/mp4" : "video/webm"
    const buf = await file.arrayBuffer()
    return { kind: "video", data: `data:${mime};base64,${bytesToBase64(buf)}` }
  }

  const mimeMap: Record<string, string> = {
    ".webp": "image/webp",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif"
  }
  const ext = Object.keys(mimeMap).find((e) => lower.endsWith(e))
  if (!ext || file.size > MAX_IMAGE_ASSET_BYTES) return null
  const buf = await file.arrayBuffer()
  return { kind: "image", data: `data:${mimeMap[ext]};base64,${bytesToBase64(buf)}` }
}

const parseFromField = (val: unknown): RawTelegramMessage["from"] => {
  if (typeof val === "string") return val
  if (!isRecord(val)) return undefined
  return {
    username: typeof val.username === "string" ? val.username : undefined,
    first_name: typeof val.first_name === "string" ? val.first_name : undefined,
    name: typeof val.name === "string" ? val.name : undefined
  }
}

const parseEntities = (val: unknown): RawTelegramMessage["text_entities"] => {
  if (!Array.isArray(val)) return undefined
  const out: NonNullable<RawTelegramMessage["text_entities"]> = []
  for (const item of val) {
    if (!isRecord(item)) continue
    out.push({
      type: typeof item.type === "string" ? item.type : undefined,
      text: typeof item.text === "string" ? item.text : undefined,
      href: typeof item.href === "string" ? item.href : undefined
    })
  }
  return out
}

const parseTextField = (val: unknown): RawTelegramMessage["text"] => {
  if (typeof val === "string") return val
  if (!Array.isArray(val)) return undefined
  const out: Array<string | { type?: string; text?: string; href?: string }> = []
  for (const item of val) {
    if (typeof item === "string") {
      out.push(item)
    } else if (isRecord(item)) {
      out.push({
        type: typeof item.type === "string" ? item.type : undefined,
        text: typeof item.text === "string" ? item.text : undefined,
        href: typeof item.href === "string" ? item.href : undefined
      })
    }
  }
  return out
}

const parseReactions = (val: unknown): RawTelegramMessage["reactions"] => {
  if (!Array.isArray(val)) return undefined
  const out: NonNullable<RawTelegramMessage["reactions"]> = []
  for (const item of val) {
    if (!isRecord(item)) continue
    const recentRaw = Array.isArray(item.recent) ? item.recent : undefined
    const recent = recentRaw
      ? recentRaw
          .filter(isRecord)
          .map((r) => ({ from_id: typeof r.from_id === "string" ? r.from_id : undefined }))
      : undefined
    out.push({
      type: typeof item.type === "string" ? item.type : undefined,
      emoji: typeof item.emoji === "string" ? item.emoji : undefined,
      document_id:
        typeof item.document_id === "string" || typeof item.document_id === "number"
          ? item.document_id
          : undefined,
      count: typeof item.count === "number" ? item.count : undefined,
      recent
    })
  }
  return out
}

const toRawMessage = (obj: Record<string, unknown>): RawTelegramMessage => ({
  id: typeof obj.id === "number" || typeof obj.id === "string" ? obj.id : undefined,
  type: typeof obj.type === "string" ? obj.type : undefined,
  date: typeof obj.date === "string" ? obj.date : undefined,
  edited: typeof obj.edited === "string" ? obj.edited : undefined,
  edited_unixtime: typeof obj.edited_unixtime === "string" ? obj.edited_unixtime : undefined,
  from: parseFromField(obj.from),
  from_id: typeof obj.from_id === "string" ? obj.from_id : undefined,
  reply_to_message_id:
    typeof obj.reply_to_message_id === "number" || typeof obj.reply_to_message_id === "string"
      ? obj.reply_to_message_id
      : undefined,
  forwarded_from: typeof obj.forwarded_from === "string" ? obj.forwarded_from : undefined,
  saved_from: typeof obj.saved_from === "string" ? obj.saved_from : undefined,
  photo: typeof obj.photo === "string" ? obj.photo : undefined,
  video: typeof obj.video === "string" ? obj.video : undefined,
  file: typeof obj.file === "string" ? obj.file : undefined,
  media_type: typeof obj.media_type === "string" ? obj.media_type : undefined,
  sticker_emoji: typeof obj.sticker_emoji === "string" ? obj.sticker_emoji : undefined,
  duration_seconds: typeof obj.duration_seconds === "number" ? obj.duration_seconds : undefined,
  text: parseTextField(obj.text),
  text_entities: parseEntities(obj.text_entities),
  reactions: parseReactions(obj.reactions)
})

self.onmessage = async (event: MessageEvent<WorkerInputMessage>): Promise<void> => {
  const { resultFile, mediaFiles } = event.data
  try {
    const aggregator = new ExportAggregator()
    let messagesProcessed = 0
    let bytesRead = 0
    const totalBytes = Math.max(1, resultFile.size)

    let metaName = ""
    let metaId = ""

    const parser = new JSONParser({
      paths: ["$.name", "$.id", "$.messages.*"],
      keepStack: false
    })

    let parserError: Error | null = null
    parser.onError = (err: Error) => {
      parserError = err
    }

    parser.onValue = ({ value, key, stack }) => {
      if (stack.length === 1 && key === "name" && typeof value === "string") {
        metaName = value
        aggregator.setChatMeta({ name: metaName, id: metaId })
        return
      }
      if (
        stack.length === 1 &&
        key === "id" &&
        (typeof value === "number" || typeof value === "string")
      ) {
        metaId = String(value)
        aggregator.setChatMeta({ name: metaName, id: metaId })
        return
      }
      if (stack.length === 2 && typeof key === "number" && isRecord(value)) {
        aggregator.processMessage(toRawMessage(value))
        messagesProcessed += 1
        if (messagesProcessed % 3000 === 0) {
          const pct = Math.min(75, Math.round((bytesRead / totalBytes) * 75))
          postMessageTyped({
            type: "progress",
            progress: {
              phase: "parsing",
              percent: pct,
              messagesProcessed
            }
          })
        }
      }
    }

    const reader = resultFile.stream().getReader()
    const decoder = new TextDecoder("utf-8")

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytesRead += value.byteLength
      parser.write(decoder.decode(value, { stream: true }))
      if (parserError) throw parserError
    }

    const tail = decoder.decode()
    if (tail) parser.write(tail)
    if (!parser.isEnded) {
      parser.end()
    }
    if (parserError) throw parserError

    if (messagesProcessed === 0) {
      throw new Error(
        "В файле не найдены сообщения чата. Убедись, что выбран result.json конкретного чата в формате JSON."
      )
    }

    postMessageTyped({
      type: "progress",
      progress: { phase: "stickers", percent: 78, messagesProcessed }
    })

    const baseSnapshot = aggregator.buildSnapshot()
    const neededStickerPaths = new Set<string>()
    collectStickerPathsFromSlice(baseSnapshot.lifetime, neededStickerPaths)
    for (const yrSlice of Object.values(baseSnapshot.yearly)) {
      collectStickerPathsFromSlice(yrSlice, neededStickerPaths)
    }

    const fileLookup = buildFileLookup(mediaFiles)
    const assets: Record<string, EmbeddedStickerAsset> = {}

    const pathsList = [...neededStickerPaths].slice(0, MAX_EMBEDDED_ASSETS)
    for (let i = 0; i < pathsList.length; i += 1) {
      const rawRel = pathsList[i]
      const norm = normalizeRelPath(rawRel)
      const base = norm.split("/").pop() || norm
      const file = fileLookup.get(norm) || fileLookup.get(base)
      if (!file) continue

      const decoded = await decodeStickerAsset(rawRel, file)
      if (decoded) {
        assets[rawRel] = decoded
      }

      if (i % 10 === 0) {
        const stickerPct = 78 + Math.round(((i + 1) / Math.max(1, pathsList.length)) * 12)
        postMessageTyped({
          type: "progress",
          progress: {
            phase: "stickers",
            percent: Math.min(90, stickerPct),
            messagesProcessed
          }
        })
      }
    }

    const snapshot: ChatRecapSnapshot = {
      ...baseSnapshot,
      assets
    }

    postMessageTyped({ type: "done", snapshot })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось разобрать экспорт чата"
    postMessageTyped({ type: "error", message })
  }
}
