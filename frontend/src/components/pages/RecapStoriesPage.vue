<script setup lang="ts">
import { usePointerSwipe } from "@vueuse/core";
import { computed, onMounted, ref, watch } from "vue";
import StorySlideDomains from "@/components/stories/StorySlideDomains.vue";
import StorySlideDuets from "@/components/stories/StorySlideDuets.vue";
import StorySlideFinale from "@/components/stories/StorySlideFinale.vue";
import StorySlideGroupDuets from "@/components/stories/StorySlideGroupDuets.vue";
import StorySlideGroupFinale from "@/components/stories/StorySlideGroupFinale.vue";
import StorySlideGroupForwards from "@/components/stories/StorySlideGroupForwards.vue";
import StorySlideGroupLeaders from "@/components/stories/StorySlideGroupLeaders.vue";
import StorySlideGroupMedia from "@/components/stories/StorySlideGroupMedia.vue";
import StorySlideGroupOverview from "@/components/stories/StorySlideGroupOverview.vue";
import StorySlideGroupReactions from "@/components/stories/StorySlideGroupReactions.vue";
import StorySlideGroupWords from "@/components/stories/StorySlideGroupWords.vue";
import StorySlideHabits from "@/components/stories/StorySlideHabits.vue";
import StorySlideIntro from "@/components/stories/StorySlideIntro.vue";
import StorySlidePeakDay from "@/components/stories/StorySlidePeakDay.vue";
import StorySlideReactions from "@/components/stories/StorySlideReactions.vue";
import StorySlideRhythm from "@/components/stories/StorySlideRhythm.vue";
import StorySlideStickers from "@/components/stories/StorySlideStickers.vue";
import StorySlideVolume from "@/components/stories/StorySlideVolume.vue";
import StorySlideWords from "@/components/stories/StorySlideWords.vue";
import SummaryGroupSection from "@/components/summary/SummaryGroupSection.vue";
import SummaryPersonalSection from "@/components/summary/SummaryPersonalSection.vue";
import StoryBackdrop from "@/components/ui/StoryBackdrop.vue";
import { useStoriesPlayer } from "@/composables/useStoriesPlayer";
import type {
  ChatMeta,
  ChatRecapSnapshot,
  GroupRecapResponse,
  MyRecapResponse,
  PeriodDataSlice,
  TelegramUserInfo,
  UserStats,
} from "@/types";
import { getCleanTopWords, getNormalizedDomains } from "@/utils/recap.utils";
import { applyTelegramChromeColors } from "@/utils/telegramTheme";

type RECAP_MODE = "me" | "group";
type VIEW_MODE = "stories" | "summary";
type SLIDE_ID =
  | "intro"
  | "volume"
  | "peak-day"
  | "rhythm"
  | "stickers"
  | "words"
  | "reactions"
  | "duets"
  | "habits"
  | "domains"
  | "finale"
  | "group-overview"
  | "group-leaders"
  | "group-duets"
  | "group-reactions"
  | "group-words"
  | "group-forwards"
  | "group-media"
  | "group-finale";

interface SlideThemeConfig {
  topHex: string;
  midHex: string;
  bottomHex: string;
  backdrop: "waves" | "arches" | "stripes" | "grid" | "rings" | "clean";
}

