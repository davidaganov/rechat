<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import type { UserStats } from "@/types"
import { formatNumber, getCleanTopEmojis, getCleanTopWords } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const topWords = computed(() => getCleanTopWords(props.stats.top_words, 5))
const topEmojis = computed(() => getCleanTopEmojis(props.stats.top_emojis, 5))

const WORD_STYLES = [
  "text-[48px] leading-none font-black text-[#ffeb3b]",
  "text-[38px] leading-none font-extrabold text-white",
  "text-[32px] leading-none font-bold text-white/95",
  "text-[26px] leading-none font-bold text-[#ffeb3b]/90",
  "text-[22px] leading-none font-semibold text-white/85"
]

onMounted(() => {
  if (!rootEl.value) return
  const rows = rootEl.value.querySelectorAll(".word-row")
  rows.forEach((row, i) => {
    gsap.fromTo(
      row,
      { x: i % 2 === 0 ? -44 : 44, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.6, delay: i * 0.08, ease: "power3.out" }
    )
  })
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 18, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, delay: 0.25, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-up pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.words.title") }}
      </h2>
      <p class="mt-1 text-base text-white/80">
        {{ t("slides.words.uniqueCount", { count: formatNumber(props.stats.unique_word_count) }) }}
      </p>
    </div>

    <div class="my-auto flex flex-col gap-6 py-4">
      <div
        v-for="([word, count], idx) in topWords"
        :key="word"
        class="word-row flex items-baseline justify-between gap-3"
      >
        <span
          class="font-display truncate tracking-tight"
          :class="WORD_STYLES[idx] || WORD_STYLES[4]"
        >
          {{ word }}
        </span>
        <span class="font-display shrink-0 text-base font-bold text-white/80 tabular-nums">
          ×{{ formatNumber(count) }}
        </span>
      </div>
    </div>

    <div
      v-if="topEmojis.length"
      class="anim-up rounded-3xl bg-black/25 px-5 py-4"
    >
      <div class="mb-2.5 text-xs font-semibold text-white/75">
        {{ t("slides.words.frequentEmojis") }}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div
          v-for="[emoji, count] in topEmojis"
          :key="emoji"
          class="flex items-center gap-1"
        >
          <span class="text-xl leading-none">{{ emoji }}</span>
          <span class="text-xs font-bold text-white/90 tabular-nums">
            {{ formatNumber(count) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
