<script setup lang="ts">
import SummaryTile from "./SummaryTile.vue"
import { ArrowRight, ArrowLeft } from "@lucide/vue"

import { computed } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { DailyActivityPoint, TelegramUserInfo, UserStats } from "@/types"
import {
  formatDuration,
  formatLocalizedDate,
  formatNumber,
  getNormalizedDomains,
  mapReactions
} from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
  tgUser: TelegramUserInfo
  dailyActivity: DailyActivityPoint[]
  groupTotalMessages: number
  periodLabel: string
}>()

const { t } = useI18n()

const displayName = computed(
  () =>
    props.tgUser.first_name || props.tgUser.username || props.stats.first_name || t("common.member")
)

const shareOfChat = computed(() => {
  if (!props.groupTotalMessages) return 0
  return Math.max(1, Math.round((props.stats.total_messages / props.groupTotalMessages) * 100))
})

const consistencyPct = computed(() => {
  const total = Math.max(props.stats.total_days_in_period || 1, 1)
  return Math.round(((props.stats.active_days || 0) / total) * 100)
})

const topDuet = computed(() => props.stats.top_duets?.[0] ?? null)
const otherDuets = computed(() => (props.stats.top_duets || []).slice(1, 4))
const duetToPct = computed(() => {
  if (!topDuet.value || !topDuet.value.total) return 50
  return Math.round((topDuet.value.replies_to / topDuet.value.total) * 100)
})

const topStickers = computed(() => (props.stats.top_stickers || []).slice(0, 4))
const reactionGroups = computed(() =>
  [
    {
      title: t("summary.personal.receivedReactions"),
      items: mapReactions(props.stats.top_reactions_received, 10)
    },
    {
      title: t("summary.personal.givenCount", { count: formatNumber(props.stats.reactions_given) }),
      items: mapReactions(props.stats.top_reactions_given, 10)
    }
  ].filter((group) => group.items.length)
)
const topDomains = computed(() => getNormalizedDomains(props.stats.top_domains, 4))

const audioSec = computed(
  () =>
    (props.stats.voice_duration_seconds || 0) + (props.stats.video_message_duration_seconds || 0)
)

const habitChips = computed(() =>
  [
    {
      label: t("summary.personal.streakChipLabel"),
      value: t("summary.personal.streakChipValue", {
        count: formatNumber(props.stats.consecutive_message_max)
      }),
      show: props.stats.consecutive_message_max >= 5
    },
    {
      label: t("summary.personal.editedChipLabel"),
      detailOnly: true,
      value: formatNumber(props.stats.edited_count),
      show: props.stats.edited_count >= 5
    },
    {
      label: t("summary.personal.voiceChipLabel"),
      value: formatDuration(audioSec.value),
      show: audioSec.value >= 30
    },
    {
      label: t("summary.personal.photosChipLabel"),
      value: formatNumber(props.stats.photo_count),
      show: props.stats.photo_count >= 5
    },
    {
      label: t("summary.personal.questionsChipLabel"),
      value: formatNumber(props.stats.question_count),
      show: props.stats.question_count >= 10
    },
    {
      label: t("summary.personal.capsChipLabel"),
      value: formatNumber(props.stats.caps_messages),
      show: props.stats.caps_messages >= 5
    }
  ].filter((h) => h.show)
)

const topForward = computed(() => {
  const selfLower = (props.stats.first_name || "").trim().toLowerCase()
  const found = Object.entries(props.stats.top_forwarded_from || {}).find(
    ([name, cnt]) => name.toLowerCase() !== selfLower && cnt >= 5
  )
  return found ? { name: found[0], count: found[1] } : null
})
const previewStat = computed(() => habitChips.value.find((item) => !item.detailOnly))
</script>

