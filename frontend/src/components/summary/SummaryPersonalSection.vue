<script setup lang="ts">
import { computed } from "vue";
import ActivityChart from "@/components/ui/ActivityChart.vue";
import StickerPlayer from "@/components/ui/StickerPlayer.vue";
import UserAvatar from "@/components/ui/UserAvatar.vue";
import type { DailyActivityPoint, TelegramUserInfo, UserStats } from "@/types";
import {
  formatDurationRu,
  formatNumber,
  formatRussianDate,
  getCleanTopWords,
  getNormalizedDomains,
  mapReactions,
  pluralize,
} from "@/utils/recap.utils";

const props = defineProps<{
  stats: UserStats;
  tgUser: TelegramUserInfo;
  dailyActivity: DailyActivityPoint[];
  groupTotalMessages: number;
  periodLabel: string;
}>();

const displayName = computed(
  () => props.tgUser.first_name || props.tgUser.username || props.stats.first_name || "Участник",
);

const shareOfChat = computed(() => {
  if (!props.groupTotalMessages) return 0;
  return Math.max(1, Math.round((props.stats.total_messages / props.groupTotalMessages) * 100));
});

const consistencyPct = computed(() => {
  const total = Math.max(props.stats.total_days_in_period || 1, 1);
  return Math.round(((props.stats.active_days || 0) / total) * 100);
});

const topDuet = computed(() => props.stats.top_duets?.[0] ?? null);
const otherDuets = computed(() => (props.stats.top_duets || []).slice(1, 4));
const duetToPct = computed(() => {
  if (!topDuet.value || !topDuet.value.total) return 50;
  return Math.round((topDuet.value.replies_to / topDuet.value.total) * 100);
});

const topStickers = computed(() => (props.stats.top_stickers || []).slice(0, 4));
const topWords = computed(() => getCleanTopWords(props.stats.top_words, 8));
const topReceived = computed(() => mapReactions(props.stats.top_reactions_received, 6));
const topDomains = computed(() => getNormalizedDomains(props.stats.top_domains, 4));

const audioSec = computed(
  () => (props.stats.voice_duration_seconds || 0) + (props.stats.video_message_duration_seconds || 0),
);

const habitChips = computed(() =>
  [
    { label: "Подряд", value: `${formatNumber(props.stats.consecutive_message_max)} сообщ.`, show: props.stats.consecutive_message_max >= 5 },
    { label: "Правок", value: formatNumber(props.stats.edited_count), show: props.stats.edited_count >= 5 },
    { label: "Голос/кружки", value: formatDurationRu(audioSec.value), show: audioSec.value >= 30 },
    { label: "Фото", value: formatNumber(props.stats.photo_count), show: props.stats.photo_count >= 5 },
    { label: "Вопросов", value: formatNumber(props.stats.question_count), show: props.stats.question_count >= 10 },
    { label: "Капсом", value: formatNumber(props.stats.caps_messages), show: props.stats.caps_messages >= 5 },
  ].filter((h) => h.show),
);

const topForward = computed(() => {
  const selfLower = (props.stats.first_name || "").trim().toLowerCase();
  const found = Object.entries(props.stats.top_forwarded_from || {}).find(
    ([name, cnt]) => name.toLowerCase() !== selfLower && cnt >= 5,
  );
  return found ? { name: found[0], count: found[1] } : null;
});
</script>

