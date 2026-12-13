#!/usr/bin/env python3
"""
Unified dev launcher for ReChat (Cloudflare Worker + Vue Mini App):
1. Builds frontend/dist for Workers Static Assets.
2. Starts `wrangler dev --local --port 8787` inside worker/.
3. Starts Cloudflare Quick Tunnel (`cloudflared tunnel --url http://127.0.0.1:8787`).
4. Automatically updates Telegram Bot Webhook (`<tunnel>/webhook`) and Menu Button (`<tunnel>`).
"""

import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from dotenv import dotenv_values

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR / "frontend"
WORKER_DIR = ROOT_DIR / "worker"

DEV_VARS = WORKER_DIR / ".dev.vars"

TUNNEL_URL_RE = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")


def call_telegram_api(
    bot_token: str, method: str, payload: dict, quiet: bool = False
) -> dict | None:
    if not bot_token:
        return None
    api_url = f"https://api.telegram.org/bot{bot_token}/{method}"
    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        if not quiet:
            print(f"[ReChat] Warning: {method} HTTP {exc.code}: {body}", flush=True)
        try:
            return json.loads(body)
        except Exception:
            return None
    except Exception as exc:
        if not quiet:
            print(f"[ReChat] Warning: {method} failed: {exc}", flush=True)
        return None


def wait_for_tunnel_reachable(tunnel_url: str, timeout_sec: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_sec
    health_url = f"{tunnel_url}/api/health"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=4) as resp:
                if resp.status == 200:
                    return
        except Exception:
            pass
        time.sleep(1.5)


def configure_telegram_endpoints(bot_token: str, tunnel_url: str) -> None:
    if not bot_token:
        print("[ReChat] Warning: TELEGRAM_BOT_TOKEN not set; skipping webhook/menu setup.", flush=True)
        return

    print("[ReChat] Waiting for tunnel DNS & edge registration...", flush=True)
    wait_for_tunnel_reachable(tunnel_url, timeout_sec=18.0)

    webhook_payload = {
        "url": f"{tunnel_url}/webhook",
        "secret_token": hashlib.sha256(f"rechat-webhook:{bot_token}".encode("utf-8")).hexdigest()[:48],
        "allowed_updates": ["message", "my_chat_member"],
        "drop_pending_updates": False,
    }

    webhook_ok = False
    for attempt in range(1, 9):
        is_last = attempt == 8
        webhook_res = call_telegram_api(
            bot_token,
            "setWebhook",
            webhook_payload,
            quiet=not is_last,
        )
        if webhook_res and webhook_res.get("ok"):
            print(f"[ReChat] Telegram Webhook updated -> {tunnel_url}/webhook", flush=True)
            webhook_ok = True
            break
        desc = (webhook_res or {}).get("description", "")
        if not is_last:
            print(
                f"[ReChat] setWebhook waiting for DNS propagation (attempt {attempt}/8): {desc}",
                flush=True,
            )
            time.sleep(2.5)
        elif webhook_res:
            print(f"[ReChat] Warning: setWebhook returned {webhook_res}", flush=True)

    if not webhook_ok:
        print("[ReChat] Error: could not register Telegram Webhook.", flush=True)

    menu_res = call_telegram_api(
        bot_token,
        "setChatMenuButton",
        {
            "menu_button": {
                "type": "web_app",
                "text": "🎄 ReChat",
                "web_app": {"url": tunnel_url},
            }
        },
    )
    if menu_res and menu_res.get("ok"):
        print(f"[ReChat] Telegram Menu Button updated -> {tunnel_url}", flush=True)
    elif menu_res:
        print(f"[ReChat] Warning: setChatMenuButton returned {menu_res}", flush=True)


