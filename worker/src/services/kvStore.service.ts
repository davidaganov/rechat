import type { ChatMeta, EncryptedDmRecord, EncryptedSnapshotRecord } from "../types"

const META_PREFIX = "chat_meta:"
const ADMIN_CHATS_PREFIX = "admin_chats:"
const SNAPSHOT_PREFIX = "snapshot:"
const DM_SNAPSHOT_PREFIX = "dm_snapshot:"
const SHARE_IMG_PREFIX = "share_img:"
const SHARE_IMG_TTL_SECONDS = 600
const USER_AVATAR_PREFIX = "avatar_user:"
const USER_AVATAR_TTL_SECONDS = 604800

const isSameChatMeta = (a: ChatMeta, b: ChatMeta): boolean =>
  a.id === b.id &&
  a.title === b.title &&
  a.type === b.type &&
  a.has_photo === b.has_photo &&
  a.has_snapshot === b.has_snapshot &&
  a.updated_at === b.updated_at &&
  a.member_count === b.member_count

export const getChatMeta = async (kv: KVNamespace, chatId: string): Promise<ChatMeta | null> => {
  return await kv.get<ChatMeta>(`${META_PREFIX}${chatId}`, "json")
}

export const putChatMeta = async (kv: KVNamespace, meta: ChatMeta): Promise<void> => {
  await kv.put(`${META_PREFIX}${meta.id}`, JSON.stringify(meta))
}

export const putChatMetaIfChanged = async (
  kv: KVNamespace,
  next: ChatMeta,
  existing?: ChatMeta | null
): Promise<boolean> => {
  if (existing && isSameChatMeta(existing, next)) {
    return false
  }
  await putChatMeta(kv, next)
  return true
}

export const deleteChatMeta = async (kv: KVNamespace, chatId: string): Promise<void> => {
  await kv.delete(`${META_PREFIX}${chatId}`)
}

export const getAdminChatIds = async (kv: KVNamespace, userId: number): Promise<string[]> => {
  const list = await kv.get<string[]>(`${ADMIN_CHATS_PREFIX}${userId}`, "json")
  return Array.isArray(list) ? list : []
}

export const addAdminChatId = async (
  kv: KVNamespace,
  userId: number,
  chatId: string
): Promise<void> => {
  const existing = await getAdminChatIds(kv, userId)
  if (existing.includes(chatId)) return
  const next = [chatId, ...existing].slice(0, 50)
  await kv.put(`${ADMIN_CHATS_PREFIX}${userId}`, JSON.stringify(next))
}

export const removeAdminChatId = async (
  kv: KVNamespace,
  userId: number,
  chatId: string
): Promise<void> => {
  const existing = await getAdminChatIds(kv, userId)
  const next = existing.filter((id) => id !== chatId)
  await kv.put(`${ADMIN_CHATS_PREFIX}${userId}`, JSON.stringify(next))
}

export const getEncryptedSnapshot = async (
  kv: KVNamespace,
  chatId: string
): Promise<EncryptedSnapshotRecord | null> => {
  return await kv.get<EncryptedSnapshotRecord>(`${SNAPSHOT_PREFIX}${chatId}`, "json")
}

export const putEncryptedSnapshot = async (
  kv: KVNamespace,
  chatId: string,
  record: EncryptedSnapshotRecord,
  ttlSeconds: number
): Promise<void> => {
  await kv.put(`${SNAPSHOT_PREFIX}${chatId}`, JSON.stringify(record), {
    expirationTtl: Math.max(60, ttlSeconds)
  })
}

export const deleteEncryptedSnapshot = async (kv: KVNamespace, chatId: string): Promise<void> => {
  await kv.delete(`${SNAPSHOT_PREFIX}${chatId}`)
}

export const getDmSnapshot = async (
  kv: KVNamespace,
  dmId: string
): Promise<EncryptedDmRecord | null> => {
  return await kv.get<EncryptedDmRecord>(`${DM_SNAPSHOT_PREFIX}${dmId}`, "json")
}

export const putDmSnapshot = async (
  kv: KVNamespace,
  dmId: string,
  record: EncryptedDmRecord,
  ttlSeconds: number
): Promise<void> => {
  await kv.put(`${DM_SNAPSHOT_PREFIX}${dmId}`, JSON.stringify(record), {
    expirationTtl: Math.max(60, ttlSeconds)
  })
}

export const deleteDmSnapshot = async (kv: KVNamespace, dmId: string): Promise<void> => {
  await kv.delete(`${DM_SNAPSHOT_PREFIX}${dmId}`)
}

export const putTempShareImage = async (
  kv: KVNamespace,
  shareId: string,
  bytes: ArrayBuffer
): Promise<void> => {
  await kv.put(`${SHARE_IMG_PREFIX}${shareId}`, bytes, {
    expirationTtl: SHARE_IMG_TTL_SECONDS
  })
}

export const getTempShareImage = async (
  kv: KVNamespace,
  shareId: string
): Promise<ArrayBuffer | null> => {
  return await kv.get(`${SHARE_IMG_PREFIX}${shareId}`, "arrayBuffer")
}

export const putUserSyncedAvatar = async (
  kv: KVNamespace,
  userId: number | string,
  bytes: ArrayBuffer,
  contentType: string
): Promise<void> => {
  await kv.put(`${USER_AVATAR_PREFIX}${userId}`, bytes, {
    expirationTtl: USER_AVATAR_TTL_SECONDS,
    metadata: { contentType }
  })
}

export const getUserSyncedAvatar = async (
  kv: KVNamespace,
  userId: number | string
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> => {
  const { value, metadata } = await kv.getWithMetadata<{ contentType?: string }>(
    `${USER_AVATAR_PREFIX}${userId}`,
    "arrayBuffer"
  )
  if (!value || value.byteLength === 0) return null
  return {
    bytes: value,
    contentType: metadata?.contentType || "image/jpeg"
  }
}
