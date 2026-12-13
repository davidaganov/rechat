<script setup lang="ts">
import { getPublication, isLocalChat, readLocalGroup, saveLocalGroup } from "@/services/localRecaps"
import {
  Bot,
  Monitor,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  RefreshCw,
  FolderOpen,
  FileArchive,
  Plus,
  ArrowRight,
  ChevronDown
} from "@lucide/vue"
import { DialogTitle, SwitchRoot, SwitchThumb, ProgressRoot, ProgressIndicator } from "reka-ui"
import AppSheet from "@/components/ui/AppSheet.vue"
import AppDisclosure from "@/components/ui/AppDisclosure.vue"

import { botName } from "@/utils/bot"
import WebApp from "@twa-dev/sdk"
import { computed, nextTick, ref, shallowRef, watch } from "vue"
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
  localSaved: [item: SavedChatVaultItem]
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
const step = ref<"choose" | "files">("choose")
const heading = ref<HTMLElement>()
const uploadKind = ref<"group" | "dm" | "local">("group")
const isLoadingAdminChats = ref(false)
const adminChats = ref<ChatMeta[]>([])
const adminChatsError = ref("")
const selectedChatId = ref("")
const isUploading = ref(false)
const uploadProgress = ref<ExportParseProgress | null>(null)
const uploadError = ref("")
const excerpts = ref(false)
const isHtmlExportError = ref(false)
const uploadSuccessLink = ref("")
const uploadSuccessChatId = ref("")
const copiedSuccess = ref(false)
const folderInputRef = ref<HTMLInputElement | null>(null)
const archiveInputRef = ref<HTMLInputElement | null>(null)

