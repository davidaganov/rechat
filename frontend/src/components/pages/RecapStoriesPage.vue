<script setup lang="ts">
import { usePointerSwipe } from "@vueuse/core"
import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import StorySlideDomains from "@/components/stories/StorySlideDomains.vue"
import StorySlideDuets from "@/components/stories/StorySlideDuets.vue"
import StorySlideFinale from "@/components/stories/StorySlideFinale.vue"
import StorySlideGroupDuets from "@/components/stories/StorySlideGroupDuets.vue"
import StorySlideGroupFinale from "@/components/stories/StorySlideGroupFinale.vue"
import StorySlideGroupForwards from "@/components/stories/StorySlideGroupForwards.vue"
import StorySlideGroupLeaders from "@/components/stories/StorySlideGroupLeaders.vue"
import StorySlideGroupMedia from "@/components/stories/StorySlideGroupMedia.vue"
import StorySlideGroupOverview from "@/components/stories/StorySlideGroupOverview.vue"
import StorySlideGroupReactions from "@/components/stories/StorySlideGroupReactions.vue"
import StorySlideGroupWords from "@/components/stories/StorySlideGroupWords.vue"
import StorySlideHabits from "@/components/stories/StorySlideHabits.vue"
import StorySlideIntro from "@/components/stories/StorySlideIntro.vue"
import StorySlidePeakDay from "@/components/stories/StorySlidePeakDay.vue"
import StorySlideReactions from "@/components/stories/StorySlideReactions.vue"
import StorySlideRhythm from "@/components/stories/StorySlideRhythm.vue"
import StorySlideStickers from "@/components/stories/StorySlideStickers.vue"
import StorySlideVolume from "@/components/stories/StorySlideVolume.vue"
import StorySlideWords from "@/components/stories/StorySlideWords.vue"
import SummaryGroupSection from "@/components/summary/SummaryGroupSection.vue"
import SummaryPersonalSection from "@/components/summary/SummaryPersonalSection.vue"
import SummaryDmSection from "@/components/summary/SummaryDmSection.vue"
import StorySlideDmBalance from "@/components/stories/dm/StorySlideDmBalance.vue"
import StorySlideDmFinale from "@/components/stories/dm/StorySlideDmFinale.vue"
import StorySlideDmIntro from "@/components/stories/dm/StorySlideDmIntro.vue"
import StorySlideDmMedia from "@/components/stories/dm/StorySlideDmMedia.vue"
import StorySlideDmPeak from "@/components/stories/dm/StorySlideDmPeak.vue"
import StorySlideDmSpeed from "@/components/stories/dm/StorySlideDmSpeed.vue"
import StorySlideDmStickers from "@/components/stories/dm/StorySlideDmStickers.vue"
import StorySlideDmWords from "@/components/stories/dm/StorySlideDmWords.vue"
import StoryBackdrop from "@/components/ui/StoryBackdrop.vue"
import { useStoriesPlayer } from "@/composables/useStoriesPlayer"
import { useVibration } from "@/composables/useVibration"
import type {
  ChatMeta,
  ChatRecapSnapshot,
  GroupRecapResponse,
  MyRecapResponse,
  PeriodDataSlice,
  TelegramUserInfo
} from "@/types"
import {
  getVisibleDmSlides,
  getVisibleGroupSlides,
  getVisiblePersonalSlides,
  type SLIDE_ID,
  SLIDE_THEMES,
  type SlideThemeConfig,
  SUMMARY_THEME
} from "@/utils/storySlides"
import { applyTelegramChromeColors } from "@/utils/telegramTheme"

type RECAP_MODE = "me" | "group"
type VIEW_MODE = "stories" | "summary"

const props = withDefaults(
  defineProps<{
    snapshot: ChatRecapSnapshot
    chatMeta?: ChatMeta | null
    currentUser: TelegramUserInfo
    initialViewMode?: VIEW_MODE
  }>(),
  {
    chatMeta: null,
    initialViewMode: "stories"
  }
)

