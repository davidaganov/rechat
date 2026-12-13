<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { rankedPhrases } from "@/utils/exportText"
import { getCleanTopWords, getCleanTopEmojis, formatNumber } from "@/utils/recap.utils"
import type { PeriodDataSlice, UserStats } from "@/types"
const props = defineProps<{ slice: PeriodDataSlice; stats?: UserStats }>()
const { t } = useI18n()
const source = computed(() => props.stats || props.slice.group)
const words = computed(() =>
  getCleanTopWords(source.value.top_words, Infinity)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
)
const phrases = computed(() => {
  const ranked = rankedPhrases(props.stats ? props.stats.phrases : props.slice.phrases).filter(
    ([, n]) => n >= 2
  )
  // Avoid showing the same recurring sentence as three overlapping fragments.
  const picks: typeof ranked = []
  while (picks.length < 3 && ranked.length) {
    const idx = ranked.findIndex(
      ([text, count]) =>
        count === ranked[0][1] &&
        !picks.some(([chosen]) => text.split(" ").some((word) => chosen.split(" ").includes(word)))
    )
    picks.push(...ranked.splice(Math.max(idx, 0), 1))
  }
  return picks
})
const months = computed(() => Object.entries(props.slice.months || {}).sort())
const emojis = computed(() => getCleanTopEmojis(source.value.top_emojis, 5))
</script>
<template>
  <div class="lab space-y-4">
    <div class="cloud">
      <ol>
        <li
          v-for="([word, n], i) in words"
          :key="word"
          :style="{ '--i': i, '--size': Math.round(14 + 16 * Math.exp(-i / 4)) + 'px' }"
        >
          <span>{{ word }}</span>
          <small>{{ formatNumber(n) }}</small>
        </li>
      </ol>
      <p
        v-if="emojis.length"
        class="mt-5 text-center text-xl tracking-widest"
      >
        {{ emojis.map(([emoji]) => emoji).join(" ") }}
      </p>
    </div>
    <section v-if="phrases.length">
      <h3>{{ t("extra.phrases") }}</h3>
      <div
        v-for="([phrase, n], i) in phrases"
        :key="phrase"
        class="phrase"
      >
        <span class="font-display">{{ i + 1 }}</span>
        <b class="min-w-0 flex-1 break-words">«{{ phrase }}»</b>
        <strong>≥{{ formatNumber(n) }}</strong>
      </div>
    </section>
    <section v-if="!stats && months.length">
      <h3>{{ t("extra.months") }}</h3>
      <div
        v-for="[month, w] in months"
        :key="month"
        class="flex justify-between gap-3 py-1"
      >
        <span class="text-white/70">{{ month }}</span>
        <b class="min-w-0 break-words">{{ w }}</b>
      </div>
    </section>
  </div>
</template>
<style scoped>
.lab {
  width: 100%;
  min-width: 0;
}
section,
.cloud {
  padding: 16px;
  border-radius: 22px;
  background: #1c304c;
}
h3 {
  font-size: 17px;
  font-weight: 800;
  margin-bottom: 10px;
}
.cloud {
  background: radial-gradient(ellipse at 50% 15%, #523388, #252553 80%);
  padding-block: 22px;
}
ol {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 8px;
  align-items: center;
  justify-content: center;
}
li {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: var(--size);
  font-weight: 850;
  line-height: 1.12;
  max-width: 100%;
  color: #fff;
}
li span {
  min-width: 0;
  overflow-wrap: anywhere;
}
li:nth-child(3n) {
  color: #90f6e8;
}
li:nth-child(3n + 1) {
  color: #ffbfdc;
}
li:nth-child(-n + 3) {
  background: #b7f4ed;
  color: #231747;
  border-radius: 13px;
  padding: 5px 9px;
  rotate: 3deg;
}
li:nth-child(3) {
  background: #ffc7e0;
  rotate: -2deg;
}
li:first-child {
  background: #ffeb65;
  rotate: -4deg;
  box-shadow: 0 4px #140c43;
}
small {
  font-size: 11px;
  opacity: 0.8;
  font-weight: 700;
}
.phrase {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px 0;
  line-height: 1.22;
}
.phrase + .phrase {
  border-top: 1px solid #ffffff20;
}
.phrase span {
  color: #ffeb65;
}
.phrase:nth-of-type(2) span {
  color: #b7f4ed;
}
.phrase:nth-of-type(3) span {
  color: #ffc7e0;
}
.phrase strong {
  color: #fff;
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: no-preference) {
  li {
    animation: pop 0.32s calc(var(--i) * 18ms) cubic-bezier(0.2, 0.86, 0.3, 1.3) backwards;
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.88);
    }
  }
}
</style>
