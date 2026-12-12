import WebApp from "@twa-dev/sdk";
import type { ChatMeta, HealthResponse } from "@/types";
import type { EncryptedSnapshotPayload } from "@/utils/crypto";

export interface UploadedSnapshotMetaResponse {
  ok: boolean;
  updated_at: string;
  expires_in_seconds: number;
}

export interface FetchedEncryptedSnapshotResponse {
  chat: ChatMeta | null;
  is_admin: boolean;
  snapshot: EncryptedSnapshotPayload & { updated_at: string };
}

export type ParsedStartParam =
  | { action: "open_with_key"; chatId: string; key: string }
  | { action: "open_saved"; chatId: string }
  | { action: "upload"; chatId: string }
  | null;

const getInitData = (): string => WebApp.initData || "";

const fetchJson = async <T>(
  path: string,
  options: { method?: string; body?: unknown; withAuth?: boolean } = {},
): Promise<T> => {
  const { method = "GET", body, withAuth = true } = options;
  const headers: Record<string, string> = {};
  if (withAuth) {
    headers["X-Telegram-Init-Data"] = getInitData();
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail =
      typeof payload === "object" &&
      payload !== null &&
      "detail" in payload &&
      typeof payload.detail === "string"
        ? payload.detail
        : `HTTP ${response.status}`;
    throw new Error(detail);
  }

  return payload as T;
};

const avatarCache = new Map<string, Promise<string | null>>();

export const recapService = {
  getHealth: (): Promise<HealthResponse> =>
    fetchJson<HealthResponse>("/api/health", { withAuth: false }),

  getAdminChats: (checkChatId?: string): Promise<{ chats: ChatMeta[] }> => {
    const q = checkChatId ? `?check_chat_id=${encodeURIComponent(checkChatId)}` : "";
    return fetchJson<{ chats: ChatMeta[] }>(`/api/chats/admin${q}`);
  },

  getChatMeta: (chatId: string): Promise<ChatMeta & { is_admin: boolean }> =>
    fetchJson<ChatMeta & { is_admin: boolean }>(
      `/api/chats/${encodeURIComponent(chatId)}/meta`,
    ),

  uploadEncryptedSnapshot: (
    chatId: string,
    payload: EncryptedSnapshotPayload & { chat_title?: string },
  ): Promise<UploadedSnapshotMetaResponse> =>
    fetchJson<UploadedSnapshotMetaResponse>(
      `/api/chats/${encodeURIComponent(chatId)}/snapshot`,
      {
        method: "POST",
        body: payload,
      },
    ),

  fetchEncryptedSnapshot: (chatId: string): Promise<FetchedEncryptedSnapshotResponse> =>
    fetchJson<FetchedEncryptedSnapshotResponse>(
      `/api/chats/${encodeURIComponent(chatId)}/snapshot`,
    ),

  deleteSnapshot: (chatId: string): Promise<{ ok: boolean }> =>
    fetchJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/snapshot`, {
      method: "DELETE",
    }),

  fetchAvatarObjectUrl: (
    kind: "chat" | "member",
    chatId: string,
    userId?: string | number,
  ): Promise<string | null> => {
    if (!chatId) return Promise.resolve(null);
    const cacheKey = kind === "chat" ? `chat:${chatId}` : `member:${chatId}:${userId ?? ""}`;
    const cached = avatarCache.get(cacheKey);
    if (cached) return cached;

    const url =
      kind === "chat"
        ? `/api/chats/${encodeURIComponent(chatId)}/avatar`
        : `/api/chats/${encodeURIComponent(chatId)}/members/${encodeURIComponent(String(userId ?? ""))}/avatar`;

    const promise = (async (): Promise<string | null> => {
      try {
        const res = await fetch(url, {
          headers: { "X-Telegram-Init-Data": getInitData() },
        });
        if (!res.ok) return null;
        const blob = await res.blob();
        if (blob.size === 0) return null;
        return URL.createObjectURL(blob);
      } catch {
        return null;
      }
    })();

    avatarCache.set(cacheKey, promise);
    return promise;
  },

  buildShareLink: (chatId: string, key: string): string =>
    `https://t.me/tg_rechat_bot/rechat?startapp=c_${chatId}_${key}`,

  parseStartParam: (rawParam?: string): ParsedStartParam => {
    const clean = (rawParam || "").trim();
    if (!clean) return null;

    const withKey = clean.match(/^c_(-?\d+)_([A-Za-z0-9_-]+)$/);
    if (withKey) {
      return { action: "open_with_key", chatId: withKey[1], key: withKey[2] };
    }
    const uploadMatch = clean.match(/^u_(-?\d+)$/);
    if (uploadMatch) {
      return { action: "upload", chatId: uploadMatch[1] };
    }
    const openMatch = clean.match(/^o_(-?\d+)$/);
    if (openMatch) {
      return { action: "open_saved", chatId: openMatch[1] };
    }
    return null;
  },
};
