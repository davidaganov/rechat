<script setup lang="ts">
import WebApp from "@twa-dev/sdk"
import { computed, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import { translateError } from "@/i18n"
import {
  extractFilesFromSelection,
  isArchiveFileName,
  isUnsupportedArchiveFileName,
  normalizeExportChatId,
  parseExportInWorker
} from "@/services/exportParser.service"
import { recapService } from "@/services/recap.service"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type {
  ChatMeta,
  ChatRecapSnapshot,
  ExportParseInput,
  ExportParseProgress,
  SavedChatVaultItem,
  TelegramUserInfo
} from "@/types"
import { encryptSnapshot, generateChatKey, generateDmId, hashDmParticipant } from "@/utils/crypto"
import { formatNumber } from "@/utils/recap.utils"

const props = withDefaults(
  defineProps<{
    open: boolean
    vaultItems: SavedChatVaultItem[]
    currentUser: TelegramUserInfo
    presetChatId?: string
  }>(),
  {
    presetChatId: ""
  }
)

const emit = defineEmits<{
  close: []
  uploaded: [
    payload: {
      chatId: string
      key: string
      title: string
      updatedAt: string
      snapshot: ChatRecapSnapshot
      kind: "group" | "dm"
    }
  ]
  openChat: [chatId: string]
}>()

const { t } = useI18n()
const vibration = useVibration()
const uploadKind = ref<"group" | "dm">("group")
const isLoadingAdminChats = ref(false)
const adminChats = ref<ChatMeta[]>([])
const adminChatsError = ref("")
const selectedChatId = ref("")
const isUploading = ref(false)
const uploadProgress = ref<ExportParseProgress | null>(null)
const uploadError = ref("")
const isHtmlExportError = ref(false)
const uploadSuccessLink = ref("")
const uploadSuccessChatId = ref("")
const copiedSuccess = ref(false)
const folderInputRef = ref<HTMLInputElement | null>(null)
const archiveInputRef = ref<HTMLInputElement | null>(null)

const selectedChatTitle = computed(() => {
  const match = adminChats.value.find((c) => c.id === selectedChatId.value)
  if (match) return match.title
  const fromVault = props.vaultItems.find((v) => v.chatId === selectedChatId.value)
  return fromVault?.title || t("common.groupChat")
})

const progressLabel = computed(() => {
  if (!uploadProgress.value) return t("upload.progressPreparing")
  const { phase, messagesProcessed } = uploadProgress.value
  if (phase === "parsing") {
    return t("upload.progressParsing", { count: formatNumber(messagesProcessed) })
  }
  if (phase === "stickers") return t("upload.progressStickers")
  if (phase === "encrypting") return t("upload.progressEncrypting")
  return t("upload.progressUploading")
})

const loadAdminChats = async (checkId?: string) => {
  isLoadingAdminChats.value = true
  adminChatsError.value = ""
  try {
    const res = await recapService.getAdminChats(checkId || undefined)
    adminChats.value = res.chats || []
    if (checkId && adminChats.value.some((c) => c.id === checkId)) {
      selectedChatId.value = checkId
    } else if (!selectedChatId.value && adminChats.value.length > 0) {
      selectedChatId.value = adminChats.value[0].id
    }
  } catch (err) {
    adminChatsError.value = translateError(err, "upload.loadAdminChatsFailed")
  } finally {
    isLoadingAdminChats.value = false
  }
}

const resetState = (presetId: string) => {
  uploadError.value = ""
  isHtmlExportError.value = false
  uploadSuccessLink.value = ""
  uploadSuccessChatId.value = ""
  uploadProgress.value = null
  copiedSuccess.value = false
  uploadKind.value = presetId.startsWith("dm_") ? "dm" : "group"
  selectedChatId.value = presetId.startsWith("dm_") ? "" : presetId
  void loadAdminChats(presetId.startsWith("dm_") ? undefined : presetId)
}

const handleSwitchUploadKind = (kind: "group" | "dm") => {
  if (isUploading.value || uploadKind.value === kind) return
  vibration.selection()
  uploadKind.value = kind
  uploadError.value = ""
}

const handleClose = () => {
  if (isUploading.value) return
  emit("close")
}

const handleRefreshChats = () => {
  void loadAdminChats(selectedChatId.value)
}

const handleSelectChat = (chatId: string) => {
  vibration.selection()
  selectedChatId.value = chatId
}

const handleOpenAddBot = () => {
  const url = "https://t.me/tg_rechat_bot?startgroup=setup"
  try {
    WebApp.openTelegramLink(url)
  } catch {
    window.open(url, "_blank", "noopener")
  }
}

const handleTriggerFolderPicker = () => {
  uploadError.value = ""
  isHtmlExportError.value = false
  folderInputRef.value?.click()
}

const handleTriggerArchivePicker = () => {
  uploadError.value = ""
  isHtmlExportError.value = false
  archiveInputRef.value?.click()
}

const buildExportInput = (selection: FileList): ExportParseInput | null => {
  const expectedKind = uploadKind.value
  const currentUserId = props.currentUser.id || undefined
  if (selection.length === 1) {
    const single = selection[0]
    if (isArchiveFileName(single.name)) {
      return { kind: "zip", expectedKind, currentUserId, archiveFile: single }
    }
    if (isUnsupportedArchiveFileName(single.name)) {
      uploadError.value = t("upload.onlyZipError")
      return null
    }
  }

  const { resultFile, mediaFiles, hasHtmlExport } = extractFilesFromSelection(selection)
  if (!resultFile) {
    if (hasHtmlExport) {
      isHtmlExportError.value = true
      uploadError.value = t("errors.htmlExportDetected")
    } else {
      uploadError.value = t("upload.noResultJsonError")
    }
    return null
  }
  return { kind: "folder", expectedKind, currentUserId, resultFile, mediaFiles }
}

const runGroupUpload = async (targetChatId: string, snapshot: ChatRecapSnapshot) => {
  if (snapshot.exportChatId && !normalizeExportChatId(snapshot.exportChatId, targetChatId)) {
    uploadProgress.value = null
    uploadError.value = t("upload.wrongChatError", {
      name: snapshot.chatName || snapshot.exportChatId
    })
    return
  }

  uploadProgress.value = {
    phase: "encrypting",
    percent: 93,
    messagesProcessed: snapshot.lifetime.group.summary.total_messages
  }

  const existingVault = props.vaultItems.find((v) => v.chatId === targetChatId)
  const key = existingVault?.key || generateChatKey()
  const encrypted = await encryptSnapshot(snapshot, key)

  uploadProgress.value = {
    phase: "uploading",
    percent: 97,
    messagesProcessed: snapshot.lifetime.group.summary.total_messages
  }

  const title = snapshot.chatName || selectedChatTitle.value
  const uploaded = await recapService.uploadEncryptedSnapshot(targetChatId, {
    ...encrypted,
    chat_title: title
  })

  const shareUrl = recapService.buildShareLink(targetChatId, key, "group")
  uploadSuccessLink.value = shareUrl
  uploadSuccessChatId.value = targetChatId
  try {
    await navigator.clipboard.writeText(shareUrl)
  } catch {
    // Clipboard may require explicit click in WebView
  }
  vibration.success()
  emit("uploaded", {
    chatId: targetChatId,
    key,
    title,
    updatedAt: uploaded.updated_at,
    snapshot,
    kind: "group"
  })
}

const runDmUpload = async (snapshot: ChatRecapSnapshot) => {
  const targetDmId = props.presetChatId?.startsWith("dm_") ? props.presetChatId : generateDmId()

  const rawIds = new Set<string>()
  if (props.currentUser.id > 0) rawIds.add(String(props.currentUser.id))
  for (const p of snapshot.dmParticipants || []) {
    const digits = p.userId.startsWith("user") ? p.userId.slice(4) : p.userId
    if (/^\d+$/.test(digits)) rawIds.add(digits)
  }
  if (/^\d+$/.test(snapshot.exportChatId || "")) {
    rawIds.add(snapshot.exportChatId)
  }

  const participantHashes = await Promise.all(
    [...rawIds].slice(0, 2).map((uid) => hashDmParticipant(targetDmId, uid))
  )

  uploadProgress.value = {
    phase: "encrypting",
    percent: 93,
    messagesProcessed: snapshot.lifetime.group.summary.total_messages
  }

  const existingVault = props.vaultItems.find((v) => v.chatId === targetDmId)
  const key = existingVault?.key || generateChatKey()
  const encrypted = await encryptSnapshot(snapshot, key)

  uploadProgress.value = {
    phase: "uploading",
    percent: 97,
    messagesProcessed: snapshot.lifetime.group.summary.total_messages
  }

  const uploaded = await recapService.uploadDmSnapshot(targetDmId, {
    ...encrypted,
    participant_hashes: participantHashes
  })

  const participants = snapshot.dmParticipants || []
  const title =
    participants.length >= 2
      ? participants.map((p) => p.name).join(" × ")
      : snapshot.chatName || t("hub.dmBadge")

  const shareUrl = recapService.buildShareLink(targetDmId, key, "dm")
  uploadSuccessLink.value = shareUrl
  uploadSuccessChatId.value = targetDmId
  try {
    await navigator.clipboard.writeText(shareUrl)
  } catch {
    // Clipboard may require explicit click in WebView
  }
  vibration.success()
  emit("uploaded", {
    chatId: targetDmId,
    key,
    title,
    updatedAt: uploaded.updated_at,
    snapshot,
    kind: "dm"
  })
}

const runUploadPipeline = async (selection: FileList) => {
  const targetChatId = selectedChatId.value
  if (uploadKind.value === "group" && !targetChatId) {
    uploadError.value = t("upload.selectChatFirst")
    return
  }

  const exportInput = buildExportInput(selection)
  if (!exportInput) return

  isUploading.value = true
  uploadError.value = ""
  isHtmlExportError.value = false
  uploadProgress.value = { phase: "parsing", percent: 5, messagesProcessed: 0 }

  try {
    const snapshot = await parseExportInWorker(exportInput, (p) => {
      uploadProgress.value = p
    })

    if (uploadKind.value === "dm") {
      await runDmUpload(snapshot)
    } else {
      await runGroupUpload(targetChatId, snapshot)
    }
  } catch (err) {
    vibration.error()
    isHtmlExportError.value = err instanceof Error && err.message === "errors.htmlExportDetected"
    uploadError.value = translateError(err, "upload.parseFailed")
  } finally {
    isUploading.value = false
  }
}

const handleFilesPicked = (event: Event) => {
  if (!(event.target instanceof HTMLInputElement)) return
  const input = event.target
  if (!input.files || input.files.length === 0) return
  void runUploadPipeline(input.files)
  input.value = ""
}

const handleCopySuccessLink = async () => {
  if (!uploadSuccessLink.value) return
  try {
    await navigator.clipboard.writeText(uploadSuccessLink.value)
    vibration.success()
    copiedSuccess.value = true
    setTimeout(() => {
      copiedSuccess.value = false
    }, 2000)
  } catch {
    window.prompt(t("upload.copyPrompt"), uploadSuccessLink.value)
  }
}

const handleOpenUploaded = () => {
  if (!uploadSuccessChatId.value) return
  const target = uploadSuccessChatId.value
  emit("close")
  emit("openChat", target)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetState(props.presetChatId)
    }
  },
  { immediate: true }
)
</script>

