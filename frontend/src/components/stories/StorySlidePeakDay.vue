<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { UserStats } from "@/types"
import { pluralize } from "@/utils/recap.utils"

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
  "ДЕК"
]

const props = defineProps<{
  stats: UserStats
}>()

const rootEl = ref<HTMLDivElement | null>(null)

const dayNumber = computed(() => props.stats.most_active_date?.slice(8, 10) || "01")
const monthShort = computed(() => {
  const m = Number(props.stats.most_active_date?.slice(5, 7) || 0)
  return MONTHS_SHORT[m] || ""
})
const yearText = computed(() => props.stats.most_active_date?.slice(0, 4) || "")

const msgWord = computed(() =>
  pluralize(props.stats.max_messages_single_day, "сообщение", "сообщения", "сообщений")
)

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-cal"),
    { y: -36, rotate: -10, scale: 0.78, opacity: 0 },
    { y: 0, rotate: -4, scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.6)" }
  ).fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 28, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.09, ease: "power3.out" },
    "-=0.3"
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col items-center justify-center px-6 py-7 text-center"
  >
    <div
      class="anim-cal mb-8 w-40 overflow-hidden rounded-[30px] bg-white text-[#0b1f66] shadow-2xl"
    >
      <div class="font-display bg-[#ffeb3b] py-2.5 text-sm font-black tracking-widest">
        {{ monthShort }} {{ yearText }}
      </div>
      <div class="font-display py-5 text-6xl leading-none font-black">
        {{ dayNumber }}
      </div>
    </div>

    <p class="anim-up text-base font-bold text-white/90">Самый громкий день</p>

    <div
      class="anim-up font-display mt-3 text-[clamp(48px,15vw,76px)] leading-none font-black tracking-tight text-[#ffeb3b]"
    >
      <AnimatedCounter :value="props.stats.max_messages_single_day" />
    </div>
    <div class="anim-up font-display mt-2 text-2xl font-bold text-white">
      {{ msgWord }} за одни сутки
    </div>
  </div>
</template>
