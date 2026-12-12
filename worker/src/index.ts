import { Hono } from "hono"
import { apiRouter } from "./routes/api"
import { webhookRouter } from "./routes/webhook"
import type { Env } from "./types"

const app = new Hono<{ Bindings: Env }>()

app.route("/api", apiRouter)
app.route("/webhook", webhookRouter)

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw)
})

export default app
