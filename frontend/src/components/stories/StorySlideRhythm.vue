<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { DailyActivityPoint, UserStats } from "@/types"

const props = defineProps<{
  stats: UserStats
  dailyActivity: DailyActivityPoint[]
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const consistencyPct = computed(() => {
  const total = Math.max(props.stats.total_days_in_period || 1, 1)
  return Math.round(((props.stats.active_days || 0) / total) * 100)
})

const streakWord = computed(() => t("units.dayStreakPlural", props.stats.longest_streak))

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 26, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-up pt-1">
      <div class="text-sm font-bold text-white/80">{{ t("slides.rhythm.title") }}</div>
      <div
        class="font-display mt-2 text-[clamp(44px,14vw,68px)] leading-none font-black text-[#a7f3d0]"
      >
        <AnimatedCounter
          :value="
            props.stats.longest_streak >= 2 ? props.stats.longest_streak : props.stats.active_days
          "
        />
      </div>
      <div class="font-display mt-1.5 text-2xl font-bold text-white">
        {{ props.stats.longest_streak >= 2 ? streakWord : t("slides.rhythm.activeDaysFallback") }}
      </div>
    </div>

    <div class="anim-up my-auto py-4">
      <div class="rounded-3xl bg-black/25 p-5">
        <ActivityChart
          :points="props.dailyActivity"
          bar-color-class="bg-white/35"
          peak-color-class="bg-[#a7f3d0]"
          height-class="h-48"
        />
      </div>
    </div>

    <div
      class="anim-up flex items-center justify-between rounded-2xl bg-black/25 px-5 py-4 text-base"
    >
      <span class="font-semibold text-white/85">{{ t("slides.rhythm.consistency") }}</span>
      <span class="font-display text-2xl font-black text-[#a7f3d0]">{{ consistencyPct }}%</span>
    </div>
  </div>
</template>