const selectedChatTitle = computed(() => {
  if (uploadKind.value === "local") return t("upload.local")
  if (uploadKind.value === "dm")
    return (
      props.vaultItems.find((v) => v.chatId === selectedChatId.value)?.title || t("upload.kindDm")
    )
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

let requestId = 0
const loadAdminChats = async (checkId?: string) => {
  const request = ++requestId
  isLoadingAdminChats.value = true
  adminChatsError.value = ""
  try {
    const res = await recapService.getAdminChats(checkId)
    if (request === requestId) adminChats.value = res.chats || []
  } catch (err) {
    if (request === requestId)
      adminChatsError.value = translateError(err, "upload.loadAdminChatsFailed")
  } finally {
    if (request === requestId) isLoadingAdminChats.value = false
  }
}

const showStep = (next: "choose" | "files") => {
  step.value = next
  excerpts.value = false
  uploadError.value = ""
  isHtmlExportError.value = false
  void nextTick(() => heading.value?.focus())
}

const connecting = computed(() => isLocalChat(props.presetChatId))
const saved = shallowRef<ChatRecapSnapshot>()
const matchingGroup = computed(() => {
  const id = saved.value?.exportChatId
  if (!id || !/^-?[1-9]\d*$/.test(id)) return
  const matches = adminChats.value.filter((c) => normalizeExportChatId(id, c.id))
  return matches.length === 1 ? matches[0] : undefined
})
const refreshConnection = async () => {
  const localId = props.presetChatId
  uploadError.value = ""
  try {
    const data = await readLocalGroup(props.currentUser.id, localId)
    if (!props.open || props.presetChatId !== localId) return
    if (
      !data.exportChatId ||
      localId !== "local_" + data.exportChatId ||
      !/^-?[1-9]\d*$/.test(data.exportChatId)
    ) {
      uploadError.value = t("upload.unmatched")
      return
    }
    saved.value = data
    await loadAdminChats()
  } catch {
    uploadError.value = t("errors.openDecryptFailed")
  }
}

const resetState = (presetId: string) => {
  saved.value = undefined
  uploadSuccessLink.value = ""
  uploadSuccessChatId.value = ""
  uploadProgress.value = null
  copiedSuccess.value = false
  uploadKind.value = presetId.startsWith("dm_") ? "dm" : "group"
  selectedChatId.value = presetId
  adminChats.value = []
  adminChatsError.value = ""
  showStep(presetId ? "files" : "choose")
  if (connecting.value) void refreshConnection()
  else if (presetId && uploadKind.value === "group") void loadAdminChats(presetId)
}

const handleBack = () => {
  if (isUploading.value) return
  selectedChatId.value = ""
  showStep("choose")
}

const onGroupToggle = (open: boolean) => {
  if (open && !adminChats.value.length && !isLoadingAdminChats.value) void loadAdminChats()
}

const handleClose = () => {
  if (isUploading.value) return
  emit("close")
}

const handleSelectChat = (chatId = "") => {
  vibration.selection()
  selectedChatId.value = chatId
  uploadKind.value = chatId ? "group" : "dm"
  showStep("files")
}

const handleLocal = () => {
  vibration.selection()
  selectedChatId.value = ""
  uploadKind.value = "local"
  showStep("files")
}

const handleOpenAddBot = () => {
  const url = `https://t.me/${botName}?startgroup=setup`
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
  const expectedKind = uploadKind.value === "dm" ? "dm" : "group"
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
  vibration.success()
  emit("uploaded", {
    chatId: targetChatId,
    key,
    title,
    updatedAt: uploaded.updated_at,
    snapshot,
    kind: "group"
  })
  try {
    await navigator.clipboard.writeText(shareUrl)
  } catch {
    // Clipboard may require explicit click in WebView
  }
}

const publishLocal = async () => {
  const group = matchingGroup.value
  const data = saved.value
  if (!group || !data || isUploading.value || isLoadingAdminChats.value) return
  isUploading.value = true
  uploadError.value = ""
  try {
    const snapshot = structuredClone(data)
    if (!excerpts.value || !snapshot.excerptsEnabled) {
      snapshot.excerptsEnabled = false
      for (const slice of [snapshot.lifetime, ...Object.values(snapshot.yearly)]) {
        const hits = [...(slice.highlights ?? []), ...Object.values(slice.specials ?? {})]
        for (const user of Object.values(slice.users)) {
          if (user.best) hits.push(user.best)
          hits.push(...(user.otherHits ?? []))
        }
        for (const hit of hits) {
          if (hit.excerpt) hit.quoteHidden = true
          delete hit.excerpt
        }
      }
    }
    await runGroupUpload(group.id, snapshot)
  } catch (err) {
    uploadError.value = translateError(err, "upload.parseFailed")
  } finally {
    isUploading.value = false
  }
}

const runDmUpload = async (snapshot: ChatRecapSnapshot) => {
  const targetDmId = selectedChatId.value.startsWith("dm_") ? selectedChatId.value : generateDmId()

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
    const snapshot = await parseExportInWorker(
      { ...exportInput, excerpts: excerpts.value },
      (p) => {
        uploadProgress.value = p
      }
    )

    if (uploadKind.value === "local") {
      if (
        snapshot.exportChatId &&
        (await getPublication(props.currentUser.id, "local_" + snapshot.exportChatId))
      ) {
        uploadError.value = t("upload.revokeFirst")
        return
      }
      const item = await saveLocalGroup(
        props.currentUser.id,
        snapshot,
        snapshot.chatName || t("common.groupChat")
      ).catch(() => null)
      if (!item) {
        uploadError.value = t("upload.localError")
        return
      }
      vibration.success()
      emit("localSaved", item)
    } else if (uploadKind.value === "dm") {
      await runDmUpload(snapshot)
    } else {
      await runGroupUpload(targetChatId, snapshot)
    }
  } catch (err) {
    vibration.error()
    isHtmlExportError.value = err instanceof Error && err.message === "errors.htmlExportDetected"
    uploadError.value = translateError(err, "upload.parseFailed")
  } finally {
    excerpts.value = false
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
    if (!isOpen) {
      requestId++
      saved.value = undefined
      isLoadingAdminChats.value = false
      return
    }
    excerpts.value = false
    resetState(props.presetChatId)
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

  <AppSheet
    :open="props.open"
    :locked="isUploading"
    @close="handleClose"
  >
    <div class="mb-5 flex items-center gap-3">
      <button
        v-if="!connecting && step === 'files' && !uploadSuccessLink && !isUploading"
        type="button"
        class="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"
        :aria-label="t('upload.back')"
        @click="handleBack"
      >
        <ChevronLeft
          class="size-5"
          aria-hidden="true"
        />
      </button>
      <DialogTitle as-child>
        <h2
          ref="heading"
          tabindex="-1"
          class="font-display min-w-0 flex-1 text-lg font-bold outline-none"
        >
          {{
            t(
              uploadSuccessLink
                ? "upload.addedTitle"
                : isUploading
                  ? "upload.processing"
                  : connecting
                    ? "upload.connect"
                    : step === "choose"
                      ? "upload.pick"
                      : "upload.files"
            )
          }}
        </h2>
      </DialogTitle>
      <button
        v-if="!isUploading"
        type="button"
        class="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-white/80"
        :aria-label="t('common.close')"
        @click="handleClose"
      >
        <X
          class="size-5"
          aria-hidden="true"
        />
      </button>
    </div>
    <template v-if="uploadSuccessLink">
      <div class="mb-4 rounded-3xl border border-emerald-400/30 bg-emerald-500/15 p-5 text-center">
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
          <Check
            v-if="copiedSuccess"
            class="inline size-4"
          />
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

    <template v-else-if="connecting">
      <div class="space-y-4">
        <div class="rounded-2xl bg-white/5 p-4">
          <h3 class="text-lg font-bold break-words">
            {{ matchingGroup?.title || saved?.chatName || selectedChatTitle }}
          </h3>
          <p class="mt-1 text-sm text-white/75">{{ t("upload.connectHint") }}</p>
        </div>
        <p
          v-if="uploadError || adminChatsError"
          role="alert"
          class="text-red-200"
        >
          {{ uploadError || adminChatsError }}
        </p>
        <p v-if="isLoadingAdminChats || (!saved && !uploadError)">{{ t("upload.checking") }}</p>
        <template v-else-if="matchingGroup">
          <label
            v-if="saved?.excerptsEnabled"
            class="flex items-center gap-3 text-sm"
          >
            <input
              v-model="excerpts"
              type="checkbox"
              class="size-5 shrink-0"
              :disabled="isUploading"
            />
            {{ t("upload.quotes") }}
          </label>
          <p
            v-if="excerpts"
            class="text-sm text-white/80"
          >
            {{ t("extra.consent") }}
          </p>
          <p
            v-if="saved?.excerptsEnabled && !excerpts"
            class="text-sm text-amber-200"
          >
            {{ t("upload.dropQuotes") }}
          </p>
          <p
            v-if="matchingGroup.has_snapshot"
            class="text-sm text-amber-200"
          >
            {{ t("upload.replaceHint") }}
          </p>
          <button
            class="w-full rounded-full bg-sky-300 p-3 font-bold text-slate-950 disabled:opacity-60"
            :disabled="isUploading"
            @click="publishLocal"
          >
            {{
              t(
                isUploading
                  ? "upload.processing"
                  : matchingGroup.has_snapshot
                    ? "upload.replace"
                    : "upload.publish"
              )
            }}
          </button>
        </template>
        <template v-else-if="saved">
          <p class="text-sm">{{ t("upload.connectSteps") }}</p>
          <button
            class="w-full rounded-full bg-sky-300 p-3 font-bold text-slate-950"
            @click="handleOpenAddBot"
          >
            {{ t("upload.addBotButton") }}
          </button>
          <button
            class="w-full py-2 font-semibold text-sky-300"
            @click="refreshConnection"
          >
            <RefreshCw class="mr-1 inline size-4" />
            {{ t("upload.refreshList") }}
          </button>
        </template>
      </div>
    </template>
    <template v-else>
      <div
        v-if="!isUploading"
        class="mb-5 flex gap-1.5"
        aria-hidden="true"
      >
        <span class="h-1 flex-1 rounded-full bg-[#56c5ff]" />
        <span
          class="h-1 flex-1 rounded-full"
          :class="step === 'files' ? 'bg-[#56c5ff]' : 'bg-white/10'"
        />
      </div>
      <div
        v-if="step === 'choose'"
        class="space-y-3"
      >
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-2xl bg-white/[0.06] p-3 text-left"
          @click="handleLocal"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-full bg-teal-400/20 text-teal-200"
          >
            <Monitor
              aria-hidden="true"
              class="size-5"
            />
          </span>
          <span class="flex-1">
            <b>{{ t("upload.local") }}</b>
            <span class="mt-1 block text-sm leading-snug text-white/75">
              {{ t("upload.localHint") }}
            </span>
          </span>
          <ChevronRight
            aria-hidden="true"
            class="size-4 text-white/60"
          />
        </button>
        <AppDisclosure
          @update:open="onGroupToggle"
          class="rounded-2xl bg-white/[0.06] px-3 [&>button]:gap-3 [&>button]:py-3"
        >
          <template #title>
            <span
              class="grid size-10 shrink-0 place-items-center rounded-full bg-sky-400/20 text-sky-200"
            >
              <Bot
                aria-hidden="true"
                class="size-5"
              />
            </span>
            <span class="flex-1">
              <b>{{ t("upload.shared") }}</b>
              <span class="mt-1 block text-sm leading-snug font-normal text-white/75">
                {{ t("upload.sharedHint") }}
              </span>
            </span>
          </template>
          <div class="space-y-3 pb-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold text-white/70">{{ t("upload.groups") }}</h3>
              <button
                type="button"
                class="py-2 text-sm font-semibold text-[#65caff]"
                :disabled="isLoadingAdminChats"
                @click="() => loadAdminChats()"
              >
                <RefreshCw
                  aria-hidden="true"
                  class="mr-1 inline size-3.5"
                  :class="{ 'animate-spin': isLoadingAdminChats }"
                />
                {{ t(isLoadingAdminChats ? "upload.checking" : "upload.refreshList") }}
              </button>
            </div>
            <div
              v-if="isLoadingAdminChats && !adminChats.length"
              class="h-16 animate-pulse rounded-2xl bg-white/5"
            />
            <div
              v-if="adminChats.length"
              class="max-h-[35vh] divide-y divide-white/10 overflow-y-auto rounded-2xl bg-white/[0.06]"
            >
              <button
                v-for="chat in adminChats"
                :key="chat.id"
                type="button"
                class="flex w-full items-center gap-3 p-3 text-left hover:bg-white/5"
                @click="() => handleSelectChat(chat.id)"
              >
                <UserAvatar
                  kind="chat"
                  :chat-id="chat.id"
                  :name="chat.title"
                  size-class="size-10"
                />
                <span class="min-w-0 flex-1 truncate font-bold">{{ chat.title }}</span>
                <span
                  v-if="chat.has_snapshot"
                  class="text-xs text-white/60"
                >
                  {{ t("hub.update") }}
                </span>
                <ChevronRight
                  class="size-5 shrink-0 text-white/55"
                  aria-hidden="true"
                />
              </button>
            </div>
            <p
              v-if="adminChatsError"
              role="alert"
              class="text-sm text-red-200"
            >
              {{ adminChatsError }}
            </p>
            <button
              v-if="!adminChats.length && !isLoadingAdminChats"
              type="button"
              class="w-full rounded-2xl bg-[#56c5ff] p-4 font-bold text-[#081c31]"
              @click="handleOpenAddBot"
            >
              <Plus
                class="mr-1 inline size-4"
                aria-hidden="true"
              />
              {{ t("upload.addBotButton") }}
            </button>
            <AppDisclosure class="text-sm text-[#65caff]">
              <template #title>
                {{ t("upload.missing") }}
              </template>
              <div class="space-y-2 rounded-2xl bg-black/20 p-3">
                <button
                  v-if="adminChats.length"
                  class="font-bold text-[#65caff]"
                  @click="handleOpenAddBot"
                >
                  <Plus
                    class="mr-1 inline size-4"
                    aria-hidden="true"
                  />
                  {{ t("upload.addBotButton") }}
                </button>
                <p>
                  {{ t("upload.command") }}
                  <code class="break-all text-white select-all">/start@{{ botName }}</code>
                </p>
                <p>{{ t("upload.supergroupHint") }}</p>
              </div>
            </AppDisclosure>
          </div>
        </AppDisclosure>
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-2xl bg-white/[0.06] p-3 text-left font-bold"
          @click="() => handleSelectChat()"
        >
          <span
            class="grid size-10 place-items-center rounded-full bg-violet-400/20 text-violet-200"
          >
            <MessageCircle
              class="size-5"
              aria-hidden="true"
            />
          </span>
          <span class="flex-1">{{ t("upload.kindDm") }}</span>
          <ChevronRight
            class="size-5 shrink-0 text-white/55"
            aria-hidden="true"
          />
        </button>
      </div>
      <template v-else-if="!isUploading">
        <div class="flex items-center gap-3">
          <UserAvatar
            v-if="uploadKind === 'group'"
            kind="chat"
            :chat-id="selectedChatId"
            :name="selectedChatTitle"
            size-class="size-10"
          />
          <div class="min-w-0">
            <h3 class="truncate font-bold">{{ selectedChatTitle }}</h3>
            <p class="text-sm text-white/70">Telegram Desktop · JSON</p>
          </div>
        </div>
        <p
          v-if="uploadKind !== 'group'"
          class="mt-2 text-sm text-white/75"
        >
          {{ t(uploadKind === "local" ? "upload.localNote" : "upload.dmPrivacyNote") }}
        </p>
        <AppDisclosure
          class="my-3 rounded-2xl bg-white/[0.06] px-4 text-sm [&>button]:text-[#70cfff]"
        >
          <template #title>
            {{ t("upload.how") }}
          </template>
          <ol class="list-decimal space-y-2 pb-4 pl-4 text-white/85">
            <li>{{ t("upload.guide1") }}</li>
            <li>{{ t("upload.guide2") }}</li>
            <li>{{ t("upload.guide3") }}</li>
          </ol>
        </AppDisclosure>
        <div class="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold">
          <label
            for="upload-excerpts"
            class="flex-1 cursor-pointer py-2"
          >
            {{ t("upload.quotes") }}
          </label>
          <SwitchRoot
            id="upload-excerpts"
            v-model="excerpts"
            class="flex w-11 shrink-0 rounded-full bg-white/20 p-0.5 transition-colors data-[state=checked]:bg-sky-500"
          >
            <SwitchThumb
              class="size-5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-5"
            />
          </SwitchRoot>
        </div>
        <p
          v-if="excerpts"
          role="status"
          class="text-sm leading-relaxed text-white/80"
        >
          {{ t(uploadKind === "local" ? "upload.localQuotes" : "extra.consent") }}
        </p>
      </template>
      <div
        v-if="isUploading && uploadProgress"
        role="status"
        class="mb-4 rounded-2xl border border-[#5cc8ff]/30 bg-[#2aabee]/15 p-4"
      >
        <div class="mb-2 flex items-center justify-between text-xs font-semibold">
          <span>{{ progressLabel }}</span>
          <span>{{ uploadProgress.percent }}%</span>
        </div>
        <ProgressRoot
          :model-value="uploadProgress.percent"
          :aria-label="progressLabel"
          class="h-2 w-full overflow-hidden rounded-full bg-black/35"
        >
          <ProgressIndicator
            class="h-full bg-[#5cc8ff] transition-all duration-200"
            :style="{ width: `${uploadProgress.percent}%` }"
          />
        </ProgressRoot>
      </div>

      <div
        v-if="uploadError"
        role="alert"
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
          <span class="rounded-md bg-white/10 px-2 py-0.5 text-white/60 line-through">HTML</span>
          <span class="text-white/50"><ArrowRight class="size-4" /></span>
          <span
            class="font-display rounded-md bg-[#2aabee]/25 px-2 py-0.5 font-bold text-[#5cc8ff]"
          >
            JSON
            <ChevronDown class="inline size-3" />
          </span>
        </div>
      </div>

      <div
        v-if="step === 'files' && !isUploading"
        class="mt-4 flex flex-col gap-1"
      >
        <button
          type="button"
          class="font-display flex-1 cursor-pointer rounded-full bg-[#56c5ff] py-3.5 text-sm font-bold text-[#081c31] shadow-lg transition-transform active:scale-[0.98] disabled:opacity-50"
          :disabled="isUploading || (uploadKind === 'group' && !selectedChatId)"
          @click="handleTriggerFolderPicker"
        >
          <FolderOpen
            class="mr-2 inline size-5"
            aria-hidden="true"
          />
          {{ t("upload.chooseFolder") }}
        </button>
        <button
          type="button"
          class="rounded-full py-3 text-sm font-semibold text-[#70cfff] hover:bg-white/5"
          :disabled="isUploading || (uploadKind === 'group' && !selectedChatId)"
          @click="handleTriggerArchivePicker"
        >
          <FileArchive
            class="mr-1 inline size-4"
            aria-hidden="true"
          />
          {{ t("upload.zip") }}
        </button>
      </div>
    </template>
  </AppSheet>
</template>
