<script setup lang="ts">
import gsap from "gsap"
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type { DailyActivityPoint } from "@/types"

const props = withDefaults(
  defineProps<{
    points: DailyActivityPoint[]
    barColorClass?: string
    peakColorClass?: string
    heightClass?: string
  }>(),
  {
    barColorClass: "bg-white/40",
    peakColorClass: "bg-white",
    heightClass: "h-44"
  }
)

const { t } = useI18n()
const barsContainer = ref<HTMLDivElement | null>(null)

const chartData = computed(() => {
  const valid = (props.points || []).filter((p) => p.date && p.count > 0)
  if (!valid.length) return { modeLabel: "", bars: [] }

  const distinctMonths = new Set(valid.map((p) => p.date.slice(0, 7)))

  if (distinctMonths.size >= 3) {
    const byMonth = new Map<string, number>()
    for (const p of valid) {
      const m = p.date.slice(0, 7)
      byMonth.set(m, (byMonth.get(m) ?? 0) + p.count)
    }
    const entries = [...byMonth.entries()].slice(-12)
    const maxVal = Math.max(1, ...entries.map(([, v]) => v))
    return {
      modeLabel: t("chart.byMonths"),
      bars: entries.map(([key, count]) => ({
        key,
        label: key.slice(5),
        count,
        isPeak: count === maxVal,
        heightPct: Math.max(10, Math.round((count / maxVal) * 100))
      }))
    }
  }

  // Group into up to 10 buckets (days or multi-day chunks) for short ranges
  const recent = valid.slice(-10)
  const maxVal = Math.max(1, ...recent.map((p) => p.count))
  return {
    modeLabel: t("chart.recentDays"),
    bars: recent.map((p) => ({
      key: p.date,
      label: p.date.slice(8, 10) + "." + p.date.slice(5, 7),
      count: p.count,
      isPeak: p.count === maxVal,
      heightPct: Math.max(10, Math.round((p.count / maxVal) * 100))
    }))
  }
})

const animateBars = async () => {
  await nextTick()
  if (!barsContainer.value) return
  const fills = barsContainer.value.querySelectorAll(".bar-fill-el")
  if (!fills.length) return
  gsap.fromTo(
    fills,
    { scaleY: 0, transformOrigin: "bottom center" },
    { scaleY: 1, duration: 0.65, stagger: 0.04, ease: "power3.out" }
  )
}

watch(() => props.points, animateBars)
onMounted(animateBars)
</script>

<template>
  <div
    v-if="chartData.bars.length"
    class="w-full"
  >
    <div class="mb-2 text-center text-xs font-medium text-white/75">{{ chartData.modeLabel }}</div>
    <div
      ref="barsContainer"
      class="flex items-end gap-2"
      :class="props.heightClass"
    >
      <div
        v-for="bar in chartData.bars"
        :key="bar.key"
        class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
        :title="`${bar.key}: ${bar.count}`"
      >
        <div class="flex w-full flex-1 items-end">
          <div
            class="bar-fill-el w-full rounded-t-lg"
            :class="bar.isPeak ? props.peakColorClass : props.barColorClass"
            :style="{ height: `${bar.heightPct}%` }"
          />
        </div>
        <span class="max-w-full truncate text-[10px] font-medium text-white/80 tabular-nums">
          {{ bar.label }}
        </span>
      </div>
    </div>
  </div>
</template>
