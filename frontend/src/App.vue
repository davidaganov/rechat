<script setup lang="ts">
import {
  isLocalChat,
  listLocalGroups,
  deviceList,
  readLocalGroup,
  deleteLocalGroup
} from "@/services/localRecaps"
import { normalizeExportChatId } from "@/services/exportParser.service"
import WebApp from "@twa-dev/sdk"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { translateError } from "@/i18n"
import HomeHubPage from "@/components/pages/HomeHubPage.vue"
import RecapStoriesPage from "@/components/pages/RecapStoriesPage.vue"
import AppSplashLoader from "@/components/ui/AppSplashLoader.vue"
import { createChatVault, setActiveChatContext } from "@/services/chatVault.service"
import { recapService } from "@/services/recap.service"
import type { ChatMeta, ChatRecapSnapshot, SavedChatVaultItem, TelegramUserInfo } from "@/types"
import { decryptSnapshot } from "@/utils/crypto"

type APP_SCREEN = "hub" | "recap"

const { t } = useI18n()
const isBooting = ref(true)
const activeScreen = ref<APP_SCREEN>("hub")
const recapInitialView = ref<"stories" | "summary">("stories")

const localGroups = ref<SavedChatVaultItem[]>([])
const allItems = computed(() => [...localGroups.value, ...vaultItems.value])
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
    return { id: 0, first_name: t("common.guest") }
  }
  return {
    id: u.id,
    first_name: u.first_name,
    last_name: u.last_name,
    username: u.username,
    photo_url: u.photo_url
  }
})

