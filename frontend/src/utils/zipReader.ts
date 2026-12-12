export interface ZipEntry {
  name: string
  compressionMethod: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
  isEncrypted: boolean
}

const SIG_EOCD = 0x06054b50
const SIG_ZIP64_LOCATOR = 0x07064b50
const SIG_ZIP64_EOCD = 0x06064b50
const SIG_CD_HEADER = 0x02014b50
const SIG_LOCAL_HEADER = 0x04034b50
const MAX_EOCD_SEARCH_BYTES = 65557

const decodeZipName = (bytes: Uint8Array, isUtf8: boolean): string => {
  if (isUtf8) {
    return new TextDecoder("utf-8").decode(bytes)
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder("latin1").decode(bytes)
  }
}

const parseZip64ExtraField = (
  extra: Uint8Array,
  needUncompressed: boolean,
  needCompressed: boolean,
  needOffset: boolean
): { uncompressedSize?: number; compressedSize?: number; localHeaderOffset?: number } => {
  const view = new DataView(extra.buffer, extra.byteOffset, extra.byteLength)
  let pos = 0
  while (pos + 4 <= extra.byteLength) {
    const headerId = view.getUint16(pos, true)
    const dataSize = view.getUint16(pos + 2, true)
    pos += 4
    if (headerId === 0x0001 && pos + dataSize <= extra.byteLength) {
      let fieldPos = pos
      const res: {
        uncompressedSize?: number
        compressedSize?: number
        localHeaderOffset?: number
      } = {}
      if (needUncompressed && fieldPos + 8 <= pos + dataSize) {
        res.uncompressedSize = Number(view.getBigUint64(fieldPos, true))
        fieldPos += 8
      }
      if (needCompressed && fieldPos + 8 <= pos + dataSize) {
        res.compressedSize = Number(view.getBigUint64(fieldPos, true))
        fieldPos += 8
      }
      if (needOffset && fieldPos + 8 <= pos + dataSize) {
        res.localHeaderOffset = Number(view.getBigUint64(fieldPos, true))
      }
      return res
    }
    pos += dataSize
  }
  return {}
}

