import { Hono } from "hono"
import {
  consumeUploadRateLimit,
  getEdgeCachedAvatar,
  putEdgeCachedAvatar
} from "../services/edgeCache.service"
import {
  addAdminChatId,
  deleteEncryptedSnapshot,
  getAdminChatIds,
  getChatMeta,
  getEncryptedSnapshot,
  putChatMetaIfChanged,
  putEncryptedSnapshot,
  putUserSyncedAvatar,
  removeAdminChatId
} from "../services/kvStore.service"
import {
  createStarInvoiceLink,
  downloadTelegramFileById,
  getChatInfo,
  getChatMemberCount,
  getChatMemberRole,
  isAdminRole,
  isMemberRole
} from "../services/telegramApi.service"
import type { ChatMeta, Env, TelegramInitUser } from "../types"
import {
  avatarBinaryResponse,
  isAllowedTelegramPhotoUrl,
  resolveMemberAvatarResponse
} from "../utils/avatarResponse"
import { verifyTelegramInitData } from "../utils/telegramAuth"
import { dmRouter } from "./dm"
import { sharedRouter } from "./shared"

interface Variables {
  tgUser: TelegramInitUser
}

const MAX_CIPHERTEXT_CHARS = 10_000_000
const VALID_CHAT_ID_REGEX = /^-?\d{5,20}$/

export const apiRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

apiRouter.get("/health", (c) => {
  return c.json({
    ok: true,
    mode: "cloudflare-worker",
    bot_token_configured: Boolean(c.env.TELEGRAM_BOT_TOKEN)
  })
})

// All routes below require valid Telegram initData
apiRouter.use("*", async (c, next) => {
  if (c.req.path === "/api/health") {
    return await next()
  }
  const initData = c.req.header("X-Telegram-Init-Data") || ""
  try {
    const user = await verifyTelegramInitData(initData, c.env.TELEGRAM_BOT_TOKEN)
    c.set("tgUser", user)
    await next()
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized"
    return c.json({ detail: msg }, 401)
  }
})

apiRouter.route("/dm", dmRouter)
apiRouter.route("/shared", sharedRouter)

// Private copies never use the link/participant endpoints.
const personalKey = (uid: number, id: string) => "private_group:" + uid + ":" + id
apiRouter.post("/private", async (c) => {
  const uid = c.get("tgUser").id
  if (!(await consumeUploadRateLimit(uid))) return c.json({ detail: "upload.localError" }, 429)
  const body = await c.req.json<{ iv: string; ciphertext: string }>().catch(() => null)
  if (
    !body ||
    typeof body.iv !== "string" ||
    body.iv.length !== 16 ||
    typeof body.ciphertext !== "string" ||
    !body.ciphertext
  )
    return c.json({ detail: "upload.localError" }, 400)
  if (body.ciphertext.length > MAX_CIPHERTEXT_CHARS)
    return c.json({ detail: "errors.snapshotTooLarge" }, 413)
  const id = crypto.randomUUID(),
    ttl = 30 * 86400
  await c.env.RECHAT_KV.put(
    personalKey(uid, id),
    JSON.stringify({ iv: body.iv, ciphertext: body.ciphertext }),
    { expirationTtl: ttl }
  )
  return c.json({ id, expires: Date.now() + ttl * 1000 })
})
apiRouter.on(["GET", "DELETE"], "/private/:id", async (c) => {
  const id = c.req.param("id")
  if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ detail: "errors.shareGone" }, 404)
  const key = personalKey(c.get("tgUser").id, id)
  if (c.req.method === "DELETE") {
    await c.env.RECHAT_KV.delete(key)
    return c.json({ ok: true })
  }
  const value = await c.env.RECHAT_KV.get(key)
  if (!value) return c.json({ detail: "errors.shareGone" }, 404)
  return new Response(value, {
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" }
  })
})

apiRouter.post("/donate/invoice", async (c) => {
  const user = c.get("tgUser")
  let body: { amount?: unknown }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ detail: "Invalid JSON" }, 400)
  }

  const amount = typeof body.amount === "number" ? Math.round(body.amount) : 0
  if (!Number.isInteger(amount) || amount < 15 || amount > 10000) {
    return c.json({ detail: "Invalid stars amount (minimum 15)" }, 400)
  }

  const invoiceUrl = await createStarInvoiceLink(c.env.TELEGRAM_BOT_TOKEN, {
    title: `ReChat · ${amount} ⭐`,
    description: "Добровольная поддержка проекта ReChat",
    payload: `donate_${user.id}_${Date.now()}`,
    amount
  })

  if (!invoiceUrl) {
    return c.json({ detail: "Failed to create invoice" }, 502)
  }

  return c.json({ ok: true, invoice_url: invoiceUrl })
})

