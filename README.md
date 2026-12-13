# ReChat

Telegram Mini App & Bot that turns Telegram Desktop chat exports (`result.json` + stickers) into an interactive, Spotify Wrapped-style recap for both individual members and the whole chat.

## Architecture & Privacy

- **Client-side streaming parser (`frontend/`):** Vue 3 + TypeScript + Tailwind CSS + GSAP + `lottie-web`. A Web Worker (`@streamparser/json`) parses `result.json` locally in the browser and embeds top stickers (`.tgs`, `.webp`, `.webm`) inside the snapshot.
- **Zero-knowledge server storage (`worker/`):** Cloudflare Workers (Hono + Workers KV + Workers Static Assets). Snapshots are gzip-compressed and encrypted client-side with `AES-256-GCM` before upload; the server stores only ciphertext with a 30-day TTL.
- **Shareable keys:** Decryption keys stay in the user's Telegram `CloudStorage` and in the `startapp=c_<chatId>_<key>` deep-link parameter — never sent to the server.
- **Webhook-based Telegram Bot:** Handles `/start`, `/recap`, `/upload`, `/delete`, and group membership events, and verifies every API request using Telegram `initData` HMAC-SHA256 + `getChatMember`.

## Project Structure

- `frontend/` — Vue 3 Telegram Mini App (`src/workers/exportParser.worker.ts`, `src/utils/exportAggregator.ts`, `src/utils/crypto.ts`, UI slides & summary pages)
- `worker/` — Cloudflare Worker API, Telegram Bot Webhook, and `wrangler.toml`
- `run_dev.py` — Unified local dev launcher (builds frontend, runs `wrangler dev` + `cloudflared`, updates webhook & menu button)

## Local Development

1. Install dependencies:
   ```bash
   cd frontend && npm install
   cd ../worker && npm install
   ```
2. Configure a separate development bot in the ignored `worker/.dev.vars` file. The launcher verifies its username before updating the webhook and menu. It does not use the root bot token.
   ```env
   TELEGRAM_BOT_TOKEN=your_dev_bot_token_here
   BOT_USERNAME=your_dev_bot_username
   ```
3. Run locally with Cloudflare Tunnel (`cloudflared` required in `PATH`):
   ```bash
   python run_dev.py
   ```

## Production Deployment (Cloudflare Workers)

Manual deploy:

```bash
cd frontend && npm ci && npm run build
cd ../worker && npm ci && npx wrangler deploy
```

Auto-deploy is configured via **Cloudflare Workers Builds** connected to the `main` branch (`cd frontend && npm ci && npm run build && cd ../worker && npm ci && npm run typecheck` → `cd worker && npx wrangler deploy`).
