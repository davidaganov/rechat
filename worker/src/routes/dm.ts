import { Hono } from "hono"
import {
  consumeUploadRateLimit,
  getEdgeCachedAvatar,
  putEdgeCachedAvatar
} from "../services/edgeCache.service"
import { deleteDmSnapshot, getDmSnapshot, putDmSnapshot } from "../services/kvStore.service"
import { fetchUserProfilePhotoBytes } from "../services/telegramApi.service"
import type { Env, TelegramInitUser } from "../types"
import { sha256Hex } from "../utils/telegramAuth"

interface Variables {
  tgUser: TelegramInitUser
}

const VALID_DM_ID_REGEX = /^dm_[A-Za-z0-9_-]{8,24}$/
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/
const MAX_CIPHERTEXT_CHARS = 6_000_000

const avatarResponse = (bytes: ArrayBuffer): Response =>
  new Response(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400"
    }
  })

export const dmRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

dmRouter.use("/:dmId/*", async (c, next) => {
  const dmId = c.req.param("dmId")
  if (!dmId || !VALID_DM_ID_REGEX.test(dmId)) {
    return c.json({ detail: "Invalid dmId format" }, 400)
  }
  await next()
})

dmRouter.get("/:dmId/meta", async (c) => {
  const user = c.get("tgUser")
  const dmId = c.req.param("dmId")
  const record = await getDmSnapshot(c.env.RECHAT_KV, dmId)
  if (!record) {
    return c.json({ exists: false }, 404)
  }

  const callerHash = await sha256Hex(`${dmId}:${user.id}`)
  if (!record.participant_hashes.includes(callerHash)) {
    return c.json({ detail: "Access restricted to participants of this conversation" }, 403)
  }

  return c.json({ exists: true, updated_at: record.updated_at })
})

dmRouter.post("/:dmId/snapshot", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const dmId = c.req.param("dmId")

  const withinLimit = await consumeUploadRateLimit(user.id)
  if (!withinLimit) {
    return c.json({ detail: "Too many uploads, try again in a few minutes" }, 429)
  }

  let body: { v?: number; iv?: string; ciphertext?: string; participant_hashes?: unknown }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ detail: "Invalid JSON payload" }, 400)
  }

  if (
    typeof body.iv !== "string" ||
    !body.iv ||
    typeof body.ciphertext !== "string" ||
    !body.ciphertext
  ) {
    return c.json({ detail: "Missing iv or ciphertext" }, 400)
  }

  if (body.ciphertext.length > MAX_CIPHERTEXT_CHARS) {
    return c.json({ detail: "Encrypted snapshot is too large" }, 413)
  }

  const hashes = Array.isArray(body.participant_hashes)
    ? [
        ...new Set(
          body.participant_hashes.filter(
            (h): h is string => typeof h === "string" && SHA256_HEX_REGEX.test(h)
          )
        )
      ]
    : []

  if (hashes.length === 0 || hashes.length > 2) {
    return c.json({ detail: "Invalid participant_hashes" }, 400)
  }

  const callerHash = await sha256Hex(`${dmId}:${user.id}`)
  if (!hashes.includes(callerHash)) {
    return c.json({ detail: "Uploader must be a participant of the conversation" }, 403)
  }

  const existing = await getDmSnapshot(env.RECHAT_KV, dmId)
  if (existing && !existing.participant_hashes.includes(callerHash)) {
    return c.json({ detail: "Access restricted to participants of this conversation" }, 403)
  }

  const ttl = Number(env.SNAPSHOT_TTL_SECONDS || "2592000") || 2592000
  const nowIso = new Date().toISOString()

  await putDmSnapshot(
    env.RECHAT_KV,
    dmId,
    {
      v: Number(body.v || 1),
      iv: body.iv,
      ciphertext: body.ciphertext,
      updated_at: nowIso,
      participant_hashes: hashes
    },
    ttl
  )

  return c.json({ ok: true, updated_at: nowIso, expires_in_seconds: ttl })
})

dmRouter.get("/:dmId/snapshot", async (c) => {
  const user = c.get("tgUser")
  const dmId = c.req.param("dmId")
  const record = await getDmSnapshot(c.env.RECHAT_KV, dmId)
  if (!record) {
    return c.json({ detail: "Snapshot not found or expired" }, 404)
  }

  const callerHash = await sha256Hex(`${dmId}:${user.id}`)
  if (!record.participant_hashes.includes(callerHash)) {
    return c.json({ detail: "Access restricted to participants of this conversation" }, 403)
  }

  return c.json({
    snapshot: {
      v: record.v,
      iv: record.iv,
      ciphertext: record.ciphertext,
      updated_at: record.updated_at
    }
  })
})

dmRouter.delete("/:dmId/snapshot", async (c) => {
  const user = c.get("tgUser")
  const dmId = c.req.param("dmId")
  const record = await getDmSnapshot(c.env.RECHAT_KV, dmId)
  if (!record) {
    return c.json({ ok: true })
  }

  const callerHash = await sha256Hex(`${dmId}:${user.id}`)
  if (!record.participant_hashes.includes(callerHash)) {
    return c.json({ detail: "Access restricted to participants of this conversation" }, 403)
  }

  await deleteDmSnapshot(c.env.RECHAT_KV, dmId)
  return c.json({ ok: true })
})

dmRouter.get("/:dmId/members/:targetUserId/avatar", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const dmId = c.req.param("dmId")
  const rawTargetId = c.req.param("targetUserId")

  const digits = rawTargetId.startsWith("user") ? rawTargetId.slice(4) : rawTargetId
  if (!/^\d+$/.test(digits)) {
    return c.json({ detail: "Invalid user id" }, 404)
  }

  const record = await getDmSnapshot(env.RECHAT_KV, dmId)
  if (!record) {
    return c.json({ detail: "Snapshot not found" }, 404)
  }

  const [callerHash, targetHash] = await Promise.all([
    sha256Hex(`${dmId}:${user.id}`),
    sha256Hex(`${dmId}:${digits}`)
  ])
  if (
    !record.participant_hashes.includes(callerHash) ||
    !record.participant_hashes.includes(targetHash)
  ) {
    return c.json({ detail: "Forbidden" }, 403)
  }

  const cached = await getEdgeCachedAvatar("user", digits)
  if (cached) {
    return avatarResponse(cached)
  }

  const bytes = await fetchUserProfilePhotoBytes(env.TELEGRAM_BOT_TOKEN, Number(digits))
  if (!bytes) {
    return c.json({ detail: "No profile photo" }, 404)
  }

  await putEdgeCachedAvatar("user", digits, bytes)
  return avatarResponse(bytes)
})
