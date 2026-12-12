import type {
  ChatRecapSnapshot,
  ExportParseInput,
  ExportParseProgress,
  MediaFileEntry
} from "@/types"

export const isArchiveFileName = (fileName: string): boolean =>
  fileName.trim().toLowerCase().endsWith(".zip")

export const isUnsupportedArchiveFileName = (fileName: string): boolean => {
  const lower = fileName.trim().toLowerCase()
  return (
    lower.endsWith(".rar") ||
    lower.endsWith(".7z") ||
    lower.endsWith(".tar") ||
    lower.endsWith(".gz") ||
    lower.endsWith(".tgz")
  )
}

export const extractFilesFromSelection = (
  fileList: FileList | File[]
): { resultFile: File | null; mediaFiles: MediaFileEntry[]; hasHtmlExport: boolean } => {
  const files = Array.from(fileList)
  let resultFile: File | null = null
  let hasHtmlExport = false
  const mediaFiles: MediaFileEntry[] = []

  for (const file of files) {
    const rel = file.webkitRelativePath || file.name
    const norm = rel.replace(/\\/g, "/")
    const lowerName = file.name.toLowerCase()

    if (lowerName === "result.json" && (!resultFile || norm.split("/").length <= 2)) {
      resultFile = file
      continue
    }

    if (lowerName === "messages.html" || lowerName.endsWith(".html")) {
      hasHtmlExport = true
    }

    const isStickerMedia =
      norm.toLowerCase().includes("sticker") ||
      lowerName.endsWith(".tgs") ||
      lowerName.endsWith(".webp") ||
      lowerName.endsWith(".webm")

    if (isStickerMedia) {
      mediaFiles.push({ relativePath: norm, file })
    }
  }

  return { resultFile, mediaFiles, hasHtmlExport }
}

export const normalizeExportChatId = (
  exportId: string,
  expectedTelegramChatId: string
): boolean => {
  if (!exportId || !expectedTelegramChatId) return true
  const cleanExport = exportId.replace(/^-100|^-/, "")
  const cleanTarget = expectedTelegramChatId.replace(/^-100|^-/, "")
  return cleanExport === cleanTarget
}

export const parseExportInWorker = (
  input: ExportParseInput,
  onProgress?: (progress: ExportParseProgress) => void
): Promise<ChatRecapSnapshot> => {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../workers/exportParser.worker.ts", import.meta.url), {
      type: "module"
    })

    worker.onmessage = (
      event: MessageEvent<
        | { type: "progress"; progress: ExportParseProgress }
        | { type: "done"; snapshot: ChatRecapSnapshot }
        | { type: "error"; message: string }
      >
    ) => {
      const msg = event.data
      if (msg.type === "progress") {
        onProgress?.(msg.progress)
      } else if (msg.type === "done") {
        worker.terminate()
        resolve(msg.snapshot)
      } else if (msg.type === "error") {
        worker.terminate()
        reject(new Error(msg.message))
      }
    }

    worker.onerror = (err) => {
      worker.terminate()
      reject(new Error(err.message || "errors.parserWorker"))
    }

    worker.postMessage(input)
  })
}
