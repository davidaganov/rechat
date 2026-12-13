<script setup lang="ts">
import {
  syncDeviceGroup,
  isLocalChat,
  getPublication,
  updatePublication,
  readLocalGroup,
  type Publication
} from "@/services/localRecaps"
import {
  Plus,
  Check,
  CloudUpload,
  Monitor,
  Ellipsis,
  List,
  Search,
  Bot,
  RefreshCw,
  Link2,
  Trash2,
  X,
  ChevronLeft,
  LoaderCircle
} from "@lucide/vue"
import {
  RadioGroupRoot,
  RadioGroupItem,
  DialogRoot,
  DialogPortal,
  DialogContent,
  DialogTitle,
  DialogClose
} from "reka-ui"
import AppSheet from "@/components/ui/AppSheet.vue"
import AppSelect from "@/components/ui/AppSelect.vue"

import HubFooter from "./hub/HubFooter.vue"
import ProfilePanel from "@/components/pages/ProfilePanel.vue"

import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import { generateChatKey, hashDmParticipant, encryptSnapshot } from "@/utils/crypto"
import { getIntlLocale, setAppLocale } from "@/i18n"
import { recapService } from "@/services/recap.service"
import ChatUploadSheet from "@/components/pages/hub/ChatUploadSheet.vue"
import InfoPrivacySheet from "@/components/pages/hub/InfoPrivacySheet.vue"
import SupportSheet from "@/components/pages/hub/SupportSheet.vue"
import DmSplitAvatar from "@/components/ui/DmSplitAvatar.vue"
import RechatLogo from "@/components/ui/RechatLogo.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import {
  LOCALES,
  type ChatMeta,
  type ChatRecapSnapshot,
  type Locale,
  type SavedChatVaultItem,
  type TelegramUserInfo
} from "@/types"
import { applyTelegramChromeColors } from "@/utils/telegramTheme"

interface HubChatEntry {
  vault: SavedChatVaultItem
  meta: (ChatMeta & { is_admin?: boolean }) | null
}

const props = withDefaults(
  defineProps<{
    vaultItems: SavedChatVaultItem[]
    chatMetaMap: Record<string, ChatMeta & { is_admin?: boolean }>
    currentUser: TelegramUserInfo
    openingChatId: string
    initialUploadChatId?: string
    bannerError?: string
    bannerInfo?: string
  }>(),
  {
    initialUploadChatId: "",
    bannerError: "",
    bannerInfo: ""
  }
)

const emit = defineEmits<{
  openChat: [chatId: string, view: "stories" | "summary"]
  synced: [item: SavedChatVaultItem]
  localSaved: [item: SavedChatVaultItem]
  uploadedChat: [
    payload: {
      localId?: string
      chatId: string
      key: string
      title: string
      updatedAt: string
      snapshot: ChatRecapSnapshot
      kind: "group" | "dm"
    }
  ]
  deleteChat: [chatId: string, remoteAlso: boolean]
}>()

const { t, locale } = useI18n()
const vibration = useVibration()

type HUB_FILTER = "all" | "group" | "dm"

const isUploadSheetOpen = ref(false)
const isInfoSheetOpen = ref(false)
const isSupportSheetOpen = ref(false)
const presetUploadChatId = ref("")
const copiedChatId = ref("")
const confirmDeleteChatId = ref("")
const activeFilter = ref<HUB_FILTER>("all")

const hubEntries = computed<HubChatEntry[]>(() => {
  return props.vaultItems.map((vault) => ({
    vault,
    meta: props.chatMetaMap[vault.chatId] || null
  }))
})

const isDmEntry = (entry: HubChatEntry): boolean =>
  entry.vault.kind === "dm" || entry.vault.chatId.startsWith("dm_")

const resolveDmPeerName = (entry: HubChatEntry): string => {
  if (entry.vault.peerName) return entry.vault.peerName
  const rawTitle = entry.meta?.title || entry.vault.title || ""
  const parts = rawTitle
    .split("×")
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length >= 2) {
    const selfFirst = (props.currentUser.first_name || "").trim().toLowerCase()
    const other = parts.find((p) => p.toLowerCase() !== selfFirst)
    return other || parts[1]
  }
  return rawTitle || t("common.member")
}