const SLIDE_THEMES: Record<SLIDE_ID, SlideThemeConfig> = {
  intro: { topHex: "#1e88e5", midHex: "#1565c0", bottomHex: "#0b3b75", backdrop: "waves" },
  volume: { topHex: "#d96216", midHex: "#b4430a", bottomHex: "#692103", backdrop: "stripes" },
  "peak-day": { topHex: "#1b47d6", midHex: "#1433a6", bottomHex: "#081759", backdrop: "arches" },
  rhythm: { topHex: "#0e8f6e", midHex: "#09664f", bottomHex: "#043327", backdrop: "waves" },
  stickers: { topHex: "#7332e6", midHex: "#541eb3", bottomHex: "#2b0d61", backdrop: "clean" },
  words: { topHex: "#352ea3", midHex: "#241d78", bottomHex: "#110d42", backdrop: "grid" },
  reactions: { topHex: "#dc1d4c", midHex: "#b3123b", bottomHex: "#630921", backdrop: "rings" },
  duets: { topHex: "#a21caf", midHex: "#7e168a", bottomHex: "#4a044e", backdrop: "arches" },
  habits: { topHex: "#0280c2", midHex: "#036499", bottomHex: "#072b45", backdrop: "arches" },
  domains: { topHex: "#4136c7", midHex: "#2e2a7d", bottomHex: "#1a1747", backdrop: "grid" },
  finale: { topHex: "#122138", midHex: "#0d1829", bottomHex: "#09111f", backdrop: "clean" },
  "group-overview": { topHex: "#1c82de", midHex: "#135eb5", bottomHex: "#0a3670", backdrop: "waves" },
  "group-leaders": { topHex: "#1b47d6", midHex: "#1433a6", bottomHex: "#081759", backdrop: "arches" },
  "group-duets": { topHex: "#a21caf", midHex: "#7e168a", bottomHex: "#4a044e", backdrop: "stripes" },
  "group-reactions": { topHex: "#dc1d4c", midHex: "#b3123b", bottomHex: "#630921", backdrop: "rings" },
  "group-words": { topHex: "#c2410c", midHex: "#9a3412", bottomHex: "#431407", backdrop: "grid" },
  "group-forwards": { topHex: "#0f766e", midHex: "#0d5953", bottomHex: "#042f2e", backdrop: "waves" },
  "group-media": { topHex: "#7332e6", midHex: "#541eb3", bottomHex: "#2b0d61", backdrop: "clean" },
  "group-finale": { topHex: "#181d38", midHex: "#11152b", bottomHex: "#0b0e1f", backdrop: "clean" },
};

const countNotableHabits = (s: UserStats): number => {
  const checks = [
    s.consecutive_message_max >= 5,
    s.photo_count >= 5,
    s.reply_count >= 10,
    s.question_count >= 10,
    s.caps_messages >= 5,
    s.video_count >= 5,
    s.voice_count >= 3,
  ];
  return checks.filter(Boolean).length;
};

const SUMMARY_THEME: SlideThemeConfig = {
  topHex: "#0d192b",
  midHex: "#0a1526",
  bottomHex: "#070f1c",
  backdrop: "clean",
};

const props = withDefaults(
  defineProps<{
    snapshot: ChatRecapSnapshot;
    chatMeta?: ChatMeta | null;
    currentUser: TelegramUserInfo;
    initialViewMode?: VIEW_MODE;
  }>(),
  {
    chatMeta: null,
    initialViewMode: "stories",
  },
);

const emit = defineEmits<{
  back: [];
}>();

const mode = ref<RECAP_MODE>("me");
const viewMode = ref<VIEW_MODE>(props.initialViewMode);
const selectedYear = ref("lifetime");
const isManuallyPaused = ref(false);
const stageRef = ref<HTMLDivElement | null>(null);

let pointerDownAt = 0;

const chatTitle = computed(() => props.chatMeta?.title || props.snapshot.chatName || "Чат");
const chatId = computed(() => props.chatMeta?.id || "");

const activeSlice = computed<PeriodDataSlice>(() => {
  if (selectedYear.value !== "lifetime" && props.snapshot.yearly[selectedYear.value]) {
    return props.snapshot.yearly[selectedYear.value];
  }
  return props.snapshot.lifetime;
});

const groupData = computed<GroupRecapResponse>(() => activeSlice.value.group);

const meData = computed<MyRecapResponse>(() => {
  const dbUserId = `user${props.currentUser.id}`;
  const stats = activeSlice.value.users[dbUserId];
  const daily = activeSlice.value.dailyByUser[dbUserId] || [];
  return {
    found: Boolean(stats),
    db_user_id: dbUserId,
    year: selectedYear.value === "lifetime" ? "lifetime" : Number(selectedYear.value),
    telegram_user: props.currentUser,
    available_years: props.snapshot.availableYears,
    stats,
    daily_activity: daily,
  };
});

const availableYears = computed(() => props.snapshot.availableYears || []);

const hasPersonalStats = computed(() => Boolean(meData.value?.found && meData.value.stats));