def main() -> None:
    config = dotenv_values(DEV_VARS)
    bot_token = (config.get("TELEGRAM_BOT_TOKEN") or "").strip()
    username = (config.get("BOT_USERNAME") or "").strip()
    if not bot_token or not re.fullmatch(r"[a-zA-Z0-9_]+", username):
        sys.exit("Set TELEGRAM_BOT_TOKEN and BOT_USERNAME (without @) in worker/.dev.vars")
    if username.lower() == "tg_rechat_bot":
        sys.exit("Refusing to redirect the production bot to a local tunnel.")
    info = call_telegram_api(bot_token, "getMe", {}, quiet=True) or {}
    if info.get("result", {}).get("username", "").lower() != username.lower():
        sys.exit("Cannot verify dev bot. Check network and worker/.dev.vars.")
    print(f"[ReChat] Local bot: @{username}", flush=True)
    port = os.getenv("WRANGLER_PORT", "8787").strip() or "8787"

    if not shutil.which("cloudflared"):
        print("[ReChat] Error: 'cloudflared' not found in PATH.", file=sys.stderr)
        sys.exit(1)

    npm_bin = "npm.cmd" if os.name == "nt" else "npm"
    npx_bin = "npx.cmd" if os.name == "nt" else "npx"

    print("[ReChat] Building frontend bundle...", flush=True)
    build_res = subprocess.run(
        [npm_bin, "run", "build"],
        cwd=str(FRONTEND_DIR),
        env={**os.environ, "VITE_BOT_USERNAME": username},
    )
    if build_res.returncode != 0:
        print("[ReChat] Error: frontend build failed.", file=sys.stderr)
        sys.exit(build_res.returncode)

    processes: list[subprocess.Popen] = []
    stop_event = threading.Event()
    tunnel_url_holder: dict[str, str] = {}
    url_ready = threading.Event()

    def shutdown(*_args) -> None:
        if stop_event.is_set():
            return
        stop_event.set()
        print("\n[ReChat] Shutting down processes...", flush=True)
        for proc in reversed(processes):
            if proc.poll() is None:
                if os.name == "nt":
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                else:
                    proc.terminate()
        time.sleep(0.3)
        for proc in reversed(processes):
            if proc.poll() is None:
                proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    print("[ReChat] Starting Cloudflare Tunnel...", flush=True)
    cf_proc = subprocess.Popen(
        f"cloudflared tunnel --url http://127.0.0.1:{port}",
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    processes.append(cf_proc)

    def read_cf_output() -> None:
        assert cf_proc.stdout is not None
        for line in cf_proc.stdout:
            if stop_event.is_set():
                break
            sys.stdout.write(line)
            sys.stdout.flush()
            if not url_ready.is_set():
                match = TUNNEL_URL_RE.search(line)
                if match:
                    tunnel_url_holder["url"] = match.group(0)
                    url_ready.set()

    cf_thread = threading.Thread(target=read_cf_output, daemon=True)
    cf_thread.start()

    if not url_ready.wait(timeout=35):
        print("[ReChat] Error: Timed out waiting for Cloudflare Tunnel URL.", file=sys.stderr)
        shutdown()

    tunnel_url = tunnel_url_holder["url"]
    print(f"\n[ReChat] Tunnel active: {tunnel_url}", flush=True)

    print(f"[ReChat] Starting Wrangler Worker on http://127.0.0.1:{port} ...", flush=True)
    wrangler_proc = subprocess.Popen(
        [
            npx_bin,
            "wrangler",
            "dev",
            "--local",
            "--var",
            f"BOT_USERNAME:{username}",
            "--port",
            port,
            "--ip",
            "127.0.0.1",
            "--var",
            f"WEBAPP_URL:{tunnel_url}",
        ],
        cwd=str(WORKER_DIR),
    )
    processes.append(wrangler_proc)

    wait_for_tunnel_reachable(f"http://127.0.0.1:{port}", timeout_sec=15.0)
    configure_telegram_endpoints(bot_token, tunnel_url)
    print("[ReChat] Ready. Press Ctrl+C to stop.\n", flush=True)

    try:
        while not stop_event.is_set():
            if wrangler_proc.poll() is not None:
                print(f"[ReChat] Wrangler exited with code {wrangler_proc.returncode}", flush=True)
                shutdown()
            if cf_proc.poll() is not None:
                print(f"[ReChat] cloudflared exited with code {cf_proc.returncode}", flush=True)
                shutdown()
            time.sleep(0.5)
    except KeyboardInterrupt:
        shutdown()


if __name__ == "__main__":
    main()
