<script setup lang="ts">
import WebApp from "@twa-dev/sdk"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import HomeHubPage from "@/components/pages/HomeHubPage.vue"
import RecapStoriesPage from "@/components/pages/RecapStoriesPage.vue"
import AppSplashLoader from "@/components/ui/AppSplashLoader.vue"
import { chatVaultService, setActiveChatContext } from "@/services/chatVault.service"
import { recapService } from "@/services/recap.service"
import type { ChatMeta, ChatRecapSnapshot, SavedChatVaultItem, TelegramUserInfo } from "@/types"
import { decryptSnapshot } from "@/utils/crypto"

type APP_SCREEN = "hub" | "recap"

const isBooting = ref(true)
const activeScreen = ref<APP_SCREEN>("hub")
const recapInitialView = ref<"stories" | "summary">("stories")

const vaultItems = ref<SavedChatVaultItem[]>([])
const chatMetaMap = ref<Record<string, ChatMeta & { is_admin?: boolean }>>({})
const decryptedCache = new Map<string, ChatRecapSnapshot>()

const activeSnapshot = ref<ChatRecapSnapshot | null>(null)
const activeChatMeta = ref<(ChatMeta & { is_admin?: boolean }) | null>(null)

const openingChatId = ref("")
const initialUploadChatId = ref("")
const bannerError = ref("")
const bannerInfo = ref("")

const currentUser = computed<TelegramUserInfo>(() => {
  const u = WebApp.initDataUnsafe?.user
  if (!u?.id) {
    return { id: 0, first_name: "Гость" }
  }
  return {
    id: u.id,
    first_name: u.first_name,
    last_name: u.last_name,
    username: u.username,
    photo_url: u.photo_url
  }
})

const waitForFonts = (): Promise<void> => {
  if (!document.fonts?.ready) return Promise.resolve()
  return Promise.race([
    document.fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 2500))
  ])
}

const getRawStartParam = (): string => {
  const fromSdk = WebApp.initDataUnsafe?.start_param
  if (fromSdk) return fromSdk
  try {
    const params = new URLSearchParams(window.location.search)
    return params.get("startapp") || params.get("tgWebAppStartParam") || ""
  } catch {
    return ""
  }
}

const refreshAllMetas = async (items: SavedChatVaultItem[]) => {
  const results = await Promise.allSettled(
    items.map((item) => recapService.getChatMeta(item.chatId))
  )
  const nextMap: Record<string, ChatMeta & { is_admin?: boolean }> = { ...chatMetaMap.value }
  results.forEach((res, idx) => {
    const chatId = items[idx]?.chatId
    if (!chatId) return
    if (res.status === "fulfilled") {
      nextMap[chatId] = res.value
    }
  })
  chatMetaMap.value = nextMap
}

const isValidSnapshot = (val: unknown): val is ChatRecapSnapshot => {
  if (typeof val !== "object" || val === null) return false
  const rec = val as Record<string, unknown>
  return (
    typeof rec.version === "number" &&
    typeof rec.lifetime === "object" &&
    rec.lifetime !== null &&
    typeof rec.yearly === "object" &&
    rec.yearly !== null &&
    Array.isArray(rec.availableYears)
  )
}

const openChatWithKey = async (
  chatId: string,
  key: string,
  view: "stories" | "summary" = "stories"
) => {
  openingChatId.value = chatId
  bannerError.value = ""
  bannerInfo.value = ""

  try {
    const cached = decryptedCache.get(chatId)
    let snapshot: ChatRecapSnapshot
    let meta: (ChatMeta & { is_admin?: boolean }) | null = chatMetaMap.value[chatId] || null
    let updatedAt = ""

    if (cached) {
      snapshot = cached
      if (!meta) {
        meta = await recapService.getChatMeta(chatId).catch(() => null)
      }
    } else {
      const fetched = await recapService.fetchEncryptedSnapshot(chatId)
      const decrypted = await decryptSnapshot<unknown>(fetched.snapshot, key)
      if (!isValidSnapshot(decrypted)) {
        throw new Error("Повреждённый формат снимка")
      }
      snapshot = decrypted
      updatedAt = fetched.snapshot.updated_at
      if (fetched.chat) {
        meta = { ...fetched.chat, is_admin: fetched.is_admin }
      }
      decryptedCache.set(chatId, snapshot)
    }

    const title = meta?.title || snapshot.chatName || "Групповой чат"
    if (meta) {
      chatMetaMap.value = { ...chatMetaMap.value, [chatId]: meta }
    }

    vaultItems.value = await chatVaultService.upsertItem({
      chatId,
      key,
      title,
      updatedAt: updatedAt || meta?.updated_at
    })

    setActiveChatContext(chatId, snapshot.assets || {})
    activeSnapshot.value = snapshot
    activeChatMeta.value = meta
    recapInitialView.value = view
    activeScreen.value = "recap"

    try {
      WebApp.BackButton.show()
    } catch {
      // Ignore outside Telegram
    }
  } catch (err) {
    bannerError.value =
      err instanceof Error ? err.message : "Не удалось открыть или расшифровать чат"
    activeScreen.value = "hub"
  } finally {
    openingChatId.value = ""
  }
}

