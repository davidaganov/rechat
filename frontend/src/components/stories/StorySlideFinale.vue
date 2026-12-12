<script setup lang="ts">
import gsap from "gsap";
import { toPng } from "html-to-image";
import { computed, onMounted, ref } from "vue";
import RechatLogo from "@/components/ui/RechatLogo.vue";
import type { TelegramUserInfo, UserStats } from "@/types";
import { formatNumber, formatRussianDate, getCleanTopWords } from "@/utils/recap.utils";

const props = defineProps<{
  stats: UserStats;
  tgUser: TelegramUserInfo;
  periodLabel: string;
}>();

const posterRef = ref<HTMLDivElement | null>(null);
const isExporting = ref(false);
const shareHint = ref("");

const displayName = computed(() => {
  if (props.tgUser.username) return `@${props.tgUser.username}`;
  if (props.tgUser.first_name) return props.tgUser.first_name;
  return props.stats.first_name || "Участник";
});

const yearShort = computed(() => props.periodLabel.replace(" год", ""));
const topWords = computed(() => getCleanTopWords(props.stats.top_words, 3).map(([w]) => w));

const handleShare = async () => {
  if (!posterRef.value || isExporting.value) return;
  isExporting.value = true;
  shareHint.value = "";

  try {
    const dataUrl = await toPng(posterRef.value, { pixelRatio: 2, cacheBust: true });
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], "rechat-recap.png", { type: "image/png" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "ReChat Итоги" });
    } else {
      const link = document.createElement("a");
      link.download = "rechat-recap.png";
      link.href = dataUrl;
      link.click();
      shareHint.value = "Картинка сохранена";
    }
  } catch {
    shareHint.value = "Не удалось сохранить картинку";
  } finally {
    isExporting.value = false;
  }
};

onMounted(() => {
  if (!posterRef.value) return;
  gsap.fromTo(
    posterRef.value,
    { scale: 0.9, rotate: -2, opacity: 0, y: 28 },
    { scale: 1, rotate: 0, opacity: 1, y: 0, duration: 0.65, ease: "power3.out" },
  );
});
</script>

<template>
  <div class="min-h-full flex flex-col justify-center items-center px-5 py-4 gap-4">
    <div
      ref="posterRef"
      class="relative w-full max-w-sm rounded-[24px] overflow-hidden shadow-2xl bg-[#f5f3ee] text-[#0b1220]"
    >
      <div class="bg-[#1772e8] text-white px-5 py-3.5 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <RechatLogo size-class="w-5 h-5" />
          <span class="font-display text-sm font-black tracking-tight">RECHAT</span>
        </div>
        <div class="font-display text-xs font-bold tracking-widest opacity-90">
          {{ yearShort }}
        </div>
      </div>

      <div class="px-5 pt-5 pb-4">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-xs font-semibold text-[#0b1220]/55">Участник</span>
          <span class="font-display text-sm font-bold truncate max-w-[190px]">
            {{ displayName }}
          </span>
        </div>

        <div class="mt-4">
          <div class="font-display text-[52px] font-black leading-none tracking-tight text-[#0b1220]">
            {{ formatNumber(props.stats.total_messages) }}
          </div>
          <div class="flex items-center justify-between mt-1.5">
            <span class="text-xs font-semibold text-[#0b1220]/60">сообщений за период</span>
            <span class="px-2.5 py-0.5 rounded-md bg-[#0b1220] text-[#ffeb3b] font-display text-[11px] font-bold">
              #{{ props.stats.message_rank || "—" }} место
            </span>
          </div>
        </div>
      </div>

      <div class="relative flex items-center my-1">
        <div class="w-4 h-7 rounded-r-full bg-[#0d1829] -ml-1 shrink-0" />
        <div class="flex-1 border-t-2 border-dashed border-[#0b1220]/20 mx-2" />
        <div class="w-4 h-7 rounded-l-full bg-[#0d1829] -mr-1 shrink-0" />
      </div>

      <div class="px-5 pt-3 pb-4 grid grid-cols-3 gap-2">
        <div>
          <div class="font-display text-lg font-extrabold text-[#1772e8]">
            {{ props.stats.longest_streak }}д
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Стрик</div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ formatNumber(props.stats.reactions_received) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Реакций</div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ formatNumber(props.stats.unique_word_count) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Слов</div>
        </div>
      </div>

      <div class="px-5 py-3.5 bg-[#ebe7df] flex flex-col gap-1.5 text-xs">
        <div v-if="topWords.length" class="flex items-baseline justify-between gap-2">
          <span class="text-[#0b1220]/55 shrink-0">Топ слов</span>
          <span class="font-display font-bold text-[#0b1220] truncate">
            {{ topWords.join(" · ") }}
          </span>
        </div>
        <div v-if="props.stats.most_active_date" class="flex items-baseline justify-between gap-2">
          <span class="text-[#0b1220]/55 shrink-0">Пик активности</span>
          <span class="font-semibold text-[#1772e8] truncate">
            {{ formatRussianDate(props.stats.most_active_date) }} ({{ formatNumber(props.stats.max_messages_single_day) }})
          </span>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="w-full max-w-sm py-3.5 rounded-full bg-white text-[#0b1220] font-display font-bold text-sm shadow-xl active:scale-[0.98] transition-transform disabled:opacity-60"
      :disabled="isExporting"
      @click.stop="handleShare"
    >
      {{ isExporting ? "Готовим картинку..." : "Поделиться итогами" }}
    </button>

    <div v-if="shareHint" class="text-xs text-white/80">{{ shareHint }}</div>
  </div>
</template>
