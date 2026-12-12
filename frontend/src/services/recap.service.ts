import WebApp from "@twa-dev/sdk"
import type {
  ChatMeta,
  EncryptedSnapshotPayload,
  FetchedDmSnapshotResponse,
  FetchedEncryptedSnapshotResponse,
  HealthResponse,
  ParsedStartParam,
  UploadedSnapshotMetaResponse
} from "@/types"

const getInitData = (): string => WebApp.initData || ""

const fetchJson = async <T>(
  path: string,
  options: { method?: string; body?: unknown; withAuth?: boolean } = {}
): Promise<T> => {
  const { method = "GET", body, withAuth = true } = options
  const headers: Record<string, string> = {}
  if (withAuth) {
    headers["X-Telegram-Init-Data"] = getInitData()
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json"
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })

  const payload: unknown = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 413) {
      throw new Error("errors.snapshotTooLarge")
    }
    const detail =
      typeof payload === "object" &&
      payload !== null &&
      "detail" in payload &&
      typeof payload.detail === "string"
        ? payload.detail
        : `HTTP ${response.status}`
    throw new Error(detail)
  }

  return payload as T
}

const avatarCache = new Map<string, Promise<string | null>>()

export const recapService = {
  getHealth: (): Promise<HealthResponse> =>
    fetchJson<HealthResponse>("/api/health", { withAuth: false }),

  getAdminChats: (checkChatId?: string): Promise<{ chats: ChatMeta[] }> => {
    const q = checkChatId ? `?check_chat_id=${encodeURIComponent(checkChatId)}` : ""
    return fetchJson<{ chats: ChatMeta[] }>(`/api/chats/admin${q}`)
  },

  getChatMeta: (chatId: string): Promise<ChatMeta & { is_admin: boolean }> =>
    fetchJson<ChatMeta & { is_admin: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/meta`),

  uploadEncryptedSnapshot: (
    chatId: string,
    payload: EncryptedSnapshotPayload & { chat_title?: string }
  ): Promise<UploadedSnapshotMetaResponse> =>
    fetchJson<UploadedSnapshotMetaResponse>(`/api/chats/${encodeURIComponent(chatId)}/snapshot`, {
      method: "POST",
      body: payload
    }),

  fetchEncryptedSnapshot: (chatId: string): Promise<FetchedEncryptedSnapshotResponse> =>
    fetchJson<FetchedEncryptedSnapshotResponse>(
      `/api/chats/${encodeURIComponent(chatId)}/snapshot`
    ),

  deleteSnapshot: (chatId: string): Promise<{ ok: boolean }> =>
    fetchJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/snapshot`, {
      method: "DELETE"
    }),

  getDmMeta: (dmId: string): Promise<{ exists: boolean; updated_at?: string }> =>
    fetchJson<{ exists: boolean; updated_at?: string }>(`/api/dm/${encodeURIComponent(dmId)}/meta`),

  uploadDmSnapshot: (
    dmId: string,
    payload: EncryptedSnapshotPayload & { participant_hashes: string[] }
  ): Promise<UploadedSnapshotMetaResponse> =>
    fetchJson<UploadedSnapshotMetaResponse>(`/api/dm/${encodeURIComponent(dmId)}/snapshot`, {
      method: "POST",
      body: payload
    }),

  fetchDmSnapshot: (dmId: string): Promise<FetchedDmSnapshotResponse> =>
    fetchJson<FetchedDmSnapshotResponse>(`/api/dm/${encodeURIComponent(dmId)}/snapshot`),

  deleteDmSnapshot: (dmId: string): Promise<{ ok: boolean }> =>
    fetchJson<{ ok: boolean }>(`/api/dm/${encodeURIComponent(dmId)}/snapshot`, {
      method: "DELETE"
    }),

  prepareShareCard: (
    imageBase64: string,
    caption?: string,
    dimensions?: { width: number; height: number }
  ): Promise<{ ok: boolean; prepared_message_id: string }> =>
    fetchJson<{ ok: boolean; prepared_message_id: string }>("/api/share-card/prepare", {
      method: "POST",
      body: {
        image_base64: imageBase64,
        caption,
        width: dimensions?.width,
        height: dimensions?.height
      }
    }),

  sendShareCardToDm: (imageBase64: string, caption?: string): Promise<{ ok: boolean }> =>
    fetchJson<{ ok: boolean }>("/api/share-card/send-dm", {
      method: "POST",
      body: { image_base64: imageBase64, caption }
    }),

  createStarDonateInvoice: (amount: number): Promise<{ ok: boolean; invoice_url: string }> =>
    fetchJson<{ ok: boolean; invoice_url: string }>("/api/donate/invoice", {
      method: "POST",
      body: { amount }
    }),

  syncSelfAvatar: async (photoUrl: string): Promise<void> => {
    if (!photoUrl || !getInitData()) return
    try {
      await fetchJson<{ ok: boolean }>("/api/avatars/sync", {
        method: "POST",
        body: { photo_url: photoUrl }
      })
    } catch {
      // Non-fatal
    }
  },

  fetchAvatarObjectUrl: (
    kind: "chat" | "member",
    chatId: string,
    userId?: string | number
  ): Promise<string | null> => {
    if (!chatId) return Promise.resolve(null)
    const cacheKey = kind === "chat" ? `chat:${chatId}` : `member:${chatId}:${userId ?? ""}`
    const cached = avatarCache.get(cacheKey)
    if (cached) return cached

    const url =
      kind === "chat"
        ? `/api/chats/${encodeURIComponent(chatId)}/avatar`
        : chatId.startsWith("dm_")
          ? `/api/dm/${encodeURIComponent(chatId)}/members/${encodeURIComponent(String(userId ?? ""))}/avatar`
          : `/api/chats/${encodeURIComponent(chatId)}/members/${encodeURIComponent(String(userId ?? ""))}/avatar`

    const promise = (async (): Promise<string | null> => {
      try {
        const res = await fetch(url, {
          headers: { "X-Telegram-Init-Data": getInitData() }
        })
        if (!res.ok) {
          avatarCache.delete(cacheKey)
          return null
        }
        const blob = await res.blob()
        if (blob.size === 0) {
          avatarCache.delete(cacheKey)
          return null
        }
        return URL.createObjectURL(blob)
      } catch {
        avatarCache.delete(cacheKey)
        return null
      }
    })()

    avatarCache.set(cacheKey, promise)
    return promise
  },

  buildShareLink: (chatId: string, key: string, kind: "group" | "dm" = "group"): string => {
    const prefix = kind === "dm" ? "d" : "c"
    return `https://t.me/tg_rechat_bot/rechat?startapp=${prefix}_${chatId}_${key}`
  },

  parseStartParam: (rawParam?: string): ParsedStartParam => {
    const clean = (rawParam || "").trim()
    if (!clean) return null

    const dmWithKey = clean.match(/^d_(dm_[A-Za-z0-9_-]+)_([A-Za-z0-9_-]+)$/)
    if (dmWithKey) {
      return { action: "open_with_key", chatId: dmWithKey[1], key: dmWithKey[2], kind: "dm" }
    }
    const withKey = clean.match(/^c_(-?\d+)_([A-Za-z0-9_-]+)$/)
    if (withKey) {
      return { action: "open_with_key", chatId: withKey[1], key: withKey[2], kind: "group" }
    }
    const uploadMatch = clean.match(/^u_(-?\d+)$/)
    if (uploadMatch) {
      return { action: "upload", chatId: uploadMatch[1] }
    }
    const openMatch = clean.match(/^o_(-?\d+)$/)
    if (openMatch) {
      return { action: "open_saved", chatId: openMatch[1] }
    }
    return null
  }
}
