import { JSONParser } from "@streamparser/json"
import { ExportAggregator } from "@/utils/exportAggregator"
import {
  extractZipEntryAsFile,
  openZipEntryStream,
  readZipEntries,
  type ZipEntry
} from "@/utils/zipReader"
import type {
  ChatRecapSnapshot,
  EmbeddedStickerAsset,
  ExportParseInput,
  ExportParseProgress,
  PeriodDataSlice,
  RawTelegramMessage
} from "@/types"

type WorkerOutputMessage =
  | { type: "progress"; progress: ExportParseProgress }
  | { type: "done"; snapshot: ChatRecapSnapshot }
  | { type: "error"; message: string }

const MAX_EMBEDDED_ASSETS = 80
const MAX_TOTAL_ASSET_CHARS = 3_200_000
const MAX_VIDEO_ASSET_BYTES = 220 * 1024
const MAX_IMAGE_ASSET_BYTES = 512 * 1024
const IMAGE_DOWNSCALE_THRESHOLD_BYTES = 48 * 1024
const MAX_CANVAS_IMAGE_SIDE = 192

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
  for (const h of [...(slice.highlights || []), ...Object.values(slice.specials || {})])
    if (h.file) out.add(h.file)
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
  const rankedUsers = Object.values(slice.users).sort((a, b) => b.total_messages - a.total_messages)
  for (const user of rankedUsers) {
    for (const hit of user.otherHits ?? []) if (hit.file) out.add(hit.file)
    if (user.best?.file) out.add(user.best.file)
    for (const s of user.top_stickers.slice(0, 4)) {
      if (s.file) out.add(s.file)
    }
    for (const key of Object.keys(user.top_reactions_received)) {
      if (key.startsWith("custom_emoji:")) {
        out.add(key.slice("custom_emoji:".length))
      }
    }
    for (const key of Object.keys(user.top_reactions_given)) {
      if (key.startsWith("custom_emoji:")) {
        out.add(key.slice("custom_emoji:".length))
      }
    }
  }
}

const buildLookupMap = <T>(entries: Array<{ relativePath: string; value: T }>): Map<string, T> => {
  const exact = new Map<string, T>()
  for (const entry of entries) {
    const clean = normalizeRelPath(entry.relativePath)
    if (!clean) continue
    exact.set(clean, entry.value)
    // Strip leading export folder name (e.g. "ChatExport_xxx/stickers/a.tgs")
    const slashIdx = clean.indexOf("/")
    if (slashIdx !== -1) {
      const withoutRoot = clean.slice(slashIdx + 1)
      if (!exact.has(withoutRoot)) {
        exact.set(withoutRoot, entry.value)
      }
    }
    const baseName = clean.split("/").pop()
    if (baseName && !exact.has(baseName)) {
      exact.set(baseName, entry.value)
    }
  }
  return exact
}

const findZipResultEntry = (entries: ZipEntry[]): ZipEntry | null => {
  let best: ZipEntry | null = null
  let bestDepth = Infinity
  for (const entry of entries) {
    const clean = normalizeRelPath(entry.name)
    if (clean === "result.json" || clean.endsWith("/result.json")) {
      const depth = clean.split("/").length
      if (depth < bestDepth) {
        best = entry
        bestDepth = depth
      }
    }
  }
  return best
}

const downscaleRasterSticker = async (file: File): Promise<string | null> => {
  if (
    file.size <= IMAGE_DOWNSCALE_THRESHOLD_BYTES ||
    typeof OffscreenCanvas === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return null
  }
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_CANVAS_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      bitmap.close()
      return null
    }
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.78 })
    if (blob.size >= file.size) return null
    const buf = await blob.arrayBuffer()
    return `data:image/webp;base64,${bytesToBase64(buf)}`
  } catch {
    return null
  }
}

const decodeStickerAsset = async (
  relPath: string,
  file: File,
  resolveMediaFile: (rawRel: string) => Promise<File | null>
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
    if (file.size <= MAX_VIDEO_ASSET_BYTES) {
      const mime = lower.endsWith(".mp4") ? "video/mp4" : "video/webm"
      const buf = await file.arrayBuffer()
      return { kind: "video", data: `data:${mime};base64,${bytesToBase64(buf)}` }
    }
    const thumbFile = await resolveMediaFile(`${relPath}_thumb.jpg`)
    if (thumbFile && thumbFile.size <= MAX_IMAGE_ASSET_BYTES) {
      const compressed = await downscaleRasterSticker(thumbFile)
      if (compressed) return { kind: "image", data: compressed }
      const buf = await thumbFile.arrayBuffer()
      return { kind: "image", data: `data:image/jpeg;base64,${bytesToBase64(buf)}` }
    }
    return null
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
  if (ext !== ".gif") {
    const compressed = await downscaleRasterSticker(file)
    if (compressed) return { kind: "image", data: compressed }
  }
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
  action: typeof obj.action === "string" ? obj.action : undefined,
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
  poll: isRecord(obj.poll)
    ? {
        question: typeof obj.poll.question === "string" ? obj.poll.question : undefined,
        total_voters: typeof obj.poll.total_voters === "number" ? obj.poll.total_voters : undefined
      }
    : undefined,
  text: parseTextField(obj.text),
  text_entities: parseEntities(obj.text_entities),
  reactions: parseReactions(obj.reactions)
})

