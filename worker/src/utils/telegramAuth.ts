import type { TelegramInitUser } from "../types"

const INIT_DATA_MAX_AGE_SECONDS = 86400

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")

export const timingSafeEqualStrings = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export const sha256Hex = async (input: string): Promise<string> => {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return toHex(digest)
}

export const deriveWebhookSecret = async (botToken: string): Promise<string> => {
  const digestHex = await sha256Hex(`rechat-webhook:${botToken}`)
  return digestHex.slice(0, 48)
}

export const verifyTelegramInitData = async (
  initData: string,
  botToken: string
): Promise<TelegramInitUser> => {
  if (!botToken) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured")
  }
  if (!initData) {
    throw new Error("Missing X-Telegram-Init-Data header")
  }

  const params = new URLSearchParams(initData)
  const receivedHash = params.get("hash")
  if (!receivedHash) {
    throw new Error("Invalid initData: missing hash")
  }

  const authDateRaw = params.get("auth_date")
  if (!authDateRaw) {
    throw new Error("Invalid initData: missing auth_date")
  }
  const authDate = Number(authDateRaw)
  const nowSec = Date.now() / 1000
  if (!Number.isFinite(authDate) || authDate <= 0 || authDate - nowSec > 300) {
    throw new Error("Invalid auth_date")
  }
  if (nowSec - authDate > INIT_DATA_MAX_AGE_SECONDS) {
    throw new Error("Telegram session expired, reopen Mini App")
  }

  const pairs: string[] = []
  params.forEach((value, key) => {
    if (key !== "hash") {
      pairs.push(`${key}=${value}`)
    }
  })
  pairs.sort()
  const dataCheckString = pairs.join("\n")

  const enc = new TextEncoder()
  const webAppKey = await crypto.subtle.importKey(
    "raw",
    enc.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const secretKeyBytes = await crypto.subtle.sign("HMAC", webAppKey, enc.encode(botToken))
  const secretKey = await crypto.subtle.importKey(
    "raw",
    secretKeyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const signatureBytes = await crypto.subtle.sign("HMAC", secretKey, enc.encode(dataCheckString))
  const calculatedHash = toHex(signatureBytes)

  if (!timingSafeEqualStrings(calculatedHash, receivedHash)) {
    throw new Error("Invalid initData signature")
  }

  const userRaw = params.get("user")
  if (!userRaw) {
    throw new Error("Missing user payload in initData")
  }

  const parsed: unknown = JSON.parse(userRaw)
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Malformed user payload in initData")
  }
  const rec = parsed as Record<string, unknown>
  if (typeof rec.id !== "number") {
    throw new Error("Malformed user payload in initData")
  }

  return {
    id: rec.id,
    first_name: typeof rec.first_name === "string" ? rec.first_name : undefined,
    last_name: typeof rec.last_name === "string" ? rec.last_name : undefined,
    username: typeof rec.username === "string" ? rec.username : undefined,
    photo_url: typeof rec.photo_url === "string" ? rec.photo_url : undefined
  }
}
