import WebApp from "@twa-dev/sdk";
import { ref } from "vue";
import type { EmbeddedStickerAsset, SavedChatVaultItem } from "@/types";

const VAULT_KEY = "rechat_vault_v1";
const MAX_VAULT_ITEMS = 30;

export const activeChatId = ref<string>("");
export const activeSnapshotAssets = ref<Record<string, EmbeddedStickerAsset>>({});

export const setActiveChatContext = (
  chatId: string,
  assets: Record<string, EmbeddedStickerAsset>,
): void => {
  activeChatId.value = chatId;
  activeSnapshotAssets.value = assets;
};

const readLocalVault = (): SavedChatVaultItem[] => {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedChatVaultItem[]) : [];
  } catch {
    return [];
  }
};

const writeLocalVault = (items: SavedChatVaultItem[]): void => {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

const readCloudVault = (): Promise<SavedChatVaultItem[]> => {
  return new Promise((resolve) => {
    try {
      if (!WebApp.CloudStorage || typeof WebApp.CloudStorage.getItem !== "function") {
        resolve([]);
        return;
      }
      WebApp.CloudStorage.getItem(VAULT_KEY, (err, value) => {
        if (err || !value) {
          resolve([]);
          return;
        }
        try {
          const parsed: unknown = JSON.parse(value);
          resolve(Array.isArray(parsed) ? (parsed as SavedChatVaultItem[]) : []);
        } catch {
          resolve([]);
        }
      });
    } catch {
      resolve([]);
    }
  });
};

const writeCloudVault = (items: SavedChatVaultItem[]): Promise<void> => {
  return new Promise((resolve) => {
    try {
      if (!WebApp.CloudStorage || typeof WebApp.CloudStorage.setItem !== "function") {
        resolve();
        return;
      }
      WebApp.CloudStorage.setItem(VAULT_KEY, JSON.stringify(items), () => resolve());
    } catch {
      resolve();
    }
  });
};

const mergeVaultLists = (
  primary: SavedChatVaultItem[],
  secondary: SavedChatVaultItem[],
): SavedChatVaultItem[] => {
  const map = new Map<string, SavedChatVaultItem>();
  for (const item of [...secondary, ...primary]) {
    if (!item?.chatId || !item?.key) continue;
    const prev = map.get(item.chatId);
    if (!prev || (item.updatedAt || "") >= (prev.updatedAt || "")) {
      map.set(item.chatId, item);
    }
  }
  return [...map.values()].slice(0, MAX_VAULT_ITEMS);
};

export const chatVaultService = {
  loadItems: async (): Promise<SavedChatVaultItem[]> => {
    const [cloud, local] = await Promise.all([readCloudVault(), Promise.resolve(readLocalVault())]);
    const merged = mergeVaultLists(cloud, local);
    if (merged.length > 0) {
      writeLocalVault(merged);
    }
    return merged;
  },

  upsertItem: async (item: SavedChatVaultItem): Promise<SavedChatVaultItem[]> => {
    const current = await chatVaultService.loadItems();
    const filtered = current.filter((x) => x.chatId !== item.chatId);
    const next = [item, ...filtered].slice(0, MAX_VAULT_ITEMS);
    writeLocalVault(next);
    await writeCloudVault(next);
    return next;
  },

  removeItem: async (chatId: string): Promise<SavedChatVaultItem[]> => {
    const current = await chatVaultService.loadItems();
    const next = current.filter((x) => x.chatId !== chatId);
    writeLocalVault(next);
    await writeCloudVault(next);
    return next;
  },
};
