<script setup lang="ts">
import SummaryTile from "./SummaryTile.vue"
import { DialogRoot, DialogPortal, DialogContent, DialogTitle, DialogTrigger } from "reka-ui"
import { ArrowRight, Play } from "@lucide/vue"

import { computed, ref, defineAsyncComponent } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { PeriodDataSlice, GroupRecapResponse } from "@/types"
import {
  formatDuration,
  formatLocalizedDate,
  formatMemberName,
  formatNumber,
  mapReactions
} from "@/utils/recap.utils"

const ChatBattle = defineAsyncComponent(() => import("../pages/ChatBattle.vue"))
const battling = ref(false)
const props = withDefaults(
  defineProps<{
    slice: PeriodDataSlice
    me: string
    selfPhotoUrl?: string
    group: GroupRecapResponse
    periodLabel: string
    chatTitle?: string
    chatId?: string
    memberCount?: number
  }>(),
  {
    selfPhotoUrl: "",
    chatTitle: "",
    chatId: "",
    memberCount: 0
  }
)

const { t } = useI18n()

const topMembers = computed(() => {
  const list = (props.group.leaderboards?.messages || []).slice(0, 7)
  const max = Math.max(1, ...list.map((m) => m.value))
  return list.map((m) => ({
    ...m,
    widthPct: Math.max(12, Math.round((m.value / max) * 100))
  }))
})

const topDuets = computed(() => (props.group.top_duets || []).slice(0, 4))
const topGroupReactions = computed(() => mapReactions(props.group.top_reactions, 5))
const reactionPairs = computed(() => (props.group.reaction_pairs || []).slice(0, 3))
const topForwards = computed(() => (props.group.top_forwarded_from || []).slice(0, 10))
const topStickers = computed(() => (props.group.top_stickers || []).slice(0, 4))
const coreWriters = computed(() => props.group.summary.core_80_writers || 0)
const totalPolls = computed(() => props.group.summary.total_polls || 0)

const totalAudioSec = computed(
  () =>
    (props.group.summary.total_voice_seconds || 0) +
    (props.group.summary.total_video_message_seconds || 0)
)

const mediaStats = computed(() =>
  [
    {
      label: t("summary.group.mediaPhotos"),
      value: formatNumber(props.group.summary.total_photos),
      show: props.group.summary.total_photos > 0
    },
    {
      label: t("summary.group.mediaStickers"),
      value: formatNumber(props.group.summary.total_stickers),
      show: props.group.summary.total_stickers > 0
    },
    {
      label: t("summary.group.mediaVoice"),
      value: formatDuration(totalAudioSec.value),
      show: totalAudioSec.value >= 60
    },
    {
      label: t("summary.group.mediaReactions"),
      value: formatNumber(props.group.summary.total_reactions),
      show:
        props.group.summary.total_reactions > 0 &&
        !topGroupReactions.value.length &&
        !reactionPairs.value.length
    },
    {
      label: t("summary.group.mediaEdited"),
      detailOnly: true,
      value: formatNumber(props.group.summary.total_edited),
      show: props.group.summary.total_edited > 0
    },
    {
      label: t("summary.group.mediaLinks"),
      value: formatNumber(props.group.summary.total_links),
      show: props.group.summary.total_links > 0
    }
  ].filter((m) => m.show)
)
const previewStat = computed(() => mediaStats.value.find((item) => !item.detailOnly))
</script>

