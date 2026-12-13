<script setup lang="ts">
import { RadioGroupRoot, RadioGroupItem } from "reka-ui"
import { ChevronLeft, List, GalleryHorizontal, Play, Pause } from "@lucide/vue"
import AppSelect from "@/components/ui/AppSelect.vue"
import SummaryTile from "@/components/summary/SummaryTile.vue"
import { getCleanTopWords, formatNumber } from "@/utils/recap.utils"

import StorySlideWords from "@/components/stories/StorySlideWords.vue"
import WordLab from "@/components/stories/WordLab.vue"
import HighlightsPanel from "@/components/stories/HighlightsPanel.vue"

import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import StorySlideDomains from "@/components/stories/StorySlideDomains.vue"
import StorySlideDuets from "@/components/stories/StorySlideDuets.vue"
import StorySlideGroupDuets from "@/components/stories/StorySlideGroupDuets.vue"
import StorySlideGroupForwards from "@/components/stories/StorySlideGroupForwards.vue"
import StorySlideGroupLeaders from "@/components/stories/StorySlideGroupLeaders.vue"
import StorySlideGroupMedia from "@/components/stories/StorySlideGroupMedia.vue"
import StorySlideGroupOverview from "@/components/stories/StorySlideGroupOverview.vue"
import StorySlideGroupReactions from "@/components/stories/StorySlideGroupReactions.vue"

import StorySlideHabits from "@/components/stories/StorySlideHabits.vue"
import StorySlideIntro from "@/components/stories/StorySlideIntro.vue"
import StorySlidePeakDay from "@/components/stories/StorySlidePeakDay.vue"
import StorySlideReactions from "@/components/stories/StorySlideReactions.vue"
import StorySlideRhythm from "@/components/stories/StorySlideRhythm.vue"
import StorySlideStickers from "@/components/stories/StorySlideStickers.vue"
import StorySlideVolume from "@/components/stories/StorySlideVolume.vue"

import SummaryGroupSection from "@/components/summary/SummaryGroupSection.vue"
import SummaryPersonalSection from "@/components/summary/SummaryPersonalSection.vue"
import SummaryDmSection from "@/components/summary/SummaryDmSection.vue"
import StorySlideDmBalance from "@/components/stories/dm/StorySlideDmBalance.vue"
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
const currentYear = String(new Date().getFullYear())
const selectedYear = ref(props.snapshot.yearly[currentYear] ? currentYear : "lifetime")

const pauseForReading = () => {
  isManuallyPaused.value = true
  player.pause()
}
const isManuallyPaused = ref(false)
let gesture: { id: number; x: number; y: number; time: number } | undefined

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

const personal = computed(() =>
  !isDm.value && mode.value === "me" ? meData.value?.stats : undefined
)
const hasHighlights = computed(() => {
  const slice = activeSlice.value
  const enabled =
    props.snapshot.excerptsEnabled ??
    (slice.highlights?.some((h) => !!h.excerpt) ||
      Object.values(slice.users).some(
        (u) => u.best?.excerpt || u.otherHits?.some((h) => !!h.excerpt)
      ))
  if (!enabled) return false
  return personal.value
    ? !!personal.value.best
    : !!activeSlice.value.highlights?.length || !!activeSlice.value.specials?.["↩"]
})
const previewWord = computed(
  () =>
    getCleanTopWords((personal.value || groupData.value).top_words, Infinity).sort(
      (a, b) => b[1] - a[1]
    )[0]
)
const previewHit = computed(
  () =>
    personal.value?.best ?? activeSlice.value.highlights?.[0] ?? activeSlice.value.specials?.["↩"]
)
const slides = computed<SLIDE_ID[]>(() => {
  const list = isDm.value
    ? getVisibleDmSlides(activeSlice.value)
    : personal.value
      ? getVisiblePersonalSlides(personal.value)
      : getVisibleGroupSlides(groupData.value)
  if (hasHighlights.value) list.splice(Math.min(2, list.length), 0, "highlights")
  return list
})

const totalSlides = computed(() => slides.value.length)
const player = useStoriesPlayer(totalSlides, 8500, () => {
  viewMode.value = "summary"
  player.goTo(0)
})