const emit = defineEmits<{
  back: []
}>()

const { t } = useI18n()
const vibration = useVibration()

const mode = ref<RECAP_MODE>("me")
const viewMode = ref<VIEW_MODE>(props.initialViewMode)
const selectedYear = ref("lifetime")
const isManuallyPaused = ref(false)
const stageRef = ref<HTMLDivElement | null>(null)

let pointerDownAt = 0

const chatTitle = computed(
  () => props.chatMeta?.title || props.snapshot.chatName || t("common.chat")
)
const chatId = computed(() => props.chatMeta?.id || "")

const activeSlice = computed<PeriodDataSlice>(() => {
  if (selectedYear.value !== "lifetime" && props.snapshot.yearly[selectedYear.value]) {
    return props.snapshot.yearly[selectedYear.value]
  }
  return props.snapshot.lifetime
})

const groupData = computed<GroupRecapResponse>(() => activeSlice.value.group)

const meData = computed<MyRecapResponse>(() => {
  const dbUserId = `user${props.currentUser.id}`
  const stats = activeSlice.value.users[dbUserId]
  const daily = activeSlice.value.dailyByUser[dbUserId] || []
  return {
    found: Boolean(stats),
    db_user_id: dbUserId,
    year: selectedYear.value === "lifetime" ? "lifetime" : Number(selectedYear.value),
    telegram_user: props.currentUser,
    available_years: props.snapshot.availableYears,
    stats,
    daily_activity: daily
  }
})

const availableYears = computed(() => props.snapshot.availableYears || [])

const isDm = computed(() => props.snapshot.chatKind === "dm")
const hasPersonalStats = computed(() => Boolean(meData.value?.found && meData.value.stats))

const slides = computed<SLIDE_ID[]>(() => {
  if (isDm.value) {
    return getVisibleDmSlides(activeSlice.value)
  }
  if (mode.value === "me") {
    const s = meData.value?.stats
    return hasPersonalStats.value && s ? getVisiblePersonalSlides(s) : []
  }
  return groupData.value ? getVisibleGroupSlides(groupData.value) : []
})

const totalSlides = computed(() => slides.value.length)
const player = useStoriesPlayer(totalSlides, 8500)

const activeSlide = computed<SLIDE_ID | null>(() => slides.value[player.currentIndex.value] ?? null)

const periodLabel = computed(() => {
  if (selectedYear.value !== "lifetime") return t("common.yearLabel", { year: selectedYear.value })
  if (availableYears.value.length === 1) {
    return t("common.yearLabel", { year: availableYears.value[0] })
  }
  return t("common.allTime")
})

const activeThemeConfig = computed<SlideThemeConfig>(() => {
  if (viewMode.value === "summary") return SUMMARY_THEME
  return activeSlide.value ? SLIDE_THEMES[activeSlide.value] : SLIDE_THEMES.intro
})

const stageStyle = computed(() => ({
  "--slide-top": activeThemeConfig.value.topHex,
  "--slide-mid": activeThemeConfig.value.midHex,
  "--slide-bot": activeThemeConfig.value.bottomHex
}))

const syncModeForAvailability = () => {
  if (!isDm.value && !hasPersonalStats.value && mode.value === "me") {
    mode.value = "group"
  }
  player.goTo(0)
  if (viewMode.value === "summary") {
    player.pause()
  } else if (!isManuallyPaused.value) {
    player.resume()
  }
}

const switchMode = (nextMode: RECAP_MODE) => {
  if (mode.value === nextMode) return
  vibration.selection()
  mode.value = nextMode
  player.goTo(0)
  if (!isManuallyPaused.value) {
    player.resume()
  }
}

const handleTogglePause = () => {
  vibration.light()
  isManuallyPaused.value = !isManuallyPaused.value
  if (isManuallyPaused.value) {
    player.pause()
  } else {
    player.resume()
  }
}