const slides = computed<SLIDE_ID[]>(() => {
  if (mode.value === "me") {
    const s = meData.value?.stats;
    if (!hasPersonalStats.value || !s) return [];

    const list: SLIDE_ID[] = ["intro", "volume"];
    if (s.most_active_date && s.max_messages_single_day >= 10) list.push("peak-day");
    if (s.active_days >= 2) list.push("rhythm");
    if (s.sticker_count >= 5 && (s.top_stickers?.length ?? 0) >= 1) list.push("stickers");
    if (getCleanTopWords(s.top_words, 3).length >= 3) list.push("words");
    if (s.reactions_received + s.reactions_given >= 5) list.push("reactions");
    if ((s.top_duets?.[0]?.total ?? 0) >= 5) list.push("duets");
    if (countNotableHabits(s) >= 2) list.push("habits");
    if (s.link_count >= 5 && getNormalizedDomains(s.top_domains, 2).length >= 2) {
      list.push("domains");
    }
    list.push("finale");
    return list;
  }

  const g = groupData.value;
  if (!g) return [];
  const groupList: SLIDE_ID[] = ["group-overview"];
  if ((g.leaderboards?.messages?.length ?? 0) >= 2) groupList.push("group-leaders");
  if ((g.top_duets?.length ?? 0) >= 1) groupList.push("group-duets");
  if (g.summary.total_reactions >= 5 && ((g.reaction_pairs?.length ?? 0) >= 1 || Object.keys(g.top_reactions || {}).length >= 1)) {
    groupList.push("group-reactions");
  }
  if (getCleanTopWords(g.top_words, 3).length >= 3) groupList.push("group-words");
  if ((g.top_forwarded_from || []).filter((f) => f.count >= 3).length >= 2) {
    groupList.push("group-forwards");
  }
  if ((g.top_stickers?.length ?? 0) >= 1 || g.summary.total_photos > 0) groupList.push("group-media");
  groupList.push("group-finale");
  return groupList;
});

const totalSlides = computed(() => slides.value.length);
const player = useStoriesPlayer(totalSlides, 8500);

const activeSlide = computed<SLIDE_ID | null>(() => slides.value[player.currentIndex.value] ?? null);

const periodLabel = computed(() => {
  if (selectedYear.value !== "lifetime") return `${selectedYear.value} год`;
  if (availableYears.value.length === 1) return `${availableYears.value[0]} год`;
  return "За всё время";
});

const activeThemeConfig = computed<SlideThemeConfig>(() => {
  if (viewMode.value === "summary") return SUMMARY_THEME;
  return activeSlide.value ? SLIDE_THEMES[activeSlide.value] : SLIDE_THEMES.intro;
});

const stageStyle = computed(() => ({
  "--slide-top": activeThemeConfig.value.topHex,
  "--slide-mid": activeThemeConfig.value.midHex,
  "--slide-bot": activeThemeConfig.value.bottomHex,
}));

const syncModeForAvailability = () => {
  if (!hasPersonalStats.value && mode.value === "me") {
    mode.value = "group";
  }
  player.goTo(0);
  if (viewMode.value === "summary") {
    player.pause();
  } else if (!isManuallyPaused.value) {
    player.resume();
  }
};

const switchMode = (nextMode: RECAP_MODE) => {
  if (mode.value === nextMode) return;
  mode.value = nextMode;
  player.goTo(0);
  if (!isManuallyPaused.value) {
    player.resume();
  }
};

const handleTogglePause = () => {
  isManuallyPaused.value = !isManuallyPaused.value;
  if (isManuallyPaused.value) {
    player.pause();
  } else {
    player.resume();
  }
};

const handleToggleViewMode = () => {
  if (viewMode.value === "stories") {
    viewMode.value = "summary";
    player.pause();
  } else {
    viewMode.value = "stories";
    if (!isManuallyPaused.value) {
      player.resume();
    }
  }
};

const handleBackToHub = () => {
  player.pause();
  emit("back");
};

const handleNextSlide = () => {
  player.next();
};

const handlePointerDown = (event: PointerEvent) => {
  if (viewMode.value !== "stories") return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("select, button, a, input")) return;
  pointerDownAt = performance.now();
  player.pause();
};

const handlePointerUp = (event: PointerEvent) => {
  if (viewMode.value !== "stories") return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("select, button, a, input")) return;

  const heldMs = performance.now() - pointerDownAt;
  if (!isManuallyPaused.value) {
    player.resume();
  }
  if (heldMs > 260) return;

  const width = window.innerWidth || 360;
  if (event.clientX < width * 0.35) {
    player.prev();
  } else {
    player.next();
  }
};

usePointerSwipe(stageRef, {
  threshold: 45,
  onSwipeEnd: (_e, direction) => {
    if (viewMode.value !== "stories") return;
    if (direction === "left") player.next();
    if (direction === "right") player.prev();
  },
});

watch(
  activeThemeConfig,
  (theme) => {
    applyTelegramChromeColors(theme.topHex, theme.bottomHex);
  },
  { immediate: true },
);

watch(selectedYear, () => {
  syncModeForAvailability();
});

onMounted(() => {
  player.start();
  syncModeForAvailability();
});
</script>

