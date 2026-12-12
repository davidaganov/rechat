<script setup lang="ts">
import gsap from "gsap";
import { computed, onMounted, ref } from "vue";
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue";
import type { UserStats } from "@/types";
import { formatNumber, getNormalizedDomains } from "@/utils/recap.utils";

const props = defineProps<{
  stats: UserStats;
}>();

const rootEl = ref<HTMLDivElement | null>(null);

const allDomains = computed(() => {
  const entries = getNormalizedDomains(props.stats.top_domains, 4);
  const max = Math.max(1, ...entries.map(([, c]) => c));
  return entries.map(([domain, count]) => ({
    domain,
    count,
    widthPct: Math.max(18, Math.round((count / max) * 100)),
  }));
});

const topDomain = computed(() => allDomains.value[0] ?? null);
const otherDomains = computed(() => allDomains.value.slice(1, 4));

onMounted(() => {
  if (!rootEl.value) return;
  const tl = gsap.timeline();
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-hero"),
    { scale: 0.88, y: 24, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.6, ease: "back.out(1.4)" },
  ).fromTo(
    rootEl.value.querySelectorAll(".domain-bar"),
    { scaleX: 0, transformOrigin: "left center" },
    { scaleX: 1, duration: 0.75, stagger: 0.09, ease: "power3.out" },
    "-=0.3",
  );
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-between px-6 py-7">
    <div class="pt-1">
      <h2 class="font-display text-3xl font-black text-[#ffeb3b] tracking-tight">
        Главные ссылки
      </h2>
      <p class="text-base text-white/85 mt-1">
        Всего отправлено <span class="font-display font-bold text-white">{{ formatNumber(props.stats.link_count) }}</span> ссылок
      </p>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div
        v-if="topDomain"
        class="anim-hero rounded-3xl bg-[#ffeb3b] text-[#1a1747] p-5 shadow-2xl"
      >
        <div class="text-xs font-bold uppercase tracking-wider opacity-70">Топ-1 источник</div>
        <div class="font-display text-2xl font-black truncate mt-1">
          {{ topDomain.domain }}
        </div>
        <div class="flex items-baseline gap-2 mt-3">
          <span class="font-display text-5xl font-black leading-none">
            <AnimatedCounter :value="topDomain.count" />
          </span>
          <span class="text-sm font-bold opacity-80">раз(а)</span>
        </div>
      </div>

      <div v-if="otherDomains.length" class="flex flex-col gap-4 mt-1">
        <div v-for="(item, idx) in otherDomains" :key="item.domain" class="flex flex-col gap-2">
          <div class="flex items-baseline justify-between text-base font-bold">
            <span class="truncate pr-3">{{ idx + 2 }}. {{ item.domain }}</span>
            <span class="font-display text-lg font-extrabold text-[#ffeb3b] tabular-nums shrink-0">
              {{ formatNumber(item.count) }}
            </span>
          </div>
          <div class="w-full h-4 rounded-full bg-black/30 overflow-hidden">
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