const handleToggleViewMode = () => {
  vibration.selection()
  if (viewMode.value === "stories") {
    viewMode.value = "summary"
    player.pause()
  } else {
    viewMode.value = "stories"
    if (!isManuallyPaused.value) {
      player.resume()
    }
  }
}

const handleBackToHub = () => {
  vibration.light()
  player.pause()
  emit("back")
}

const handleNextSlide = () => {
  player.next()
}

const handlePointerDown = (event: PointerEvent) => {
  if (viewMode.value !== "stories") return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest("select, button, a, input")) return
  pointerDownAt = performance.now()
  player.pause()
}

const handlePointerUp = (event: PointerEvent) => {
  if (viewMode.value !== "stories") return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest("select, button, a, input")) return

  const heldMs = performance.now() - pointerDownAt
  if (!isManuallyPaused.value) {
    player.resume()
  }
  if (heldMs > 260) return

  vibration.light()
  const width = window.innerWidth || 360
  if (event.clientX < width * 0.35) {
    player.prev()
  } else {
    player.next()
  }
}

usePointerSwipe(stageRef, {
  threshold: 45,
  onSwipeEnd: (_e, direction) => {
    if (viewMode.value !== "stories") return
    if (direction === "left") {
      vibration.light()
      player.next()
    }
    if (direction === "right") {
      vibration.light()
      player.prev()
    }
  }
})

watch(
  activeThemeConfig,
  (theme) => {
    applyTelegramChromeColors(theme.topHex, theme.bottomHex)
  },
  { immediate: true }
)

watch(selectedYear, () => {
  vibration.selection()
  syncModeForAvailability()
})

onMounted(() => {
  player.start()
  syncModeForAvailability()
})
</script>

