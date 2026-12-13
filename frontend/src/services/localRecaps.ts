import type { ChatRecapSnapshot, SavedChatVaultItem } from "@/types"

export const isLocalChat = (id: string) => id.startsWith("local_")

// Keep local groups out of the synced vault. Update metadata and recap atomically.
function transaction<T>(
  userId: number,
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("rechat_groups_" + userId, 1)
    open.onupgradeneeded = () => {
      open.result.createObjectStore("items", { keyPath: "chatId" })
      open.result.createObjectStore("snapshots")
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction(["items", "snapshots"], mode)
        tx.onabort = () => reject(tx.error)
        try {
          const request = run(tx)
          tx.oncomplete = () => resolve(request.result)
        } catch (error) {
          tx.abort()
          reject(error)
        }
      } finally {
        db.close()
      }
    }
  })
}
export const listLocalGroups = (userId: number): Promise<SavedChatVaultItem[]> =>
  transaction(userId, "readonly", (tx) => tx.objectStore("items").getAll())
export const readLocalGroup = async (userId: number, id: string): Promise<ChatRecapSnapshot> => {
  const snapshot = await transaction(userId, "readonly", (tx) =>
    tx.objectStore("snapshots").get(id)
  )
  if (!snapshot) throw new Error("errors.openDecryptFailed")
  return snapshot
}
export const saveLocalGroup = async (
  userId: number,
  snapshot: ChatRecapSnapshot,
  title: string
) => {
  const chatId = "local_" + (snapshot.exportChatId || crypto.randomUUID())
  const item: SavedChatVaultItem = {
    chatId,
    title,
    key: "",
    kind: "group",
    updatedAt: new Date().toISOString()
  }
  await transaction(userId, "readwrite", (tx) => {
    tx.objectStore("snapshots").put(snapshot, chatId)
    return tx.objectStore("items").put(item)
  })
  return item
}
export const deleteLocalGroup = (userId: number, id: string) =>
  transaction(userId, "readwrite", (tx) => {
    tx.objectStore("snapshots").delete(id)
    return tx.objectStore("items").delete(id)
  })
