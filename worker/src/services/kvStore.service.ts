import type { ChatMeta, EncryptedSnapshotRecord } from "../types";

const META_PREFIX = "chat_meta:";
const ADMIN_CHATS_PREFIX = "admin_chats:";
const SNAPSHOT_PREFIX = "snapshot:";
const AVATAR_USER_PREFIX = "avatar_user:";
const AVATAR_CHAT_PREFIX = "avatar_chat:";
const AVATAR_TTL_SECONDS = 86400;

export const getChatMeta = async (
  kv: KVNamespace,
  chatId: string,
): Promise<ChatMeta | null> => {
  return await kv.get<ChatMeta>(`${META_PREFIX}${chatId}`, "json");
};

export const putChatMeta = async (kv: KVNamespace, meta: ChatMeta): Promise<void> => {
  await kv.put(`${META_PREFIX}${meta.id}`, JSON.stringify(meta));
};

export const deleteChatMeta = async (kv: KVNamespace, chatId: string): Promise<void> => {
  await kv.delete(`${META_PREFIX}${chatId}`);
};

export const getAdminChatIds = async (kv: KVNamespace, userId: number): Promise<string[]> => {
  const list = await kv.get<string[]>(`${ADMIN_CHATS_PREFIX}${userId}`, "json");
  return Array.isArray(list) ? list : [];
};

export const addAdminChatId = async (
  kv: KVNamespace,
  userId: number,
  chatId: string,
): Promise<void> => {
  const existing = await getAdminChatIds(kv, userId);
  if (existing.includes(chatId)) return;
  const next = [chatId, ...existing].slice(0, 50);
  await kv.put(`${ADMIN_CHATS_PREFIX}${userId}`, JSON.stringify(next));
};

export const removeAdminChatId = async (
  kv: KVNamespace,
  userId: number,
  chatId: string,
): Promise<void> => {
  const existing = await getAdminChatIds(kv, userId);
  const next = existing.filter((id) => id !== chatId);
  await kv.put(`${ADMIN_CHATS_PREFIX}${userId}`, JSON.stringify(next));
};

export const getEncryptedSnapshot = async (
  kv: KVNamespace,
  chatId: string,
): Promise<EncryptedSnapshotRecord | null> => {
  return await kv.get<EncryptedSnapshotRecord>(`${SNAPSHOT_PREFIX}${chatId}`, "json");
};

export const putEncryptedSnapshot = async (
  kv: KVNamespace,
  chatId: string,
  record: EncryptedSnapshotRecord,
  ttlSeconds: number,
): Promise<void> => {
  await kv.put(`${SNAPSHOT_PREFIX}${chatId}`, JSON.stringify(record), {
    expirationTtl: Math.max(60, ttlSeconds),
  });
};

export const deleteEncryptedSnapshot = async (
  kv: KVNamespace,
  chatId: string,
): Promise<void> => {
  await kv.delete(`${SNAPSHOT_PREFIX}${chatId}`);
};

export const getCachedAvatar = async (
  kv: KVNamespace,
  kind: "user" | "chat",
  id: string,
): Promise<ArrayBuffer | null> => {
  const prefix = kind === "user" ? AVATAR_USER_PREFIX : AVATAR_CHAT_PREFIX;
  return await kv.get(`${prefix}${id}`, "arrayBuffer");
};

export const putCachedAvatar = async (
  kv: KVNamespace,
  kind: "user" | "chat",
  id: string,
  bytes: ArrayBuffer,
): Promise<void> => {
  const prefix = kind === "user" ? AVATAR_USER_PREFIX : AVATAR_CHAT_PREFIX;
  await kv.put(`${prefix}${id}`, bytes, { expirationTtl: AVATAR_TTL_SECONDS });
};
