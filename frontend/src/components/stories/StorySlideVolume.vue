<script setup lang="ts">
import gsap from "gsap";
import { computed, onMounted, ref } from "vue";
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue";
import type { UserStats } from "@/types";
import { pluralize } from "@/utils/recap.utils";

const props = defineProps<{
  stats: UserStats;
  groupTotalMessages: number;
}>();

const rootEl = ref<HTMLDivElement | null>(null);

const msgWord = computed(() =>
  pluralize(props.stats.total_messages, "сообщение", "сообщения", "сообщений"),
);

const shareOfChat = computed(() => {
  if (!props.groupTotalMessages) return 0;
  return Math.max(1, Math.round((props.stats.total_messages / props.groupTotalMessages) * 100));
});

const dailyAvg = computed(() => {
  const days = Math.max(props.stats.active_days || 1, 1);
  return Math.round(props.stats.total_messages / days);
});

onMounted(() => {
  if (!rootEl.value) return;
  const tl = gsap.timeline();
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-slam"),
    { scale: 1.35, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.6, ease: "expo.out" },
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-left"),
      { x: -28, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.3",
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-bar"),
      { scaleX: 0, transformOrigin: "left center" },
      { scaleX: 1, duration: 0.85, ease: "power3.out" },
      "-=0.25",
    );
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-between px-6 py-7">
    <div class="anim-left pt-1">
      <div class="inline-block px-4 py-1.5 rounded-full bg-black/25 text-xs font-bold text-white/95">
        {{ props.stats.message_rank === 1 ? "Лидер чата · #1 место" : `#${props.stats.message_rank || "—"} место в чате` }}
      </div>
      <h2 class="font-display text-3xl font-black mt-3 leading-tight">
        Вы не молчали
      </h2>
    </div>

    <div class="my-auto py-4">
      <div class="anim-slam font-display text-[68px] sm:text-[76px] font-black leading-none tracking-tight text-[#ffeb3b]">
        <AnimatedCounter :value="props.stats.total_messages" />
      </div>
      <div class="anim-left font-display text-3xl font-bold text-white mt-2">
        {{ msgWord }}
      </div>

      <div v-if="shareOfChat > 0" class="anim-left mt-8">
        <div class="flex items-baseline justify-between text-sm font-bold text-white/90 mb-2">
          <span>Доля всех сообщений чата</span>
          <span class="font-display text-xl text-[#ffeb3b]">{{ shareOfChat }}%</span>
        </div>
        <div class="w-full h-5 rounded-full bg-black/30 overflow-hidden">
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
        <div class="text-xs font-medium text-white/80 mt-1">сообщений в день</div>
      </div>
      <div class="rounded-3xl bg-black/25 p-5">
        <div class="font-display text-3xl font-black text-white">
          {{ Math.round(props.stats.avg_message_length) }}
        </div>
        <div class="text-xs font-medium text-white/80 mt-1">символов в среднем</div>
      </div>
    </div>
  </div>
</template>