const direction = ref(1)
watch(
  [mode, viewMode, player.currentIndex],
  ([current, view, index], [previous, oldView, oldIndex]) => {
    if (view !== oldView) direction.value = view === "summary" ? 1 : -1
    else if (current !== previous) direction.value = current === "group" ? 1 : -1
    else direction.value = index < oldIndex ? -1 : 1
  }
)
// Freeze direction per layer, even if the next gesture reverses mid-transition.
const markDirection = (el: Element) => {
  if (el instanceof HTMLElement) el.style.setProperty("--travel", direction.value > 0 ? "1" : "-1")
}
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
  if (viewMode.value === "stories" && !isManuallyPaused.value) {
    player.resume()
  }
}

const changeMode = (value: unknown) => {
  if (value === "me" || value === "group") switchMode(value)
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
  if (viewMode.value !== "stories" || !event.isPrimary || event.button !== 0) return
  if (
    event.target instanceof Element &&
    event.target.closest("select,button,a,input,[role=button],video")
  )
    return
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() }
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId)
  player.pause()
}

const finishGesture = (event: PointerEvent) => {
  const start = gesture
  if (!start || event.pointerId !== start.id) return
  gesture = undefined
  if (viewMode.value !== "stories") return
  if (!isManuallyPaused.value) player.resume()
  if (event.type !== "pointerup") return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  const swipe = Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)
  const tap = Math.hypot(dx, dy) < 12 && performance.now() - start.time <= 260
  if (!swipe && !tap) return
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const backwards = swipe ? dx > 0 : start.x - bounds.left < bounds.width * 0.35
  if (backwards) player.prev()
  else player.next()
}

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
    :class="{ 'touch-pan-y': viewMode === 'stories' }"
    class="slide-stage relative h-full w-full overflow-hidden"
    :style="stageStyle"
    @pointerdown="handlePointerDown"
    @pointerup="finishGesture"
    @pointercancel="finishGesture"
    @lostpointercapture="finishGesture"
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
            <ChevronLeft class="size-4" />
          </button>

          <RadioGroupRoot
            orientation="horizontal"
            :model-value="mode"
            @update:model-value="changeMode"
            v-if="!isDm"
            class="inline-flex items-center rounded-full bg-black/25 p-0.5 backdrop-blur-md"
          >
            <RadioGroupItem
              type="button"
              class="rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors"
              :class="mode === 'me' ? 'bg-white text-slate-900' : 'text-white/80'"
              value="me"
            >
              {{ t("stories.personalTab") }}
            </RadioGroupItem>
            <RadioGroupItem
              type="button"
              class="rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors"
              :class="mode === 'group' ? 'bg-white text-slate-900' : 'text-white/80'"
              value="group"
            >
              {{ t("stories.groupTab") }}
            </RadioGroupItem>
          </RadioGroupRoot>
        </div>

        <div class="flex items-center gap-1.5">
          <AppSelect
            v-if="availableYears.length >= 2"
            v-model="selectedYear"
            :label="t('common.period')"
            class="max-w-[24vw]"
            :options="[
              { label: t('common.allTime'), value: 'lifetime' },
              ...availableYears.map((y) => ({ label: String(y), value: String(y) }))
            ]"
          />

          <button
            v-if="viewMode === 'stories'"
            type="button"
            class="flex h-7 w-7 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-md transition-transform active:scale-95"
            :aria-label="isManuallyPaused ? t('stories.resumeAria') : t('stories.pauseAria')"
            @click.stop="handleTogglePause"
          >
            <Play
              v-if="isManuallyPaused"
              class="size-3.5 fill-current"
            />
            <Pause
              v-else
              class="size-3.5 fill-current"
            />
          </button>
          <button
            type="button"
            class="inline-flex h-7 items-center gap-1.5 rounded-full bg-black/25 px-2.5 text-xs font-semibold text-white backdrop-blur-md transition-transform active:scale-95"
            :aria-label="
              viewMode === 'stories' ? t('stories.openSummaryAria') : t('stories.openStoriesAria')
            "
            @click.stop="handleToggleViewMode"
          >
            <List
              v-if="viewMode === 'stories'"
              class="size-4"
            />
            <GalleryHorizontal
              v-else
              class="size-4"
            />
            <span :class="availableYears.length >= 2 ? 'max-[420px]:hidden' : ''">
              {{ viewMode === "stories" ? t("stories.allButton") : t("stories.storiesButton") }}
            </span>
          </button>
        </div>
      </div>
    </header>

    <Transition
      name="story"
      appear
      @before-leave="markDirection"
      @before-enter="markDirection"
    >
      <main
        class="relative z-10 overflow-x-hidden"
        :data-view="viewMode"
        :style="{
          overflowY:
            viewMode === 'stories' &&
            ['highlights', 'habits', 'words', 'group-words'].includes(activeSlide ?? '')
              ? 'hidden'
              : 'auto'
        }"
        :key="
          [viewMode, mode, selectedYear, viewMode === 'stories' ? activeSlide : 'list'].join(':')
        "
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

        <div
          v-else-if="viewMode === 'summary'"
          class="board mx-auto grid max-w-lg grid-cols-2 gap-3 pt-2 pb-7"
        >
          <SummaryTile
            v-if="!isDm && previewWord"
            topic="words"
          >
            <template #preview>
              <span class="truncate">{{ previewWord[0] }}</span>
              <small>×{{ formatNumber(previewWord[1]) }}</small>
            </template>
            <p
              v-if="personal"
              class="text-sm text-white/75"
            >
              {{
                t("summary.personal.uniqueShort", {
                  count: formatNumber(personal.unique_word_count)
                })
              }}
            </p>
            <WordLab
              :slice="activeSlice"
              :stats="personal"
            />
          </SummaryTile>
          <SummaryTile
            v-if="hasHighlights && previewHit"
            topic="hits"
          >
            <template #preview>
              <span class="line-clamp-2 text-base break-words">
                {{
                  previewHit.excerpt ||
                  previewHit.emoji ||
                  t(personal ? "extra.best" : "extra.highlights")
                }}
              </span>
            </template>
            <HighlightsPanel
              full
              :slice="activeSlice"
              :chat="props.chatMeta"
              :stats="personal"
            />
          </SummaryTile>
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
            :slice="activeSlice"
            :me="'user' + props.currentUser.id"
            :self-photo-url="props.currentUser.photo_url"
            v-else-if="mode === 'group'"
            :group="groupData"
            :period-label="periodLabel"
            :chat-title="chatTitle"
            :chat-id="chatId"
            :member-count="props.chatMeta?.member_count"
          />
        </div>

        <template v-else>
          <HighlightsPanel
            v-if="activeSlide === 'highlights'"
            :slice="activeSlice"
            :chat="props.chatMeta"
            :stats="personal"
            @pause="pauseForReading"
          />
          <StorySlideWords
            v-else-if="activeSlide === 'words' || activeSlide === 'group-words'"
            :slice="activeSlice"
            :stats="personal"
          />
          <StorySlideIntro
            v-else-if="activeSlide === 'intro' && meData?.stats"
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
            :users="activeSlice.users"
            v-else-if="activeSlide === 'habits' && meData?.stats"
            :key="`habits-${selectedYear}`"
            :stats="meData.stats"
          />
          <StorySlideDomains
            v-else-if="activeSlide === 'domains' && meData?.stats"
            :key="`domains-${selectedYear}`"
            :stats="meData.stats"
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
        </template>
      </main>
    </Transition>
  </div>
