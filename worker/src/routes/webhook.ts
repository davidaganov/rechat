import { Hono } from "hono"
import {
  addAdminChatId,
  deleteChatMeta,
  deleteEncryptedSnapshot,
  getChatMeta,
  getEncryptedSnapshot,
  putChatMetaIfChanged,
  putEncryptedSnapshot,
  removeAdminChatId
} from "../services/kvStore.service"
import {
  answerPreCheckoutQuery,
  getChatAdministrators,
  getChatMemberRole,
  isAdminRole,
  sendTelegramMessage,
  sendTelegramPhoto
} from "../services/telegramApi.service"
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
  pre_checkout_query?: {
    id: string
    from: TgUser
    currency: string
    total_amount: number
    invoice_payload: string
  }
  message?: {
    chat: TgChat
    from?: TgUser
    text?: string
    migrate_to_chat_id?: number
    group_chat_created?: boolean
    successful_payment?: {
      currency: string
      total_amount: number
      invoice_payload: string
    }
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

const isGroupChat = (chat: TgChat): boolean => chat.type === "group" || chat.type === "supergroup"

const extractCommand = (text: string, botUsername: string): string => {
  const firstToken = text.trim().split(/\s+/)[0] || ""
  if (!firstToken.startsWith("/")) return ""
  const [cmd, mention] = firstToken.toLowerCase().split("@")
  if (mention && mention !== botUsername.toLowerCase()) return ""
  return cmd
}

const registerGroupAndAdmins = async (
  env: Env,
  chat: TgChat,
  actorUserId?: number
): Promise<boolean> => {
  const chatId = String(chat.id)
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

  const admins = await getChatAdministrators(env.TELEGRAM_BOT_TOKEN, chatId)
  const adminIds = new Set<number>(admins?.map((a) => a.userId) ?? [])

  if (actorUserId && !adminIds.has(actorUserId)) {
    const actorRole = await getChatMemberRole(env.TELEGRAM_BOT_TOKEN, chatId, actorUserId, {
      skipCache: true
    })
    if (isAdminRole(actorRole)) {
      adminIds.add(actorUserId)
    }
  }

  await Promise.all(
    Array.from(adminIds).map((adminId) => addAdminChatId(env.RECHAT_KV, adminId, chatId))
  )

  return actorUserId ? adminIds.has(actorUserId) : adminIds.size > 0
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

  // Telegram Stars pre-checkout confirmation (must respond within 10s)
  if (update.pre_checkout_query) {
    const query = update.pre_checkout_query
    const isValid = query.currency === "XTR" && query.total_amount > 0
    await answerPreCheckoutQuery(
      token,
      query.id,
      isValid,
      isValid ? undefined : "Invalid Stars payment"
    )
    return c.json({ ok: true })
  }

  // Handle bot added, promoted, demoted, or removed from a group
  if (update.my_chat_member) {
    const { chat, from, new_chat_member } = update.my_chat_member
    const chatId = String(chat.id)
    const status = new_chat_member?.status || ""

    if (isGroupChat(chat)) {
      if (status === "left" || status === "kicked") {
        await Promise.all([
          deleteEncryptedSnapshot(env.RECHAT_KV, chatId),
          deleteChatMeta(env.RECHAT_KV, chatId),
          removeAdminChatId(env.RECHAT_KV, from.id, chatId)
        ])
      } else if (status === "member" || status === "administrator") {
        await registerGroupAndAdmins(env, chat, from.id)
      }
    }
    return c.json({ ok: true })
  }

  const msg = update.message
  if (!msg) {
    return c.json({ ok: true })
  }

  const chat = msg.chat

  // Handle basic group -> supergroup upgrade seamlessly
  if (msg.migrate_to_chat_id && isGroupChat(chat)) {
    const oldChatId = String(chat.id)
    const newChatId = String(msg.migrate_to_chat_id)
    const [oldMeta, oldSnapshot] = await Promise.all([
      getChatMeta(env.RECHAT_KV, oldChatId),
      getEncryptedSnapshot(env.RECHAT_KV, oldChatId)
    ])
    if (oldSnapshot) {
      const ttl = Number(env.SNAPSHOT_TTL_SECONDS || "2592000") || 2592000
      await putEncryptedSnapshot(env.RECHAT_KV, newChatId, oldSnapshot, ttl)
      await deleteEncryptedSnapshot(env.RECHAT_KV, oldChatId)
    }
    if (oldMeta) {
      await putChatMetaIfChanged(env.RECHAT_KV, {
        ...oldMeta,
        id: newChatId,
        type: "supergroup"
      })
      await deleteChatMeta(env.RECHAT_KV, oldChatId)
    }
    await registerGroupAndAdmins(
      env,
      { id: msg.migrate_to_chat_id, title: chat.title, type: "supergroup" },
      msg.from?.id
    )
    return c.json({ ok: true })
  }

  if (msg.group_chat_created && isGroupChat(chat) && msg.from) {
    await registerGroupAndAdmins(env, chat, msg.from.id)
    return c.json({ ok: true })
  }

  if (msg.successful_payment && chat.type === "private") {
    await sendTelegramMessage(token, {
      chat_id: chat.id,
      text: `Спасибо за поддержку ReChat! ⭐ (${msg.successful_payment.total_amount} XTR)`
    })
    return c.json({ ok: true })
  }

  if (!msg.text || !msg.from) {
    return c.json({ ok: true })
  }

  const cmd = extractCommand(msg.text, env.BOT_USERNAME)
  if (!cmd) {
    return c.json({ ok: true })
  }

  if (isGroupChat(chat) && (cmd === "/start" || cmd === "/rechat")) {
    const isActorAdmin = await registerGroupAndAdmins(env, chat, msg.from.id)
    if (isActorAdmin) {
      await sendTelegramMessage(token, {
        chat_id: chat.id,
        text: "Чат синхронизирован с ReChat — откройте бота и нажмите «Добавить», чтобы загрузить экспорт."
      })
    }
    return c.json({ ok: true })
  }

  if (chat.type === "private" && cmd === "/paysupport") {
    await sendTelegramMessage(token, {
      chat_id: chat.id,
      text: "Все донаты в Telegram Stars добровольны и идут на поддержку ReChat. По любым вопросам оплаты пишите в GitHub Issues: https://github.com/davidaganov/rechat/issues"
    })
    return c.json({ ok: true })
  }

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
