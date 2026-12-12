<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import RechatLogo from "@/components/ui/RechatLogo.vue";
import UserAvatar from "@/components/ui/UserAvatar.vue";
import {
  extractFilesFromSelection,
  normalizeExportChatId,
  parseExportInWorker,
} from "@/services/exportParser.service";
import { recapService } from "@/services/recap.service";
import type {
  ChatMeta,
  ChatRecapSnapshot,
  ExportParseProgress,
  SavedChatVaultItem,
} from "@/types";
import { encryptSnapshot, generateChatKey } from "@/utils/crypto";
import { applyTelegramChromeColors } from "@/utils/telegramTheme";

interface HubChatEntry {
  vault: SavedChatVaultItem;
  meta: (ChatMeta & { is_admin?: boolean }) | null;
}

const props = withDefaults(
  defineProps<{
    vaultItems: SavedChatVaultItem[];
    chatMetaMap: Record<string, ChatMeta & { is_admin?: boolean }>;
    openingChatId: string;
    initialUploadChatId?: string;
    bannerError?: string;
    bannerInfo?: string;
  }>(),
  {
    initialUploadChatId: "",
    bannerError: "",
    bannerInfo: "",
  },
);

const emit = defineEmits<{
  openChat: [chatId: string, view: "stories" | "summary"];
  uploadedChat: [
    payload: {
      chatId: string;
      key: string;
      title: string;
      updatedAt: string;
      snapshot: ChatRecapSnapshot;
    },
  ];
  deleteChat: [chatId: string, remoteAlso: boolean];
}>();

const isAddModalOpen = ref(false);
const isLoadingAdminChats = ref(false);
const adminChats = ref<ChatMeta[]>([]);
const adminChatsError = ref("");
const selectedChatId = ref("");

const isUploading = ref(false);
const uploadProgress = ref<ExportParseProgress | null>(null);
const uploadError = ref("");
const uploadSuccessLink = ref("");
const uploadSuccessChatId = ref("");

const copiedChatId = ref("");
const confirmDeleteChatId = ref("");
const folderInputRef = ref<HTMLInputElement | null>(null);

const hubEntries = computed<HubChatEntry[]>(() => {
  return props.vaultItems.map((vault) => ({
    vault,
    meta: props.chatMetaMap[vault.chatId] || null,
  }));
});

const effectiveUploadChatId = computed(() => selectedChatId.value);

const effectiveUploadChatTitle = computed(() => {
  const match = adminChats.value.find((c) => c.id === effectiveUploadChatId.value);
  if (match) return match.title;
  const fromVault = props.vaultItems.find((v) => v.chatId === effectiveUploadChatId.value);
  return fromVault?.title || "Групповой чат";
});

const progressLabel = computed(() => {
  if (!uploadProgress.value) return "Подготовка...";
  const { phase, messagesProcessed } = uploadProgress.value;
  if (phase === "parsing") {
    return `Читаем сообщения локально: ${messagesProcessed.toLocaleString("ru-RU")}...`;
  }
  if (phase === "stickers") return "Упаковываем стикеры в зашифрованный снимок...";
  if (phase === "encrypting") return "Шифруем данные (AES-256-GCM)...";
  return "Загружаем зашифрованный снимок...";
});

const formatUpdatedDate = (iso?: string): string => {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    return dt.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
};

const loadAdminChats = async (checkId?: string) => {
  isLoadingAdminChats.value = true;
  adminChatsError.value = "";
  try {
    const res = await recapService.getAdminChats(checkId || undefined);
    adminChats.value = res.chats || [];
    if (checkId && adminChats.value.some((c) => c.id === checkId)) {
      selectedChatId.value = checkId;
    } else if (!selectedChatId.value && adminChats.value.length > 0) {
      selectedChatId.value = adminChats.value[0].id;
    }
  } catch (err) {
    adminChatsError.value =
      err instanceof Error ? err.message : "Не удалось загрузить список админских чатов";
  } finally {
    isLoadingAdminChats.value = false;
  }
};

