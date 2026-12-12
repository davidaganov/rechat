<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const topSticker = computed(() => props.slice.group.top_stickers?.[0] ?? null)
const runnerUps = computed(() => (props.slice.group.top_stickers || []).slice(1, 4))
const timesWord = computed(() => t("units.timePlural", topSticker.value?.count ?? 0))

const selfStickers = computed(() => dm.value.self.stats?.sticker_count || 0)
const peerStickers = computed(() => dm.value.peer.stats?.sticker_count || 0)
const totalPairStickers = computed(() => selfStickers.value + peerStickers.value)
const selfPct = computed(() =>
  totalPairStickers.value > 0
    ? Math.round((selfStickers.value / totalPairStickers.value) * 100)
    : 50
)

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
      { scale: 0.25, y: 36, rotate: -14, opacity: 0 },
      { scale: 1, y: 0, rotate: 0, opacity: 1, duration: 0.75, ease: "back.out(1.7)" },
      "-=0.6"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.35"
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
        {{ t("dmSlides.stickers.title") }}
      </h2>
      <p class="mt-1 text-sm font-medium text-white/85">
        {{
          t("slides.stickers.totalSent", {
            count: formatNumber(props.slice.group.summary.total_stickers)
          })
        }}
      </p>
    </div>

    <div
      v-if="topSticker"
      class="relative my-auto flex flex-col items-center py-2"
    >
      <div class="relative flex h-44 w-44 items-center justify-center">
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div class="anim-rays">
            <div class="sticker-rays animate-spin-slow h-[400px] w-[400px] shrink-0" />
          </div>
        </div>

        <div class="anim-hero relative z-10">
          <div class="animate-float-slow">
            <StickerPlayer
              :file="topSticker.file"
              :emoji="topSticker.emoji"
              size-class="w-40 h-40 drop-shadow-[0_24px_36px_rgba(0,0,0,0.45)]"
            />
          </div>
        </div>
      </div>

      <div class="relative z-10 mt-3 text-xs font-semibold text-white/80">
        {{ t("dmSlides.media.topSticker") }}
      </div>
      <div
        class="anim-up font-display relative z-10 mt-1.5 rounded-full bg-[#ffeb3b] px-6 py-2 text-xl font-black text-[#2b0d61] shadow-xl"
      >
        <AnimatedCounter :value="topSticker.count" />
        {{ timesWord }}
      </div>
    </div>

    <div class="anim-up relative z-10 flex w-full max-w-sm flex-col gap-3">
      <div
        v-if="runnerUps.length"
        class="flex items-stretch justify-center gap-2.5"
      >
        <div
          v-for="(item, idx) in runnerUps"
          :key="item.file"
          class="flex flex-1 flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-black/25 px-2 py-2.5"
        >
          <span class="font-display text-[10px] font-bold text-white/55">#{{ idx + 2 }}</span>
          <StickerPlayer
            :file="item.file"
            :emoji="item.emoji"
            size-class="w-13 h-13"
          />
          <span class="font-display text-xs font-bold text-white/95 tabular-nums">
            ×{{ formatNumber(item.count) }}
          </span>
        </div>
      </div>

      <div
        v-if="totalPairStickers > 0"
        class="rounded-2xl bg-black/25 px-3.5 py-2.5 text-left"
      >
        <div class="mb-1.5 flex items-center justify-between text-[11px] font-bold">
          <span class="truncate pr-2 text-[#ffeb3b]">
            {{ dm.self.name }} · {{ formatNumber(selfStickers) }}
          </span>
          <span class="truncate pl-2 text-white/90">
            {{ formatNumber(peerStickers) }} · {{ dm.peer.name }}
          </span>
        </div>
        <div class="flex h-1.5 w-full overflow-hidden rounded-full bg-white/20">
          <div
            class="h-full bg-[#ffeb3b]"
            :style="{ width: `${selfPct}%` }"
          />
        </div>
      </div>
    </div>
  </div>
</template>
