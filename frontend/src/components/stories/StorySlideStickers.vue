<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { UserStats } from "@/types"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const topSticker = computed(() => props.stats.top_stickers?.[0] ?? null)
const runnerUps = computed(() => (props.stats.top_stickers || []).slice(1, 4))
const timesWord = computed(() => t("units.timePlural", topSticker.value?.count ?? 0))

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-rays"),
    { scale: 0.35, opacity: 0 },
    { scale: 1, opacity: 0.35, duration: 0.8, ease: "power3.out" }
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-hero"),
      { scale: 0.2, y: 44, rotate: -18, opacity: 0 },
      { scale: 1, y: 0, rotate: 0, opacity: 1, duration: 0.8, ease: "back.out(1.8)" },
      "-=0.65"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.4"
    )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col items-center justify-between overflow-hidden px-6 py-7 text-center"
  >
    <div class="anim-up relative z-10 pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.stickers.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">
        {{ t("slides.stickers.totalSent", { count: formatNumber(props.stats.sticker_count) }) }}
      </p>
    </div>

    <div
      v-if="topSticker"
      class="relative my-auto flex flex-col items-center"
    >
      <div class="relative flex h-52 w-52 items-center justify-center">
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div class="anim-rays">
            <div class="sticker-rays animate-spin-slow h-[460px] w-[460px] shrink-0" />
          </div>
        </div>

        <div class="anim-hero relative z-10">
          <div class="animate-float-slow">
            <StickerPlayer
              :file="topSticker.file"
              :emoji="topSticker.emoji"
              size-class="w-48 h-48 drop-shadow-[0_24px_36px_rgba(0,0,0,0.45)]"
            />
          </div>
        </div>
      </div>

      <div
        class="anim-up font-display relative z-10 mt-5 rounded-full bg-[#ffeb3b] px-7 py-2.5 text-2xl font-black text-[#2a0e6b] shadow-xl"
      >
        <AnimatedCounter :value="topSticker.count" />
        {{ timesWord }}
      </div>
    </div>

    <div
      v-if="runnerUps.length"
      class="anim-up relative z-10 flex w-full max-w-sm items-center justify-center gap-3.5 pb-1"
    >
      <div
        v-for="(item, idx) in runnerUps"
        :key="item.file"
        class="flex flex-1 flex-col items-center gap-1.5 rounded-2xl bg-black/25 px-2 py-3"
        :class="idx === 1 ? '-translate-y-1.5' : ''"
      >
        <StickerPlayer
          :file="item.file"
          :emoji="item.emoji"
          size-class="w-16 h-16"
        />
        <span class="font-display text-sm font-bold text-white/95">×{{ item.count }}</span>
      </div>
    </div>
  </div>
</template>