self.onmessage = async (event: MessageEvent<ExportParseInput>): Promise<void> => {
  const input = event.data
  try {
    const aggregator = new ExportAggregator(input.excerpts === true)
    let messagesProcessed = 0
    let bytesRead = 0
    let resultStream: ReadableStream<Uint8Array>
    let totalBytes = 1
    let resolveMediaFile: (rawRel: string) => Promise<File | null>

    if (input.kind === "zip") {
      const zipEntries = await readZipEntries(input.archiveFile)
      const resultEntry = findZipResultEntry(zipEntries)
      if (!resultEntry) {
        const hasHtml = zipEntries.some((entry) =>
          /(?:^|\/)messages\d*\.html$/i.test(normalizeRelPath(entry.name))
        )
        throw new Error(hasHtml ? "errors.htmlExportDetected" : "errors.zipNoResult")
      }
      totalBytes = Math.max(1, resultEntry.uncompressedSize)
      resultStream = await openZipEntryStream(input.archiveFile, resultEntry)
      const zipLookup = buildLookupMap(
        zipEntries.map((entry) => ({ relativePath: entry.name, value: entry }))
      )
      resolveMediaFile = async (rawRel) => {
        const norm = normalizeRelPath(rawRel)
        const base = norm.split("/").pop() || norm
        const entry = zipLookup.get(norm) || zipLookup.get(base)
        return entry ? extractZipEntryAsFile(input.archiveFile, entry) : null
      }
    } else {
      totalBytes = Math.max(1, input.resultFile.size)
      resultStream = input.resultFile.stream()
      const fileLookup = buildLookupMap(
        input.mediaFiles.map((m) => ({ relativePath: m.relativePath, value: m.file }))
      )
      resolveMediaFile = async (rawRel) => {
        const norm = normalizeRelPath(rawRel)
        const base = norm.split("/").pop() || norm
        return fileLookup.get(norm) || fileLookup.get(base) || null
      }
    }

    let metaName = ""
    let metaId = ""
    let metaType = ""

    const validateChatKind = (): void => {
      if (metaType === "saved_messages") {
        throw new Error("errors.dmSavedUnsupported")
      }
      if (
        input.expectedKind === "dm" ||
        (input.expectedKind === "auto" && metaType === "personal_chat")
      ) {
        if (metaType && metaType !== "personal_chat") {
          throw new Error("errors.dmWrongType")
        }
        if (metaId && input.currentUserId && metaId === String(input.currentUserId)) {
          throw new Error("errors.dmSavedUnsupported")
        }
        aggregator.setChatMeta({ name: metaName, id: metaId, kind: "dm" })
      } else {
        if (metaType === "personal_chat") {
          throw new Error("errors.groupWrongType")
        }
        aggregator.setChatMeta({ name: metaName, id: metaId, kind: "group" })
      }
    }

    const parser = new JSONParser({
      paths: ["$.name", "$.id", "$.type", "$.messages.*"],
      keepStack: false
    })

    let parserError: Error | null = null
    parser.onError = (err: Error) => {
      parserError = err
    }

    parser.onValue = ({ value, key, stack }) => {
      try {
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
          validateChatKind()
          return
        }
        if (stack.length === 1 && key === "type" && typeof value === "string") {
          metaType = value
          validateChatKind()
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
      } catch (err) {
        parserError = err instanceof Error ? err : new Error("errors.parseGeneric")
      }
    }

    const reader = resultStream.getReader()
    const decoder = new TextDecoder("utf-8")

    try {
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
    } catch (err) {
      await reader.cancel().catch(() => undefined)
      throw err
    }

    if (messagesProcessed === 0) {
      throw new Error("errors.noMessages")
    }

    postMessageTyped({
      type: "progress",
      progress: { phase: "stickers", percent: 78, messagesProcessed }
    })

    const baseSnapshot = aggregator.buildSnapshot()
    if (baseSnapshot.chatKind === "dm") {
      const participants = baseSnapshot.dmParticipants || []
      if (
        participants.length <= 1 &&
        input.currentUserId &&
        (!participants[0] || participants[0].userId === `user${input.currentUserId}`)
      ) {
        throw new Error("errors.dmSavedUnsupported")
      }
    }
    const neededStickerPaths = new Set<string>()
    collectStickerPathsFromSlice(baseSnapshot.lifetime, neededStickerPaths)
    for (const yrSlice of Object.values(baseSnapshot.yearly)) {
      collectStickerPathsFromSlice(yrSlice, neededStickerPaths)
    }

    const assets: Record<string, EmbeddedStickerAsset> = {}
    let totalAssetChars = 0

    const pathsList = [...neededStickerPaths].slice(0, MAX_EMBEDDED_ASSETS)
    for (let i = 0; i < pathsList.length; i += 1) {
      if (totalAssetChars >= MAX_TOTAL_ASSET_CHARS) break
      const rawRel = pathsList[i]
      const file = await resolveMediaFile(rawRel)
      if (!file) continue

      const decoded = await decodeStickerAsset(rawRel, file, resolveMediaFile)
      if (decoded) {
        const estChars =
          typeof decoded.data === "string"
            ? decoded.data.length
            : JSON.stringify(decoded.data).length
        if (totalAssetChars + estChars <= MAX_TOTAL_ASSET_CHARS || totalAssetChars === 0) {
          assets[rawRel] = decoded
          totalAssetChars += estChars
        }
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
    const message = err instanceof Error ? err.message : "errors.parseGeneric"
    postMessageTyped({ type: "error", message })
  }
}