export const readZipEntries = async (zipFile: Blob): Promise<ZipEntry[]> => {
  if (zipFile.size < 22) {
    throw new Error("Файл не является корректным .zip-архивом")
  }

  const tailStart = Math.max(0, zipFile.size - MAX_EOCD_SEARCH_BYTES)
  const tailBuf = await zipFile.slice(tailStart, zipFile.size).arrayBuffer()
  const tailView = new DataView(tailBuf)

  let eocdLocalPos = -1
  for (let i = tailBuf.byteLength - 22; i >= 0; i -= 1) {
    if (tailView.getUint32(i, true) === SIG_EOCD) {
      const commentLen = tailView.getUint16(i + 20, true)
      if (i + 22 + commentLen === tailBuf.byteLength) {
        eocdLocalPos = i
        break
      }
    }
  }

  if (eocdLocalPos === -1) {
    throw new Error("Не удалось прочитать оглавление .zip-архива")
  }

  const eocdAbsPos = tailStart + eocdLocalPos
  let totalEntries = tailView.getUint16(eocdLocalPos + 10, true)
  let cdSize = tailView.getUint32(eocdLocalPos + 12, true)
  let cdOffset = tailView.getUint32(eocdLocalPos + 16, true)

  if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    if (eocdAbsPos < 20) {
      throw new Error("Повреждённый ZIP64-архив")
    }
    const locBuf = await zipFile.slice(eocdAbsPos - 20, eocdAbsPos).arrayBuffer()
    const locView = new DataView(locBuf)
    if (locView.getUint32(0, true) !== SIG_ZIP64_LOCATOR) {
      throw new Error("Не найден заголовок ZIP64-архива")
    }
    const zip64EocdOffset = Number(locView.getBigUint64(8, true))
    const z64Buf = await zipFile.slice(zip64EocdOffset, zip64EocdOffset + 56).arrayBuffer()
    const z64View = new DataView(z64Buf)
    if (z64Buf.byteLength < 56 || z64View.getUint32(0, true) !== SIG_ZIP64_EOCD) {
      throw new Error("Повреждён заголовок ZIP64-архива")
    }
    totalEntries = Number(z64View.getBigUint64(32, true))
    cdSize = Number(z64View.getBigUint64(40, true))
    cdOffset = Number(z64View.getBigUint64(48, true))
  }

  if (cdOffset + cdSize > zipFile.size) {
    throw new Error("Повреждена структура .zip-архива")
  }

  const cdBuf = await zipFile.slice(cdOffset, cdOffset + cdSize).arrayBuffer()
  const cdBytes = new Uint8Array(cdBuf)
  const cdView = new DataView(cdBuf)
  const entries: ZipEntry[] = []

  let cursor = 0
  for (let i = 0; i < totalEntries && cursor + 46 <= cdBuf.byteLength; i += 1) {
    if (cdView.getUint32(cursor, true) !== SIG_CD_HEADER) {
      throw new Error("Некорректная запись в оглавлении .zip-архива")
    }

    const flags = cdView.getUint16(cursor + 8, true)
    const compressionMethod = cdView.getUint16(cursor + 10, true)
    let compressedSize = cdView.getUint32(cursor + 20, true)
    let uncompressedSize = cdView.getUint32(cursor + 24, true)
    const nameLen = cdView.getUint16(cursor + 28, true)
    const extraLen = cdView.getUint16(cursor + 30, true)
    const commentLen = cdView.getUint16(cursor + 32, true)
    let localHeaderOffset = cdView.getUint32(cursor + 42, true)

    const nameStart = cursor + 46
    const extraStart = nameStart + nameLen
    const nextCursor = extraStart + extraLen + commentLen
    if (nextCursor > cdBuf.byteLength) break

    const name = decodeZipName(cdBytes.subarray(nameStart, extraStart), (flags & 0x0800) !== 0)
    if (
      uncompressedSize === 0xffffffff ||
      compressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      const z64 = parseZip64ExtraField(
        cdBytes.subarray(extraStart, extraStart + extraLen),
        uncompressedSize === 0xffffffff,
        compressedSize === 0xffffffff,
        localHeaderOffset === 0xffffffff
      )
      if (z64.uncompressedSize !== undefined) uncompressedSize = z64.uncompressedSize
      if (z64.compressedSize !== undefined) compressedSize = z64.compressedSize
      if (z64.localHeaderOffset !== undefined) localHeaderOffset = z64.localHeaderOffset
    }

    cursor = nextCursor

    const norm = name.replace(/\\/g, "/")
    if (norm.endsWith("/") || norm.startsWith("__MACOSX/")) continue

    entries.push({
      name: norm,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      isEncrypted: (flags & 0x0001) !== 0
    })
  }

  return entries
}

export const openZipEntryStream = async (
  zipFile: Blob,
  entry: ZipEntry
): Promise<ReadableStream<Uint8Array>> => {
  if (entry.isEncrypted) {
    throw new Error("Зашифрованные (с паролем) .zip-архивы не поддерживаются")
  }
  const lfhBuf = await zipFile
    .slice(entry.localHeaderOffset, entry.localHeaderOffset + 30)
    .arrayBuffer()
  if (lfhBuf.byteLength < 30) {
    throw new Error("Не удалось прочитать файл внутри .zip-архива")
  }
  const lfhView = new DataView(lfhBuf)
  if (lfhView.getUint32(0, true) !== SIG_LOCAL_HEADER) {
    throw new Error("Некорректный заголовок файла в .zip-архиве")
  }
  const nameLen = lfhView.getUint16(26, true)
  const extraLen = lfhView.getUint16(28, true)
  const dataOffset = entry.localHeaderOffset + 30 + nameLen + extraLen
  const compressedSlice = zipFile.slice(dataOffset, dataOffset + entry.compressedSize)

  if (entry.compressionMethod === 0) {
    return compressedSlice.stream()
  }
  if (entry.compressionMethod === 8) {
    const ds = new DecompressionStream("deflate-raw")
    return compressedSlice.stream().pipeThrough(ds)
  }
  throw new Error(
    `Метод сжатия ZIP (${entry.compressionMethod}) не поддерживается. Используйте стандартный .zip.`
  )
}

export const extractZipEntryAsFile = async (zipFile: Blob, entry: ZipEntry): Promise<File> => {
  const stream = await openZipEntryStream(zipFile, entry)
  const buffer = await new Response(stream).arrayBuffer()
  const baseName = entry.name.split("/").pop() || entry.name
  return new File([buffer], baseName)
}
