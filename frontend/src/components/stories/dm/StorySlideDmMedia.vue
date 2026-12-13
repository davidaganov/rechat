<script setup lang="ts">
import gsap from "gsap"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { EmojiBurstEngine } from "@/utils/emojiBurst"
import type { ReactionDisplayItem } from "@/utils/recap.utils"
import { formatDuration, formatNumber, mapReactions } from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
}>()

const WAVEFORM_BARS = [38, 72, 50, 96, 62, 100, 45, 82, 92, 54, 76, 40]

const { t } = useI18n()
const vibration = useVibration()
const rootEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)

let engine: EmojiBurstEngine | null = null

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const topReactions = computed(() => mapReactions(props.slice.group.top_reactions, 5))

const totalAudioSec = computed(
  () =>
    (props.slice.group.summary.total_voice_seconds || 0) +
    (props.slice.group.summary.total_video_message_seconds || 0)
)
const selfAudioPct = computed(() =>
  totalAudioSec.value > 0
    ? Math.round((dm.value.self.audioSeconds / totalAudioSec.value) * 100)
    : 50
)
const soleVoicePerson = computed(() => {
  if (dm.value.self.audioSeconds > 0 && dm.value.peer.audioSeconds === 0) return dm.value.self.name
  if (dm.value.peer.audioSeconds > 0 && dm.value.self.audioSeconds === 0) return dm.value.peer.name
  return ""
})

const callsCount = computed(() => props.slice.dmMetrics?.callsCount || 0)
const callsTotalSec = computed(() => props.slice.dmMetrics?.callsTotalSeconds || 0)
const callsLongestSec = computed(() => props.slice.dmMetrics?.callsLongestSeconds || 0)

const mediaBreakdown = computed(() => {
  const s = props.slice.group.summary
  const videoAndGifs = (s.total_video || 0) + (s.total_gifs || 0)
  const items = [
    {
      key: "photos",
      label: t("summary.group.mediaPhotos"),
      value: s.total_photos || 0,
      barClass: "bg-[#38bdf8]",
      textClass: "text-[#bae6fd]"
    },
    {
      key: "video",
      label: t("slides.groupMedia.videoStat"),
      value: videoAndGifs,
      barClass: "bg-[#34d399]",
      textClass: "text-[#a7f3d0]"
    },
    {
      key: "reactions",
      label: t("summary.group.mediaReactions"),
      value: s.total_reactions || 0,
      barClass: "bg-[#fb7185]",
      textClass: "text-[#fecdd3]"
    }
  ].filter((item) => item.value > 0)

  const sum = Math.max(
    1,
    items.reduce((acc, item) => acc + item.value, 0)
  )
  return items.map((item) => ({
    ...item,
    pct: Math.max(8, Math.round((item.value / sum) * 100))
  }))
})

const handleReactionTap = (item: ReactionDisplayItem, event: MouseEvent) => {
  const el = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  if (!el || !engine) return
  const rect = el.getBoundingClientRect()
  gsap.fromTo(el, { scale: 0.88 }, { scale: 1, duration: 0.4, ease: "elastic.out(1.2, 0.45)" })
  vibration.medium()
  engine.burst(item.emoji || "✨", rect.left + rect.width / 2, rect.top + rect.height / 2, 1.0)
}

const handleResize = () => {
  engine?.resize()
}

onMounted(() => {
  if (canvasEl.value) {
    engine = new EmojiBurstEngine(canvasEl.value)
    window.addEventListener("resize", handleResize)
  }
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 22, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: "power3.out" }
  )
})

onBeforeUnmount(() => {
  window.removeEventListener("resize", handleResize)
  engine?.destroy()
  engine = null
})
</script>

