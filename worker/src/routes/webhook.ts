import { Hono } from "hono"
import {
  addAdminChatId,
  deleteChatMeta,
  deleteEncryptedSnapshot,
  getChatMeta,
  putChatMetaIfChanged
} from "../services/kvStore.service"
import { getChatMemberRole, isAdminRole, sendTelegramPhoto } from "../services/telegramApi.service"
import type { Env } from "../types"
import { deriveWebhookSecret, timingSafeEqualStrings } from "../utils/telegramAuth"

interface TgUser {
  id: number
  is_bot?: boolean
  username?: string
}

interface TgChat {
  id: number
  title?: string
  type: string
}

interface TgUpdate {
  message?: {
    chat: TgChat
    from?: TgUser
    text?: string
  }
  my_chat_member?: {
    chat: TgChat
    from: TgUser
    new_chat_member?: {
      user?: TgUser
      status?: string
    }
  }
}

const extractCommand = (text: string, botUsername: string): string => {
  const firstToken = text.trim().split(/\s+/)[0] || ""
  if (!firstToken.startsWith("/")) return ""
  const [cmd, mention] = firstToken.toLowerCase().split("@")
  if (mention && mention !== botUsername.toLowerCase()) return ""
  return cmd
}

export const webhookRouter = new Hono<{ Bindings: Env }>()

webhookRouter.post("/", async (c) => {
  const env = c.env
  const token = env.TELEGRAM_BOT_TOKEN
  if (!token) {
    return c.json({ ok: false, error: "TELEGRAM_BOT_TOKEN missing" }, 500)
  }

  const expectedSecret = await deriveWebhookSecret(token)
  const receivedSecret = c.req.header("X-Telegram-Bot-Api-Secret-Token") || ""
  if (!receivedSecret || !timingSafeEqualStrings(receivedSecret, expectedSecret)) {
    return c.json({ ok: false, detail: "Forbidden" }, 401)
  }

  let update: TgUpdate
  try {
    update = await c.req.json<TgUpdate>()
  } catch {
    return c.json({ ok: false }, 400)
  }

  // Handle bot added or removed from a group
  if (update.my_chat_member) {
    const { chat, from, new_chat_member } = update.my_chat_member
    const chatId = String(chat.id)
    const status = new_chat_member?.status || ""

    if (chat.type === "group" || chat.type === "supergroup") {
      if (status === "left" || status === "kicked") {
        await Promise.all([
          deleteEncryptedSnapshot(env.RECHAT_KV, chatId),
          deleteChatMeta(env.RECHAT_KV, chatId)
        ])
      } else if (status === "member" || status === "administrator") {
        const existing = await getChatMeta(env.RECHAT_KV, chatId)
        await putChatMetaIfChanged(
          env.RECHAT_KV,
          {
            id: chatId,
            title: chat.title || existing?.title || "Групповой чат",
            type: chat.type,
            has_photo: existing?.has_photo ?? false,
            has_snapshot: existing?.has_snapshot ?? false,
            updated_at: existing?.updated_at
          },
          existing
        )

        const actorRole = await getChatMemberRole(token, chatId, from.id, { skipCache: true })
        if (isAdminRole(actorRole)) {
          await addAdminChatId(env.RECHAT_KV, from.id, chatId)
        }
      }
    }
    return c.json({ ok: true })
  }

  const msg = update.message
  if (!msg || !msg.text || !msg.from) {
    return c.json({ ok: true })
  }

  const cmd = extractCommand(msg.text, env.BOT_USERNAME)
  if (!cmd) {
    return c.json({ ok: true })
  }

  const chat = msg.chat

  if (chat.type === "private" && cmd === "/start") {
    // cloudflared forwards HTTP to local wrangler dev; Telegram requires HTTPS for web_app URLs
    const reqHost =
      c.req.header("x-forwarded-host") || c.req.header("host") || new URL(c.req.url).host
    const derivedHttpsOrigin = `https://${reqHost}`
    const webAppUrl = env.WEBAPP_URL || derivedHttpsOrigin
    await sendTelegramPhoto(token, env.ASSETS, "/og-image.png", c.req.url, {
      chat_id: chat.id,
      parse_mode: "HTML",
      caption: "🎄 <b>ReChat</b>\n\n" + "Открой приложение, чтобы посмотреть итоги своих чатов.",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🎄 Открыть ReChat", web_app: { url: webAppUrl }, style: "primary" }]
        ]
      }
    })
  }

  return c.json({ ok: true })
})