apiRouter.post("/avatars/sync", async (c) => {
  const user = c.get("tgUser")
  let body: { photo_url?: unknown }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ detail: "Invalid JSON" }, 400)
  }

  if (typeof body.photo_url !== "string" || !isAllowedTelegramPhotoUrl(body.photo_url)) {
    return c.json({ detail: "Invalid photo_url" }, 400)
  }

  try {
    const resp = await fetch(body.photo_url, { redirect: "follow" })
    if (!resp.ok) {
      return c.json({ ok: false }, 200)
    }
    const contentType = (resp.headers.get("content-type") || "image/jpeg").split(";")[0].trim()
    if (!contentType.startsWith("image/")) {
      return c.json({ ok: false }, 200)
    }
    const bytes = await resp.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > 1_500_000) {
      return c.json({ ok: false }, 200)
    }
    await putUserSyncedAvatar(c.env.RECHAT_KV, user.id, bytes, contentType)
    return c.json({ ok: true })
  } catch {
    return c.json({ ok: false }, 200)
  }
})

apiRouter.use("/chats/:chatId/*", async (c, next) => {
  if (c.req.path === "/api/chats/admin") {
    return await next()
  }
  const chatId = c.req.param("chatId")
  if (!chatId || !VALID_CHAT_ID_REGEX.test(chatId)) {
    return c.json({ detail: "Invalid chatId format" }, 400)
  }
  await next()
})

const refreshChatMetaFromTelegram = async (
  env: Env,
  chatId: string,
  options?: { skipCache?: boolean }
): Promise<ChatMeta | null> => {
  const [info, memberCount, snapshot, existing] = await Promise.all([
    getChatInfo(env.TELEGRAM_BOT_TOKEN, chatId, options),
    getChatMemberCount(env.TELEGRAM_BOT_TOKEN, chatId),
    getEncryptedSnapshot(env.RECHAT_KV, chatId),
    getChatMeta(env.RECHAT_KV, chatId)
  ])

  if (!info && !existing) return null

  const meta: ChatMeta = {
    id: chatId,
    title: info?.title || existing?.title || "Групповой чат",
    type: info?.type || existing?.type || "supergroup",
    has_photo: Boolean(info?.photo?.small_file_id) || existing?.has_photo || false,
    has_snapshot: Boolean(snapshot),
    updated_at: snapshot?.updated_at,
    member_count: memberCount ?? existing?.member_count
  }
  await putChatMetaIfChanged(env.RECHAT_KV, meta, existing)
  return meta
}

apiRouter.get("/chats/admin", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const checkChatId = c.req.query("check_chat_id")?.trim()

  const candidateIds = new Set(await getAdminChatIds(env.RECHAT_KV, user.id))
  if (checkChatId && VALID_CHAT_ID_REGEX.test(checkChatId)) {
    candidateIds.add(checkChatId)
  }

  const results: ChatMeta[] = []
  await Promise.all(
    Array.from(candidateIds).map(async (chatId) => {
      const skipCache = Boolean(checkChatId && chatId === checkChatId)
      const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id, { skipCache })
      if (!isAdminRole(role)) {
        await removeAdminChatId(env.RECHAT_KV, user.id, chatId)
        return
      }
      await addAdminChatId(env.RECHAT_KV, user.id, chatId)
      const meta = await refreshChatMetaFromTelegram(env, chatId, { skipCache })
      if (meta) {
        results.push(meta)
      }
    })
  )

  return c.json({ chats: results })
})

apiRouter.get("/chats/:chatId/meta", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id)
  if (!isMemberRole(role)) {
    return c.json({ detail: "Access restricted to members of this chat" }, 403)
  }

  const meta = await refreshChatMetaFromTelegram(env, chatId)
  if (!meta) {
    return c.json({ detail: "Chat not found" }, 404)
  }

  return c.json({
    ...meta,
    is_admin: isAdminRole(role)
  })
})