const chatVaultService = createChatVault(currentUser.value.id)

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
    items.map(async (item): Promise<ChatMeta & { is_admin?: boolean }> => {
      if (item.kind === "dm" || item.chatId.startsWith("dm_")) {
        const res = await recapService.getDmMeta(item.chatId).catch(() => ({ exists: false }))
        return {
          id: item.chatId,
          title: item.title,
          type: "personal_chat",
          has_photo: false,
          has_snapshot: Boolean(res.exists),
          updated_at: "updated_at" in res ? res.updated_at : item.updatedAt,
          is_admin: false
        }
      }
      return await recapService.getChatMeta(item.chatId)
    })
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
  view: "stories" | "summary" = "stories",
  kindHint?: "group" | "dm"
) => {
  openingChatId.value = chatId
  bannerError.value = ""
  bannerInfo.value = ""
  const isDm = kindHint === "dm" || chatId.startsWith("dm_")

  try {
    if (chatId.startsWith("share_")) {
      const fetched = await recapService.readGroup(chatId.slice(6))
      const shared = await decryptSnapshot<unknown>(fetched.snapshot, key)
      if (
        !isValidSnapshot(shared) ||
        shared.chatKind === "dm" ||
        !shared.lifetime.users["user" + currentUser.value.id]?.total_messages
      )
        throw new Error("errors.shareDenied")
      setActiveChatContext("local_" + chatId, shared.assets || {})
      activeSnapshot.value = shared
      activeChatMeta.value = null
      recapInitialView.value = view
      activeScreen.value = "recap"
      WebApp.BackButton.show()
      return
    }
    const cached = decryptedCache.get(chatId)
    let snapshot: ChatRecapSnapshot
    let meta: (ChatMeta & { is_admin?: boolean }) | null = chatMetaMap.value[chatId] || null
    let updatedAt = ""

    if (cached) {
      snapshot = cached
      if (!meta && !isDm) {
        meta = await recapService.getChatMeta(chatId).catch(() => null)
      }
    } else if (isDm) {
      const fetched = await recapService.fetchDmSnapshot(chatId)
      const decrypted = await decryptSnapshot<unknown>(fetched.snapshot, key)
      if (!isValidSnapshot(decrypted)) {
        throw new Error("errors.corruptedSnapshot")
      }
      snapshot = decrypted
      updatedAt = fetched.snapshot.updated_at
      const pairTitle =
        (snapshot.dmParticipants || []).length >= 2
          ? (snapshot.dmParticipants || []).map((p) => p.name).join(" × ")
          : snapshot.chatName || t("common.chat")
      meta = {
        id: chatId,
        title: pairTitle,
        type: "personal_chat",
        has_photo: false,
        has_snapshot: true,
        updated_at: updatedAt,
        is_admin: false
      }
      decryptedCache.set(chatId, snapshot)
    } else {
      const fetched = await recapService.fetchEncryptedSnapshot(chatId)
      const decrypted = await decryptSnapshot<unknown>(fetched.snapshot, key)
      if (!isValidSnapshot(decrypted)) {
        throw new Error("errors.corruptedSnapshot")
      }
      snapshot = decrypted
      updatedAt = fetched.snapshot.updated_at
      if (fetched.chat) {
        meta = { ...fetched.chat, is_admin: fetched.is_admin }
      }
      decryptedCache.set(chatId, snapshot)
    }

    const detectedKind = snapshot.chatKind === "dm" || isDm ? "dm" : "group"
    const title = meta?.title || snapshot.chatName || t("common.groupChat")
    const selfDbId = currentUser.value.id ? `user${currentUser.value.id}` : ""
    const dmPeer =
      detectedKind === "dm"
        ? (snapshot.dmParticipants || []).find((p) => p.userId !== selfDbId)
        : undefined
    if (meta) {
      chatMetaMap.value = { ...chatMetaMap.value, [chatId]: meta }
    }

    vaultItems.value = await chatVaultService.upsertItem({
      chatId,
      key,
      title,
      kind: detectedKind,
      origin: meta?.is_admin ? "uploaded" : "invited",
      updatedAt: updatedAt || meta?.updated_at,
      peerUserId: dmPeer?.userId,
      peerName: dmPeer?.name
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
    bannerError.value = translateError(err, "errors.openDecryptFailed")
    activeScreen.value = "hub"
  } finally {
    openingChatId.value = ""
  }
}

const bootstrap = async () => {
  try {
    if (currentUser.value.id && currentUser.value.photo_url) {
      void recapService.syncSelfAvatar(currentUser.value.photo_url)
    }
    const [, loadedVault] = await Promise.all([waitForFonts(), chatVaultService.loadItems()])
    vaultItems.value = loadedVault
    localGroups.value = await listLocalGroups(currentUser.value.id).catch(() => {
      bannerError.value = t("upload.localError")
      return deviceList(currentUser.value.id).catch(() => [])
    })

    const startParam = recapService.parseStartParam(getRawStartParam())
    if (startParam?.action === "open_with_key") {
      await openChatWithKey(startParam.chatId, startParam.key, "stories", startParam.kind)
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
      bannerInfo.value = t("errors.keyMissingSave")
    } else if (startParam?.action === "upload") {
      initialUploadChatId.value =
        localGroups.value.find((item) =>
          normalizeExportChatId(item.chatId.slice(6), startParam.chatId)
        )?.chatId || startParam.chatId
    }

    await refreshAllMetas(loadedVault)
  } catch (err) {
    bannerError.value = translateError(err, "errors.initFailed")
  } finally {
    isBooting.value = false
  }
}

const handleOpenFromHub = (chatId: string, view: "stories" | "summary") => {
  if (isLocalChat(chatId)) {
    void openLocalGroup(chatId, view)
    return
  }
  const item = vaultItems.value.find((v) => v.chatId === chatId)
  if (!item) {
    bannerError.value = t("errors.keyNotFound")
    return
  }
  void openChatWithKey(chatId, item.key, view)
}

const handleUploadedChat = async (payload: {
  localId?: string
  chatId: string
  key: string
  title: string
  updatedAt: string
  snapshot: ChatRecapSnapshot
  kind: "group" | "dm"
}) => {
  decryptedCache.set(payload.chatId, payload.snapshot)
  const selfDbId = currentUser.value.id ? `user${currentUser.value.id}` : ""
  const dmPeer =
    payload.kind === "dm"
      ? (payload.snapshot.dmParticipants || []).find((p) => p.userId !== selfDbId)
      : undefined
  vaultItems.value = await chatVaultService.upsertItem({
    chatId: payload.chatId,
    key: payload.key,
    title: payload.title,
    kind: payload.kind,
    origin: "uploaded",
    updatedAt: payload.updatedAt,
    peerUserId: dmPeer?.userId,
    peerName: dmPeer?.name
  })

  setActiveChatContext(payload.chatId, payload.snapshot.assets || {})
  activeSnapshot.value = payload.snapshot
  activeChatMeta.value = chatMetaMap.value[payload.chatId] ?? null
  recapInitialView.value = "stories"
  activeScreen.value = "recap"
  WebApp.BackButton.show()
  const localId = payload.localId
  if (
    payload.kind === "group" &&
    localId &&
    localId === "local_" + payload.snapshot.exportChatId &&
    normalizeExportChatId(payload.snapshot.exportChatId, payload.chatId)
  ) {
    initialUploadChatId.value = ""
    if (chatVaultService.hasLocalKey(payload.chatId, payload.key)) {
      try {
        await deleteLocalGroup(currentUser.value.id, localId)
        localGroups.value = localGroups.value.filter((item) => item.chatId !== localId)
      } catch {
        bannerError.value = t("upload.keepLocal")
      }
    } else {
      bannerError.value = t("upload.keepLocal")
    }
  }
  if (payload.kind === "dm") {
    chatMetaMap.value = {
      ...chatMetaMap.value,
      [payload.chatId]: {
        id: payload.chatId,
        title: payload.title,
        type: "personal_chat",
        has_photo: false,
        has_snapshot: true,
        updated_at: payload.updatedAt,
        is_admin: false
      }
    }
    if (activeSnapshot.value?.exportChatId === payload.snapshot.exportChatId)
      activeChatMeta.value = chatMetaMap.value[payload.chatId]
    return
  }
  try {
    const freshMeta = await recapService.getChatMeta(payload.chatId)
    if (
      activeSnapshot.value?.exportChatId === payload.snapshot.exportChatId &&
      activeScreen.value === "recap"
    )
      activeChatMeta.value = freshMeta
    chatMetaMap.value = { ...chatMetaMap.value, [payload.chatId]: freshMeta }
  } catch {
    // Non-fatal
  }
}

const handleDeleteChat = async (chatId: string, remoteAlso: boolean) => {
  bannerError.value = ""
  try {
    if (isLocalChat(chatId)) {
      await deleteLocalGroup(currentUser.value.id, chatId)
      localGroups.value = localGroups.value.filter((item) => item.chatId !== chatId)
      return
    }
    if (remoteAlso) {
      if (chatId.startsWith("dm_")) {
        await recapService.deleteDmSnapshot(chatId)
      } else {
        await recapService.deleteSnapshot(chatId)
      }
    }
    decryptedCache.delete(chatId)
    vaultItems.value = await chatVaultService.removeItem(chatId)
    const nextMap = { ...chatMetaMap.value }
    delete nextMap[chatId]
    chatMetaMap.value = nextMap
  } catch (err) {
    bannerError.value = translateError(err, "errors.deleteChatFailed")
  }
}

const openLocalGroup = async (chatId: string, view: "stories" | "summary") => {
  bannerError.value = ""
  openingChatId.value = chatId
  try {
    const snapshot = await readLocalGroup(currentUser.value.id, chatId)
    if (openingChatId.value !== chatId) return
    setActiveChatContext(chatId, snapshot.assets || {})
    activeSnapshot.value = snapshot
    activeChatMeta.value = null
    recapInitialView.value = view
    activeScreen.value = "recap"
    WebApp.BackButton.show()
  } catch {
    bannerError.value = t("errors.openDecryptFailed")
  } finally {
    if (openingChatId.value === chatId) openingChatId.value = ""
  }
}
const handleLocalSaved = (item: SavedChatVaultItem) => {
  localGroups.value = [item, ...localGroups.value.filter((v) => v.chatId !== item.chatId)]
  void openLocalGroup(item.chatId, "stories")
}

const handleBackToHub = () => {
  if (!activeChatMeta.value) {
    activeSnapshot.value = null
    setActiveChatContext("", {})
  }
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
      :vault-items="allItems"
      :chat-meta-map="chatMetaMap"
      :current-user="currentUser"
      :opening-chat-id="openingChatId"
      :initial-upload-chat-id="initialUploadChatId"
      :banner-error="bannerError"
      :banner-info="bannerInfo"
      @open-chat="handleOpenFromHub"
      @local-saved="handleLocalSaved"
      @synced="
        (item) => (localGroups = localGroups.map((v) => (v.chatId === item.chatId ? item : v)))
      "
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