<template>
  <div
    ref="rootEl"
    class="relative flex min-h-full flex-col justify-between px-6 py-7"
  >
    <Teleport to="body">
      <canvas
        ref="canvasEl"
        class="pointer-events-none fixed inset-0 z-20"
      />
    </Teleport>

    <div class="anim-up relative z-10 pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("dmSlides.media.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("dmSlides.media.subtitle") }}</p>
    </div>

    <div class="relative z-10 my-auto flex flex-col gap-3.5 py-4">
      <div
        v-if="totalAudioSec >= 30"
        class="anim-up rounded-3xl bg-[#ffeb3b] p-5 text-[#1e1b4b] shadow-xl"
      >
        <div class="flex items-center justify-between gap-3">
          <div>
            <div class="text-[11px] font-bold tracking-wider uppercase opacity-70">
              {{ t("dmSlides.media.voiceTotal") }}
            </div>
            <div class="font-display mt-1 text-4xl leading-none font-black">
              {{ formatDuration(totalAudioSec) }}
            </div>
          </div>
          <div
            class="flex h-11 items-center gap-1"
            aria-hidden="true"
          >
            <span
              v-for="(pct, idx) in WAVEFORM_BARS"
              :key="idx"
              class="w-1 rounded-full bg-[#1e1b4b]/75"
              :style="{ height: `${pct}%` }"
            />
          </div>
        </div>

        <div class="mt-3.5">
          <div
            v-if="soleVoicePerson"
            class="text-xs font-bold opacity-80"
          >
            {{ t("dmSlides.media.voiceSolo", { name: soleVoicePerson }) }}
          </div>
          <template v-else>
            <div class="mb-1 flex justify-between text-[11px] font-bold opacity-85">
              <span>{{ dm.self.name }} · {{ formatDuration(dm.self.audioSeconds) }}</span>
              <span>{{ formatDuration(dm.peer.audioSeconds) }} · {{ dm.peer.name }}</span>
            </div>
            <div class="flex h-1.5 w-full overflow-hidden rounded-full bg-[#1e1b4b]/20">
              <div
                class="h-full bg-[#1e1b4b]"
                :style="{ width: `${selfAudioPct}%` }"
              />
            </div>
          </template>
        </div>
      </div>

      <div
        v-if="callsCount > 0"
        class="anim-up flex items-center justify-between gap-3 rounded-3xl border border-white/12 bg-black/28 px-5 py-4"
      >
        <div>
          <div class="text-[11px] font-semibold text-white/70">
            {{ t("dmSlides.media.callsLabel") }}
          </div>
          <div class="font-display mt-0.5 text-2xl font-black text-[#a7f3d0]">
            {{ formatNumber(callsCount) }}
            <span
              v-if="callsTotalSec >= 60"
              class="text-base font-bold text-white/85"
            >
              · {{ formatDuration(callsTotalSec) }}
            </span>
          </div>
        </div>
        <div
          v-if="callsLongestSec >= 60"
          class="text-right"
        >
          <div class="text-[10px] font-semibold text-white/55">
            {{ t("dmSlides.media.longestCall") }}
          </div>
          <div class="font-display text-sm font-extrabold text-white">
            {{ formatDuration(callsLongestSec) }}
          </div>
        </div>
      </div>

      <div
        v-if="mediaBreakdown.length"
        class="anim-up rounded-3xl border border-white/10 bg-black/28 p-4"
      >
        <div class="mb-3 flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-white/10">
          <div
            v-for="item in mediaBreakdown"
            :key="item.key"
            class="h-full rounded-full"
            :class="item.barClass"
            :style="{ width: `${item.pct}%` }"
          />
        </div>
        <div
          class="grid gap-2"
          :class="
            mediaBreakdown.length === 3
              ? 'grid-cols-3'
              : mediaBreakdown.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-1'
          "
        >
          <div
            v-for="item in mediaBreakdown"
            :key="item.key"
          >
            <div class="flex items-center gap-1.5 text-[11px] font-semibold text-white/70">
              <span
                class="h-2 w-2 shrink-0 rounded-full"
                :class="item.barClass"
              />
              <span class="truncate">{{ item.label }}</span>
            </div>
            <div
              class="font-display mt-0.5 text-xl font-black tabular-nums"
              :class="item.textClass"
            >
              {{ formatNumber(item.value) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="topReactions.length"
      class="anim-up relative z-10 flex items-center justify-center gap-2"
    >
      <button
        v-for="item in topReactions"
        :key="item.key"
        type="button"
        class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-sm transition-transform active:scale-95"
        @click.stop="(e) => handleReactionTap(item, e)"
      >
        <StickerPlayer
          v-if="item.stickerFile"
          :file="item.stickerFile"
          :emoji="item.emoji"
          size-class="w-5 h-5"
        />
        <span
          v-else
          class="text-base leading-none"
        >
          {{ item.emoji }}
        </span>
        <span class="font-display text-xs font-bold tabular-nums">{{ item.count }}</span>
      </button>
    </div>
    <div
      v-else
      class="h-1"
    />
  </div>
</template>
