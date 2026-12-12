<script setup lang="ts">
import gsap from "gsap";
import { computed, onMounted, ref } from "vue";
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue";
import StickerPlayer from "@/components/ui/StickerPlayer.vue";
import type { GroupRecapResponse } from "@/types";
import { formatDurationRu, formatNumber } from "@/utils/recap.utils";

const props = defineProps<{
  group: GroupRecapResponse;
}>();

const rootEl = ref<HTMLDivElement | null>(null);

const heroSticker = computed(() => props.group.top_stickers?.[0] ?? null);
const runnerUps = computed(() => (props.group.top_stickers || []).slice(1, 4));
const totalAudioSec = computed(
  () => (props.group.summary.total_voice_seconds || 0) + (props.group.summary.total_video_message_seconds || 0),
);

const mediaBadges = computed(() =>
  [
    {
      id: "photos",
      label: "Фото",
      value: formatNumber(props.group.summary.total_photos),
      show: props.group.summary.total_photos > 0,
    },
    {
      id: "stickers",
      label: "Стикеров",
      value: formatNumber(props.group.summary.total_stickers),
      show: props.group.summary.total_stickers > 0,
    },
    {
      id: "audio",
      label: "Голос и кружки",
      value: formatDurationRu(totalAudioSec.value),
      show: totalAudioSec.value >= 60,
    },
    {
      id: "edited",
      label: "Правок",
      value: formatNumber(props.group.summary.total_edited),
      show: props.group.summary.total_edited > 0,
    },
  ]
    .filter((item) => item.show)
    .slice(0, 3),
);

onMounted(() => {
  if (!rootEl.value) return;
  const tl = gsap.timeline();
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-rays"),
    { scale: 0.35, opacity: 0 },
    { scale: 1, opacity: 0.35, duration: 0.8, ease: "power3.out" },
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-hero"),
      { scale: 0.2, y: 40, rotate: 16, opacity: 0 },
      { scale: 1, y: 0, rotate: 0, opacity: 1, duration: 0.8, ease: "back.out(1.8)" },
      "-=0.65",
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.4",
    );
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-between items-center text-center px-6 py-7 overflow-hidden">
    <div class="anim-up pt-1 relative z-10">
      <h2 class="font-display text-3xl font-black text-[#ffeb3b] tracking-tight">
        Стикер года
      </h2>
      <p class="text-sm text-white/85 mt-1">Главный визуальный мем чата</p>
    </div>

    <div v-if="heroSticker" class="my-auto flex flex-col items-center relative">
      <div class="relative w-44 h-44 flex items-center justify-center">
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div class="anim-rays">
            <div class="sticker-rays animate-spin-slow w-[440px] h-[440px] shrink-0" />
          </div>
        </div>

        <div class="anim-hero relative z-10">
          <div class="animate-float-slow">
            <StickerPlayer
              :file="heroSticker.file"
              :emoji="heroSticker.emoji"
              size-class="w-40 h-40 drop-shadow-[0_20px_30px_rgba(0,0,0,0.42)]"
            />
          </div>
        </div>
      </div>

      <div class="anim-up relative z-10 mt-4 px-6 py-2 rounded-full bg-[#ffeb3b] text-[#2a0e6b] font-display font-black text-xl shadow-xl">
        <AnimatedCounter :value="heroSticker.count" /> раз
      </div>
    </div>

    <div class="relative z-10 w-full flex flex-col items-center gap-4 pb-1">
      <div v-if="runnerUps.length" class="anim-up flex items-center justify-center gap-3.5 w-full max-w-sm">
        <div
          v-for="item in runnerUps"
          :key="item.file"
          class="flex-1 flex flex-col items-center gap-1 rounded-2xl bg-black/25 py-2.5 px-2"
        >
          <StickerPlayer :file="item.file" :emoji="item.emoji" size-class="w-12 h-12" />
          <span class="font-display text-xs font-bold text-white/95 tabular-nums">×{{ item.count }}</span>
        </div>
      </div>

      <div v-if="mediaBadges.length" class="anim-up w-full max-w-sm flex flex-wrap justify-center gap-2">
        <div
          v-for="item in mediaBadges"
          :key="item.id"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/12 text-xs"
        >
          <svg
            v-if="item.id === 'photos'"
            class="w-3.5 h-3.5 text-[#ffeb3b] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
          >
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="8.5" cy="10" r="1.5" />
            <path d="M21 15l-5-5L5 19" />
          </svg>
          <svg
            v-else-if="item.id === 'stickers'"
            class="w-3.5 h-3.5 text-[#ffeb3b] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M8 14s1.5 2 4 2 4-2 4-2" />
            <line x1="9" y1="9" x2="9.01" y2="9" />
            <line x1="15" y1="9" x2="15.01" y2="9" />
          </svg>
          <svg
            v-else
            class="w-3.5 h-3.5 text-[#ffeb3b] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
          >
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10v2a7 7 0 0014 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
          <span class="font-display font-extrabold text-white tabular-nums">{{ item.value }}</span>
          <span class="text-white/75 font-medium">{{ item.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
