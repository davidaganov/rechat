import { Hono } from "hono";
import type { Env } from "./types";
import { apiRouter } from "./routes/api";
import { webhookRouter } from "./routes/webhook";

const app = new Hono<{ Bindings: Env }>();

app.route("/api", apiRouter);
app.route("/webhook", webhookRouter);

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
