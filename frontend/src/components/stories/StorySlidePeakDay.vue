<script setup lang="ts">
import gsap from "gsap";
import { computed, onMounted, ref } from "vue";
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue";
import type { UserStats } from "@/types";
import { pluralize } from "@/utils/recap.utils";

const MONTHS_SHORT = [
  "",
  "ЯНВ",
  "ФЕВ",
  "МАР",
  "АПР",
  "МАЙ",
  "ИЮН",
  "ИЮЛ",
  "АВГ",
  "СЕН",
  "ОКТ",
  "НОЯ",
  "ДЕК",
];

const props = defineProps<{
  stats: UserStats;
}>();

const rootEl = ref<HTMLDivElement | null>(null);

const dayNumber = computed(() => props.stats.most_active_date?.slice(8, 10) || "01");
const monthShort = computed(() => {
  const m = Number(props.stats.most_active_date?.slice(5, 7) || 0);
  return MONTHS_SHORT[m] || "";
});
const yearText = computed(() => props.stats.most_active_date?.slice(0, 4) || "");

const msgWord = computed(() =>
  pluralize(props.stats.max_messages_single_day, "сообщение", "сообщения", "сообщений"),
);

onMounted(() => {
  if (!rootEl.value) return;
  const tl = gsap.timeline();
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-cal"),
    { y: -36, rotate: -10, scale: 0.78, opacity: 0 },
    { y: 0, rotate: -4, scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.6)" },
  ).fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 28, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.09, ease: "power3.out" },
    "-=0.3",
  );
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-center items-center text-center px-6 py-7">
    <div class="anim-cal w-40 rounded-[30px] overflow-hidden shadow-2xl bg-white text-[#0b1f66] mb-8">
      <div class="bg-[#ffeb3b] py-2.5 font-display text-sm font-black tracking-widest">
        {{ monthShort }} {{ yearText }}
      </div>
      <div class="py-5 font-display text-6xl font-black leading-none">
        {{ dayNumber }}
      </div>
    </div>

    <p class="anim-up text-base font-bold text-white/90">
      Самый громкий день
    </p>

    <div class="anim-up font-display text-[76px] font-black tracking-tight text-[#ffeb3b] leading-none mt-3">
      <AnimatedCounter :value="props.stats.max_messages_single_day" />
    </div>
    <div class="anim-up font-display text-2xl font-bold text-white mt-2">
      {{ msgWord }} за одни сутки
    </div>
  </div>
</template>