const openUploadModalFor = (presetChatId = "") => {
  uploadError.value = "";
  uploadSuccessLink.value = "";
  uploadSuccessChatId.value = "";
  uploadProgress.value = null;
  selectedChatId.value = presetChatId;
  isAddModalOpen.value = true;
  void loadAdminChats(presetChatId);
};

const handleCloseAddModal = () => {
  if (isUploading.value) return;
  isAddModalOpen.value = false;
};

const triggerFolderPicker = () => {
  uploadError.value = "";
  folderInputRef.value?.click();
};

const runUploadPipeline = async (selection: FileList) => {
  const targetChatId = effectiveUploadChatId.value;
  if (!targetChatId) {
    uploadError.value = "Сначала выберите чат из списка";
    return;
  }

  const { resultFile, mediaFiles } = extractFilesFromSelection(selection);
  if (!resultFile) {
    uploadError.value =
      "Не найден файл result.json. Убедитесь, что экспорт сделан в формате JSON.";
    return;
  }

  isUploading.value = true;
  uploadError.value = "";
  uploadProgress.value = { phase: "parsing", percent: 5, messagesProcessed: 0 };

  try {
    const snapshot = await parseExportInWorker(resultFile, mediaFiles, (p) => {
      uploadProgress.value = p;
    });

    if (
      snapshot.exportChatId &&
      !normalizeExportChatId(snapshot.exportChatId, targetChatId)
    ) {
      uploadProgress.value = null;
      uploadError.value = `Экспорт относится к чату «${snapshot.chatName || snapshot.exportChatId}», а выбран другой чат. Выберите правильный чат или папку экспорта.`;
      return;
    }

    uploadProgress.value = {
      phase: "encrypting",
      percent: 93,
      messagesProcessed: snapshot.lifetime.group.summary.total_messages,
    };

    const existingVault = props.vaultItems.find((v) => v.chatId === targetChatId);
    const key = existingVault?.key || generateChatKey();
    const encrypted = await encryptSnapshot(snapshot, key);

    uploadProgress.value = {
      phase: "uploading",
      percent: 97,
      messagesProcessed: snapshot.lifetime.group.summary.total_messages,
    };

    const title = snapshot.chatName || effectiveUploadChatTitle.value;
    const uploaded = await recapService.uploadEncryptedSnapshot(targetChatId, {
      ...encrypted,
      chat_title: title,
    });

    const shareUrl = recapService.buildShareLink(targetChatId, key);
    uploadSuccessLink.value = shareUrl;
    uploadSuccessChatId.value = targetChatId;

    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may require explicit click in WebView
    }

    emit("uploadedChat", {
      chatId: targetChatId,
      key,
      title,
      updatedAt: uploaded.updated_at,
      snapshot,
    });
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : "Ошибка обработки экспорта";
  } finally {
    isUploading.value = false;
  }
};

const handleFilesPicked = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  void runUploadPipeline(input.files);
  input.value = "";
};

const copyShareLink = async (chatId: string, key: string) => {
  const link = recapService.buildShareLink(chatId, key);
  try {
    await navigator.clipboard.writeText(link);
    copiedChatId.value = chatId;
    setTimeout(() => {
      if (copiedChatId.value === chatId) copiedChatId.value = "";
    }, 2200);
  } catch {
    // Fallback prompt when clipboard permission is unavailable
    window.prompt("Скопируйте ссылку для участников чата:", link);
  }
};

const copySuccessLink = async () => {
  if (!uploadSuccessLink.value) return;
  try {
    await navigator.clipboard.writeText(uploadSuccessLink.value);
    copiedChatId.value = "__success__";
    setTimeout(() => {
      if (copiedChatId.value === "__success__") copiedChatId.value = "";
    }, 2000);
  } catch {
    window.prompt("Скопируйте ссылку:", uploadSuccessLink.value);
  }
};

const openUploadedNow = () => {
  if (!uploadSuccessChatId.value) return;
  const target = uploadSuccessChatId.value;
  isAddModalOpen.value = false;
  emit("openChat", target, "stories");
};

