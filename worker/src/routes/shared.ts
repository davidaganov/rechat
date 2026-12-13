import { Hono } from "hono"
import { consumeUploadRateLimit } from "../services/edgeCache.service"
import type { Env, TelegramInitUser } from "../types"
import { sha256Hex } from "../utils/telegramAuth"

interface SharedRecord {
  salt: string
  owner: string
  authors: string[]
  expires: number
  source?: string
  snapshot?: { v: number; iv: string; ciphertext: string; updated_at: string }
}
const ttl = 30 * 86400
const recordKey = (id: string) => "shared_group:" + id
export const sharedRouter = new Hono<{ Bindings: Env; Variables: { tgUser: TelegramInitUser } }>()
sharedRouter.post("/", async (c) => {
  const user = c.get("tgUser")
  if (!(await consumeUploadRateLimit(user.id))) return c.json({ detail: "errors.shareFailed" }, 429)
  const body = await c.req
    .json<
      Partial<{
        replace: string
        remote: string
        expires: number
        iv: string
        ciphertext: string
        salt: string
        authors: string[]
      }>
    >()
    .catch(() => null)
  if (!body || typeof body.salt !== "string" || !/^[a-zA-Z0-9_-]{22}$/.test(body.salt))
    return c.json({ detail: "errors.shareFailed" }, 400)
  const source =
    typeof body.remote === "string" && /^[a-f0-9-]{36}$/.test(body.remote)
      ? "private_group:" + user.id + ":" + body.remote
      : undefined
  if (source) {
    if (
      !Number.isSafeInteger(body.expires) ||
      Number(body.expires) <= Date.now() ||
      !(await c.env.RECHAT_KV.get(source))
    )
      return c.json({ detail: "errors.shareGone" }, 404)
  } else if (
    typeof body.iv !== "string" ||
    body.iv.length !== 16 ||
    typeof body.ciphertext !== "string" ||
    !body.ciphertext
  )
    return c.json({ detail: "errors.shareFailed" }, 400)
  if ((body.ciphertext?.length ?? 0) > 10_000_000)
    return c.json({ detail: "errors.snapshotTooLarge" }, 413)
  if (
    !Array.isArray(body.authors) ||
    !body.authors.length ||
    body.authors.length > 100000 ||
    !body.authors.every((x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x))
  )
    return c.json({ detail: "errors.shareFailed" }, 400)
  const owner = await sha256Hex(body.salt + ":" + user.id)
  if (!body.authors.includes(owner)) return c.json({ detail: "errors.shareDenied" }, 403)
  let id = crypto.randomUUID() as string
  if (body.replace !== undefined) {
    if (!source || typeof body.replace !== "string" || !/^[a-f0-9-]{36}$/.test(body.replace))
      return c.json({ detail: "errors.shareFailed" }, 400)
    const old = await c.env.RECHAT_KV.get<SharedRecord>(recordKey(body.replace), "json")
    if (!old || old.expires <= Date.now()) return c.json({ detail: "errors.shareGone" }, 404)
    if (old.owner !== (await sha256Hex(old.salt + ":" + user.id)))
      return c.json({ detail: "errors.shareDenied" }, 403)
    id = body.replace
  }
  const record: SharedRecord = {
    owner,
    salt: body.salt,
    authors: [...new Set(body.authors)],
    expires: Math.min(Date.now() + ttl * 1000, source ? Number(body.expires) : Infinity),
    source,
    snapshot: source
      ? undefined
      : {
          v: 1,
          iv: body.iv!,
          ciphertext: body.ciphertext!,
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
  const snapshot = record.source
    ? await c.env.RECHAT_KV.get(record.source, "json")
    : record.snapshot
  if (!snapshot) return c.json({ detail: "errors.shareGone" }, 404)
  return c.json({ snapshot })
})
