<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { GroupRecapResponse } from "@/types"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const BUBBLE_PRESETS = [
  {
    tilt: "-rotate-2",
    align: "self-start w-[94%]",
    bg: "bg-[#f5f3ee] text-[#042f2e]",
    accent: "text-[#0f766e]",
    bar: "bg-[#0f766e]",
    tailColor: "#f5f3ee",
    countClass: "text-5xl text-[#042f2e]",
    nameClass: "text-2xl"
  },
  {
    tilt: "rotate-2",
    align: "self-end w-[88%]",
    bg: "bg-[#115e59] text-white",
    accent: "text-[#ffeb3b]",
    bar: "bg-[#ffeb3b]",
    tailColor: "#115e59",
    countClass: "text-3xl text-[#ffeb3b]",
    nameClass: "text-xl"
  },
  {
    tilt: "-rotate-1",
    align: "self-start w-[84%]",
    bg: "bg-[#0b3b38] text-white",
    accent: "text-[#7dd3fc]",
    bar: "bg-[#7dd3fc]",
    tailColor: "#0b3b38",
    countClass: "text-2xl text-[#7dd3fc]",
    nameClass: "text-lg"
  }
]

const bubbles = computed(() =>
  (props.group.top_forwarded_from || [])
    .filter((i) => i.count >= 3)
    .slice(0, 3)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
      word: t("units.repostPlural", item.count),
      preset: BUBBLE_PRESETS[idx] || BUBBLE_PRESETS[2]
    }))
)

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-head"),
    { y: -18, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.45, ease: "power3.out" }
  ).fromTo(
    rootEl.value.querySelectorAll(".tg-bubble"),
    { y: 56, scale: 0.84, opacity: 0 },
    { y: 0, scale: 1, opacity: 1, duration: 0.65, stagger: 0.14, ease: "back.out(1.6)" },
    "-=0.2"
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-5 py-7"
  >
    <div class="anim-head px-1 pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#a7f3d0]">
        {{ t("slides.groupForwards.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("slides.groupForwards.subtitle") }}</p>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div
        v-for="item in bubbles"
        :key="item.name"
        class="tg-bubble relative rounded-[24px] px-5 py-4 shadow-2xl"
        :class="[item.preset.bg, item.preset.align, item.preset.tilt]"
      >
        <div
          class="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold"
          :class="item.preset.accent"
        >
          <svg
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.6"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M15 10l5-5-5-5"
            />
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M20 5H9a6 6 0 00-6 6v9"
            />
          </svg>
          <span>{{ t("slides.groupForwards.forwardedFromRank", { rank: item.rank }) }}</span>
        </div>

        <div class="flex items-end justify-between gap-3">
          <div class="flex min-w-0 items-stretch gap-3">
            <div
              class="w-1 shrink-0 rounded-full"
              :class="item.preset.bar"
            />
            <div class="min-w-0">
              <div
                class="font-display leading-tight font-black break-words"
                :class="item.preset.nameClass"
              >
                {{ item.name }}
              </div>
              <div class="mt-1 text-xs font-semibold opacity-70">
                {{ item.word }}
              </div>
            </div>
          </div>

          <div
            class="font-display shrink-0 leading-none font-black tabular-nums"
            :class="item.preset.countClass"
          >
            <AnimatedCounter
              v-if="item.rank === 1"
              :value="item.count"
            />
            <template v-else>{{ formatNumber(item.count) }}</template>
          </div>
        </div>

        <svg
          class="absolute -bottom-[1px] h-5 w-5"
          :class="item.rank === 2 ? '-right-2.5 scale-x-[-1]' : '-left-2.5'"
          viewBox="0 0 20 20"
        >
          <path
            d="M20 0 L20 20 L0 20 C10 18 16 10 20 0 Z"
            :fill="item.preset.tailColor"
          />
        </svg>
      </div>
    </div>

    <div class="h-1" />
  </div>
</template>
