<script setup lang="ts">
import WordLab from "@/components/stories/WordLab.vue"
import SummaryTile from "./SummaryTile.vue"
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import {
  formatDuration,
  formatLocalizedDate,
  formatNumber,
  getCleanTopWords,
  mapReactions
} from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
  periodLabel: string
}>()

const { t } = useI18n()

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const topWords = computed(() =>
  getCleanTopWords(props.slice.group.top_words, Infinity).sort((a, b) => b[1] - a[1])
)
const topReactions = computed(() => mapReactions(props.slice.group.top_reactions, 5))
const topStickers = computed(() => (props.slice.group.top_stickers || []).slice(0, 4))
const totalAudioSec = computed(
  () =>
    (props.slice.group.summary.total_voice_seconds || 0) +
    (props.slice.group.summary.total_video_message_seconds || 0)
)
const callsCount = computed(() => props.slice.dmMetrics?.callsCount || 0)
const callsTotalSec = computed(() => props.slice.dmMetrics?.callsTotalSeconds || 0)
const signatureColumns = computed(() =>
  [
    { person: dm.value.self, isSelf: true },
    { person: dm.value.peer, isSelf: false }
  ].filter((col) => col.person.signatureWords.length > 0)
)
</script>

<template>
  <SummaryTile
    topic="activity"
    :total="dm.totalMessages"
    :points="slice.group.daily_timeline"
    :title="dm.self.name + ' × ' + dm.peer.name"
    :period="periodLabel"
  >
    <section class="rounded-[28px] bg-gradient-to-br from-[#be123c] to-[#881337] p-5 shadow-xl">
      <div class="mb-4 flex items-center gap-3">
        <div class="flex shrink-0 items-center -space-x-2.5">
          <UserAvatar
            :user-id="dm.self.userId"
            :name="dm.self.name"
            :photo-url="dm.self.photoUrl"
            size-class="w-11 h-11 ring-2 ring-white/35"
            text-class="text-xs"
          />
          <UserAvatar
            :user-id="dm.peer.userId"
            :name="dm.peer.name"
            size-class="w-11 h-11 ring-2 ring-[#ffeb3b]/50"
            text-class="text-xs"
          />
        </div>
        <div class="min-w-0">
          <div class="font-display truncate text-lg font-black">
            {{ dm.self.name }} × {{ dm.peer.name }}
          </div>
          <div class="text-xs text-white/80">
            {{ props.periodLabel }} ·
            {{ formatLocalizedDate(props.slice.group.summary.first_message_date) }} —
            {{ formatLocalizedDate(props.slice.group.summary.last_message_date) }}
          </div>
        </div>
      </div>

      <div class="font-display text-5xl leading-none font-black text-[#ffeb3b]">
        {{ formatNumber(dm.totalMessages) }}
      </div>
      <div class="mt-1 text-sm font-semibold text-white/90">
        {{ t("units.messagePlural", dm.totalMessages) }}
      </div>

      <div class="mt-4">
        <div class="mb-1.5 flex justify-between text-xs font-bold">
          <span>{{ dm.self.name }} · {{ dm.selfPct }}%</span>
          <span>{{ dm.peerPct }}% · {{ dm.peer.name }}</span>
        </div>
        <div class="flex h-2.5 overflow-hidden rounded-full bg-black/25">
          <div
            class="h-full bg-[#ffeb3b]"
            :style="{ width: `${dm.selfPct}%` }"
          />
        </div>
      </div>
    </section>
    <section
      v-if="props.slice.group.daily_timeline.length >= 2"
      class="rounded-3xl bg-white/[0.07] p-5"
    >
      <div class="font-display mb-3 text-sm font-bold">
        {{ t("summary.personal.activityDynamics") }}
      </div>
      <ActivityChart
        :points="props.slice.group.daily_timeline"
        bar-color-class="bg-white/30"
        peak-color-class="bg-[#ffeb3b]"
        height-class="h-36"
      />
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="dm.totalMessages"
    topic="duet"
  >
    <template #preview>
      <span>{{ dm.selfPct }}%</span>
      <small>/</small>
      <span>{{ dm.peerPct }}%</span>
    </template>
    <section class="grid grid-cols-2 gap-3">
      <div class="rounded-3xl bg-[#0e7c61] p-4">
        <div class="text-xs font-semibold text-white/80">
          {{ t("summary.personal.bestStreak") }}
        </div>
        <div class="font-display mt-1 text-3xl font-black text-[#a7f3d0]">
          {{ t("summary.personal.streakDays", { count: dm.bestStreak }) }}
        </div>
        <div class="mt-0.5 text-[11px] text-white/75">
          {{ formatNumber(dm.activeDays) }} {{ t("slides.rhythm.activeDaysFallback") }}
        </div>
      </div>

      <div class="rounded-3xl bg-[#183eb8] p-4">
        <div class="text-xs font-semibold text-white/80">
          {{ t("dmSlides.balance.starterTitle") }}
        </div>
        <div class="font-display mt-1 truncate text-xl font-black text-[#ffeb3b]">
          {{ dm.self.initiations >= dm.peer.initiations ? dm.self.name : dm.peer.name }}
        </div>
        <div class="mt-1 text-[11px] text-white/75">
          {{ formatNumber(dm.self.initiations) }} / {{ formatNumber(dm.peer.initiations) }}
        </div>
      </div>

      <div
        v-if="dm.self.medianReplySec > 0 || dm.peer.medianReplySec > 0"
        class="col-span-2 grid grid-cols-2 gap-3 rounded-3xl bg-white/[0.07] p-4"
      >
        <div>
          <div class="truncate text-[11px] text-white/70">
            {{ t("dmSlides.speed.replyLabel", { name: dm.self.name }) }}
          </div>
          <div class="font-display mt-0.5 text-lg font-extrabold text-[#5cc8ff]">
            {{ dm.self.medianReplySec > 0 ? formatDuration(dm.self.medianReplySec) : "—" }}
          </div>
        </div>
        <div>
          <div class="truncate text-[11px] text-white/70">
            {{ t("dmSlides.speed.replyLabel", { name: dm.peer.name }) }}
          </div>
          <div class="font-display mt-0.5 text-lg font-extrabold text-white">
            {{ dm.peer.medianReplySec > 0 ? formatDuration(dm.peer.medianReplySec) : "—" }}
          </div>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topWords.length"
    topic="words"
  >
    <template #preview>
      <span class="truncate">{{ topWords[0]?.[0] }}</span>
      <small>×{{ topWords[0]?.[1] }}</small>
    </template>
    <section
      v-if="topWords.length"
      class="rounded-3xl bg-[#9a3412] p-5"
    >
      <WordLab :slice="slice" />
      <div
        v-if="signatureColumns.length"
        class="mt-3 grid gap-2.5"
        :class="signatureColumns.length === 2 ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <div
          v-for="col in signatureColumns"
          :key="col.person.userId"
          class="flex flex-col gap-1.5 rounded-2xl bg-black/25 p-3"
        >
          <div
            class="font-display truncate text-xs font-extrabold"
            :class="col.isSelf ? 'text-[#ffeb3b]' : 'text-white'"
          >
            {{ col.person.name }}
          </div>
          <div
            v-for="item in col.person.signatureWords"
            :key="item.word"
            class="flex items-center justify-between gap-2 text-xs"
          >
            <span class="truncate font-semibold text-white/90">{{ item.word }}</span>
            <span class="shrink-0 font-bold text-white/70 tabular-nums">
              ×{{ formatNumber(item.count) }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topReactions.length"
    topic="reactions"
  >
    <template #preview>
      <span
        v-for="item in topReactions.slice(0, 3)"
        :key="item.key"
      >
        {{ item.emoji }}
      </span>
    </template>
    <section class="p-4">
      <div
        v-if="topReactions.length"
        class="flex flex-wrap gap-2"
      >
        <div
          v-for="item in topReactions"
          :key="item.key"
          class="inline-flex items-center gap-1.5 rounded-2xl bg-black/25 px-3 py-1.5"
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
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topStickers.length || callsCount || totalAudioSec"
    topic="media"
  >
    <template #preview>
      <StickerPlayer
        v-for="st in topStickers.slice(0, 3)"
        :key="st.file"
        :file="st.file"
        :emoji="st.emoji"
        size-class="size-8"
      />
      <span
        v-if="!topStickers.length"
        class="truncate text-base"
      >
        {{
          totalAudioSec
            ? formatDuration(totalAudioSec)
            : t("dmSlides.media.callsLabel") + " · " + callsCount
        }}
      </span>
    </template>
    <section
      v-if="topStickers.length || callsCount || totalAudioSec > 0"
      class="flex flex-col gap-3.5 rounded-3xl bg-[#541eb3] p-5"
    >
      <div
        v-if="callsCount > 0"
        class="flex items-baseline justify-between text-xs"
      >
        <span class="font-bold text-white/80">{{ t("dmSlides.media.callsLabel") }}</span>
        <span class="font-display text-base font-black text-[#a7f3d0]">
          {{ formatNumber(callsCount)
          }}{{ callsTotalSec >= 60 ? ` · ${formatDuration(callsTotalSec)}` : "" }}
        </span>
      </div>

      <div
        v-if="totalAudioSec > 0"
        class="flex items-baseline justify-between text-xs"
      >
        <span class="font-bold text-white/80">{{ t("dmSlides.media.voiceTotal") }}</span>
        <span class="font-display text-base font-black text-[#ffeb3b]">
          {{ formatDuration(totalAudioSec) }}
        </span>
      </div>

      <div
        v-if="topStickers.length"
        class="grid grid-cols-4 gap-2"
      >
        <div
          v-for="st in topStickers"
          :key="st.file"
          class="flex flex-col items-center gap-1 rounded-2xl bg-black/25 px-1 py-2.5"
        >
          <StickerPlayer
            :file="st.file"
            :emoji="st.emoji"
            size-class="w-12 h-12"
          />
          <span class="font-display text-[11px] font-bold tabular-nums">×{{ st.count }}</span>
        </div>
      </div>
    </section>
  </SummaryTile>
</template>