<template>
  <SummaryTile
    topic="activity"
    :total="group.summary.total_messages"
    :points="group.daily_timeline"
    :title="chatTitle"
    :period="periodLabel"
  >
    <section class="rounded-[28px] bg-gradient-to-br from-[#1d7ce0] to-[#0d3b7d] p-5 shadow-xl">
      <div class="mb-2.5 flex items-center gap-2.5">
        <UserAvatar
          v-if="props.chatTitle"
          kind="chat"
          :chat-id="props.chatId"
          :name="props.chatTitle"
          size-class="w-7 h-7 rounded-lg"
          text-class="text-[10px]"
        />
        <div class="truncate text-xs font-bold text-white/85">
          {{ `${props.chatTitle || t("summary.group.chatHistoryTitle")} · ${props.periodLabel}` }}
        </div>
      </div>
      <div class="font-display text-5xl leading-none font-black text-[#ffeb3b]">
        {{ formatNumber(props.group.summary.total_messages) }}
      </div>
      <div class="mt-1.5 text-sm font-semibold text-white/90">
        {{
          t("summary.group.membersCountLine", {
            msgWord: t("units.messagePlural", props.group.summary.total_messages),
            count: props.group.summary.active_users
          })
        }}
      </div>
      <div class="mt-1 text-xs text-white/70">
        {{ formatLocalizedDate(props.group.summary.first_message_date) }} —
        {{ formatLocalizedDate(props.group.summary.last_message_date) }}
      </div>

      <div
        v-if="props.group.peak_day"
        class="mt-4 flex items-center justify-between rounded-2xl bg-black/25 px-4 py-2.5 text-xs font-bold"
      >
        <span class="text-white/75">{{ t("summary.group.peakDay") }}</span>
        <span class="text-[#ffeb3b]">
          {{ formatLocalizedDate(props.group.peak_day.date) }} ·
          {{ formatNumber(props.group.peak_day.count) }}
        </span>
      </div>

      <div
        v-if="coreWriters >= 1 || totalPolls >= 1"
        class="mt-2.5 grid gap-2"
        :class="coreWriters >= 1 && totalPolls >= 1 ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <div
          v-if="coreWriters >= 1"
          class="rounded-2xl bg-black/25 px-3.5 py-2.5 text-xs"
        >
          <div class="text-[11px] font-semibold text-white/70">
            {{ t("slides.groupOverview.chatCoreLabel") }}
          </div>
          <div class="font-display mt-0.5 font-extrabold text-[#a7f3d0]">
            {{
              props.memberCount > props.group.summary.active_users
                ? t("slides.groupOverview.chatCoreWithMembers", {
                    core: coreWriters,
                    total: formatNumber(props.memberCount)
                  })
                : t("slides.groupOverview.chatCoreActiveOnly", {
                    core: coreWriters,
                    active: formatNumber(props.group.summary.active_users)
                  })
            }}
          </div>
        </div>
        <div
          v-if="totalPolls >= 1"
          class="rounded-2xl bg-black/25 px-3.5 py-2.5 text-xs"
        >
          <div class="text-[11px] font-semibold text-white/70">
            {{ t("slides.groupOverview.pollsLabel") }}
          </div>
          <div class="font-display mt-0.5 font-extrabold text-white">
            {{ formatNumber(totalPolls) }}
            <span
              v-if="props.group.summary.top_poll_creator"
              class="text-[11px] font-semibold text-white/70"
            >
              · {{ props.group.summary.top_poll_creator.name }}
            </span>
          </div>
        </div>
      </div>
    </section>
    <section
      v-if="props.group.daily_timeline.length >= 2"
      class="rounded-3xl bg-white/[0.07] p-5"
    >
      <div class="font-display mb-3 text-sm font-bold">{{ t("summary.group.chatActivity") }}</div>
      <ActivityChart
        :points="props.group.daily_timeline"
        bar-color-class="bg-white/30"
        peak-color-class="bg-[#ffeb3b]"
        height-class="h-36"
      />
    </section>
  </SummaryTile>
  <div
    class="-order-1 col-span-2"
    v-if="
      topMembers.length > 1 &&
      Object.values(slice.dailyByUser).filter((points) => points.length).length > 1
    "
  >
    <DialogRoot v-model:open="battling">
      <DialogTrigger
        class="flex w-full items-center gap-3 rounded-2xl bg-white/6 p-3 text-left text-sm font-bold"
      >
        <span
          class="flex items-center -space-x-1.5"
          aria-hidden="true"
        >
          <i class="size-5 rounded-full bg-teal-300" />
          <i class="size-7 rounded-full bg-yellow-300" />
          <i class="size-4 rounded-full bg-pink-400" />
        </span>
        {{ t("extra.battle") }}
        <Play class="ml-auto size-4 fill-current text-sky-300" />
      </DialogTrigger>
      <DialogPortal>
        <DialogContent
          class="fixed inset-0 z-[80] bg-[#070a20] outline-none"
          :aria-describedby="undefined"
        >
          <DialogTitle class="sr-only">{{ t("extra.battle") }}</DialogTitle>
          <ChatBattle
            :slice="slice"
            :me="me"
            :self-photo-url="selfPhotoUrl"
            :chat-id="chatId"
            @close="battling = false"
          />
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
  <SummaryTile
    v-if="topMembers.length || topDuets.length"
    topic="people"
  >
    <template #preview>
      <span class="flex -space-x-2">
        <UserAvatar
          v-for="m in topMembers.slice(0, 3)"
          :key="m.user_id"
          :user-id="m.user_id"
          :name="formatMemberName(m)"
          size-class="size-8 ring-2 ring-[#a6e4ff]"
        />
      </span>
      <small v-if="group.summary.active_users">
        {{ formatNumber(group.summary.active_users) }}
      </small>
    </template>
    <section
      v-if="topMembers.length"
      class="rounded-3xl bg-[#1636a8] p-5"
    >
      <div class="font-display mb-3.5 text-base font-black text-[#ffeb3b]">
        {{ t("summary.group.topVoices") }}
      </div>
      <div class="flex flex-col gap-3">
        <div
          v-for="(member, idx) in topMembers"
          :key="member.user_id"
          class="flex flex-col gap-1.5"
        >
          <div class="flex items-center justify-between gap-2 text-sm">
            <div class="flex min-w-0 items-center gap-2.5">
              <span class="font-display w-4 shrink-0 text-xs font-extrabold text-[#ffeb3b]">
                {{ idx + 1 }}.
              </span>
              <UserAvatar
                :user-id="member.user_id"
                :name="formatMemberName(member)"
                size-class="w-7 h-7"
                text-class="text-[10px]"
              />
              <span class="truncate font-bold">{{ formatMemberName(member) }}</span>
            </div>
            <span class="font-display shrink-0 text-sm font-extrabold tabular-nums">
              {{ formatNumber(member.value) }}
            </span>
          </div>
          <div class="h-2 overflow-hidden rounded-full bg-black/25">
            <div
              class="h-full rounded-full"
              :class="idx === 0 ? 'bg-[#ffeb3b]' : 'bg-white/75'"
              :style="{ width: `${member.widthPct}%` }"
            />
          </div>
        </div>
      </div>
    </section>
    <section
      v-if="topDuets.length"
      class="rounded-3xl bg-[#7e168a] p-5"
    >
      <div class="font-display mb-3.5 text-base font-black text-[#ffeb3b]">
        {{ t("summary.group.chatDuets") }}
      </div>
      <div class="flex flex-col gap-2.5">
        <div
          v-for="(duet, idx) in topDuets"
          :key="`${duet.user_a}-${duet.user_b}`"
          class="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
          :class="idx === 0 ? 'bg-[#ffeb3b] text-[#3b0764]' : 'bg-black/25 text-white'"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <div class="flex shrink-0 items-center -space-x-2">
              <UserAvatar
                :user-id="duet.user_a"
                :name="duet.name_a"
                size-class="w-7 h-7 ring-1 ring-black/20"
                text-class="text-[9px]"
              />
              <UserAvatar
                :user-id="duet.user_b"
                :name="duet.name_b"
                size-class="w-7 h-7 ring-1 ring-black/20"
                text-class="text-[9px]"
              />
            </div>
            <span class="truncate text-xs font-bold">{{ duet.name_a }} × {{ duet.name_b }}</span>
          </div>
          <span class="font-display shrink-0 text-sm font-black tabular-nums">
            {{ formatNumber(duet.interactions) }}
          </span>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topGroupReactions.length || reactionPairs.length"
    topic="reactions"
  >
    <template #preview>
      <span
        v-for="item in topGroupReactions.slice(0, 3)"
        :key="item.key"
      >
        {{ item.emoji }}
      </span>
      <b v-if="!topGroupReactions.length">{{ formatNumber(group.summary.total_reactions) }}</b>
    </template>
    <section
      v-if="topGroupReactions.length || reactionPairs.length"
      class="flex flex-col gap-3.5 rounded-3xl bg-[#b3123b] p-5"
    >
      <div class="flex items-baseline justify-between">
        <span class="font-display text-base font-black text-[#ffd1dc]">
          {{ t("summary.group.reactionsAndFans") }}
        </span>
        <span class="font-display text-sm font-bold tabular-nums">
          {{ formatNumber(props.group.summary.total_reactions) }}
        </span>
      </div>

      <div
        v-if="topGroupReactions.length"
        class="flex flex-wrap gap-2"
      >
        <div
          v-for="item in topGroupReactions"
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

      <div
        v-if="reactionPairs.length"
        class="flex flex-col gap-2"
      >
        <div
          v-for="pair in reactionPairs"
          :key="`${pair.reactor_id}-${pair.author_id}`"
          class="flex items-center justify-between gap-2 rounded-2xl bg-black/25 px-3.5 py-2.5 text-xs"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 text-xs font-bold">
              <UserAvatar
                :user-id="pair.reactor_id"
                :name="pair.reactor_name"
                size-class="size-6"
              />
              <span class="truncate">{{ pair.reactor_name }}</span>
              <ArrowRight class="size-4 shrink-0 opacity-70" />
              <UserAvatar
                :user-id="pair.author_id"
                :name="pair.author_name"
                size-class="size-6"
              />
              <span class="truncate">{{ pair.author_name }}</span>
            </div>
          </div>
          <span class="font-display shrink-0 font-extrabold text-[#ffeb3b] tabular-nums">
            {{ formatNumber(pair.count) }}
          </span>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topStickers.length || mediaStats.length"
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
        v-if="!topStickers.length && previewStat"
        class="truncate text-base"
      >
        {{ previewStat?.label }} · {{ previewStat?.value }}
      </span>
    </template>
    <section
      v-if="topStickers.length || mediaStats.length"
      class="flex flex-col gap-4 rounded-3xl bg-[#541eb3] p-5"
    >
      <div v-if="topStickers.length">
        <div class="font-display mb-3 text-base font-black text-[#ffeb3b]">
          {{ t("summary.group.topChatStickers") }}
        </div>
        <div class="grid grid-cols-4 gap-2">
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
      </div>

      <div
        v-if="mediaStats.length"
        class="grid grid-cols-2 gap-2"
      >
        <div
          v-for="(m, index) in mediaStats"
          :class="{ 'col-span-2': mediaStats.length % 2 && index === mediaStats.length - 1 }"
          :key="m.label"
          class="rounded-2xl bg-black/25 p-3 text-center"
        >
          <div class="font-display text-base font-extrabold tabular-nums">{{ m.value }}</div>
          <div class="mt-0.5 text-[10px] text-white/75">{{ m.label }}</div>
        </div>
      </div>
    </section>
  </SummaryTile>
  <SummaryTile
    v-if="topForwards.length"
    topic="forwards"
  >
    <template #preview>
      <span class="truncate text-base">{{ topForwards[0]?.name }}</span>
    </template>
    <section
      v-if="topForwards.length"
      class="rounded-3xl bg-[#0d5953] p-5"
    >
      <div class="font-display mb-3 text-base font-black text-[#a7f3d0]">
        {{ t("summary.group.forwardedFromChannels") }}
      </div>
      <div class="flex flex-col gap-2.5">
        <div
          v-for="(fwd, idx) in topForwards"
          :key="fwd.name"
          class="flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
          :class="idx === 0 ? 'bg-[#f5f3ee] text-[#042f2e]' : 'bg-black/25 text-white'"
        >
          <span class="font-display truncate text-sm font-extrabold">
            {{ idx + 1 }}. {{ fwd.name }}
          </span>
          <span class="font-display shrink-0 text-base font-black tabular-nums">
            {{ formatNumber(fwd.count) }}
          </span>
        </div>
      </div>
    </section>
  </SummaryTile>
</template>