const handleDeleteClick = (entry: HubChatEntry) => {
  if (confirmDeleteChatId.value !== entry.vault.chatId) {
    confirmDeleteChatId.value = entry.vault.chatId;
    return;
  }
  confirmDeleteChatId.value = "";
  const canDeleteRemote = Boolean(entry.meta?.is_admin && entry.meta?.has_snapshot);
  emit("deleteChat", entry.vault.chatId, canDeleteRemote);
};

watch(
  () => props.initialUploadChatId,
  (chatId) => {
    if (chatId) {
      openUploadModalFor(chatId);
    }
  },
);

onMounted(() => {
  applyTelegramChromeColors("#0d192b", "#070f1c");
  if (props.initialUploadChatId) {
    openUploadModalFor(props.initialUploadChatId);
  } else {
    void loadAdminChats();
  }
});
</script>

<template>
  <div class="relative w-full h-full overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#0d192b] via-[#0a1526] to-[#070f1c] text-white">
    <div class="max-w-md mx-auto px-5 pt-5 pb-10 flex flex-col gap-5 min-h-full">
      <div class="flex items-center justify-between gap-3">
        <h1 class="font-display text-3xl font-black tracking-tight leading-tight">
          Ваши чаты
        </h1>
        <button
          type="button"
          class="px-3.5 py-2 rounded-full bg-[#2aabee] hover:bg-[#229ed9] text-white font-display font-bold text-xs shadow-lg active:scale-[0.97] transition-transform cursor-pointer shrink-0 inline-flex items-center gap-1.5"
          @click="() => openUploadModalFor()"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>Добавить</span>
        </button>
      </div>

      <div v-if="props.bannerError" class="rounded-3xl bg-red-500/15 border border-red-400/25 p-4 text-xs text-red-100">
        {{ props.bannerError }}
      </div>
      <div v-if="props.bannerInfo" class="rounded-3xl bg-[#2aabee]/15 border border-[#2aabee]/30 p-4 text-xs text-white/90">
        {{ props.bannerInfo }}
      </div>

      <section v-if="hubEntries.length > 0" class="flex flex-col gap-3.5">
        <div
          v-for="entry in hubEntries"
          :key="entry.vault.chatId"
          class="rounded-[28px] bg-gradient-to-br from-[#1d7ce0] via-[#155db8] to-[#0d3b7d] p-5 shadow-2xl"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3.5 min-w-0">
              <UserAvatar
                kind="chat"
                :chat-id="entry.vault.chatId"
                :name="entry.meta?.title || entry.vault.title"
                size-class="w-13 h-13 rounded-2xl ring-2 ring-white/25"
                text-class="text-base"
              />
              <div class="min-w-0">
                <div class="font-display text-lg font-black leading-snug truncate">
                  {{ entry.meta?.title || entry.vault.title }}
                </div>
                <div class="text-xs text-white/80 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span v-if="entry.meta && !entry.meta.has_snapshot" class="text-amber-200 font-semibold">
                    Снимок удалён или истёк
                  </span>
                  <span v-else-if="entry.meta?.updated_at || entry.vault.updatedAt">
                    Обновлено {{ formatUpdatedDate(entry.meta?.updated_at || entry.vault.updatedAt) }}
                  </span>
                  <span v-else>Готов к просмотру</span>
                </div>
              </div>
            </div>

            <span
              v-if="entry.meta?.is_admin"
              class="px-2.5 py-1 rounded-full bg-[#ffeb3b] text-[#0b2b5e] font-display text-[10px] font-black uppercase tracking-wide shrink-0"
            >
              Админ
            </span>
          </div>

          <div
            v-if="entry.meta?.has_snapshot !== false"
            class="grid grid-cols-2 gap-2.5 mt-4"
          >
            <button
              type="button"
              class="py-3 rounded-2xl bg-white text-[#0d3b7d] font-display font-bold text-xs shadow-md active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-60"
              :disabled="props.openingChatId === entry.vault.chatId"
              @click="() => emit('openChat', entry.vault.chatId, 'stories')"
            >
              {{ props.openingChatId === entry.vault.chatId ? "Расшифровка..." : "Смотреть сторис" }}
            </button>
            <button
              type="button"
              class="py-3 rounded-2xl bg-black/25 text-white font-display font-bold text-xs active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-60"
              :disabled="props.openingChatId === entry.vault.chatId"
              @click="() => emit('openChat', entry.vault.chatId, 'summary')"
            >
              Все итоги
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-white/15 text-[11px]">
            <button
              type="button"
              class="px-2.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 font-semibold text-white cursor-pointer"
              @click="() => copyShareLink(entry.vault.chatId, entry.vault.key)"
            >
              {{ copiedChatId === entry.vault.chatId ? "Ссылка скопирована ✓" : "Поделиться ссылкой" }}
            </button>

            <div class="flex items-center gap-1.5">
              <button
                v-if="entry.meta?.is_admin"
                type="button"
                class="px-2.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 font-semibold text-white cursor-pointer"
                @click="() => openUploadModalFor(entry.vault.chatId)"
              >
                Обновить
              </button>
              <button
                type="button"
                class="px-2.5 py-1.5 rounded-full font-semibold cursor-pointer transition-colors"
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
                      ? "Удалить с сервера?"
                      : "Убрать?"
                    : "Удалить"
                }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div
        v-else
        class="rounded-[26px] bg-white/[0.04] border border-white/10 px-5 py-6 text-center text-xs text-white/70 leading-relaxed flex flex-col items-center"
      >
        <RechatLogo
          animated
          animation-mode="idle"
          size-class="w-16 h-16 mb-3"
        />
        <span>
          У вас пока нет открытых чатов. Добавьте бота в свой чат или откройте ссылку-приглашение от администратора чата.
        </span>
      </div>

      <footer class="mt-auto pt-4 flex items-center justify-between gap-3 text-[11px] text-white/45 border-t border-white/10">
        <span>E2E-шифрование · TTL 30 дней</span>
        <span class="font-display font-bold text-white/60">ReChat</span>
      </footer>
    </div>

    <input
      ref="folderInputRef"
      type="file"
      webkitdirectory
      multiple
      class="hidden"
      @change="handleFilesPicked"
    />

    <Transition name="sheet-fade">
      <div
        v-if="isAddModalOpen"
        class="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm"
        @click.self="handleCloseAddModal"
      >
        <div class="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-[30px] bg-[#132238] text-white p-6 pb-8 shadow-2xl">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-display text-xl font-black">Добавить чат</h2>
            <button
              type="button"
              class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80 cursor-pointer"
              aria-label="Закрыть"
              @click="handleCloseAddModal"
            >
              ✕
            </button>
          </div>

          <template v-if="uploadSuccessLink">
            <div class="rounded-3xl bg-emerald-500/15 border border-emerald-400/30 p-5 text-center mb-4">
              <div class="font-display text-lg font-black text-emerald-300 mb-1">
                Чат зашифрован и загружен!
              </div>
              <p class="text-xs text-white/80 leading-relaxed mb-3">
                Отправьте эту ссылку участникам чата — в ней зашит ключ расшифровки. Без неё никто не прочитает статистику.
              </p>
              <div class="rounded-xl bg-black/35 p-2.5 text-[11px] font-mono text-white/85 break-all select-all mb-3">
                {{ uploadSuccessLink }}
              </div>
              <button
                type="button"
                class="w-full py-3 rounded-2xl bg-[#2aabee] text-white font-display font-bold text-xs mb-2 cursor-pointer"
                @click="copySuccessLink"
              >
                {{ copiedChatId === '__success__' ? "Скопировано ✓" : "Скопировать ссылку" }}
              </button>
              <button
                type="button"
                class="w-full py-3 rounded-2xl bg-white text-[#0d192b] font-display font-bold text-xs cursor-pointer"
                @click="openUploadedNow"
              >
                Открыть итоги прямо сейчас
              </button>
            </div>
          </template>

          <template v-else>
            <div class="mb-4">
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-bold uppercase tracking-wider text-white/60">
                  1. Выберите чат
                </span>
                <button
                  type="button"
                  class="text-[11px] font-semibold text-[#5cc8ff] cursor-pointer"
                  @click="() => loadAdminChats(effectiveUploadChatId)"
                >
                  {{ isLoadingAdminChats ? "Проверяем..." : "Обновить список" }}
                </button>
              </div>

              <div v-if="adminChats.length > 0" class="flex flex-col gap-2 max-h-40 overflow-y-auto pr-1">
                <button
                  v-for="chat in adminChats"
                  :key="chat.id"
                  type="button"
                  class="w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors cursor-pointer"
                  :class="
                    selectedChatId === chat.id
                      ? 'bg-[#2aabee]/20 border-[#5cc8ff]'
                      : 'bg-black/25 border-white/10 hover:bg-black/35'
                  "
                  @click="selectedChatId = chat.id"
                >
                  <UserAvatar
                    kind="chat"
                    :chat-id="chat.id"
                    :name="chat.title"
                    size-class="w-9 h-9 rounded-xl"
                    text-class="text-xs"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="font-display text-sm font-bold truncate">{{ chat.title }}</div>
                    <div class="text-[11px] text-white/55">
                      {{ chat.has_snapshot ? "Уже есть снимок (можно обновить)" : "Готов к загрузке" }}
                    </div>
                  </div>
                </button>
              </div>

              <div
                v-else-if="isLoadingAdminChats"
                class="h-[62px] rounded-2xl bg-white/[0.06] animate-pulse"
              />

              <div v-else class="rounded-2xl bg-black/25 p-3.5 text-xs text-white/80 leading-relaxed">
                <div>
                  Чтобы чат появился здесь:
                  <b class="text-white">добавьте @tg_rechat_bot в нужный чат</b> (права админа боту не нужны) — он появится в списке автоматически.
                </div>
                <div v-if="adminChatsError" class="text-red-300 mt-1.5">{{ adminChatsError }}</div>
              </div>
            </div>

            <div class="mb-4">
              <div class="text-xs font-bold uppercase tracking-wider text-white/60 mb-2">
                2. Экспорт из Telegram Desktop
              </div>
              <div class="flex flex-col gap-2 text-xs text-white/80 rounded-2xl bg-black/25 p-3.5">
                <div>• Формат: <b class="text-white">JSON</b> (путь к папке экспорта)</div>
                <div>• Отметьте галочку <b class="text-white">«Стикеры»</b>, остальное не нужно</div>
              </div>
            </div>

            <div v-if="isUploading && uploadProgress" class="rounded-2xl bg-[#2aabee]/15 border border-[#5cc8ff]/30 p-4 mb-4">
              <div class="flex items-center justify-between text-xs font-semibold mb-2">
                <span>{{ progressLabel }}</span>
                <span>{{ uploadProgress.percent }}%</span>
              </div>
              <div class="w-full h-2 rounded-full bg-black/35 overflow-hidden">
                <div
                  class="h-full bg-[#5cc8ff] transition-all duration-200"
                  :style="{ width: `${uploadProgress.percent}%` }"
                />
              </div>
            </div>

            <div v-if="uploadError" class="rounded-2xl bg-red-500/20 border border-red-400/35 p-3 text-xs text-red-100 mb-3">
              {{ uploadError }}
            </div>

            <button
              type="button"
              class="w-full py-3.5 rounded-full bg-[#2aabee] text-white font-display font-bold text-sm shadow-lg active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              :disabled="isUploading || !effectiveUploadChatId"
              @click="triggerFolderPicker"
            >
              Добавить
            </button>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.sheet-fade-enter-active,
.sheet-fade-leave-active {
  transition: opacity 0.25s ease;
}

.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}
</style>
