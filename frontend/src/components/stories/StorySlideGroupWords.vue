<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { GroupRecapResponse } from "@/types"
import { formatNumber, getCleanTopWords } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const cleanWords = computed(() => getCleanTopWords(props.group.top_words, 7))
const topWord = computed(() => cleanWords.value[0] ?? null)
const cloudWords = computed(() => cleanWords.value.slice(1, 7))
const timesWord = computed(() => t("units.timePlural", topWord.value?.[1] ?? 0))

const topEmojis = computed(() => {
  const seen = new Map<string, number>()
  for (const [raw, count] of Object.entries(props.group.top_emojis || {})) {
    const single = [...raw][0] || raw
    seen.set(single, (seen.get(single) ?? 0) + count)
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
})

const CLOUD_STYLES = [
  "text-2xl font-black bg-white text-[#431407] -rotate-2",
  "text-xl font-extrabold bg-black/30 text-[#ffeb3b] rotate-1",
  "text-xl font-extrabold bg-black/30 text-white -rotate-1",
  "text-lg font-bold bg-white/15 text-white rotate-2",
  "text-lg font-bold bg-black/25 text-[#fed7aa] -rotate-1",
  "text-base font-bold bg-white/15 text-white/90 rotate-1"
]

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".hero-word-layer"),
    { scale: 1.4, y: 24, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.65, stagger: 0.06, ease: "expo.out" }
  ).fromTo(
    rootEl.value.querySelectorAll(".cloud-pill"),
    { scale: 0.55, y: 20, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.45, stagger: 0.06, ease: "back.out(1.6)" },
    "-=0.25"
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.groupWords.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("slides.groupWords.subtitle") }}</p>
    </div>

    <div class="my-auto flex flex-col items-center gap-7 py-4">
      <div
        v-if="topWord"
        class="relative w-full py-3 text-center"
      >
        <div
          class="hero-word-layer font-display relative z-10 inline-block -rotate-2 text-[clamp(34px,11vw,66px)] leading-none font-black tracking-tight break-words text-[#ffeb3b]"
          style="
            text-shadow:
              0 4px 0 #7c2d12,
              0 8px 0 #431407,
              0 20px 30px rgba(0, 0, 0, 0.48);
          "
        >
          {{ topWord[0] }}
        </div>

        <div
          class="hero-word-layer font-display mt-5 flex items-baseline justify-center gap-1.5 text-lg font-bold text-white"
        >
          <AnimatedCounter :value="topWord[1]" />
          <span class="text-sm font-semibold text-white/80">
            {{ t("slides.groupWords.inChatSuffix", { word: timesWord }) }}
          </span>
        </div>
      </div>

      <div
        v-if="cloudWords.length"
        class="flex flex-wrap justify-center gap-2.5"
      >
        <div
          v-for="([word, count], idx) in cloudWords"
          :key="word"
          class="cloud-pill inline-flex items-baseline gap-2 rounded-2xl px-4 py-2 shadow-md"
          :class="CLOUD_STYLES[idx] || CLOUD_STYLES[5]"
        >
          <span class="font-display tracking-tight">{{ word }}</span>
          <span class="text-xs font-bold tabular-nums opacity-75">{{ formatNumber(count) }}</span>
        </div>
      </div>
    </div>

    <div
      v-if="topEmojis.length"
      class="rounded-3xl bg-black/25 px-5 py-4"
    >
      <div class="mb-2.5 text-xs font-semibold text-white/75">
        {{ t("slides.groupWords.topEmojis") }}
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
    <div
      v-else
      class="h-1"
    />
  </div>
</template>
