<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { formatDuration, formatNumber, mapReactions } from "@/utils/recap.utils"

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

const heroSticker = computed(() => props.slice.group.top_stickers?.[0] ?? null)
const topReactions = computed(() => mapReactions(props.slice.group.top_reactions, 4))
const totalAudioSec = computed(
  () =>
    (props.slice.group.summary.total_voice_seconds || 0) +
    (props.slice.group.summary.total_video_message_seconds || 0)
)

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 22, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-up pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("dmSlides.media.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("dmSlides.media.subtitle") }}</p>
    </div>

    <div class="my-auto flex flex-col gap-4 py-4">
      <div
        v-if="heroSticker"
        class="anim-up flex items-center gap-4 rounded-3xl bg-black/25 p-5"
      >
        <StickerPlayer
          :file="heroSticker.file"
          :emoji="heroSticker.emoji"
          size-class="w-20 h-20 shrink-0"
        />
        <div class="min-w-0">
          <div class="text-xs font-semibold text-white/70">
            {{ t("dmSlides.media.topSticker") }}
          </div>
          <div class="font-display mt-1 text-3xl font-black text-[#ffeb3b]">
            ×{{ formatNumber(heroSticker.count) }}
          </div>
          <div class="mt-0.5 text-xs text-white/75">
            {{
              t("slides.stickers.totalSent", {
                count: formatNumber(props.slice.group.summary.total_stickers)
              })
            }}
          </div>
        </div>
      </div>

      <div
        v-if="totalAudioSec >= 30"
        class="anim-up rounded-3xl bg-[#ffeb3b] p-5 text-[#2b0d61] shadow-xl"
      >
        <div class="text-xs font-bold tracking-wider uppercase opacity-75">
          {{ t("dmSlides.media.voiceTotal") }}
        </div>
        <div class="font-display mt-1 text-4xl font-black">
          {{ formatDuration(totalAudioSec) }}
        </div>
        <div class="mt-2 flex justify-between text-xs font-bold opacity-80">
          <span>{{ dm.self.name }}: {{ formatDuration(dm.self.audioSeconds) }}</span>
          <span>{{ dm.peer.name }}: {{ formatDuration(dm.peer.audioSeconds) }}</span>
        </div>
      </div>

      <div
        v-if="topReactions.length || props.slice.group.summary.total_photos > 0"
        class="anim-up grid grid-cols-2 gap-3"
      >
        <div class="rounded-2xl bg-black/25 p-4">
          <div class="text-[11px] font-semibold text-white/70">
            {{ t("summary.group.mediaPhotos") }}
          </div>
          <div class="font-display mt-1 text-2xl font-black">
            {{ formatNumber(props.slice.group.summary.total_photos) }}
          </div>
        </div>
        <div class="rounded-2xl bg-black/25 p-4">
          <div class="text-[11px] font-semibold text-white/70">
            {{ t("summary.group.mediaReactions") }}
          </div>
          <div class="font-display mt-1 text-2xl font-black text-[#ffd1dc]">
            {{ formatNumber(props.slice.group.summary.total_reactions) }}
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="topReactions.length"
      class="anim-up flex flex-wrap justify-center gap-2.5"
    >
      <div
        v-for="item in topReactions"
        :key="item.key"
        class="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3.5 py-2 text-sm"
      >
        <StickerPlayer
          v-if="item.stickerFile"
          :file="item.stickerFile"
          :emoji="item.emoji"
          size-class="w-5 h-5"
        />
        <span
          v-else
          class="text-lg leading-none"
        >
          {{ item.emoji }}
        </span>
        <span class="font-display text-xs font-bold tabular-nums">{{ item.count }}</span>
      </div>
    </div>
    <div
      v-else
      class="h-1"
    />
  </div>
</template>
