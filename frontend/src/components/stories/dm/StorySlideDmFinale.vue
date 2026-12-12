<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useSharePoster } from "@/composables/useSharePoster"
import RechatLogo from "@/components/ui/RechatLogo.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import {
  formatDuration,
  formatLocalizedDate,
  formatNumber,
  formatYearBadge,
  getCleanTopWords
} from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
  periodLabel: string
}>()

const { t } = useI18n()
const { isExporting, shareHint, sharePoster } = useSharePoster()
const posterRef = ref<HTMLDivElement | null>(null)

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const yearShort = computed(() => formatYearBadge(props.periodLabel))
const topWords = computed(() => getCleanTopWords(props.slice.group.top_words, 3).map(([w]) => w))
const totalAudioSec = computed(
  () =>
    (props.slice.group.summary.total_voice_seconds || 0) +
    (props.slice.group.summary.total_video_message_seconds || 0)
)

const handleShare = () => {
  void sharePoster(posterRef.value, {
    filename: "rechat-dm.jpg",
    caption: t("dmSlides.finale.shareCaption", {
      a: dm.value.self.name,
      b: dm.value.peer.name
    })
  })
}

onMounted(() => {
  if (!posterRef.value) return
  gsap.fromTo(
    posterRef.value,
    { scale: 0.9, rotate: -2, opacity: 0, y: 28 },
    { scale: 1, rotate: 0, opacity: 1, y: 0, duration: 0.65, ease: "power3.out" }
  )
})
</script>

<template>
  <div class="flex min-h-full flex-col items-center justify-center gap-4 px-5 py-4">
    <div
      ref="posterRef"
      class="relative w-full max-w-sm overflow-hidden rounded-[24px] bg-[#f5f3ee] text-[#0b1220] shadow-2xl"
    >
      <div class="flex items-center justify-between bg-[#9f1239] px-5 py-3.5 text-white">
        <div class="flex items-center gap-2">
          <RechatLogo size-class="w-5 h-5" />
          <span class="font-display text-sm font-black tracking-tight">RECHAT · DM</span>
        </div>
        <div class="font-display text-xs font-bold tracking-widest opacity-90">
          {{ yearShort }}
        </div>
      </div>

      <div class="bg-[#f5f3ee] px-5 pt-5 pb-4">
        <div class="font-display truncate text-sm font-bold text-[#0b1220]">
          {{ dm.self.name }} × {{ dm.peer.name }}
        </div>

        <div class="mt-3">
          <div
            class="font-display text-[42px] leading-none font-black tracking-tight text-[#0b1220] sm:text-[50px]"
          >
            {{ formatNumber(dm.totalMessages) }}
          </div>
          <div class="mt-1.5 flex items-center justify-between">
            <span class="text-xs font-semibold text-[#0b1220]/60">
              {{ t("slides.finale.messagesPeriod") }}
            </span>
            <span
              class="font-display rounded-md bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-bold text-[#ffeb3b]"
            >
              {{ dm.selfPct }}% / {{ dm.peerPct }}%
            </span>
          </div>
        </div>
      </div>

      <div class="relative flex items-center bg-[#f5f3ee] py-1">
        <div class="-ml-1 h-7 w-4 shrink-0 rounded-r-full bg-[#0d1829]" />
        <div class="mx-2 flex-1 border-t-2 border-dashed border-[#0b1220]/20" />
        <div class="-mr-1 h-7 w-4 shrink-0 rounded-l-full bg-[#0d1829]" />
      </div>

      <div class="grid grid-cols-3 gap-2 bg-[#f5f3ee] px-5 pt-3 pb-4">
        <div>
          <div class="font-display text-lg font-extrabold text-[#9f1239]">
            {{ dm.bestStreak }}{{ t("units.daysShort") }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">
            {{ t("slides.finale.streak") }}
          </div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ formatNumber(props.slice.group.summary.total_reactions) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">
            {{ t("slides.finale.reactions") }}
          </div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ totalAudioSec > 0 ? formatDuration(totalAudioSec) : formatNumber(dm.activeDays) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">
            {{
              totalAudioSec > 0
                ? t("summary.group.mediaVoice")
                : t("slides.rhythm.activeDaysFallback")
            }}
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-1.5 bg-[#ebe7df] px-5 py-3.5 text-xs">
        <div
          v-if="topWords.length"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="shrink-0 text-[#0b1220]/55">{{ t("slides.finale.topWords") }}</span>
          <span class="font-display truncate font-bold text-[#0b1220]">
            {{ topWords.join(" · ") }}
          </span>
        </div>
        <div
          v-if="props.slice.group.peak_day"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="shrink-0 text-[#0b1220]/55">{{ t("slides.finale.peakActivity") }}</span>
          <span class="truncate font-semibold text-[#9f1239]">
            {{ formatLocalizedDate(props.slice.group.peak_day.date) }} ({{
              formatNumber(props.slice.group.peak_day.count)
            }})
          </span>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="font-display w-full max-w-sm rounded-full bg-white py-3.5 text-sm font-bold text-[#0b1220] shadow-xl transition-transform active:scale-[0.98] disabled:opacity-60"
      :disabled="isExporting"
      @click.stop="handleShare"
    >
      {{ isExporting ? t("common.preparingImage") : t("common.share") }}
    </button>

    <div
      v-if="shareHint"
      class="text-xs text-white/80"
    >
      {{ shareHint }}
    </div>
  </div>
</template>
