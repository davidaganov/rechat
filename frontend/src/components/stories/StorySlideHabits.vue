<script setup lang="ts">
import gsap from "gsap";
import { computed, onMounted, ref } from "vue";
import type { UserStats } from "@/types";
import { formatDurationRu, formatNumber } from "@/utils/recap.utils";

const props = defineProps<{
  stats: UserStats;
}>();

const rootEl = ref<HTMLDivElement | null>(null);

const audioVideoSeconds = computed(
  () => (props.stats.voice_duration_seconds || 0) + (props.stats.video_message_duration_seconds || 0),
);

const topForwardSource = computed(() => {
  const selfName = (props.stats.first_name || "").trim().toLowerCase();
  const entries = Object.entries(props.stats.top_forwarded_from || {});
  const external = entries.find(([name, cnt]) => name.toLowerCase() !== selfName && cnt >= 5);
  return external ? { name: external[0], count: external[1] } : null;
});

const notableHabits = computed(() => {
  const candidates = [
    {
      display: formatNumber(props.stats.consecutive_message_max),
      label: "сообщений подряд без паузы",
      show: props.stats.consecutive_message_max >= 5,
    },
    {
      display: formatNumber(props.stats.edited_count),
      label: "раз отредактировали сообщения",
      show: props.stats.edited_count >= 10,
    },
    {
      display: formatDurationRu(audioVideoSeconds.value),
      label: "в голосовых и кружках",
      show: audioVideoSeconds.value >= 30,
    },
    {
      display: formatNumber(props.stats.photo_count),
      label: "отправленных фото",
      show: props.stats.photo_count >= 5,
    },
    {
      display: formatNumber(props.stats.question_count),
      label: "заданных вопросов",
      show: props.stats.question_count >= 10,
    },
    {
      display: formatNumber(props.stats.caps_messages),
      label: "сообщений капсом",
      show: props.stats.caps_messages >= 5,
    },
  ];
  return candidates.filter((c) => c.show).slice(0, 4);
});

onMounted(() => {
  if (!rootEl.value) return;
  const rows = rootEl.value.querySelectorAll(".habit-card");
  rows.forEach((row, i) => {
    gsap.fromTo(
      row,
      { x: i % 2 === 0 ? -36 : 36, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.55, delay: i * 0.09, ease: "power3.out" },
    );
  });
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-between px-6 py-7">
    <div class="pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight">Почерк в чате</h2>
      <p class="text-base text-white/80 mt-1">То, что отличает именно вас</p>
    </div>

    <div class="my-auto flex flex-col gap-3.5 py-4">
      <div
        v-for="(item, idx) in notableHabits"
        :key="item.label"
        class="habit-card rounded-3xl px-5 py-4 flex items-center gap-4 shadow-lg"
        :class="idx === 0 ? 'bg-[#ffeb3b] text-[#082f49]' : 'bg-black/25 text-white'"
      >
        <span class="font-display text-3xl font-black tabular-nums shrink-0 min-w-[96px]">
          {{ item.display }}
        </span>
        <span class="text-sm font-bold leading-snug">
          {{ item.label }}
        </span>
      </div>
    </div>

    <div
      v-if="topForwardSource"
      class="habit-card rounded-2xl bg-black/25 px-4 py-3 flex items-center justify-between gap-3 text-xs"
    >
      <span class="text-white/75 shrink-0">Топ репостов</span>
      <span class="font-display font-bold text-[#ffeb3b] truncate">
        {{ topForwardSource.name }} · ×{{ formatNumber(topForwardSource.count) }}
      </span>
    </div>
    <div v-else class="h-1" />
  </div>
</template>