<template>
  <div
    ref="stageRef"
    class="slide-stage relative w-full h-full overflow-hidden"
    :style="stageStyle"
    @pointerdown="handlePointerDown"
    @pointerup="handlePointerUp"
  >
    <StoryBackdrop :variant="activeThemeConfig.backdrop" />

    <header class="relative z-20 px-3 pt-2.5 pb-1.5">
      <div
        class="flex gap-1 h-[3px] mb-2.5 transition-opacity duration-200"
        :class="viewMode === 'stories' && totalSlides > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'"
      >
        <div
          v-for="(pct, idx) in player.segmentProgress.value"
          :key="idx"
          class="flex-1 h-full rounded-full bg-white/25 overflow-hidden"
        >
          <div
            class="h-full bg-white rounded-full transition-[width] duration-75"
            :style="{ width: `${pct}%` }"
          />
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="w-7 h-7 rounded-full bg-black/25 backdrop-blur-md flex items-center justify-center text-white active:scale-95 transition-transform"
            aria-label="К списку чатов"
            @click.stop="handleBackToHub"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <div class="inline-flex items-center p-0.5 rounded-full bg-black/25 backdrop-blur-md">
            <button
              type="button"
              class="px-3 py-1 rounded-full text-xs font-semibold transition-colors"
              :class="mode === 'me' ? 'bg-white text-slate-900' : 'text-white/80'"
              @click.stop="() => switchMode('me')"
            >
              Личный
            </button>
            <button
              type="button"
              class="px-3 py-1 rounded-full text-xs font-semibold transition-colors"
              :class="mode === 'group' ? 'bg-white text-slate-900' : 'text-white/80'"
              @click.stop="() => switchMode('group')"
            >
              Весь чат
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <select
            v-if="availableYears.length >= 2"
            v-model="selectedYear"
            aria-label="Период"
            class="rounded-full bg-black/25 backdrop-blur-md px-3 py-1 text-xs font-semibold text-white outline-none"
          >
            <option value="lifetime" class="bg-[#0f172a]">За всё время</option>
            <option v-for="yr in availableYears" :key="yr" :value="String(yr)" class="bg-[#0f172a]">
              {{ yr }}
            </option>
          </select>

          <button
            type="button"
            class="h-7 px-2.5 rounded-full bg-black/25 backdrop-blur-md inline-flex items-center gap-1.5 text-xs font-semibold text-white active:scale-95 transition-transform"
            :aria-label="viewMode === 'stories' ? 'Открыть все итоги на одной странице' : 'Вернуться к сторис'"
            @click.stop="handleToggleViewMode"
          >
            <svg v-if="viewMode === 'stories'" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="14" y2="18" />
            </svg>
            <svg v-else class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <rect x="6" y="3" width="12" height="18" rx="3" />
            </svg>
            <span>{{ viewMode === "stories" ? "Всё" : "Сторис" }}</span>
          </button>

          <button
            v-if="viewMode === 'stories'"
            type="button"
            class="w-7 h-7 rounded-full bg-black/25 backdrop-blur-md flex items-center justify-center text-white active:scale-95 transition-transform"
            :aria-label="isManuallyPaused ? 'Продолжить' : 'Пауза'"
            @click.stop="handleTogglePause"
          >
            <svg v-if="isManuallyPaused" class="w-3.5 h-3.5 translate-x-[0.5px]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
            <svg v-else class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main
      class="relative z-10 h-[calc(100%-62px)] overflow-y-auto overflow-x-hidden"
      :class="viewMode === 'summary' ? 'px-4 pt-2' : ''"
    >
      <div
        v-if="mode === 'me' && !hasPersonalStats"
        class="h-full flex flex-col items-center justify-center px-6 text-center"
      >
        <div class="rounded-3xl bg-black/25 backdrop-blur-md p-6 max-w-sm">
          <div class="font-display text-lg font-bold mb-1.5">Нет личной статистики</div>
          <div class="text-xs text-white/80 leading-relaxed mb-4">
            Твой Telegram ID не найден в этом экспорте. Посмотри общую историю чата.
          </div>
          <button
            type="button"
            class="px-5 py-2.5 rounded-full bg-white text-slate-900 text-xs font-semibold"
            @click.stop="() => switchMode('group')"
          >
            Открыть историю чата
          </button>
        </div>
      </div>

      <template v-else-if="viewMode === 'summary'">
        <SummaryPersonalSection
          v-if="mode === 'me' && meData?.stats"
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
      </template>
    </main>
  </div>
</template>
