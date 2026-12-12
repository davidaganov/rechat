import type { MemberRole, TgChatInfo } from "../services/telegramApi.service"

const CACHE_ORIGIN = "https://cache.rechat.internal"
const AVATAR_TTL_SECONDS = 86400
const ROLE_VALID_TTL_SECONDS = 300
const ROLE_NONE_TTL_SECONDS = 20
const CHAT_INFO_TTL_SECONDS = 300
const UPLOAD_RATE_WINDOW_SECONDS = 600
const MAX_UPLOADS_PER_WINDOW = 6
const SHARE_IMAGE_TTL_SECONDS = 600

const getEdgeCache = (): Cache | null => {
  try {
    return typeof caches !== "undefined" && "default" in caches ? caches.default : null
  } catch {
    return null
  }
}

const isMemberRoleValue = (v: unknown): v is MemberRole =>
  v === "creator" || v === "administrator" || v === "member" || v === "restricted" || v === "none"

export const getEdgeCachedAvatar = async (
  kind: "user" | "chat",
  id: string
): Promise<ArrayBuffer | null> => {
  const cache = getEdgeCache()
  if (!cache) return null
  try {
    const req = new Request(`${CACHE_ORIGIN}/avatar/${kind}/${encodeURIComponent(id)}`)
    const hit = await cache.match(req)
    if (!hit) return null
    return await hit.arrayBuffer()
  } catch {
    return null
  }
}

export const putEdgeCachedAvatar = async (
  kind: "user" | "chat",
  id: string,
  bytes: ArrayBuffer
): Promise<void> => {
  const cache = getEdgeCache()
  if (!cache) return
  try {
    const url = `${CACHE_ORIGIN}/avatar/${kind}/${encodeURIComponent(id)}`
    const resp = new Response(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": `public, max-age=${AVATAR_TTL_SECONDS}`
      }
    })
    await cache.put(url, resp)
  } catch {
    // Ignore Cache API errors (e.g. local isolated test harness)
  }
}

export const getEdgeCachedRole = async (
  chatId: string | number,
  userId: number
): Promise<MemberRole | null> => {
  const cache = getEdgeCache()
  if (!cache) return null
  try {
    const url = `${CACHE_ORIGIN}/role/${encodeURIComponent(String(chatId))}/${userId}`
    const hit = await cache.match(url)
    if (!hit) return null
    const text = (await hit.text()).trim()
    return isMemberRoleValue(text) ? text : null
  } catch {
    return null
  }
}

export const putEdgeCachedRole = async (
  chatId: string | number,
  userId: number,
  role: MemberRole
): Promise<void> => {
  const cache = getEdgeCache()
  if (!cache) return
  try {
    const ttl = role === "none" ? ROLE_NONE_TTL_SECONDS : ROLE_VALID_TTL_SECONDS
    const url = `${CACHE_ORIGIN}/role/${encodeURIComponent(String(chatId))}/${userId}`
    await cache.put(
      url,
      new Response(role, {
        headers: {
          "Content-Type": "text/plain",
          "Cache-Control": `public, max-age=${ttl}`
        }
      })
    )
  } catch {
    // Ignore Cache API errors
  }
}

const isTgChatInfo = (val: unknown): val is TgChatInfo => {
  if (typeof val !== "object" || val === null) return false
  const rec = val as Record<string, unknown>
  return typeof rec.id === "number" && typeof rec.type === "string"
}

export const getEdgeCachedChatInfo = async (
  chatId: string | number
): Promise<TgChatInfo | null> => {
  const cache = getEdgeCache()
  if (!cache) return null
  try {
    const url = `${CACHE_ORIGIN}/chat-info/${encodeURIComponent(String(chatId))}`
    const hit = await cache.match(url)
    if (!hit) return null
    const data: unknown = await hit.json()
    return isTgChatInfo(data) ? data : null
  } catch {
    return null
  }
}

export const putEdgeCachedChatInfo = async (
  chatId: string | number,
  info: TgChatInfo
): Promise<void> => {
  const cache = getEdgeCache()
  if (!cache) return
  try {
    const url = `${CACHE_ORIGIN}/chat-info/${encodeURIComponent(String(chatId))}`
    await cache.put(
      url,
      new Response(JSON.stringify(info), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${CHAT_INFO_TTL_SECONDS}`
        }
      })
    )
  } catch {
    // Ignore Cache API errors
  }
}

export const consumeUploadRateLimit = async (userId: number): Promise<boolean> => {
  const cache = getEdgeCache()
  if (!cache) return true
  try {
    const bucket = Math.floor(Date.now() / 1000 / UPLOAD_RATE_WINDOW_SECONDS)
    const url = `${CACHE_ORIGIN}/rate/upload/${userId}/${bucket}`
    const hit = await cache.match(url)
    const count = hit ? Number(await hit.text()) || 0 : 0
    if (count >= MAX_UPLOADS_PER_WINDOW) {
      return false
    }
    await cache.put(
      url,
      new Response(String(count + 1), {
        headers: {
          "Content-Type": "text/plain",
          "Cache-Control": `public, max-age=${UPLOAD_RATE_WINDOW_SECONDS}`
        }
      })
    )
    return true
  } catch {
    return true
  }
}

export const getEdgeCachedShareImage = async (shareId: string): Promise<ArrayBuffer | null> => {
  const cache = getEdgeCache()
  if (!cache) return null
  try {
    const url = `${CACHE_ORIGIN}/share/${encodeURIComponent(shareId)}`
    const hit = await cache.match(url)
    if (!hit) return null
    return await hit.arrayBuffer()
  } catch {
    return null
  }
}

export const putEdgeCachedShareImage = async (
  shareId: string,
  bytes: ArrayBuffer
): Promise<void> => {
  const cache = getEdgeCache()
  if (!cache) return
  try {
    const url = `${CACHE_ORIGIN}/share/${encodeURIComponent(shareId)}`
    await cache.put(
      url,
      new Response(bytes, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": `public, max-age=${SHARE_IMAGE_TTL_SECONDS}`
        }
      })
    )
  } catch {
    // Ignore Cache API errors
  }
}
