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
export type Publication = { id: string; key: string; expires: number }
type LocalItem = SavedChatVaultItem & { publication?: Publication }
export const getPublication = async (userId: number, id: string) => {
  const item = await transaction<LocalItem | undefined>(userId, "readonly", (tx) =>
    tx.objectStore("items").get(id)
  )
  return item?.publication && item.publication.expires > Date.now() ? item.publication : null
}
export const updatePublication = async (
  userId: number,
  id: string,
  publication: Publication | null
) => {
  await transaction(userId, "readwrite", (tx) => {
    const items = tx.objectStore("items")
    const read = items.get(id)
    read.onsuccess = () => {
      const item: LocalItem | undefined = read.result
      if (!item || (publication && item.publication && item.publication.expires > Date.now())) {
        tx.abort()
        return
      }
      if (publication) item.publication = publication
      else delete item.publication
      items.put(item)
    }
    return read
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
    const items = tx.objectStore("items")
    const read = items.get(chatId)
    read.onsuccess = () => {
      if (read.result?.publication?.expires > Date.now()) {
        tx.abort()
        return
      }
      tx.objectStore("snapshots").put(snapshot, chatId)
      items.put(item)
    }
    return read
  })
  return item
}
export const deleteLocalGroup = (userId: number, id: string) =>
  transaction(userId, "readwrite", (tx) => {
    const items = tx.objectStore("items")
    const read = items.get(id)
    read.onsuccess = () => {
      if (read.result?.publication?.expires > Date.now()) {
        tx.abort()
        return
      }
      tx.objectStore("snapshots").delete(id)
      items.delete(id)
    }
    return read
  })