<template>
  <SummaryTile
    topic="activity"
    :total="stats.total_messages"
    :points="dailyActivity"
    :title="displayName"
    :period="periodLabel"
  >
    <section class="rounded-[28px] bg-gradient-to-br from-[#1d7ce0] to-[#0f4896] p-5 shadow-xl">
      <div class="mb-5 flex items-center gap-3.5">
        <UserAvatar
          :user-id="props.tgUser.id"
          :name="displayName"
          :photo-url="props.tgUser.photo_url"
          size-class="w-14 h-14 ring-2 ring-white/30"
          text-class="text-base"
        />
        <div class="min-w-0">
          <div class="font-display truncate text-xl font-black">{{ displayName }}</div>
          <div class="text-xs text-white/80">
            {{ props.periodLabel }} · {{ formatLocalizedDate(props.stats.first_message_date) }} —
            {{ formatLocalizedDate(props.stats.last_message_date) }}
          </div>
        </div>
      </div>

      <div class="flex items-baseline justify-between gap-2">
        <div>
          <div class="font-display text-5xl leading-none font-black text-[#ffeb3b]">
            {{ formatNumber(props.stats.total_messages) }}
          </div>
          <div class="mt-1 text-sm font-semibold text-white/85">
            {{ t("units.messagePlural", props.stats.total_messages) }}
          </div>
        </div>
        <div class="font-display rounded-full bg-black/25 px-3.5 py-1.5 text-xs font-extrabold">
          {{ t("summary.personal.rankBadge", { rank: props.stats.message_rank || "—" }) }}
        </div>
      </div>

      <div
        v-if="shareOfChat > 0"
        class="mt-4"
      >
        <div class="mb-1.5 flex justify-between text-xs font-semibold text-white/80">
          <span>{{ t("summary.personal.chatShare") }}</span>
          <span class="font-display text-[#ffeb3b]">{{ shareOfChat }}%</span>
        </div>
        <div class="h-2.5 overflow-hidden rounded-full bg-black/25">
          <div
            class="h-full rounded-full bg-[#ffeb3b]"
            :style="{ width: `${Math.min(100, shareOfChat)}%` }"
          />
        </div>
      </div>
    </section>
    <section class="grid grid-cols-2 gap-3">
      <div class="rounded-3xl bg-[#0e7c61] p-4">
        <div class="text-xs font-semibold text-white/80">
          {{ t("summary.personal.bestStreak") }}
        </div>
        <div class="font-display mt-1 text-3xl font-black text-[#a7f3d0]">
          {{ t("summary.personal.streakDays", { count: props.stats.longest_streak }) }}
        </div>
        <div class="mt-0.5 text-[11px] text-white/75">
          {{ t("summary.personal.activeDaysPct", { pct: consistencyPct }) }}
        </div>
      </div>

      <div class="rounded-3xl bg-[#c92a54] p-4">
        <div class="text-xs font-semibold text-white/80">
          {{ t("summary.personal.reactions") }}
        </div>
        <div class="font-display mt-1 text-3xl font-black text-white">
          {{ formatNumber(props.stats.reactions_received) }}
        </div>
        <div class="mt-0.5 text-[11px] text-white/75">
          {{
            t("summary.personal.givenCount", { count: formatNumber(props.stats.reactions_given) })
          }}
        </div>
      </div>

      <div
        v-if="props.stats.most_active_date"
        class="col-span-2 flex items-center justify-between gap-3 rounded-3xl bg-[#183eb8] p-4"
      >
        <div>
          <div class="text-xs font-semibold text-white/75">
            {{ t("summary.personal.loudestDay") }}
          </div>
          <div class="font-display mt-0.5 text-lg font-extrabold text-white">
            {{ formatLocalizedDate(props.stats.most_active_date) }}
          </div>
        </div>
        <div class="font-display shrink-0 text-3xl font-black text-[#ffeb3b] tabular-nums">
          {{ formatNumber(props.stats.max_messages_single_day) }}
        </div>
      </div>
    </section>
    <section
      v-if="props.dailyActivity.length >= 2"
      class="rounded-3xl bg-white/[0.07] p-5"
    >
      <div class="font-display mb-3 text-sm font-bold">
        {{ t("summary.personal.activityDynamics") }}
      </div>
      <ActivityChart
        :points="props.dailyActivity"
        bar-color-class="bg-white/30"
        peak-color-class="bg-[#38bdf8]"
        height-class="h-36"
      />
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topDuet && topDuet.total >= 5"
    topic="people"
  >
    <template #preview>
      <UserAvatar
        :user-id="topDuet.user_id"
        :name="topDuet.name"
        size-class="size-8"
      />
      <span class="truncate text-base">{{ topDuet.name }}</span>
    </template>
    <section
      v-if="topDuet && topDuet.total >= 5"
      class="duet-detail rounded-3xl bg-[#ffeb3b] p-5 text-[#3b0764]"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[11px] font-bold tracking-wider uppercase opacity-70">
            {{ t("summary.personal.topDuet") }}
          </div>
          <div class="font-display mt-0.5 truncate text-xl font-black">{{ topDuet.name }}</div>
        </div>
        <div class="flex shrink-0 items-center -space-x-2.5">
          <UserAvatar
            :user-id="props.tgUser.id"
            :name="displayName"
            :photo-url="props.tgUser.photo_url"
            size-class="w-10 h-10 ring-2 ring-[#ffeb3b]"
            text-class="text-[11px]"
          />
          <UserAvatar
            :user-id="topDuet.user_id"
            :name="topDuet.name"
            size-class="w-10 h-10 ring-2 ring-[#ffeb3b]"
            text-class="text-[11px]"
          />
        </div>
      </div>

      <div class="mt-3 flex items-baseline gap-2">
        <span class="font-display text-4xl leading-none font-black">
          {{ formatNumber(topDuet.total) }}
        </span>
        <span class="text-xs font-bold opacity-80">
          {{ t("summary.personal.mutualReplies") }}
        </span>
      </div>

      <div class="mt-3">
        <div class="mb-1 flex justify-between text-[11px] font-bold">
          <span>
            <i18n-t
              keypath="slides.duets.youArrow"
              scope="global"
            >
              <template #arrow><ArrowRight class="inline size-4" /></template>
              <template #count>{{ formatNumber(topDuet.replies_to) }}</template>
            </i18n-t>
          </span>
          <span>
            <i18n-t
              keypath="slides.duets.arrowYou"
              scope="global"
            >
              <template #arrow><ArrowLeft class="inline size-4" /></template>
              <template #count>{{ formatNumber(topDuet.replies_from) }}</template>
            </i18n-t>
          </span>
        </div>
        <div class="flex h-2.5 overflow-hidden rounded-full bg-[#3b0764]/20">
          <div
            class="h-full bg-[#3b0764]"
            :style="{ width: `${duetToPct}%` }"
          />
        </div>
      </div>

      <div
        v-if="otherDuets.length"
        class="mt-4 flex flex-wrap gap-2 border-t border-[#3b0764]/15 pt-3"
      >
        <span
          v-for="p in otherDuets"
          :key="p.user_id"
          class="inline-flex items-center gap-1.5 rounded-full bg-[#3b0764]/10 px-2.5 py-1 text-xs font-bold"
        >
          <span class="max-w-[120px] truncate">{{ p.name }}</span>
          <span class="opacity-70">×{{ formatNumber(p.total) }}</span>
        </span>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="reactionGroups.length"
    topic="reactions"
  >
    <template #preview>
      <span
        v-for="item in reactionGroups[0].items.slice(0, 3)"
        :key="item.key"
      >
        {{ item.emoji }}
      </span>
    </template>
    <section
      v-for="group in reactionGroups"
      :key="group.title"
      class="rounded-3xl bg-white/[0.07] p-5"
    >
      <div class="font-display mb-3 text-sm font-bold">
        {{ group.title }}
      </div>
      <div class="flex flex-wrap gap-2.5">
        <div
          v-for="item in group.items"
          :key="item.key"
          class="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-3.5 py-2"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-6 h-6"
          />
          <span
            v-else
            class="text-xl leading-none"
          >
            {{ item.emoji }}
          </span>
          <span class="font-display text-sm font-bold tabular-nums">{{ item.count }}</span>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topStickers.length"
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
    </template>
    <section
      v-if="topStickers.length"
      class="rounded-3xl bg-[#5b21b6] p-5"
    >
      <div class="mb-3.5 flex items-baseline justify-between">
        <span class="font-display text-base font-black text-[#ffeb3b]">
          {{ t("summary.personal.favoriteStickers") }}
        </span>
        <span class="text-xs text-white/75">
          {{ t("summary.personal.totalCount", { count: formatNumber(props.stats.sticker_count) }) }}
        </span>
      </div>
      <div class="grid grid-cols-4 gap-2.5">
        <div
          v-for="st in topStickers"
          :key="st.file"
          class="flex flex-col items-center gap-1.5 rounded-2xl bg-black/25 px-1.5 py-3"
        >
          <StickerPlayer
            :file="st.file"
            :emoji="st.emoji"
            size-class="w-14 h-14"
          />
          <span class="font-display text-xs font-bold tabular-nums">×{{ st.count }}</span>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="habitChips.length || topDomains.length || topForward"
    topic="habits"
  >
    <template #preview>
      <span class="truncate text-base">
        {{ previewStat?.value || topDomains[0]?.[0] || topForward?.name }}
      </span>
      <small
        v-if="previewStat"
        class="truncate"
      >
        {{ previewStat.label }}
      </small>
    </template>
    <section
      v-if="habitChips.length || topDomains.length || topForward"
      class="flex flex-col gap-4 rounded-3xl bg-white/[0.07] p-5"
    >
      <div v-if="habitChips.length">
        <div class="font-display mb-2.5 text-sm font-bold">{{ t("summary.personal.habits") }}</div>
        <div class="grid grid-cols-2 gap-2.5">
          <div
            v-for="h in habitChips"
            :key="h.label"
            class="rounded-2xl bg-black/25 px-3.5 py-3"
          >
            <div class="font-display text-lg font-extrabold text-[#5cc8ff] tabular-nums">
              {{ h.value }}
            </div>
            <div class="mt-0.5 text-[11px] text-white/75">{{ h.label }}</div>
          </div>
        </div>
      </div>

      <div v-if="topDomains.length">
        <div class="font-display mb-2 text-sm font-bold">
          {{ t("summary.personal.topLinks", { count: formatNumber(props.stats.link_count) }) }}
        </div>
        <div class="flex flex-col gap-1.5 text-sm">
          <div
            v-for="[domain, cnt] in topDomains"
            :key="domain"
            class="flex justify-between gap-2"
          >
            <span class="truncate text-white/90">{{ domain }}</span>
            <span class="font-display font-bold text-[#ffeb3b] tabular-nums">
              {{ formatNumber(cnt) }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="topForward"
        class="flex justify-between gap-2 border-t border-white/10 pt-3 text-xs"
      >
        <span class="shrink-0 text-white/70">{{ t("summary.personal.topForwards") }}</span>
        <span class="font-display truncate font-bold text-[#a7f3d0]">
          {{ topForward.name }} · ×{{ formatNumber(topForward.count) }}
        </span>
      </div>
    </section>
  </SummaryTile>
</template>
