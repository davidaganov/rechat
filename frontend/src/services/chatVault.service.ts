import { ref } from "vue"
import WebApp from "@twa-dev/sdk"
import type { EmbeddedStickerAsset, SavedChatVaultItem } from "@/types"

const VAULT_KEY = "rechat_vault_v1"
const MAX_VAULT_ITEMS = 30

export const activeChatId = ref<string>("")
export const activeSnapshotAssets = ref<Record<string, EmbeddedStickerAsset>>({})

export const setActiveChatContext = (
  chatId: string,
  assets: Record<string, EmbeddedStickerAsset>
): void => {
  activeChatId.value = chatId
  activeSnapshotAssets.value = assets
}

const isSavedChatVaultItem = (val: unknown): val is SavedChatVaultItem => {
  if (typeof val !== "object" || val === null) return false
  const rec = val as Record<string, unknown>
  return (
    typeof rec.chatId === "string" &&
    typeof rec.key === "string" &&
    typeof rec.title === "string" &&
    (rec.updatedAt === undefined || typeof rec.updatedAt === "string") &&
    (rec.kind === undefined || rec.kind === "group" || rec.kind === "dm") &&
    (rec.origin === undefined || rec.origin === "uploaded" || rec.origin === "invited") &&
    (rec.peerUserId === undefined || typeof rec.peerUserId === "string") &&
    (rec.peerName === undefined || typeof rec.peerName === "string")
  )
}

const parseVaultArray = (raw: string): SavedChatVaultItem[] => {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isSavedChatVaultItem)
  } catch {
    return []
  }
}

const readLocalVault = (): SavedChatVaultItem[] => {
  try {
    const raw = localStorage.getItem(VAULT_KEY)
    return raw ? parseVaultArray(raw) : []
  } catch {
    return []
  }
}

const writeLocalVault = (items: SavedChatVaultItem[]): void => {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota errors
  }
}

const readCloudVault = (): Promise<SavedChatVaultItem[]> => {
  return new Promise((resolve) => {
    try {
      if (!WebApp.CloudStorage || typeof WebApp.CloudStorage.getItem !== "function") {
        resolve([])
        return
      }
      WebApp.CloudStorage.getItem(VAULT_KEY, (err, value) => {
        if (err || !value) {
          resolve([])
          return
        }
        resolve(parseVaultArray(value))
      })
    } catch {
      resolve([])
    }
  })
}

const writeCloudVault = (items: SavedChatVaultItem[]): Promise<void> => {
  return new Promise((resolve) => {
    try {
      if (!WebApp.CloudStorage || typeof WebApp.CloudStorage.setItem !== "function") {
        resolve()
        return
      }
      WebApp.CloudStorage.setItem(VAULT_KEY, JSON.stringify(items), () => resolve())
    } catch {
      resolve()
    }
  })
}

const mergeVaultLists = (
  primary: SavedChatVaultItem[],
  secondary: SavedChatVaultItem[]
): SavedChatVaultItem[] => {
  const map = new Map<string, SavedChatVaultItem>()
  for (const item of [...secondary, ...primary]) {
    if (!item?.chatId || !item?.key) continue
    const prev = map.get(item.chatId)
    if (!prev || (item.updatedAt || "") >= (prev.updatedAt || "")) {
      map.set(item.chatId, item)
    }
  }
  return [...map.values()].slice(0, MAX_VAULT_ITEMS)
}

export const chatVaultService = {
  hasLocalKey: (chatId: string, key: string) =>
    readLocalVault().some((item) => item.chatId === chatId && item.key === key),
  loadItems: async (): Promise<SavedChatVaultItem[]> => {
    const [cloud, local] = await Promise.all([readCloudVault(), Promise.resolve(readLocalVault())])
    const merged = mergeVaultLists(cloud, local)
    if (merged.length > 0) {
      writeLocalVault(merged)
    }
    return merged
  },

  upsertItem: async (item: SavedChatVaultItem): Promise<SavedChatVaultItem[]> => {
    const current = await chatVaultService.loadItems()
    const prev = current.find((x) => x.chatId === item.chatId)
    const nextItem: SavedChatVaultItem = {
      ...prev,
      ...item,
      origin: prev?.origin === "uploaded" ? "uploaded" : (item.origin ?? prev?.origin),
      peerUserId: item.peerUserId ?? prev?.peerUserId,
      peerName: item.peerName ?? prev?.peerName
    }
    const filtered = current.filter((x) => x.chatId !== item.chatId)
    const next = [nextItem, ...filtered].slice(0, MAX_VAULT_ITEMS)
    writeLocalVault(next)
    await writeCloudVault(next)
    return next
  },

  removeItem: async (chatId: string): Promise<SavedChatVaultItem[]> => {
    const current = await chatVaultService.loadItems()
    const next = current.filter((x) => x.chatId !== chatId)
    writeLocalVault(next)
    await writeCloudVault(next)
    return next
  }
}
