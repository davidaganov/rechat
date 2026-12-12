import { getEdgeCachedAvatar, putEdgeCachedAvatar } from "../services/edgeCache.service"
import { getUserSyncedAvatar } from "../services/kvStore.service"
import { fetchUserProfilePhotoBytes } from "../services/telegramApi.service"
import type { Env } from "../types"

export const avatarBinaryResponse = (bytes: ArrayBuffer, contentType = "image/jpeg"): Response =>
  new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=86400"
    }
  })

export const isAllowedTelegramPhotoUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== "https:") return false
    const host = parsed.hostname.toLowerCase()
    if (host === "t.me" && parsed.pathname.startsWith("/i/userpic/")) return true
    if (host.endsWith(".telesco.pe") || host.endsWith(".telegram-cdn.org")) return true
    return false
  } catch {
    return false
  }
}

export const resolveMemberAvatarResponse = async (
  env: Env,
  targetDigits: string
): Promise<Response | null> => {
  const cached = await getEdgeCachedAvatar("user", targetDigits)
  if (cached) {
    return avatarBinaryResponse(cached)
  }

  const tgBytes = await fetchUserProfilePhotoBytes(env.TELEGRAM_BOT_TOKEN, Number(targetDigits))
  if (tgBytes) {
    await putEdgeCachedAvatar("user", targetDigits, tgBytes)
    return avatarBinaryResponse(tgBytes)
  }

  const synced = await getUserSyncedAvatar(env.RECHAT_KV, targetDigits)
  if (synced) {
    return avatarBinaryResponse(synced.bytes, synced.contentType)
  }

  return null
}