const filterTabs = computed(() => {
  const entries = matches.value
  const dmCount = entries.filter(isDmEntry).length
  const groupCount = entries.length - dmCount
  return [
    { id: "all" as const, label: t("hub.filterAll"), count: entries.length },
    { id: "group" as const, label: t("hub.filterGroups"), count: groupCount },
    { id: "dm" as const, label: t("hub.filterDms"), count: dmCount }
  ]
})

const profileOpen = ref(false)
const actions = ref<HubChatEntry | null>(null)
const query = ref("")
const entryTitle = (entry: HubChatEntry) =>
  isDmEntry(entry) ? resolveDmPeerName(entry) : entry.meta?.title || entry.vault.title
const publication = ref<Publication | null>(null)
const sharing = ref(false),
  busy = ref(false),
  shareError = ref(""),
  confirmRevoke = ref(false)
const syncGroup = async (entry: HubChatEntry) => {
  busy.value = true
  try {
    const next = await syncDeviceGroup(props.currentUser.id, entry.vault)
    emit("synced", next)
    actions.value = null
    vibration.success()
  } catch {
    shareError.value = t("upload.localError")
  } finally {
    busy.value = false
  }
}
const openActions = async (entry: HubChatEntry) => {
  if (busy.value) return
  sharing.value = false
  publication.value = null
  shareError.value = ""
  confirmRevoke.value = false
  if (isLocalChat(entry.vault.chatId)) {
    busy.value = true
    try {
      publication.value = await getPublication(props.currentUser.id, entry.vault.chatId)
    } catch {
      shareError.value = t("upload.localError")
    } finally {
      busy.value = false
    }
  }

  confirmDeleteChatId.value = ""
  actions.value = entry
}
const editChat = (entry: HubChatEntry) => {
  actions.value = null
  handleOpenUploadModal(entry.vault.chatId)
}
const matches = computed(() =>
  hubEntries.value.filter((e) =>
    entryTitle(e).toLowerCase().includes(query.value.trim().toLowerCase())
  )
)
const filteredEntries = computed<HubChatEntry[]>(() => {
  const entries = matches.value
  if (activeFilter.value === "group") return entries.filter((e) => !isDmEntry(e))
  if (activeFilter.value === "dm") return entries.filter(isDmEntry)
  return entries
})

watch(hubEntries, (entries) => {
  if (!entries.some(isDmEntry) || entries.every(isDmEntry)) activeFilter.value = "all"
})
const changeFilter = (next: unknown) => {
  if (next !== "group" && next !== "dm" && next !== "all") return
  if (activeFilter.value === next) return
  vibration.selection()
  activeFilter.value = next
}

const LOCALE_OPTIONS: Array<{ value: Locale; shortLabel: string; label: string }> = [
  { value: LOCALES.RU, shortLabel: "RU", label: "Русский" },
  { value: LOCALES.UK, shortLabel: "UA", label: "Українська" },
  { value: LOCALES.UZ, shortLabel: "UZ", label: "Oʻzbekcha" },
  { value: LOCALES.EN, shortLabel: "EN", label: "English" }
]

const currentShortLocale = computed(
  () => LOCALE_OPTIONS.find((opt) => opt.value === locale.value)?.shortLabel || "EN"
)

const formatUpdatedDate = (iso?: string): string => {
  if (!iso) return ""
  try {
    const dt = new Date(iso)
    return dt.toLocaleDateString(getIntlLocale(locale.value), { day: "numeric", month: "short" })
  } catch {
    return ""
  }
}

const handleChooseLocale = (value: string) => {
  const next = LOCALE_OPTIONS.find((opt) => opt.value === value)?.value
  if (!next || locale.value === next) return
  vibration.selection()
  setAppLocale(next)
}

const handleOpenUploadModal = (presetId = "") => {
  vibration.light()
  presetUploadChatId.value = presetId
  isUploadSheetOpen.value = true
}

const handleCloseUploadModal = () => {
  isUploadSheetOpen.value = false
}

const handleOpenInfoModal = () => {
  vibration.light()
  isInfoSheetOpen.value = true
}

const handleCloseInfoModal = () => {
  isInfoSheetOpen.value = false
}

const handleOpenSupportModal = () => {
  vibration.light()
  isSupportSheetOpen.value = true
}

const handleCloseSupportModal = () => {
  isSupportSheetOpen.value = false
}

const handleOpenStories = (chatId: string) => {
  vibration.light()
  emit("openChat", chatId, "stories")
}

