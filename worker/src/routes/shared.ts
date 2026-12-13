import { Hono } from "hono"
import { consumeUploadRateLimit } from "../services/edgeCache.service"
import type { Env, TelegramInitUser } from "../types"
import { sha256Hex } from "../utils/telegramAuth"

interface SharedRecord {
  salt: string
  owner: string
  authors: string[]
  expires: number
  snapshot: { v: number; iv: string; ciphertext: string; updated_at: string }
}
const ttl = 30 * 86400
const recordKey = (id: string) => "shared_group:" + id
export const sharedRouter = new Hono<{ Bindings: Env; Variables: { tgUser: TelegramInitUser } }>()
sharedRouter.post("/", async (c) => {
  const user = c.get("tgUser")
  if (!(await consumeUploadRateLimit(user.id))) return c.json({ detail: "errors.shareFailed" }, 429)
  const body = await c.req
    .json<Partial<{ iv: string; ciphertext: string; salt: string; authors: string[] }>>()
    .catch(() => null)
  if (
    !body ||
    typeof body.salt !== "string" ||
    !/^[a-zA-Z0-9_-]{22}$/.test(body.salt) ||
    typeof body.iv !== "string" ||
    !body.iv ||
    body.iv.length > 64 ||
    typeof body.ciphertext !== "string" ||
    !body.ciphertext
  )
    return c.json({ detail: "errors.shareFailed" }, 400)
  if (body.ciphertext.length > 10_000_000) return c.json({ detail: "errors.snapshotTooLarge" }, 413)
  if (
    !Array.isArray(body.authors) ||
    !body.authors.length ||
    body.authors.length > 100000 ||
    !body.authors.every((x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x))
  )
    return c.json({ detail: "errors.shareFailed" }, 400)
  const owner = await sha256Hex(body.salt + ":" + user.id)
  if (!body.authors.includes(owner)) return c.json({ detail: "errors.shareDenied" }, 403)
  const id = crypto.randomUUID()
  const record: SharedRecord = {
    owner,
    salt: body.salt,
    authors: [...new Set(body.authors)],
    expires: Date.now() + ttl * 1000,
    snapshot: {
      v: 1,
      iv: body.iv,
      ciphertext: body.ciphertext,
      updated_at: new Date().toISOString()
    }
  }
  await c.env.RECHAT_KV.put(recordKey(id), JSON.stringify(record), { expirationTtl: ttl })
  return c.json({ id, expires: record.expires })
})
sharedRouter.on(["GET", "DELETE"], "/:id", async (c) => {
  const id = c.req.param("id")
  if (!/^[a-f0-9-]{36}$/.test(id)) return c.json({ detail: "errors.shareGone" }, 404)
  const key = recordKey(id)
  const record = await c.env.RECHAT_KV.get<SharedRecord>(key, "json")
  const removing = c.req.method === "DELETE"
  if (!record || record.expires <= Date.now())
    return removing ? c.json({ ok: true }) : c.json({ detail: "errors.shareGone" }, 404)
  const caller = await sha256Hex(record.salt + ":" + c.get("tgUser").id)
  if (removing) {
    if (record.owner !== caller) return c.json({ detail: "errors.shareDenied" }, 403)
    await c.env.RECHAT_KV.delete(key)
    return c.json({ ok: true })
  }
  if (!record.authors.includes(caller)) return c.json({ detail: "errors.shareDenied" }, 403)
  c.header("Cache-Control", "private, no-store")
  return c.json({ snapshot: record.snapshot })
})