<template>
  <div class="flex flex-col gap-4 pb-10">
    <section class="rounded-[28px] bg-gradient-to-br from-[#1d7ce0] to-[#0f4896] p-5 shadow-xl">
      <div class="flex items-center gap-3.5 mb-5">
        <UserAvatar
          :user-id="props.tgUser.id"
          :name="displayName"
          :photo-url="props.tgUser.photo_url"
          size-class="w-14 h-14 ring-2 ring-white/30"
          text-class="text-base"
        />
        <div class="min-w-0">
          <div class="font-display text-xl font-black truncate">{{ displayName }}</div>
          <div class="text-xs text-white/80">
            {{ props.periodLabel }} · {{ formatRussianDate(props.stats.first_message_date) }} —
            {{ formatRussianDate(props.stats.last_message_date) }}
          </div>
        </div>
      </div>

      <div class="flex items-baseline justify-between gap-2">
        <div>
          <div class="font-display text-5xl font-black leading-none text-[#ffeb3b]">
            {{ formatNumber(props.stats.total_messages) }}
          </div>
          <div class="text-sm font-semibold text-white/85 mt-1">
            {{ pluralize(props.stats.total_messages, "сообщение", "сообщения", "сообщений") }}
          </div>
        </div>
        <div class="px-3.5 py-1.5 rounded-full bg-black/25 font-display text-xs font-extrabold">
          #{{ props.stats.message_rank || "—" }} место
        </div>
      </div>

      <div v-if="shareOfChat > 0" class="mt-4">
        <div class="flex justify-between text-xs text-white/80 font-semibold mb-1.5">
          <span>Доля в чате</span>
          <span class="text-[#ffeb3b] font-display">{{ shareOfChat }}%</span>
        </div>
        <div class="h-2.5 rounded-full bg-black/25 overflow-hidden">
          <div class="h-full rounded-full bg-[#ffeb3b]" :style="{ width: `${Math.min(100, shareOfChat)}%` }" />
        </div>
      </div>
    </section>

    <section class="grid grid-cols-2 gap-3">
      <div class="rounded-3xl bg-[#0e7c61] p-4">
        <div class="text-xs font-semibold text-white/80">Лучший стрик</div>
        <div class="font-display text-3xl font-black text-[#a7f3d0] mt-1">
          {{ props.stats.longest_streak }} дн.
        </div>
        <div class="text-[11px] text-white/75 mt-0.5">
          {{ consistencyPct }}% активных дней
        </div>
      </div>

      <div class="rounded-3xl bg-[#c92a54] p-4">
        <div class="text-xs font-semibold text-white/80">Реакции</div>
        <div class="font-display text-3xl font-black text-white mt-1">
          {{ formatNumber(props.stats.reactions_received) }}
        </div>
        <div class="text-[11px] text-white/75 mt-0.5">
          Поставлено: {{ formatNumber(props.stats.reactions_given) }}
        </div>
      </div>

      <div v-if="props.stats.most_active_date" class="col-span-2 rounded-3xl bg-[#183eb8] p-4 flex items-center justify-between gap-3">
        <div>
          <div class="text-xs font-semibold text-white/75">Самый громкий день</div>
          <div class="font-display text-lg font-extrabold text-white mt-0.5">
            {{ formatRussianDate(props.stats.most_active_date) }}
          </div>
        </div>
        <div class="font-display text-3xl font-black text-[#ffeb3b] tabular-nums shrink-0">
          {{ formatNumber(props.stats.max_messages_single_day) }}
        </div>
      </div>
    </section>

    <section v-if="props.dailyActivity.length >= 2" class="rounded-3xl bg-white/[0.07] p-5">
      <div class="font-display text-sm font-bold mb-3">Динамика активности</div>
      <ActivityChart
        :points="props.dailyActivity"
        bar-color-class="bg-white/30"
        peak-color-class="bg-[#38bdf8]"
        height-class="h-36"
      />
    </section>

    <section v-if="topDuet && topDuet.total >= 5" class="rounded-3xl bg-[#ffeb3b] text-[#3b0764] p-5">
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-70">Главный дуэт</div>
          <div class="font-display text-xl font-black truncate mt-0.5">{{ topDuet.name }}</div>
        </div>
        <div class="flex items-center -space-x-2.5 shrink-0">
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

      <div class="flex items-baseline gap-2 mt-3">
        <span class="font-display text-4xl font-black leading-none">{{ formatNumber(topDuet.total) }}</span>
        <span class="text-xs font-bold opacity-80">ответов друг другу</span>
      </div>

      <div class="mt-3">
        <div class="flex justify-between text-[11px] font-bold mb-1">
          <span>Вы → {{ formatNumber(topDuet.replies_to) }}</span>
          <span>{{ formatNumber(topDuet.replies_from) }} ← Вам</span>
        </div>
        <div class="h-2.5 rounded-full bg-[#3b0764]/20 overflow-hidden flex">
          <div class="h-full bg-[#3b0764]" :style="{ width: `${duetToPct}%` }" />
        </div>
      </div>

      <div v-if="otherDuets.length" class="mt-4 pt-3 border-t border-[#3b0764]/15 flex flex-wrap gap-2">
        <span
          v-for="p in otherDuets"
          :key="p.user_id"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#3b0764]/10 text-xs font-bold"
        >
          <span class="truncate max-w-[120px]">{{ p.name }}</span>
          <span class="opacity-70">×{{ formatNumber(p.total) }}</span>
        </span>
      </div>
    </section>

    <section v-if="topStickers.length" class="rounded-3xl bg-[#5b21b6] p-5">
      <div class="flex items-baseline justify-between mb-3.5">
        <span class="font-display text-base font-black text-[#ffeb3b]">Любимые стикеры</span>
        <span class="text-xs text-white/75">Всего: {{ formatNumber(props.stats.sticker_count) }}</span>
      </div>
      <div class="grid grid-cols-4 gap-2.5">
        <div
          v-for="st in topStickers"
          :key="st.file"
          class="flex flex-col items-center gap-1.5 rounded-2xl bg-black/25 py-3 px-1.5"
        >
          <StickerPlayer :file="st.file" :emoji="st.emoji" size-class="w-14 h-14" />
          <span class="font-display text-xs font-bold tabular-nums">×{{ st.count }}</span>
        </div>
      </div>
    </section>

    <section v-if="topWords.length" class="rounded-3xl bg-[#27207a] p-5">
      <div class="flex items-baseline justify-between mb-3">
        <span class="font-display text-base font-black text-[#ffeb3b]">Топ слов</span>
        <span class="text-xs text-white/75">{{ formatNumber(props.stats.unique_word_count) }} уник.</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="([word, count], idx) in topWords"
          :key="word"
          class="inline-flex items-baseline gap-1.5 px-3.5 py-1.5 rounded-2xl font-display font-bold"
          :class="idx === 0 ? 'bg-[#ffeb3b] text-[#1a1454] text-base' : 'bg-black/25 text-white text-sm'"
        >
          <span>{{ word }}</span>
          <span class="text-[11px] opacity-75 tabular-nums">{{ formatNumber(count) }}</span>
        </span>
      </div>
    </section>

    <section v-if="topReceived.length" class="rounded-3xl bg-white/[0.07] p-5">
      <div class="font-display text-sm font-bold mb-3">Полученные реакции</div>
      <div class="flex flex-wrap gap-2.5">
        <div
          v-for="item in topReceived"
          :key="item.key"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/10"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-6 h-6"
          />
          <span v-else class="text-xl leading-none">{{ item.emoji }}</span>
          <span class="font-display text-sm font-bold tabular-nums">{{ item.count }}</span>
        </div>
      </div>
    </section>

    <section v-if="habitChips.length || topDomains.length || topForward" class="rounded-3xl bg-white/[0.07] p-5 flex flex-col gap-4">
      <div v-if="habitChips.length">
        <div class="font-display text-sm font-bold mb-2.5">Почерк в чате</div>
        <div class="grid grid-cols-2 gap-2.5">
          <div v-for="h in habitChips" :key="h.label" class="rounded-2xl bg-black/25 px-3.5 py-3">
            <div class="font-display text-lg font-extrabold text-[#5cc8ff] tabular-nums">{{ h.value }}</div>
            <div class="text-[11px] text-white/75 mt-0.5">{{ h.label }}</div>
          </div>
        </div>
      </div>

      <div v-if="topDomains.length">
        <div class="font-display text-sm font-bold mb-2">Главные ссылки ({{ formatNumber(props.stats.link_count) }})</div>
        <div class="flex flex-col gap-1.5 text-sm">
          <div v-for="[domain, cnt] in topDomains" :key="domain" class="flex justify-between gap-2">
            <span class="truncate text-white/90">{{ domain }}</span>
            <span class="font-display font-bold text-[#ffeb3b] tabular-nums">{{ formatNumber(cnt) }}</span>
          </div>
        </div>
      </div>

      <div v-if="topForward" class="pt-3 border-t border-white/10 flex justify-between gap-2 text-xs">
        <span class="text-white/70 shrink-0">Топ репостов</span>
        <span class="font-display font-bold text-[#a7f3d0] truncate">
          {{ topForward.name }} · ×{{ formatNumber(topForward.count) }}
        </span>
      </div>
    </section>
  </div>
</template>
