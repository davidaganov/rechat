<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { GroupRecapResponse } from "@/types"
import { formatDuration, formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const heroSticker = computed(() => props.group.top_stickers?.[0] ?? null)
const runnerUps = computed(() => (props.group.top_stickers || []).slice(1, 4))
const totalAudioSec = computed(
  () =>
    (props.group.summary.total_voice_seconds || 0) +
    (props.group.summary.total_video_message_seconds || 0)
)

const mediaBadges = computed(() =>
  [
    {
      id: "photos",
      label: t("slides.groupMedia.photosChip"),
      value: formatNumber(props.group.summary.total_photos),
      show: props.group.summary.total_photos > 0
    },
    {
      id: "stickers",
      label: t("slides.groupMedia.stickersChip"),
      value: formatNumber(props.group.summary.total_stickers),
      show: props.group.summary.total_stickers > 0
    },
    {
      id: "audio",
      label: t("slides.groupMedia.voiceChip"),
      value: formatDuration(totalAudioSec.value),
      show: totalAudioSec.value >= 60
    },
    {
      id: "edited",
      label: t("slides.groupMedia.editedChip"),
      value: formatNumber(props.group.summary.total_edited),
      show: props.group.summary.total_edited > 0
    }
  ]
    .filter((item) => item.show)
    .slice(0, 3)
)

const mediaOverviewCards = computed(() =>
  [
    {
      id: "photos",
      label: t("slides.groupMedia.photosStat"),
      value: formatNumber(props.group.summary.total_photos),
      accent: true,
      show: props.group.summary.total_photos > 0
    },
    {
      id: "stickers",
      label: t("slides.groupMedia.stickersStat"),
      value: formatNumber(props.group.summary.total_stickers),
      accent: false,
      show: props.group.summary.total_stickers > 0
    },
    {
      id: "audio",
      label: t("slides.groupMedia.voiceStat"),
      value: formatDuration(totalAudioSec.value),
      accent: false,
      show: totalAudioSec.value >= 60
    },
    {
      id: "video",
      label: t("slides.groupMedia.videoStat"),
      value: formatNumber(props.group.summary.total_video),
      accent: false,
      show: props.group.summary.total_video > 0
    },
    {
      id: "gifs",
      label: "GIF",
      value: formatNumber(props.group.summary.total_gifs),
      accent: false,
      show: props.group.summary.total_gifs > 0
    },
    {
      id: "edited",
      label: t("slides.groupMedia.editedStat"),
      value: formatNumber(props.group.summary.total_edited),
      accent: false,
      show: props.group.summary.total_edited > 0
    }
  ].filter((item) => item.show)
)

const leadMediaCard = computed(() => mediaOverviewCards.value[0] ?? null)
const secondaryMediaCards = computed(() => mediaOverviewCards.value.slice(1, 5))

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
      { scale: 0.2, y: 40, rotate: 16, opacity: 0 },
      { scale: 1, y: 0, rotate: 0, opacity: 1, duration: 0.8, ease: "back.out(1.8)" },
      "-=0.65"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 20, opacity: 0 },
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
    <template v-if="heroSticker">
      <div class="anim-up relative z-10 pt-1">
        <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
          {{ t("slides.groupMedia.stickerTitle") }}
        </h2>
        <p class="mt-1 text-sm text-white/85">{{ t("slides.groupMedia.stickerSubtitle") }}</p>
      </div>

      <div class="relative my-auto flex flex-col items-center">
        <div class="relative flex h-44 w-44 items-center justify-center">
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div class="anim-rays">
              <div class="sticker-rays animate-spin-slow h-[440px] w-[440px] shrink-0" />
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

        <div
          class="anim-up font-display relative z-10 mt-4 rounded-full bg-[#ffeb3b] px-6 py-2 text-xl font-black text-[#2a0e6b] shadow-xl"
        >
          <AnimatedCounter :value="heroSticker.count" />
          {{ t("units.timePlural", heroSticker.count) }}
        </div>
      </div>

      <div class="relative z-10 flex w-full flex-col items-center gap-4 pb-1">
        <div
          v-if="runnerUps.length"
          class="anim-up flex w-full max-w-sm items-center justify-center gap-3.5"
        >
          <div
            v-for="item in runnerUps"
            :key="item.file"
            class="flex flex-1 flex-col items-center gap-1 rounded-2xl bg-black/25 px-2 py-2.5"
          >
            <StickerPlayer
              :file="item.file"
              :emoji="item.emoji"
              size-class="w-12 h-12"
            />
            <span class="font-display text-xs font-bold text-white/95 tabular-nums">
              ×{{ item.count }}
            </span>
          </div>
        </div>

        <div
          v-if="mediaBadges.length"
          class="anim-up flex w-full max-w-sm flex-wrap justify-center gap-2"
        >
          <div
            v-for="item in mediaBadges"
            :key="item.id"
            class="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-xs"
          >
            <span class="font-display font-extrabold text-white tabular-nums">
              {{ item.value }}
            </span>
            <span class="font-medium text-white/75">{{ item.label }}</span>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="anim-up relative z-10 pt-1">
        <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
          {{ t("slides.groupMedia.mediaTitle") }}
        </h2>
        <p class="mt-1 text-sm text-white/85">{{ t("slides.groupMedia.mediaSubtitle") }}</p>
      </div>

      <div class="relative z-10 my-auto flex w-full max-w-sm flex-col gap-3.5">
        <div
          v-if="leadMediaCard"
          class="anim-hero rounded-[28px] bg-[#ffeb3b] px-6 py-7 text-[#2a0e6b] shadow-2xl"
        >
          <div class="font-display text-5xl leading-none font-black tracking-tight tabular-nums">
            {{ leadMediaCard.value }}
          </div>
          <div class="font-display mt-2 text-base font-bold opacity-85">
            {{ leadMediaCard.label }}
          </div>
        </div>

        <div
          v-if="secondaryMediaCards.length"
          class="anim-up grid gap-2.5"
          :class="secondaryMediaCards.length === 1 ? 'grid-cols-1' : 'grid-cols-2'"
        >
          <div
            v-for="card in secondaryMediaCards"
            :key="card.id"
            class="rounded-2xl bg-black/25 px-4 py-4"
          >
            <div class="font-display text-2xl font-black text-white tabular-nums">
              {{ card.value }}
            </div>
            <div class="mt-1 text-xs font-medium text-white/75">{{ card.label }}</div>
          </div>
        </div>
      </div>

      <div class="h-4" />
    </template>
  </div>
</template>