const bootstrap = async () => {
  try {
    const [, loadedVault] = await Promise.all([waitForFonts(), chatVaultService.loadItems()])
    vaultItems.value = loadedVault

    const startParam = recapService.parseStartParam(getRawStartParam())
    if (startParam?.action === "open_with_key") {
      await openChatWithKey(startParam.chatId, startParam.key, "stories")
      void refreshAllMetas(vaultItems.value)
      return
    }

    if (startParam?.action === "open_saved") {
      const saved = loadedVault.find((v) => v.chatId === startParam.chatId)
      if (saved) {
        await openChatWithKey(saved.chatId, saved.key, "stories")
        void refreshAllMetas(vaultItems.value)
        return
      }
      bannerInfo.value =
        "Ключ шифрования этого чата ещё не сохранён в вашем профиле. Попросите администратора отправить ссылку-приглашение."
    } else if (startParam?.action === "upload") {
      initialUploadChatId.value = startParam.chatId
    }

    await refreshAllMetas(loadedVault)
  } catch (err) {
    bannerError.value = err instanceof Error ? err.message : "Ошибка инициализации"
  } finally {
    isBooting.value = false
  }
}

const handleOpenFromHub = (chatId: string, view: "stories" | "summary") => {
  const item = vaultItems.value.find((v) => v.chatId === chatId)
  if (!item) {
    bannerError.value = "Ключ для этого чата не найден"
    return
  }
  void openChatWithKey(chatId, item.key, view)
}

const handleUploadedChat = async (payload: {
  chatId: string
  key: string
  title: string
  updatedAt: string
  snapshot: ChatRecapSnapshot
}) => {
  decryptedCache.set(payload.chatId, payload.snapshot)
  vaultItems.value = await chatVaultService.upsertItem({
    chatId: payload.chatId,
    key: payload.key,
    title: payload.title,
    updatedAt: payload.updatedAt
  })
  try {
    const freshMeta = await recapService.getChatMeta(payload.chatId)
    chatMetaMap.value = { ...chatMetaMap.value, [payload.chatId]: freshMeta }
  } catch {
    // Non-fatal
  }
}

const handleDeleteChat = async (chatId: string, remoteAlso: boolean) => {
  bannerError.value = ""
  try {
    if (remoteAlso) {
      await recapService.deleteSnapshot(chatId)
    }
    decryptedCache.delete(chatId)
    vaultItems.value = await chatVaultService.removeItem(chatId)
    const nextMap = { ...chatMetaMap.value }
    delete nextMap[chatId]
    chatMetaMap.value = nextMap
  } catch (err) {
    bannerError.value = err instanceof Error ? err.message : "Не удалось удалить чат"
  }
}

const handleBackToHub = () => {
  activeScreen.value = "hub"
  try {
    WebApp.BackButton.hide()
  } catch {
    // Ignore outside Telegram
  }
}

const handleNativeBackClick = () => {
  if (activeScreen.value === "recap") {
    handleBackToHub()
  }
}

onMounted(() => {
  try {
    WebApp.ready()
    WebApp.expand()
    WebApp.BackButton.onClick(handleNativeBackClick)
  } catch {
    // Ignore outside Telegram
  }
  void bootstrap()
})

onBeforeUnmount(() => {
  try {
    WebApp.BackButton.offClick(handleNativeBackClick)
  } catch {
    // Ignore
  }
})
</script>

<template>
  <AppSplashLoader :visible="isBooting" />

  <template v-if="!isBooting">
    <HomeHubPage
      v-if="activeScreen === 'hub' || !activeSnapshot"
      :vault-items="vaultItems"
      :chat-meta-map="chatMetaMap"
      :opening-chat-id="openingChatId"
      :initial-upload-chat-id="initialUploadChatId"
      :banner-error="bannerError"
      :banner-info="bannerInfo"
      @open-chat="handleOpenFromHub"
      @uploaded-chat="handleUploadedChat"
      @delete-chat="handleDeleteChat"
    />
    <RecapStoriesPage
      v-else
      :snapshot="activeSnapshot"
      :chat-meta="activeChatMeta"
      :current-user="currentUser"
      :initial-view-mode="recapInitialView"
      @back="handleBackToHub"
    />
  </template>
</template>
