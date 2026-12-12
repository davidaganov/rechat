<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { UserStats } from "@/types"

const props = defineProps<{
  stats: UserStats
  groupTotalMessages: number
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const msgWord = computed(() => t("units.messagePlural", props.stats.total_messages))

const shareOfChat = computed(() => {
  if (!props.groupTotalMessages) return 0
  return Math.max(1, Math.round((props.stats.total_messages / props.groupTotalMessages) * 100))
})

const dailyAvg = computed(() => {
  const days = Math.max(props.stats.active_days || 1, 1)
  return Math.round(props.stats.total_messages / days)
})

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-slam"),
    { scale: 1.35, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.6, ease: "expo.out" }
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-left"),
      { x: -28, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.3"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-bar"),
      { scaleX: 0, transformOrigin: "left center" },
      { scaleX: 1, duration: 0.85, ease: "power3.out" },
      "-=0.25"
    )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-left pt-1">
      <div
        class="inline-block rounded-full bg-black/25 px-4 py-1.5 text-xs font-bold text-white/95"
      >
        {{
          props.stats.message_rank === 1
            ? t("slides.volume.leaderBadge")
            : t("slides.volume.rankBadge", { rank: props.stats.message_rank || "—" })
        }}
      </div>
      <h2 class="font-display mt-3 text-3xl leading-tight font-black">
        {{ t("slides.volume.heading") }}
      </h2>
    </div>

    <div class="my-auto py-4">
      <div
        class="anim-slam font-display text-[clamp(44px,14vw,76px)] leading-none font-black tracking-tight text-[#ffeb3b]"
      >
        <AnimatedCounter :value="props.stats.total_messages" />
      </div>
      <div class="anim-left font-display mt-2 text-3xl font-bold text-white">
        {{ msgWord }}
      </div>

      <div
        v-if="shareOfChat > 0"
        class="anim-left mt-8"
      >
        <div class="mb-2 flex items-baseline justify-between text-sm font-bold text-white/90">
          <span>{{ t("slides.volume.chatShare") }}</span>
          <span class="font-display text-xl text-[#ffeb3b]">{{ shareOfChat }}%</span>
        </div>
        <div class="h-5 w-full overflow-hidden rounded-full bg-black/30">
          <div
            class="anim-bar h-full rounded-full bg-[#ffeb3b]"
            :style="{ width: `${Math.min(100, shareOfChat)}%` }"
          />
        </div>
      </div>
    </div>

    <div class="anim-left grid grid-cols-2 gap-3.5 pb-1">
      <div class="rounded-3xl bg-black/25 p-5">
        <div class="font-display text-3xl font-black text-white">~{{ dailyAvg }}</div>
        <div class="mt-1 text-xs font-medium text-white/80">{{ t("slides.volume.perDay") }}</div>
      </div>
      <div class="rounded-3xl bg-black/25 p-5">
        <div class="font-display text-3xl font-black text-white">
          {{ Math.round(props.stats.avg_message_length) }}
        </div>
        <div class="mt-1 text-xs font-medium text-white/80">{{ t("slides.volume.avgChars") }}</div>
      </div>
    </div>
  </div>
</template>