const handleOpenSummary = (chatId: string) => {
  vibration.light()
  emit("openChat", chatId, "summary")
}

const handleUploaded = (payload: {
  chatId: string
  key: string
  title: string
  updatedAt: string
  snapshot: ChatRecapSnapshot
  kind: "group" | "dm"
}) => {
  const preset = presetUploadChatId.value
  emit("uploadedChat", { ...payload, localId: isLocalChat(preset) ? preset : undefined })
}

const manageLink = async (entry: HubChatEntry) => {
  if (busy.value) return
  const uid = props.currentUser.id,
    id = entry.vault.chatId
  shareError.value = ""
  busy.value = true
  try {
    if (publication.value) {
      await recapService.revokeGroup(publication.value.id)
      await updatePublication(uid, id, null)
      publication.value = null
      confirmRevoke.value = false
      sharing.value = false
      copiedChatId.value = ""
      return
    }
    const snapshot = await readLocalGroup(uid, id)
    const ids = Object.entries(snapshot.lifetime.users)
      .filter(([id, s]) => /^user[0-9]+$/.test(id) && s.total_messages > 0)
      .map(([id]) => id.slice(4))
    if (!ids.includes(String(uid))) {
      shareError.value = t("errors.shareDenied")
      return
    }
    const salt = generateChatKey(),
      key = generateChatKey()
    const authors: string[] = []
    for (let i = 0; i < ids.length; i += 256)
      authors.push(
        ...(await Promise.all(ids.slice(i, i + 256).map((n) => hashDmParticipant(salt, n))))
      )
    const encrypted = await encryptSnapshot(snapshot, key)
    const published = await recapService.publishGroup({ ...encrypted, salt, authors })
    const link = { ...published, key }
    try {
      await updatePublication(uid, id, link)
    } catch (error) {
      await recapService.revokeGroup(link.id)
      throw error
    }
    publication.value = link
    sharing.value = false
    vibration.success()
  } catch (err) {
    shareError.value = t(
      err instanceof Error && err.message === "errors.snapshotTooLarge"
        ? err.message
        : "errors.shareFailed"
    )
  } finally {
    busy.value = false
  }
}
const handleCopyShareLink = async (entry: HubChatEntry) => {
  const local = isLocalChat(entry.vault.chatId)
  if (local && !publication.value) return
  const kind = isDmEntry(entry) ? "dm" : "group"
  const link =
    local && publication.value
      ? recapService.buildShareLink("share_" + publication.value.id, publication.value.key)
      : recapService.buildShareLink(entry.vault.chatId, entry.vault.key, kind)
  try {
    await navigator.clipboard.writeText(link)
    vibration.success()
    copiedChatId.value = entry.vault.chatId
    setTimeout(() => {
      if (copiedChatId.value === entry.vault.chatId) copiedChatId.value = ""
    }, 2200)
  } catch {
    window.prompt(t("hub.copyLinkPrompt"), link)
  }
}

const handleDeleteClick = (entry: HubChatEntry) => {
  if (confirmDeleteChatId.value !== entry.vault.chatId) {
    vibration.warning()
    confirmDeleteChatId.value = entry.vault.chatId
    return
  }
  vibration.medium()
  confirmDeleteChatId.value = ""
  const canDeleteRemote = Boolean(
    (isDmEntry(entry) || entry.meta?.is_admin) && entry.meta?.has_snapshot !== false
  )
  actions.value = null
  emit("deleteChat", entry.vault.chatId, canDeleteRemote)
}

watch(
  () => props.initialUploadChatId,
  (chatId) => {
    if (chatId) {
      handleOpenUploadModal(chatId)
    }
  }
)

onMounted(() => {
  applyTelegramChromeColors("#0d192b", "#070f1c")
  if (props.initialUploadChatId) {
    handleOpenUploadModal(props.initialUploadChatId)
  }
})
</script>

