<script setup lang="ts">
import { onClickOutside } from "@vueuse/core"
import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import { getIntlLocale, setAppLocale } from "@/i18n"
import { recapService } from "@/services/recap.service"
import ChatUploadSheet from "@/components/pages/hub/ChatUploadSheet.vue"
import RechatLogo from "@/components/ui/RechatLogo.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import {
  LOCALES,
  type ChatMeta,
  type ChatRecapSnapshot,
  type Locale,
  type SavedChatVaultItem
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
  uploadedChat: [
    payload: {
      chatId: string
      key: string
      title: string
      updatedAt: string
      snapshot: ChatRecapSnapshot
    }
  ]
  deleteChat: [chatId: string, remoteAlso: boolean]
}>()

const { t, locale } = useI18n()
const vibration = useVibration()

const isUploadSheetOpen = ref(false)
const presetUploadChatId = ref("")
const copiedChatId = ref("")
const confirmDeleteChatId = ref("")
const isLocaleMenuOpen = ref(false)
const localeMenuRef = ref<HTMLElement | null>(null)

onClickOutside(localeMenuRef, () => {
  isLocaleMenuOpen.value = false
})

const hubEntries = computed<HubChatEntry[]>(() => {
  return props.vaultItems.map((vault) => ({
    vault,
    meta: props.chatMetaMap[vault.chatId] || null
  }))
})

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

const handleToggleLocaleMenu = () => {
  vibration.light()
  isLocaleMenuOpen.value = !isLocaleMenuOpen.value
}

const handleChooseLocale = (next: Locale) => {
  isLocaleMenuOpen.value = false
  if (locale.value === next) return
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
}) => {
  emit("uploadedChat", payload)
}

