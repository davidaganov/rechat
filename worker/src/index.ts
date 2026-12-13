import { Hono } from "hono"
import { apiRouter } from "./routes/api"
import { webhookRouter } from "./routes/webhook"
import type { Env } from "./types"

const app = new Hono<{ Bindings: Env }>()

app.use("*", async (c, next) => {
  await next()
  c.res.headers.set("X-Content-Type-Options", "nosniff")
  c.res.headers.set("Referrer-Policy", "no-referrer")
})

app.route("/api", apiRouter)
app.route("/webhook", webhookRouter)

app.all("*", async (c) => {
  const asset = await c.env.ASSETS.fetch(c.req.raw)
  // Asset responses have immutable headers. The middleware adds headers after next().
  return new Response(asset.body, asset)
})

export default app
