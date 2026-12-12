<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useSharePoster } from "@/composables/useSharePoster"
import RechatLogo from "@/components/ui/RechatLogo.vue"
import type { GroupRecapResponse } from "@/types"
import {
  formatLocalizedDate,
  formatMemberName,
  formatNumber,
  formatYearBadge
} from "@/utils/recap.utils"

const props = withDefaults(
  defineProps<{
    group: GroupRecapResponse
    periodLabel: string
    chatTitle?: string
  }>(),
  {
    chatTitle: ""
  }
)

const { t } = useI18n()
const { isExporting, shareHint, sharePoster } = useSharePoster()
const posterRef = ref<HTMLDivElement | null>(null)

const topThree = computed(() => (props.group.leaderboards?.messages || []).slice(0, 3))
const yearShort = computed(() => formatYearBadge(props.periodLabel))

const handleShare = () => {
  const target = props.chatTitle ? `«${props.chatTitle}»` : t("share.groupCaptionDefault")
  void sharePoster(posterRef.value, {
    filename: "rechat-group.jpg",
    caption: t("share.groupCaption", { target })
  })
}

onMounted(() => {
  if (!posterRef.value) return
  gsap.fromTo(
    posterRef.value,
    { scale: 0.9, rotate: 2, opacity: 0, y: 28 },
    { scale: 1, rotate: 0, opacity: 1, y: 0, duration: 0.65, ease: "power3.out" }
  )
})
</script>

<template>
  <div class="flex min-h-full flex-col items-center justify-center gap-4 px-5 py-4">
    <div
      ref="posterRef"
      class="relative w-full max-w-sm overflow-hidden rounded-3xl bg-[#f5f3ee] text-[#0b1220] shadow-2xl"
    >
      <div class="flex items-center justify-between gap-2 bg-[#0b1220] px-5 py-3.5 text-white">
        <div class="flex min-w-0 items-center gap-2">
          <RechatLogo size-class="w-5 h-5" />
          <span class="font-display truncate text-sm font-black tracking-tight text-[#ffeb3b]">
            {{
              t("slides.groupFinale.chatPrefix", {
                title: props.chatTitle || t("slides.groupFinale.defaultChat")
              })
            }}
          </span>
        </div>
        <div class="font-display shrink-0 text-xs font-bold tracking-widest opacity-90">
          {{ yearShort }}
        </div>
      </div>

      <div class="bg-[#f5f3ee] px-5 pt-5 pb-4">
        <div
          class="font-display text-[40px] leading-none font-black tracking-tight text-[#0b1220] sm:text-[48px]"
        >
          {{ formatNumber(props.group.summary.total_messages) }}
        </div>
        <div class="mt-1.5 flex items-center justify-between">
          <span class="text-xs font-semibold text-[#0b1220]/60">
            {{ t("slides.groupFinale.messagesInChat") }}
          </span>
          <span
            class="font-display rounded-md bg-[#1772e8] px-2.5 py-0.5 text-[11px] font-bold text-white"
          >
            {{ t("slides.groupFinale.membersCount", { count: props.group.summary.active_users }) }}
          </span>
        </div>
      </div>

      <div class="relative flex items-center bg-[#f5f3ee] py-1">
        <div class="-ml-1 h-7 w-4 shrink-0 rounded-r-full bg-[#11152b]" />
        <div class="mx-2 flex-1 border-t-2 border-dashed border-[#0b1220]/20" />
        <div class="-mr-1 h-7 w-4 shrink-0 rounded-l-full bg-[#11152b]" />
      </div>

      <div
        v-if="topThree.length"
        class="flex flex-col gap-2 bg-[#f5f3ee] px-5 pt-3 pb-4"
      >
        <div class="text-[11px] font-semibold text-[#0b1220]/55">
          {{ t("slides.groupFinale.topVoices") }}
        </div>
        <div
          v-for="(m, idx) in topThree"
          :key="m.user_id"
          class="flex items-center justify-between text-sm"
        >
          <span class="truncate pr-2 font-semibold">
            <span class="font-display mr-1.5 text-[#1772e8]">{{ idx + 1 }}.</span>
            {{ formatMemberName(m) }}
          </span>
          <span class="font-display text-xs font-bold tabular-nums">
            {{ formatNumber(m.value) }}
          </span>
        </div>
      </div>

      <div class="flex flex-col gap-1.5 bg-[#ebe7df] px-5 py-3.5 text-xs">
        <div
          v-if="props.group.peak_day"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="text-[#0b1220]/55">{{ t("slides.groupFinale.peakDay") }}</span>
          <span class="font-semibold text-[#1772e8]">
            {{ formatLocalizedDate(props.group.peak_day.date) }} ({{
              formatNumber(props.group.peak_day.count)
            }})
          </span>
        </div>
        <div
          v-if="props.group.summary.total_photos > 0 || props.group.summary.total_stickers > 0"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="text-[#0b1220]/55">{{ t("slides.groupFinale.media") }}</span>
          <span class="font-semibold text-[#0b1220]">
            {{
              t("slides.groupFinale.mediaCounts", {
                photos: formatNumber(props.group.summary.total_photos),
                stickers: formatNumber(props.group.summary.total_stickers)
              })
            }}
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