<template>
  <input
    ref="folderInputRef"
    type="file"
    webkitdirectory
    multiple
    class="hidden"
    @change="handleFilesPicked"
  />
  <input
    ref="archiveInputRef"
    type="file"
    accept=".zip,application/zip,application/x-zip-compressed"
    class="hidden"
    @change="handleFilesPicked"
  />

  <Teleport to="body">
    <Transition
      name="sheet-fade"
      :duration="320"
    >
      <div
        v-if="props.open"
        class="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
        @click.self="handleClose"
      >
        <div
          class="sheet-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[30px] bg-[#132238] p-6 pb-8 text-white shadow-2xl"
        >
          <div class="mb-4 flex items-center justify-between">
            <h2 class="font-display text-lg font-bold">{{ t("upload.title") }}</h2>
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80"
              :aria-label="t('common.close')"
              @click="handleClose"
            >
              ✕
            </button>
          </div>

          <template v-if="uploadSuccessLink">
            <div
              class="mb-4 rounded-3xl border border-emerald-400/30 bg-emerald-500/15 p-5 text-center"
            >
              <div class="font-display mb-1.5 text-lg font-black text-emerald-300">
                {{ t("upload.addedTitle") }}
              </div>
              <p class="mb-3 text-xs leading-relaxed text-white/80">
                {{ t("upload.addedDesc") }}
              </p>
              <div
                class="mb-3 rounded-xl bg-black/35 p-2.5 font-mono text-[11px] break-all text-white/85 select-all"
              >
                {{ uploadSuccessLink }}
              </div>
              <button
                type="button"
                class="font-display mb-2 w-full cursor-pointer rounded-2xl bg-[#2aabee] py-3 text-xs font-bold text-white"
                @click="handleCopySuccessLink"
              >
                {{ copiedSuccess ? t("common.copiedCheck") : t("upload.copy") }}
              </button>
              <button
                type="button"
                class="font-display w-full cursor-pointer rounded-2xl bg-white py-3 text-xs font-bold text-[#0d192b]"
                @click="handleOpenUploaded"
              >
                {{ t("upload.openRecap") }}
              </button>
            </div>
          </template>

          <template v-else>
            <div class="mb-4 grid grid-cols-2 rounded-2xl bg-black/30 p-1 text-xs font-bold">
              <button
                type="button"
                class="cursor-pointer rounded-xl py-2 transition-colors"
                :class="uploadKind === 'group' ? 'bg-white text-[#0d192b]' : 'text-white/75'"
                @click="() => handleSwitchUploadKind('group')"
              >
                {{ t("upload.kindGroup") }}
              </button>
              <button
                type="button"
                class="cursor-pointer rounded-xl py-2 transition-colors"
                :class="uploadKind === 'dm' ? 'bg-white text-[#0d192b]' : 'text-white/75'"
                @click="() => handleSwitchUploadKind('dm')"
              >
                {{ t("upload.kindDm") }}
              </button>
            </div>

            <div
              v-if="uploadKind === 'group'"
              class="mb-4"
            >
              <div class="mb-2 flex items-center justify-between">
                <span class="text-xs font-bold tracking-wider text-white/60 uppercase">
                  {{ t("upload.step1") }}
                </span>
                <button
                  type="button"
                  class="cursor-pointer text-[11px] font-semibold text-[#5cc8ff]"
                  @click="handleRefreshChats"
                >
                  {{ isLoadingAdminChats ? t("upload.checking") : t("upload.refreshList") }}
                </button>
              </div>

              <div
                v-if="adminChats.length > 0"
                class="flex flex-col gap-2"
              >
                <div class="flex max-h-40 flex-col gap-2 overflow-y-auto pr-1">
                  <button
                    v-for="chat in adminChats"
                    :key="chat.id"
                    type="button"
                    class="flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors"
                    :class="
                      selectedChatId === chat.id
                        ? 'border-[#5cc8ff] bg-[#2aabee]/20'
                        : 'border-white/10 bg-black/25 hover:bg-black/35'
                    "
                    @click="() => handleSelectChat(chat.id)"
                  >
                    <UserAvatar
                      kind="chat"
                      :chat-id="chat.id"
                      :name="chat.title"
                      size-class="w-9 h-9 rounded-xl"
                      text-class="text-xs"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="font-display truncate text-sm font-bold">{{ chat.title }}</div>
                      <div class="text-[11px] text-white/55">
                        {{
                          chat.has_snapshot
                            ? t("upload.hasSnapshotUpdate")
                            : t("upload.readyToUpload")
                        }}
                      </div>
                    </div>
                  </button>
                </div>
                <div class="text-[11px] leading-snug text-white/50">
                  {{ t("upload.noOtherChatHint") }}
                  <code class="text-white/75">/start@tg_rechat_bot</code>
                  {{ t("upload.orInline") }}
                  <button
                    type="button"
                    class="cursor-pointer font-semibold text-[#5cc8ff] underline"
                    @click="handleOpenAddBot"
                  >
                    {{ t("upload.addBotInline") }}
                  </button>
                  .
                </div>
              </div>

              <div
                v-else-if="isLoadingAdminChats"
                class="h-[62px] animate-pulse rounded-2xl bg-white/[0.06]"
              />

              <div
                v-else
                class="rounded-2xl bg-black/25 p-3.5 text-xs leading-relaxed text-white/80"
              >
                <div>
                  {{ t("upload.emptyHintLead") }}
                  <b class="text-white">@tg_rechat_bot</b>
                  {{ t("upload.emptyHintMid") }}
                  <code class="text-white">/start@tg_rechat_bot</code>
                  {{ t("upload.emptyHintTail") }}
                </div>
                <div class="mt-1 text-[11px] text-white/55">
                  {{ t("upload.supergroupHint") }}
                </div>
                <button
                  type="button"
                  class="mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#5cc8ff] hover:bg-white/15"
                  @click="handleOpenAddBot"
                >
                  {{ t("upload.addBotButton") }}
                </button>
                <div
                  v-if="adminChatsError"
                  class="mt-1.5 text-red-300"
                >
                  {{ adminChatsError }}
                </div>
              </div>
            </div>

            <div
              v-if="uploadKind === 'dm'"
              class="mb-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-white/85"
            >
              {{ t("upload.dmPrivacyNote") }}
            </div>

            <div class="mb-4">
              <div class="mb-2 text-xs font-bold tracking-wider text-white/60 uppercase">
                {{ uploadKind === "dm" ? t("upload.stepDmExport") : t("upload.step2") }}
              </div>
              <div class="flex flex-col gap-2 rounded-2xl bg-black/25 p-3.5 text-xs text-white/80">
                <div>
                  • {{ t("upload.formatLabel") }}
                  <b class="text-white">JSON</b>
                  {{ t("upload.formatHint") }}
                </div>
                <div>
                  • {{ t("upload.stickersHintLead") }}
                  <b class="text-white">{{ t("upload.stickersHintAccent") }}</b>
                  {{ t("upload.stickersHintTail") }}
                </div>
              </div>
            </div>

            <div
              v-if="isUploading && uploadProgress"
              class="mb-4 rounded-2xl border border-[#5cc8ff]/30 bg-[#2aabee]/15 p-4"
            >
              <div class="mb-2 flex items-center justify-between text-xs font-semibold">
                <span>{{ progressLabel }}</span>
                <span>{{ uploadProgress.percent }}%</span>
              </div>
              <div class="h-2 w-full overflow-hidden rounded-full bg-black/35">
                <div
                  class="h-full bg-[#5cc8ff] transition-all duration-200"
                  :style="{ width: `${uploadProgress.percent}%` }"
                />
              </div>
            </div>

            <div
              v-if="uploadError"
              class="mb-3 rounded-2xl border p-3.5 text-xs leading-relaxed"
              :class="
                isHtmlExportError
                  ? 'border-amber-400/35 bg-amber-500/15 text-amber-100'
                  : 'border-red-400/35 bg-red-500/20 text-red-100'
              "
            >
              <div>{{ uploadError }}</div>
              <div
                v-if="isHtmlExportError"
                class="mt-2.5 flex items-center gap-1.5 rounded-xl bg-black/30 px-3 py-2 text-[11px] text-white/85"
              >
                <span class="text-white/60">{{ t("upload.formatLabel") }}</span>
                <span class="rounded-md bg-white/10 px-2 py-0.5 text-white/60 line-through">
                  HTML
                </span>
                <span class="text-white/50">→</span>
                <span
                  class="font-display rounded-md bg-[#2aabee]/25 px-2 py-0.5 font-bold text-[#5cc8ff]"
                >
                  JSON ⌄
                </span>
              </div>
            </div>

            <div class="flex gap-2.5">
              <button
                type="button"
                class="font-display flex-1 cursor-pointer rounded-full bg-[#2aabee] py-3.5 text-sm font-bold text-white shadow-lg transition-transform active:scale-[0.98] disabled:opacity-50"
                :disabled="isUploading || (uploadKind === 'group' && !selectedChatId)"
                @click="handleTriggerFolderPicker"
              >
                {{ t("upload.chooseFolder") }}
              </button>
              <button
                type="button"
                class="font-display flex-1 cursor-pointer rounded-full border border-white/15 bg-white/10 py-3.5 text-sm font-bold text-white transition-transform hover:bg-white/15 active:scale-[0.98] disabled:opacity-50"
                :disabled="isUploading || (uploadKind === 'group' && !selectedChatId)"
                @click="handleTriggerArchivePicker"
              >
                {{ t("upload.archive") }}
              </button>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-fade-enter-active,
.sheet-fade-leave-active {
  transition: opacity 0.28s ease;
}

.sheet-fade-enter-active .sheet-panel,
.sheet-fade-leave-active .sheet-panel {
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}

.sheet-fade-enter-from .sheet-panel,
.sheet-fade-leave-to .sheet-panel {
  transform: translateY(100%);
}
</style>