apiRouter.post("/chats/:chatId/snapshot", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id, { skipCache: true })
  if (!isAdminRole(role)) {
    return c.json({ detail: "Only chat administrators can upload statistics" }, 403)
  }

  const withinLimit = await consumeUploadRateLimit(user.id)
  if (!withinLimit) {
    return c.json({ detail: "Too many uploads, try again in a few minutes" }, 429)
  }

  let body: { v?: number; iv?: string; ciphertext?: string; chat_title?: string }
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

  const ttl = Number(env.SNAPSHOT_TTL_SECONDS || "2592000") || 2592000
  const nowIso = new Date().toISOString()

  await putEncryptedSnapshot(
    env.RECHAT_KV,
    chatId,
    {
      v: Number(body.v || 1),
      iv: body.iv,
      ciphertext: body.ciphertext,
      updated_at: nowIso
    },
    ttl
  )

  await addAdminChatId(env.RECHAT_KV, user.id, chatId)
  const existing = await refreshChatMetaFromTelegram(env, chatId, { skipCache: true })
  if (!existing) {
    await putChatMetaIfChanged(env.RECHAT_KV, {
      id: chatId,
      title:
        typeof body.chat_title === "string" && body.chat_title.trim()
          ? body.chat_title.trim().slice(0, 128)
          : "Групповой чат",
      type: "supergroup",
      has_photo: false,
      has_snapshot: true,
      updated_at: nowIso
    })
  }

  return c.json({ ok: true, updated_at: nowIso, expires_in_seconds: ttl })
})

apiRouter.get("/chats/:chatId/snapshot", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id)
  if (!isMemberRole(role)) {
    return c.json({ detail: "Access restricted to members of this chat" }, 403)
  }

  const [snapshot, meta] = await Promise.all([
    getEncryptedSnapshot(env.RECHAT_KV, chatId),
    refreshChatMetaFromTelegram(env, chatId)
  ])

  if (!snapshot) {
    return c.json({ detail: "Snapshot not found or expired" }, 404)
  }

  return c.json({
    chat: meta,
    is_admin: isAdminRole(role),
    snapshot
  })
})

apiRouter.delete("/chats/:chatId/snapshot", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id, { skipCache: true })
  if (!isAdminRole(role)) {
    return c.json({ detail: "Only chat administrators can delete statistics" }, 403)
  }

  await deleteEncryptedSnapshot(env.RECHAT_KV, chatId)
  await refreshChatMetaFromTelegram(env, chatId, { skipCache: true })
  return c.json({ ok: true })
})

apiRouter.get("/chats/:chatId/avatar", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id)
  if (!isMemberRole(role)) {
    return c.json({ detail: "Forbidden" }, 403)
  }

  const cached = await getEdgeCachedAvatar("chat", chatId)
  if (cached) {
    return avatarBinaryResponse(cached)
  }

  const info = await getChatInfo(env.TELEGRAM_BOT_TOKEN, chatId)
  const fileId = info?.photo?.small_file_id
  if (!fileId) {
    return c.json({ detail: "Chat has no photo" }, 404)
  }

  const bytes = await downloadTelegramFileById(env.TELEGRAM_BOT_TOKEN, fileId)
  if (!bytes) {
    return c.json({ detail: "Avatar unavailable" }, 404)
  }

  await putEdgeCachedAvatar("chat", chatId, bytes)
  return avatarBinaryResponse(bytes)
})

apiRouter.get("/chats/:chatId/members/:targetUserId/avatar", async (c) => {
  const env = c.env
  const user = c.get("tgUser")
  const chatId = c.req.param("chatId")
  const rawTargetId = c.req.param("targetUserId")

  const digits = rawTargetId.startsWith("user") ? rawTargetId.slice(4) : rawTargetId
  if (!/^\d+$/.test(digits)) {
    return c.json({ detail: "Invalid user id" }, 404)
  }

  const role = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, user.id)
  if (!isMemberRole(role)) {
    return c.json({ detail: "Forbidden" }, 403)
  }

  // Ensure target user is actually a member of this chat before serving their avatar
  const targetIdNum = Number(digits)
  const targetRole = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, targetIdNum)
  if (!isMemberRole(targetRole)) {
    return c.json({ detail: "User not in chat" }, 404)
  }

  const response = await resolveMemberAvatarResponse(env, digits)
  if (!response) {
    return c.json({ detail: "No profile photo" }, 404)
  }
  return response
})