const handleCopyShareLink = async (chatId: string, key: string) => {
  const link = recapService.buildShareLink(chatId, key)
  try {
    await navigator.clipboard.writeText(link)
    vibration.success()
    copiedChatId.value = chatId
    setTimeout(() => {
      if (copiedChatId.value === chatId) copiedChatId.value = ""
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
  const canDeleteRemote = Boolean(entry.meta?.is_admin && entry.meta?.has_snapshot)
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
    <div class="mx-auto flex min-h-full max-w-md flex-col gap-5 px-5 pt-5 pb-10">
      <div class="flex items-center justify-between gap-3">
        <h1 class="font-display text-3xl leading-tight font-black tracking-tight">
          {{ t("hub.title") }}
        </h1>
        <div class="flex items-center gap-2">
          <div
            ref="localeMenuRef"
            class="relative"
          >
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.08] px-3 py-2 text-[11px] font-bold text-white/90 transition-colors hover:bg-white/[0.14] active:scale-[0.97]"
              :aria-expanded="isLocaleMenuOpen"
              aria-haspopup="listbox"
              aria-label="Language"
              @click="handleToggleLocaleMenu"
            >
              <span class="font-display">{{ currentShortLocale }}</span>
              <svg
                class="h-3 w-3 opacity-75 transition-transform duration-200"
                :class="isLocaleMenuOpen ? 'rotate-180' : ''"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M6 9l6 6 6-6"
                />
              </svg>
            </button>

            <Transition name="dropdown-pop">
              <div
                v-if="isLocaleMenuOpen"
                role="listbox"
                class="absolute right-0 z-30 mt-2 w-40 origin-top-right rounded-2xl border border-white/12 bg-[#132238]/95 p-1.5 shadow-2xl backdrop-blur-xl"
              >
                <button
                  v-for="opt in LOCALE_OPTIONS"
                  :key="opt.value"
                  type="button"
                  role="option"
                  :aria-selected="locale === opt.value"
                  class="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors"
                  :class="
                    locale === opt.value
                      ? 'bg-[#2aabee]/20 text-[#5cc8ff]'
                      : 'text-white/85 hover:bg-white/10 hover:text-white'
                  "
                  @click="() => handleChooseLocale(opt.value)"
                >
                  <span>{{ opt.label }}</span>
                  <span class="font-display text-[10px] font-extrabold opacity-65">
                    {{ opt.shortLabel }}
                  </span>
                </button>
              </div>
            </Transition>
          </div>
          <button
            type="button"
            class="font-display inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#2aabee] px-3.5 py-2 text-xs font-bold text-white shadow-lg transition-transform hover:bg-[#229ed9] active:scale-[0.97]"
            @click="() => handleOpenUploadModal()"
          >
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
            >
              <line
                x1="12"
                y1="5"
                x2="12"
                y2="19"
              />
              <line
                x1="5"
                y1="12"
                x2="19"
                y2="12"
              />
            </svg>
            <span>{{ t("hub.add") }}</span>
          </button>
        </div>
      </div>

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

      <section
        v-if="hubEntries.length > 0"
        class="flex flex-col gap-3.5"
      >
        <div
          v-for="entry in hubEntries"
          :key="entry.vault.chatId"
          class="rounded-[28px] bg-gradient-to-br from-[#1d7ce0] via-[#155db8] to-[#0d3b7d] p-5 shadow-2xl"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3.5">
              <UserAvatar
                kind="chat"
                :chat-id="entry.vault.chatId"
                :name="entry.meta?.title || entry.vault.title"
                size-class="w-13 h-13 rounded-2xl ring-2 ring-white/25"
                text-class="text-base"
              />
              <div class="min-w-0">
                <div class="font-display truncate text-lg leading-snug font-black">
                  {{ entry.meta?.title || entry.vault.title }}
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-white/80">
                  <span
                    v-if="entry.meta && !entry.meta.has_snapshot"
                    class="font-semibold text-amber-200"
                  >
                    {{ t("hub.snapshotMissing") }}
                  </span>
                  <span v-else-if="entry.meta?.updated_at || entry.vault.updatedAt">
                    {{
                      t("hub.updatedAt", {
                        date: formatUpdatedDate(entry.meta?.updated_at || entry.vault.updatedAt)
                      })
                    }}
                  </span>
                  <span v-else>{{ t("hub.readyToView") }}</span>
                </div>
              </div>
            </div>

            <span
              v-if="entry.meta?.is_admin"
              class="font-display shrink-0 rounded-full bg-[#ffeb3b] px-2.5 py-1 text-[10px] font-black tracking-wide text-[#0b2b5e] uppercase"
            >
              {{ t("hub.adminBadge") }}
            </span>
          </div>

          <div
            v-if="entry.meta?.has_snapshot !== false"
            class="mt-4 grid grid-cols-2 gap-2.5"
          >
            <button
              type="button"
              class="font-display cursor-pointer rounded-2xl bg-white py-3 text-xs font-bold text-[#0d3b7d] shadow-md transition-transform active:scale-[0.98] disabled:opacity-60"
              :disabled="props.openingChatId === entry.vault.chatId"
              @click="() => handleOpenStories(entry.vault.chatId)"
            >
              {{ t("hub.watch") }}
            </button>
            <button
              type="button"
              class="font-display cursor-pointer rounded-2xl bg-black/25 py-3 text-xs font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
              :disabled="props.openingChatId === entry.vault.chatId"
              @click="() => handleOpenSummary(entry.vault.chatId)"
            >
              {{ t("hub.list") }}
            </button>
          </div>

          <div
            class="mt-3 flex items-center justify-between gap-2 border-t border-white/15 pt-3 text-[11px]"
          >
            <button
              type="button"
              class="cursor-pointer rounded-full bg-white/12 px-2.5 py-1.5 font-semibold text-white hover:bg-white/20"
              @click="() => handleCopyShareLink(entry.vault.chatId, entry.vault.key)"
            >
              {{ copiedChatId === entry.vault.chatId ? t("hub.linkCopied") : t("hub.shareLink") }}
            </button>

            <div class="flex items-center gap-1.5">
              <button
                v-if="entry.meta?.is_admin"
                type="button"
                class="cursor-pointer rounded-full bg-white/12 px-2.5 py-1.5 font-semibold text-white hover:bg-white/20"
                @click="() => handleOpenUploadModal(entry.vault.chatId)"
              >
                {{ t("hub.update") }}
              </button>
              <button
                type="button"
                class="cursor-pointer rounded-full px-2.5 py-1.5 font-semibold transition-colors"
                :class="
                  confirmDeleteChatId === entry.vault.chatId
                    ? 'bg-red-500 text-white'
                    : 'bg-black/20 text-white/75 hover:text-white'
                "
                @click="() => handleDeleteClick(entry)"
              >
                {{
                  confirmDeleteChatId === entry.vault.chatId
                    ? entry.meta?.is_admin && entry.meta?.has_snapshot
                      ? t("hub.deleteFromServerConfirm")
                      : t("hub.removeConfirm")
                    : t("hub.delete")
                }}
              </button>
            </div>
          </div>
        </div>
      </section>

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

      <footer
        class="mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-[11px] text-white/45"
      >
        <a
          href="https://github.com/davidaganov/rechat"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-white/25 underline-offset-2 transition-colors hover:text-white"
        >
          GitHub · davidaganov/rechat
        </a>
        <span class="font-display font-bold text-white/60">ReChat</span>
      </footer>
    </div>

    <ChatUploadSheet
      :open="isUploadSheetOpen"
      :vault-items="props.vaultItems"
      :preset-chat-id="presetUploadChatId"
      @close="handleCloseUploadModal"
      @uploaded="handleUploaded"
      @open-chat="handleOpenStories"
    />
  </div>
</template>

<style scoped>
.dropdown-pop-enter-active,
.dropdown-pop-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.dropdown-pop-enter-from,
.dropdown-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.95);
}
</style>