<template>
  <div
    class="relative h-full w-full overflow-x-hidden overflow-y-auto bg-gradient-to-b from-[#0d192b] via-[#0a1526] to-[#070f1c] text-white"
  >
    <div
      class="mx-auto flex min-h-full max-w-md flex-col gap-4 px-4 pt-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
    >
      <div class="flex items-center justify-between gap-2">
        <button
          class="flex shrink-0 rounded-full ring-2 ring-sky-400/70 ring-offset-2 ring-offset-[#0d192b]"
          :aria-label="t('extra.profile')"
          @click="profileOpen = true"
        >
          <UserAvatar
            :name="props.currentUser.first_name || t('common.you')"
            :user-id="props.currentUser.id"
            :photo-url="props.currentUser.photo_url"
            size-class="size-9"
          />
        </button>
        <h1
          class="font-display ml-1 flex-1 text-[clamp(18px,5.5vw,23px)] leading-tight font-black tracking-tight"
        >
          {{ t("hub.title") }}
        </h1>
        <div class="flex items-center gap-2">
          <AppSelect
            label="Language"
            :model-value="locale"
            :options="LOCALE_OPTIONS"
            :compact-label="currentShortLocale"
            class="border border-white/10 bg-white/10"
            @update:model-value="handleChooseLocale"
          />
          <button
            type="button"
            class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#2aabee] px-3 py-2 text-xs font-bold text-white shadow-lg transition-transform hover:bg-[#229ed9] active:scale-[0.97]"
            :aria-label="t('hub.add')"
            @click="() => handleOpenUploadModal()"
          >
            <Plus
              class="size-4"
              aria-hidden="true"
            />
            <span class="max-[350px]:hidden">{{ t("hub.add") }}</span>
          </button>
        </div>
      </div>

      <DialogRoot v-model:open="profileOpen">
        <DialogPortal>
          <DialogContent
            :aria-describedby="undefined"
            class="profile-page fixed inset-0 z-40 overflow-y-auto bg-[#0a1526] text-white outline-none"
          >
            <div
              class="mx-auto flex min-h-full max-w-md flex-col gap-3 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]"
            >
              <div
                class="sticky top-0 z-10 flex items-center gap-3 bg-[#0a1526]/95 py-4 backdrop-blur"
              >
                <DialogClose
                  class="grid size-10 place-items-center rounded-full bg-white/10"
                  :aria-label="t('common.back')"
                >
                  <ChevronLeft />
                </DialogClose>
                <DialogTitle class="font-display text-xl font-bold">
                  {{ t("extra.profile") }}
                </DialogTitle>
              </div>
              <ProfilePanel
                :items="props.vaultItems"
                :me="props.currentUser"
              />
              <HubFooter
                @info="handleOpenInfoModal"
                @support="handleOpenSupportModal"
              />
            </div>
          </DialogContent>
        </DialogPortal>
      </DialogRoot>
      <div
        v-if="props.bannerError"
        class="rounded-3xl border border-red-400/25 bg-red-500/15 p-4 text-xs text-red-100"
      >
        {{ props.bannerError }}
      </div>
      <div
        v-if="props.bannerInfo"
        class="rounded-3xl border border-[#2aabee]/30 bg-[#2aabee]/15 p-4 text-xs text-white/90"
      >
        {{ props.bannerInfo }}
      </div>

      <label
        v-if="hubEntries.length >= 6 || query"
        class="flex items-center gap-2 rounded-2xl bg-white/[0.07] px-3 text-white/60"
      >
        <Search class="size-4" />
        <input
          type="search"
          class="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white outline-none"
          :placeholder="t('hub.search')"
          :aria-label="t('hub.search')"
          v-model="query"
        />
      </label>
      <RadioGroupRoot
        orientation="horizontal"
        :model-value="activeFilter"
        @update:model-value="changeFilter"
        v-if="hubEntries.some(isDmEntry) && hubEntries.some((e) => !isDmEntry(e))"
        class="-mx-1 flex [scrollbar-width:none] items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [&::-webkit-scrollbar]:hidden"
      >
        <RadioGroupItem
          :value="tab.id"
          v-for="tab in filterTabs"
          :key="tab.id"
          type="button"
          class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
          :class="
            activeFilter === tab.id
              ? 'bg-white text-[#0d192b] shadow-sm'
              : tab.count > 0
                ? 'bg-white/[0.08] text-white/80 hover:bg-white/[0.14]'
                : 'bg-white/[0.04] text-white/40'
          "
        >
          <span>{{ tab.label }}</span>
          <span
            class="font-display text-[10px] font-bold tabular-nums"
            :class="activeFilter === tab.id ? 'text-[#0d192b]/65' : 'text-white/50'"
          >
            {{ tab.count }}
          </span>
        </RadioGroupItem>
      </RadioGroupRoot>

      <section
        v-if="filteredEntries.length"
        class="divide-y divide-white/[.07] overflow-hidden rounded-3xl bg-[#15243a]"
      >
        <div
          v-for="entry in filteredEntries"
          :key="entry.vault.chatId"
          class="chat-row flex items-center gap-1 px-2 py-2 transition-colors focus-within:bg-white/[0.045] hover:bg-white/[0.045]"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-3 py-0.5 pl-1 text-left"
            :disabled="props.openingChatId === entry.vault.chatId"
            @click="
              entry.meta?.has_snapshot === false
                ? openActions(entry)
                : handleOpenStories(entry.vault.chatId)
            "
          >
            <span class="relative flex shrink-0">
              <UserAvatar
                v-if="!isDmEntry(entry)"
                kind="chat"
                :chat-id="entry.vault.chatId"
                :name="entry.meta?.title || entry.vault.title"
                size-class="size-10"
                text-class="text-base"
              />
              <DmSplitAvatar
                v-else
                :chat-id="entry.vault.chatId"
                :self-user-id="props.currentUser.id"
                :self-name="
                  props.currentUser.first_name || props.currentUser.username || t('common.you')
                "
                :self-photo-url="props.currentUser.photo_url"
                :peer-user-id="entry.vault.peerUserId"
                :peer-name="resolveDmPeerName(entry)"
                size-class="size-10"
              />

              <span
                v-if="isLocalChat(entry.vault.chatId) && !entry.vault.key"
                class="absolute -right-1 -bottom-1 grid size-[19px] place-items-center rounded-full bg-[#293e57] text-sky-100 ring-2 ring-[#15243a]"
                :title="t('upload.localBadge')"
              >
                <Monitor
                  class="size-3"
                  :aria-label="t('upload.localBadge')"
                />
              </span>
            </span>
            <span class="min-w-0 flex-1">
              <b class="block truncate text-[15px]">{{ entryTitle(entry) }}</b>
              <span
                v-if="entry.meta?.has_snapshot === false"
                class="block truncate text-xs text-amber-300"
              >
                {{ t("hub.snapshotMissing") }}
              </span>
            </span>

            <LoaderCircle
              v-if="props.openingChatId === entry.vault.chatId"
              class="size-4 animate-spin"
            />
          </button>
          <button
            v-if="entry.meta?.has_snapshot !== false"
            class="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-400/10 text-sky-300 hover:bg-sky-400/20 active:scale-95"
            :aria-label="t('stories.allButton') + ' · ' + entryTitle(entry)"
            :disabled="props.openingChatId === entry.vault.chatId"
            @click="handleOpenSummary(entry.vault.chatId)"
          >
            <List class="size-5" />
          </button>
          <button
            class="grid size-10 shrink-0 place-items-center rounded-xl bg-white/5 text-white/75 hover:bg-white/10 active:scale-95"
            :aria-label="t('hub.actions') + ' · ' + entryTitle(entry)"
            @click="openActions(entry)"
          >
            <Ellipsis class="size-5" />
          </button>
        </div>
      </section>

      <div
        v-else-if="hubEntries.length > 0"
        class="rounded-[24px] border border-white/10 bg-white/[0.04] px-5 py-7 text-center text-xs text-white/65"
      >
        {{ t("hub.filterEmpty") }}
      </div>

      <div
        v-else
        class="flex flex-col items-center rounded-[26px] border border-white/10 bg-white/[0.04] px-5 py-6 text-center text-xs leading-relaxed text-white/70"
      >
        <RechatLogo
          animated
          animation-mode="idle"
          size-class="w-16 h-16 mb-3"
        />
        <span>{{ t("hub.emptyState") }}</span>
      </div>

      <HubFooter
        @info="handleOpenInfoModal"
        @support="handleOpenSupportModal"
      />
    </div>

    <AppSheet
      :open="!!actions"
      @close="!busy && (actions = null)"
    >
      <div
        v-if="actions"
        class="actions"
      >
        <div class="mb-3 flex items-center gap-3">
          <div class="min-w-0 flex-1">
            <DialogTitle class="truncate text-lg font-bold">{{ entryTitle(actions) }}</DialogTitle>
            <p class="text-xs text-white/60">
              <span
                v-if="isLocalChat(actions.vault.chatId)"
                class="mr-1"
              >
                {{ t(actions.vault.key ? "upload.local" : "upload.localBadge") }} ·
              </span>
              <span v-if="actions.meta?.is_admin">{{ t("hub.adminBadge") }} ·</span>
              <span v-if="actions.meta?.updated_at || actions.vault.updatedAt">
                {{
                  t("hub.updatedAt", {
                    date: formatUpdatedDate(actions.meta?.updated_at || actions.vault.updatedAt)
                  })
                }}
              </span>
            </p>
          </div>
          <button
            :aria-label="t('common.close')"
            :disabled="busy"
            @click="actions = null"
          >
            <X />
          </button>
        </div>
        <template v-if="isLocalChat(actions.vault.chatId)">
          <p
            v-if="shareError"
            role="alert"
            class="text-sm text-red-300"
          >
            {{ shareError }}
          </p>
          <button
            v-if="!actions.vault.key && props.currentUser.id"
            :disabled="busy"
            @click="syncGroup(actions)"
          >
            <CloudUpload />
            {{ t("upload.sync") }}
          </button>
          <template v-if="publication">
            <p class="pb-4 text-sm text-white/75">
              {{
                t("upload.shareUntil", {
                  date: new Date(publication.expires).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "long"
                  })
                })
              }}
            </p>
            <button
              :disabled="busy"
              @click="handleCopyShareLink(actions)"
            >
              <Link2 />
              {{ t(copiedChatId === actions.vault.chatId ? "hub.linkCopied" : "hub.shareLink") }}
            </button>
            <button
              :disabled="busy"
              class="text-red-300"
              @click="confirmRevoke ? manageLink(actions) : (confirmRevoke = true)"
            >
              <Trash2 />
              {{ t(confirmRevoke ? "upload.revokeConfirm" : "upload.revoke") }}
            </button>
          </template>
          <template v-else>
            <p
              v-if="sharing"
              class="rounded-2xl bg-white/5 p-4 text-sm leading-relaxed text-white/85"
            >
              {{ t("upload.shareWarning") }}
            </p>
            <button
              :disabled="busy"
              @click="sharing ? manageLink(actions) : (sharing = true)"
            >
              <LoaderCircle
                v-if="busy"
                class="animate-spin"
              />
              <Link2 v-else />
              {{ t(sharing ? "upload.publish" : "hub.shareLink") }}
            </button>
            <button
              :disabled="busy"
              @click="editChat(actions)"
            >
              <Bot />
              {{ t("upload.connect") }}
            </button>
          </template>
        </template>
        <button
          v-else-if="actions.meta?.has_snapshot !== false"
          @click="handleCopyShareLink(actions)"
        >
          <Check v-if="copiedChatId === actions.vault.chatId" />
          <Link2 v-else />
          {{ t(copiedChatId === actions.vault.chatId ? "hub.linkCopied" : "hub.shareLink") }}
        </button>
        <button
          v-if="isDmEntry(actions) || actions.meta?.is_admin"
          @click="editChat(actions)"
        >
          <RefreshCw />
          {{ t("hub.update") }}
        </button>
        <button
          v-if="!publication"
          :disabled="busy"
          class="text-red-300"
          @click="handleDeleteClick(actions)"
        >
          <Trash2 />
          {{
            t(
              confirmDeleteChatId !== actions.vault.chatId
                ? "hub.delete"
                : (isDmEntry(actions) || actions.meta?.is_admin) &&
                    actions.meta?.has_snapshot !== false
                  ? "hub.deleteFromServerConfirm"
                  : "hub.removeConfirm"
            )
          }}
        </button>
      </div>
    </AppSheet>
    <InfoPrivacySheet
      :open="isInfoSheetOpen"
      @close="handleCloseInfoModal"
    />

    <SupportSheet
      :open="isSupportSheetOpen"
      @close="handleCloseSupportModal"
    />

    <ChatUploadSheet
      :open="isUploadSheetOpen"
      :vault-items="props.vaultItems"
      :current-user="props.currentUser"
      :preset-chat-id="presetUploadChatId"
      @close="handleCloseUploadModal"
      @local-saved="emit('localSaved', $event)"
      @uploaded="handleUploaded"
      @open-chat="handleOpenStories"
    />
  </div>
</template>

<style scoped>
.actions > button {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 4px;
  width: 100%;
  font-weight: 600;
  border-top: 1px solid #ffffff13;
}
.actions > button svg {
  width: 19px;
}
</style>
