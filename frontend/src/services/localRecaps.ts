import WebApp from "@twa-dev/sdk"
import {
  decryptSnapshot,
  encryptSnapshot,
  generateChatKey,
  hashDmParticipant
} from "@/utils/crypto"
import type { ChatRecapSnapshot, SavedChatVaultItem } from "@/types"
import { recapService } from "./recap.service"

export const isLocalChat = (id: string) => id.startsWith("local_")

// Device-only groups created before account sync.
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
const devicePublication = async (userId: number, id: string) => {
  const item = await transaction<LocalItem | undefined>(userId, "readonly", (tx) =>
    tx.objectStore("items").get(id)
  )
  return item?.publication && item.publication.expires > Date.now() ? item.publication : null
}
const deviceUpdate = async (userId: number, id: string, publication: Publication | null) => {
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
export const deviceList = (userId: number): Promise<SavedChatVaultItem[]> =>
  transaction(userId, "readonly", (tx) => tx.objectStore("items").getAll())
const deviceRead = async (userId: number, id: string): Promise<ChatRecapSnapshot> => {
  const snapshot = await transaction(userId, "readonly", (tx) =>
    tx.objectStore("snapshots").get(id)
  )
  if (!snapshot) throw new Error("errors.openDecryptFailed")
  return snapshot
}
const deviceSave = async (userId: number, snapshot: ChatRecapSnapshot, title: string) => {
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
const deviceDelete = (userId: number, id: string, migrated = false) =>
  transaction(userId, "readwrite", (tx) => {
    const items = tx.objectStore("items")
    const read = items.get(id)
    read.onsuccess = () => {
      if (!migrated && read.result?.publication?.expires > Date.now()) {
        tx.abort()
        return
      }
      tx.objectStore("snapshots").delete(id)
      items.delete(id)
    }
    return read
  })

type Synced = LocalItem & { remote: string; expires: number }
const prefix = (uid: number) => "private_" + uid + "_"
const slot = (uid: number, id: string) => prefix(uid) + id.slice(6)
const cloud = WebApp.CloudStorage
function request<T>(run: (callback: (err: string | null, value?: T) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("upload.localError")), 10000)
    run((err, v) => {
      clearTimeout(timer)
      if (err || v === undefined || v === false) reject(Error("upload.localError"))
      else resolve(v)
    })
  })
}
const parse = (raw?: string): Synced | null => (raw ? JSON.parse(raw) : null)
export async function lookup(uid: number, id: string) {
  if (!uid) return null
  const item = parse(
    await request<string>((cb) => cloud.getItem(slot(uid, id), (err, v) => cb(err, v ?? "")))
  )
  return item && item.expires > Date.now() ? item : null
}
async function store(uid: number, item: Synced) {
  const name = slot(uid, item.chatId)
  await request<boolean>((cb) => cloud.setItem(name, JSON.stringify(item), cb))
  const saved = await lookup(uid, item.chatId)
  if (
    saved?.remote !== item.remote ||
    saved.key !== item.key ||
    saved.publication?.id !== item.publication?.id
  )
    throw Error("upload.localError")
}
export async function listLocalGroups(uid: number): Promise<LocalItem[]> {
  const local = await deviceList(uid).catch(() => [])
  if (!uid) return local
  const keys = (await request<string[]>((cb) => cloud.getKeys(cb))).filter((k) =>
    k.startsWith(prefix(uid))
  )
  if (!keys.length) return local
  const records = await request<Record<string, string>>((cb) => cloud.getItems(keys, cb))
  const items = new Map(local.map((i) => [i.chatId, i]))
  for (const k of keys) {
    const item = parse(records[k])
    if (item && item.expires > Date.now()) items.set(item.chatId, item)
    else if (item) cloud.removeItem(k)
  }
  return [...items.values()]
}
export async function readLocalGroup(uid: number, id: string) {
  const item = await lookup(uid, id).catch(() => null)
  if (!item) return deviceRead(uid, id)
  return decryptSnapshot<ChatRecapSnapshot>(await recapService.readPrivate(item.remote), item.key)
}
export async function getPublication(uid: number, id: string) {
  const item = await lookup(uid, id)
  if (!item) return devicePublication(uid, id)
  return item.publication && item.publication.expires > Date.now() ? item.publication : null
}
export async function accessList(snapshot: ChatRecapSnapshot, uid: number) {
  const ids = Object.entries(snapshot.lifetime.users)
    .filter(([id, s]) => /^user[0-9]+$/.test(id) && s.total_messages > 0)
    .map(([id]) => id.slice(4))
  if (!ids.includes(String(uid))) throw Error("errors.shareDenied")
  const salt = generateChatKey(),
    authors: string[] = []
  for (let i = 0; i < ids.length; i += 256)
    authors.push(
      ...(await Promise.all(ids.slice(i, i + 256).map((n) => hashDmParticipant(salt, n))))
    )
  return { salt, authors }
}
async function upload(uid: number, item: LocalItem, snapshot: ChatRecapSnapshot) {
  const key = generateChatKey()
  const result = await recapService.savePrivate(await encryptSnapshot(snapshot, key))
  const next = { ...item, key, remote: result.id, expires: result.expires }
  await store(uid, next)
  return next
}
export async function updatePublication(uid: number, id: string, publication: Publication | null) {
  const item = await lookup(uid, id)
  if (!item) return deviceUpdate(uid, id, publication)
  if (publication && item.publication && item.publication.expires > Date.now())
    throw Error("upload.localError")
  await store(uid, { ...item, publication: publication ?? undefined })
}
export async function syncDeviceGroup(uid: number, item: LocalItem) {
  if (!uid || (await lookup(uid, item.chatId))) throw Error("upload.localError")
  const publication = await devicePublication(uid, item.chatId)
  const next = await upload(
    uid,
    { ...item, publication: publication ?? undefined },
    await deviceRead(uid, item.chatId)
  )
  await deviceDelete(uid, item.chatId, true)
  return next
}
export async function saveLocalGroup(
  uid: number,
  snapshot: ChatRecapSnapshot,
  title: string
): Promise<LocalItem> {
  if (!uid) return deviceSave(uid, snapshot, title)
  const chatId = "local_" + (snapshot.exportChatId || crypto.randomUUID())
  const old = await lookup(uid, chatId)
  if (old?.publication && old.publication.expires > Date.now()) {
    const { key, id } = old.publication
    const access = await accessList(snapshot, uid)
    const result = await recapService.savePrivate(await encryptSnapshot(snapshot, key))
    const next = {
      ...old,
      key,
      title,
      updatedAt: new Date().toISOString(),
      remote: result.id,
      expires: result.expires,
      publication: { id, key, expires: result.expires }
    }
    await store(uid, next)
    try {
      await recapService.publishGroup({
        ...access,
        remote: result.id,
        expires: result.expires,
        replace: id
      })
    } catch (err) {
      await store(uid, old)
      throw err
    }
    await recapService.deletePrivate(old.remote).catch(() => {})
    return next
  }
  const next = await upload(
    uid,
    { chatId, title, key: "", kind: "group", updatedAt: new Date().toISOString() },
    snapshot
  )
  if (old) await recapService.deletePrivate(old.remote).catch(() => {})
  else await deviceDelete(uid, chatId).catch(() => {})
  return next
}
export async function deleteLocalGroup(uid: number, id: string) {
  const item = await lookup(uid, id)
  if (!item) return deviceDelete(uid, id)
  if (item.publication && item.publication.expires > Date.now()) throw Error("upload.revokeFirst")
  await recapService.deletePrivate(item.remote)
  await request<boolean>((cb) => cloud.removeItem(slot(uid, id), cb))
}