<template>
  <div
    ref="stageRef"
    class="slide-stage relative h-full w-full overflow-hidden"
    :style="stageStyle"
    @pointerdown="handlePointerDown"
    @pointerup="handlePointerUp"
  >
    <StoryBackdrop :variant="activeThemeConfig.backdrop" />

    <header
      class="relative z-20 px-3 pt-2.5 transition-[padding] duration-200"
      :class="viewMode === 'summary' ? 'pb-4' : 'pb-1.5'"
    >
      <div
        class="mb-2.5 flex h-[3px] gap-1 transition-opacity duration-200"
        :class="
          viewMode === 'stories' && totalSlides > 0
            ? 'opacity-100'
            : 'pointer-events-none opacity-0'
        "
      >
        <div
          v-for="(pct, idx) in player.segmentProgress.value"
          :key="idx"
          class="h-full flex-1 overflow-hidden rounded-full bg-white/25"
        >
          <div
            class="h-full rounded-full bg-white transition-[width] duration-75"
            :style="{ width: `${pct}%` }"
          />
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="flex h-7 w-7 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-md transition-transform active:scale-95"
            :aria-label="t('common.back')"
            @click.stop="handleBackToHub"
          >
            <svg
              class="h-4 w-4 -translate-x-[1.5px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M15 18l-6-6 6-6"
              />
            </svg>
          </button>

          <div
            v-if="!isDm"
            class="inline-flex items-center rounded-full bg-black/25 p-0.5 backdrop-blur-md"
          >
            <button
              type="button"
              class="rounded-full px-3 py-1 text-xs font-semibold transition-colors"
              :class="mode === 'me' ? 'bg-white text-slate-900' : 'text-white/80'"
              @click.stop="() => switchMode('me')"
            >
              {{ t("stories.personalTab") }}
            </button>
            <button
              type="button"
              class="rounded-full px-3 py-1 text-xs font-semibold transition-colors"
              :class="mode === 'group' ? 'bg-white text-slate-900' : 'text-white/80'"
              @click.stop="() => switchMode('group')"
            >
              {{ t("stories.groupTab") }}
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <select
            v-if="availableYears.length >= 2"
            v-model="selectedYear"
            :aria-label="t('common.period')"
            class="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md outline-none"
          >
            <option
              value="lifetime"
              class="bg-[#0f172a]"
            >
              {{ t("common.allTime") }}
            </option>
            <option
              v-for="yr in availableYears"
              :key="yr"
              :value="String(yr)"
              class="bg-[#0f172a]"
            >
              {{ yr }}
            </option>
          </select>

          <button
            type="button"
            class="inline-flex h-7 items-center gap-1.5 rounded-full bg-black/25 px-2.5 text-xs font-semibold text-white backdrop-blur-md transition-transform active:scale-95"
            :aria-label="
              viewMode === 'stories' ? t('stories.openSummaryAria') : t('stories.openStoriesAria')
            "
            @click.stop="handleToggleViewMode"
          >
            <svg
              v-if="viewMode === 'stories'"
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <line
                x1="4"
                y1="6"
                x2="20"
                y2="6"
              />
              <line
                x1="4"
                y1="12"
                x2="20"
                y2="12"
              />
              <line
                x1="4"
                y1="18"
                x2="14"
                y2="18"
              />
            </svg>
            <svg
              v-else
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <rect
                x="6"
                y="3"
                width="12"
                height="18"
                rx="3"
              />
            </svg>
            <span>
              {{ viewMode === "stories" ? t("stories.allButton") : t("stories.storiesButton") }}
            </span>
          </button>

          <button
            v-if="viewMode === 'stories'"
            type="button"
            class="flex h-7 w-7 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-md transition-transform active:scale-95"
            :aria-label="isManuallyPaused ? t('stories.resumeAria') : t('stories.pauseAria')"
            @click.stop="handleTogglePause"
          >
            <svg
              v-if="isManuallyPaused"
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M6.5 5v14l12-7z" />
            </svg>
            <svg
              v-else
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main
      class="relative z-10 overflow-x-hidden overflow-y-auto"
      :class="viewMode === 'summary' ? 'h-[calc(100%-72px)] px-4 pt-2' : 'h-[calc(100%-62px)]'"
    >
      <div
        v-if="!isDm && mode === 'me' && !hasPersonalStats"
        class="flex h-full flex-col items-center justify-center px-6 text-center"
      >
        <div class="max-w-sm rounded-3xl bg-black/25 p-6 backdrop-blur-md">
          <div class="font-display mb-1.5 text-lg font-bold">
            {{ t("stories.noPersonalTitle") }}
          </div>
          <div class="mb-4 text-xs leading-relaxed text-white/80">
            {{ t("stories.noPersonalDesc") }}
          </div>
          <button
            type="button"
            class="rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-slate-900"
            @click.stop="() => switchMode('group')"
          >
            {{ t("stories.openGroupButton") }}
          </button>
        </div>
      </div>

      <template v-else-if="viewMode === 'summary'">
        <SummaryDmSection
          v-if="isDm"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
          :period-label="periodLabel"
        />
        <SummaryPersonalSection
          v-else-if="mode === 'me' && meData?.stats"
          :stats="meData.stats"
          :tg-user="meData.telegram_user"
          :daily-activity="meData.daily_activity || []"
          :group-total-messages="groupData?.summary.total_messages || 0"
          :period-label="periodLabel"
        />
        <SummaryGroupSection
          v-else-if="mode === 'group'"
          :group="groupData"
          :period-label="periodLabel"
          :chat-title="chatTitle"
          :chat-id="chatId"
          :member-count="props.chatMeta?.member_count"
        />
      </template>

      <template v-else>
        <StorySlideIntro
          v-if="activeSlide === 'intro' && meData?.stats"
          :key="`intro-${selectedYear}`"
          :stats="meData.stats"
          :tg-user="meData.telegram_user"
          :period-label="periodLabel"
          @next="handleNextSlide"
        />
        <StorySlideVolume
          v-else-if="activeSlide === 'volume' && meData?.stats"
          :key="`volume-${selectedYear}`"
          :stats="meData.stats"
          :group-total-messages="groupData?.summary.total_messages || 0"
        />
        <StorySlidePeakDay
          v-else-if="activeSlide === 'peak-day' && meData?.stats"
          :key="`peak-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideRhythm
          v-else-if="activeSlide === 'rhythm' && meData?.stats"
          :key="`rhythm-${selectedYear}`"
          :stats="meData.stats"
          :daily-activity="meData.daily_activity || []"
        />
        <StorySlideStickers
          v-else-if="activeSlide === 'stickers' && meData?.stats"
          :key="`stickers-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideWords
          v-else-if="activeSlide === 'words' && meData?.stats"
          :key="`words-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideReactions
          v-else-if="activeSlide === 'reactions' && meData?.stats"
          :key="`reactions-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideDuets
          v-else-if="activeSlide === 'duets' && meData?.stats"
          :key="`duets-${selectedYear}`"
          :stats="meData.stats"
          :tg-user="meData.telegram_user"
        />
        <StorySlideHabits
          v-else-if="activeSlide === 'habits' && meData?.stats"
          :key="`habits-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideDomains
          v-else-if="activeSlide === 'domains' && meData?.stats"
          :key="`domains-${selectedYear}`"
          :stats="meData.stats"
        />
        <StorySlideFinale
          v-else-if="activeSlide === 'finale' && meData?.stats"
          :key="`finale-${selectedYear}`"
          :stats="meData.stats"
          :tg-user="meData.telegram_user"
          :period-label="periodLabel"
        />
        <StorySlideGroupOverview
          v-else-if="activeSlide === 'group-overview'"
          :key="`group-overview-${selectedYear}`"
          :group="groupData"
          :period-label="periodLabel"
          :chat-title="chatTitle"
          :chat-id="chatId"
          :member-count="props.chatMeta?.member_count"
        />
        <StorySlideGroupLeaders
          v-else-if="activeSlide === 'group-leaders' && groupData"
          :key="`group-leaders-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupDuets
          v-else-if="activeSlide === 'group-duets' && groupData"
          :key="`group-duets-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupReactions
          v-else-if="activeSlide === 'group-reactions' && groupData"
          :key="`group-reactions-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupWords
          v-else-if="activeSlide === 'group-words' && groupData"
          :key="`group-words-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupForwards
          v-else-if="activeSlide === 'group-forwards' && groupData"
          :key="`group-forwards-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupMedia
          v-else-if="activeSlide === 'group-media' && groupData"
          :key="`group-media-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideGroupFinale
          v-else-if="activeSlide === 'group-finale'"
          :key="`group-finale-${selectedYear}`"
          :group="groupData"
          :period-label="periodLabel"
          :chat-title="chatTitle"
        />
        <StorySlideDmIntro
          v-else-if="activeSlide === 'dm-intro'"
          :key="`dm-intro-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
          :period-label="periodLabel"
          @next="handleNextSlide"
        />
        <StorySlideDmBalance
          v-else-if="activeSlide === 'dm-balance'"
          :key="`dm-balance-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
        />
        <StorySlideDmSpeed
          v-else-if="activeSlide === 'dm-speed'"
          :key="`dm-speed-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
        />
        <StorySlideDmPeak
          v-else-if="activeSlide === 'dm-peak'"
          :key="`dm-peak-${selectedYear}`"
          :group="groupData"
        />
        <StorySlideDmWords
          v-else-if="activeSlide === 'dm-words'"
          :key="`dm-words-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
        />
        <StorySlideDmStickers
          v-else-if="activeSlide === 'dm-stickers'"
          :key="`dm-stickers-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
        />
        <StorySlideDmMedia
          v-else-if="activeSlide === 'dm-media'"
          :key="`dm-media-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
        />
        <StorySlideDmFinale
          v-else-if="activeSlide === 'dm-finale'"
          :key="`dm-finale-${selectedYear}`"
          :snapshot="props.snapshot"
          :slice="activeSlice"
          :tg-user="props.currentUser"
          :period-label="periodLabel"
        />
      </template>
    </main>
  </div>
</template>
