import { Hono } from "hono"
import { getTempShareImage, putTempShareImage } from "../services/kvStore.service"
import { savePreparedSharePhoto, sendPhotoBufferToUser } from "../services/telegramApi.service"
import type { Env, TelegramInitUser } from "../types"

interface ShareVariables {
  tgUser: TelegramInitUser
}

const MAX_SHARE_IMAGE_CHARS = 2_400_000
const SHARE_ID_REGEX = /^[a-f0-9]{32,64}$/i

const decodeJpegDataUrl = (raw: string): ArrayBuffer | null => {
  const match = raw.match(/^data:image\/(?:jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i)
  if (!match) return null
  const binary = atob(match[1])
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

const generateShareId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export const shareRouter = new Hono<{ Bindings: Env; Variables: ShareVariables }>()

shareRouter.get("/img/:filename", async (c) => {
  const filename = c.req.param("filename") || ""
  if (!filename.endsWith(".jpg")) {
    return c.json({ detail: "Not found" }, 404)
  }
  const shareId = filename.slice(0, -4)
  if (!SHARE_ID_REGEX.test(shareId)) {
    return c.json({ detail: "Invalid image id" }, 400)
  }

  const bytes = await getTempShareImage(c.env.RECHAT_KV, shareId)
  if (!bytes) {
    return c.json({ detail: "Expired or not found" }, 404)
  }

  return new Response(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=600"
    }
  })
})

shareRouter.post("/prepare", async (c) => {
  const user = c.get("tgUser")
  const env = c.env

  let body: { image_base64?: string; caption?: string; width?: number; height?: number }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ detail: "Invalid JSON payload" }, 400)
  }

  if (typeof body.image_base64 !== "string" || body.image_base64.length > MAX_SHARE_IMAGE_CHARS) {
    return c.json({ detail: "Invalid or oversized image payload" }, 400)
  }

  const jpegBytes = decodeJpegDataUrl(body.image_base64)
  if (!jpegBytes) {
    return c.json({ detail: "Expected base64 JPEG image" }, 400)
  }

  const shareId = generateShareId()
  await putTempShareImage(env.RECHAT_KV, shareId, jpegBytes)

  const reqHost =
    c.req.header("x-forwarded-host") || c.req.header("host") || new URL(c.req.url).host
  const baseOrigin = env.WEBAPP_URL || `https://${reqHost}`
  const photoUrl = `${baseOrigin.replace(/\/+$/, "")}/api/share-card/img/${shareId}.jpg`
  const caption =
    typeof body.caption === "string"
      ? body.caption.trim().slice(0, 200)
      : "📊 Итоги в @tg_rechat_bot"

  const width =
    typeof body.width === "number" && body.width >= 100 && body.width <= 4096
      ? Math.round(body.width)
      : undefined
  const height =
    typeof body.height === "number" && body.height >= 100 && body.height <= 4096
      ? Math.round(body.height)
      : undefined

  const prepared = await savePreparedSharePhoto(env.TELEGRAM_BOT_TOKEN, {
    userId: user.id,
    photoUrl,
    id: shareId.slice(0, 32),
    caption,
    width,
    height
  })

  if (!prepared) {
    return c.json({ detail: "Failed to prepare Telegram share message" }, 502)
  }

  return c.json({ ok: true, prepared_message_id: prepared.id })
})

shareRouter.post("/send-dm", async (c) => {
  const user = c.get("tgUser")
  const env = c.env

  let body: { image_base64?: string; caption?: string; width?: number; height?: number }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ detail: "Invalid JSON payload" }, 400)
  }

  if (typeof body.image_base64 !== "string" || body.image_base64.length > MAX_SHARE_IMAGE_CHARS) {
    return c.json({ detail: "Invalid or oversized image payload" }, 400)
  }

  const jpegBytes = decodeJpegDataUrl(body.image_base64)
  if (!jpegBytes) {
    return c.json({ detail: "Expected base64 JPEG image" }, 400)
  }

  const caption =
    typeof body.caption === "string"
      ? body.caption.trim().slice(0, 200)
      : "📊 Итоги в @tg_rechat_bot"

  const sent = await sendPhotoBufferToUser(env.TELEGRAM_BOT_TOKEN, {
    userId: user.id,
    bytes: jpegBytes,
    caption
  })

  if (!sent.ok) {
    const status = sent.errorCode === 403 ? 403 : 502
    return c.json({ detail: sent.description || "Could not send photo to bot DM" }, status)
  }

  return c.json({ ok: true })
})