</template>

<style scoped>
.board {
  container-type: inline-size;
}
.board :deep(button.tile:last-of-type:nth-of-type(even):not(.activity)),
.board :deep(button.tile:nth-last-of-type(2):nth-of-type(odd):has(~ button.activity:last-of-type)) {
  grid-column: 1/-1;
  min-height: 88px;
}

main[data-view="stories"] {
  scrollbar-width: none;
}
main[data-view="stories"]::-webkit-scrollbar {
  display: none;
}

.story-enter-active,
.story-leave-active {
  will-change: opacity, transform;
  transform-origin: 50% 48%;
}
.story-leave-active {
  position: absolute;
  inset-inline: 0;
  pointer-events: none;
  transition:
    opacity 185ms cubic-bezier(0.4, 0, 0.65, 1),
    transform 220ms cubic-bezier(0.4, 0, 0.65, 1);
}
.story-enter-active {
  transition:
    opacity 240ms 65ms ease-out,
    transform 390ms cubic-bezier(0.2, 0.78, 0.25, 1);
}
.story-enter-from {
  opacity: 0;
  transform: translate3d(calc(var(--travel) * 9%), 0, 0) scale(0.985);
}
.story-enter-from[data-view="summary"] {
  transform: translate3d(0, 4%, 0) scale(0.99);
}
.story-leave-to[data-view="summary"] {
  transform: translate3d(0, 3%, 0) scale(0.985);
}
.story-leave-to {
  opacity: 0;
  transform: translate3d(calc(var(--travel) * -8%), 0, 0) scale(0.955);
}
@media (prefers-reduced-motion: reduce) {
  .story-enter-active,
  .story-leave-active,
  .slide-stage {
    transition: none;
  }
  .story-enter-from[data-view],
  .story-leave-to[data-view] {
    transform: none;
  }
}
</style>
