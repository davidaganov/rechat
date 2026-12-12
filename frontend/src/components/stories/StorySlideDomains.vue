<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { UserStats } from "@/types"
import { formatNumber, getNormalizedDomains } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const allDomains = computed(() => {
  const entries = getNormalizedDomains(props.stats.top_domains, 4)
  const max = Math.max(1, ...entries.map(([, c]) => c))
  return entries.map(([domain, count]) => ({
    domain,
    count,
    widthPct: Math.max(18, Math.round((count / max) * 100))
  }))
})

const topDomain = computed(() => allDomains.value[0] ?? null)
const otherDomains = computed(() => allDomains.value.slice(1, 4))

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-hero"),
    { scale: 0.88, y: 24, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.6, ease: "back.out(1.4)" }
  ).fromTo(
    rootEl.value.querySelectorAll(".domain-bar"),
    { scaleX: 0, transformOrigin: "left center" },
    { scaleX: 1, duration: 0.75, stagger: 0.09, ease: "power3.out" },
    "-=0.3"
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
        {{ t("slides.domains.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">
        {{ t("slides.domains.totalSent") }}
        <span class="font-display font-bold text-white">
          {{ formatNumber(props.stats.link_count) }}
        </span>
        {{ t("slides.domains.linksWord") }}
      </p>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div
        v-if="topDomain"
        class="anim-hero rounded-3xl bg-[#ffeb3b] p-5 text-[#1a1747] shadow-2xl"
      >
        <div class="text-xs font-bold tracking-wider uppercase opacity-70">
          {{ t("slides.domains.topSource") }}
        </div>
        <div class="font-display mt-1 truncate text-2xl font-black">
          {{ topDomain.domain }}
        </div>
        <div class="mt-3 flex items-baseline gap-2">
          <span class="font-display text-5xl leading-none font-black">
            <AnimatedCounter :value="topDomain.count" />
          </span>
          <span class="text-sm font-bold opacity-80">{{ t("slides.domains.times") }}</span>
        </div>
      </div>

      <div
        v-if="otherDomains.length"
        class="mt-1 flex flex-col gap-4"
      >
        <div
          v-for="(item, idx) in otherDomains"
          :key="item.domain"
          class="flex flex-col gap-2"
        >
          <div class="flex items-baseline justify-between text-base font-bold">
            <span class="truncate pr-3">{{ idx + 2 }}. {{ item.domain }}</span>
            <span class="font-display shrink-0 text-lg font-extrabold text-[#ffeb3b] tabular-nums">
              {{ formatNumber(item.count) }}
            </span>
          </div>
          <div class="h-4 w-full overflow-hidden rounded-full bg-black/30">
            <div
              class="domain-bar h-full rounded-full bg-white/85"
              :style="{ width: `${item.widthPct}%` }"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="h-1" />
  </div>
</template>
