<script setup lang="ts">
import { normalizeExportChatId } from "@/services/exportParser.service"
import { isLocalChat, readLocalGroup } from "@/services/localRecaps"
import {
  SlidersHorizontal,
  Search,
  Eye,
  EyeOff,
  ArrowUpRight,
  CalendarDays,
  Heart,
  Mic,
  MessageCircle,
  PenLine,
  Reply
} from "@lucide/vue"
import AppSelect from "@/components/ui/AppSelect.vue"
import AppCheckbox from "@/components/ui/AppCheckbox.vue"

import { DialogTitle } from "reka-ui"
import AppSheet from "@/components/ui/AppSheet.vue"
import SummaryTile from "@/components/summary/SummaryTile.vue"
import { computed, ref, shallowRef, watch } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import { recapService } from "@/services/recap.service"
import { decryptSnapshot } from "@/utils/crypto"
import { formatNumber, getCleanTopWords } from "@/utils/recap.utils"
import type {
  ChatRecapSnapshot,
  TelegramUserInfo,
  SavedChatVaultItem,
  UserStats,
  DailyActivityPoint
} from "@/types"
interface Row {
  chatId: string
  id: string
  title: string
  periods: Record<string, { stats: UserStats; days: DailyActivityPoint[] }>
}
const props = defineProps<{ items: SavedChatVaultItem[]; me: TelegramUserInfo }>()
const { t, locale } = useI18n()
const perDay = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }))
const rows = shallowRef<Row[]>([])
const done = ref(0)
const hidden = ref(false)
const excluded = ref<string[]>([])
const year = ref("all")
const years = computed(() =>
  [...new Set(rows.value.flatMap((r) => Object.keys(r.periods)))]
    .filter((k) => k !== "all")
    .sort()
    .reverse()
)
const name = (row: Row) =>
  hidden.value ? t("common.chat") + " " + (rows.value.indexOf(row) + 1) : row.title
const selected = computed(() =>
  rows.value
    .flatMap((r) => {
      const p = r.periods[year.value]
      return p && !excluded.value.includes(r.id)
        ? [{ ...p, chatId: r.chatId, title: name(r), id: r.id }]
        : []
    })
    .sort((a, b) => b.stats.total_messages - a.stats.total_messages)
)
const totals = computed(() => {
  const days = new Map<string, number>()
  const people = new Map<
    string,
    { id: string; name: string; chats: number; count: number; avatarChats: string[] }
  >()
  let messages = 0,
    reactions = 0,
    voice = 0,
    chars = 0,
    texts = 0
  for (const { stats: s, days: activity, chatId } of selected.value) {
    messages += s.total_messages
    reactions += s.reactions_received
    voice += s.voice_duration_seconds
    chars += s.total_chars
    texts += s.text_messages
    for (const p of activity) days.set(p.date, (days.get(p.date) || 0) + p.count)
    for (const d of s.top_duets) {
      if (!/^user[0-9]+$/.test(d.user_id)) continue
      const person = people.get(d.user_id) ?? {
        avatarChats: [] as string[],
        id: d.user_id,
        name: d.name,
        count: 0,
        chats: 0
      }
      if (!isLocalChat(chatId)) person.avatarChats.push(chatId)
      person.chats++
      person.count += d.total
      people.set(d.user_id, person)
    }
  }
  return {
    messages,
    reactions,
    voice: Math.round(voice / 60),
    avg: Math.round(chars / (texts || 1)),
    days: Array.from(days, ([date, count]) => ({ date, count })).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    people: [...people.values()].sort((a, b) => b.count - a.count).slice(0, 10)
  }
})
const toggle = (id: string) => {
  excluded.value = excluded.value.includes(id)
    ? excluded.value.filter((x) => x !== id)
    : [...excluded.value, id]
}
watch(
  () => props.items,
  async (items, _, cleanup) => {
    let cancelled = false
    cleanup(() => {
      cancelled = true
    })
    done.value = 0
    const loaded: Row[] = []
    const uid = "user" + props.me.id
    const seen = new Set<string>()
    for (const item of [...items].sort(
      (a, b) => Number(isLocalChat(a.chatId)) - Number(isLocalChat(b.chatId))
    )) {
      if (cancelled) return
      try {
        const dm = item.kind === "dm" || item.chatId.startsWith("dm_")
        const result = isLocalChat(item.chatId)
          ? null
          : dm
            ? await recapService.fetchDmSnapshot(item.chatId)
            : await recapService.fetchEncryptedSnapshot(item.chatId)
        const snap = result
          ? await decryptSnapshot<ChatRecapSnapshot>(result.snapshot, item.key)
          : await readLocalGroup(props.me.id, item.chatId)
        if (cancelled) return
        const peer = snap.dmParticipants?.find((p) => p.userId !== uid)
        const id = dm && peer ? peer.userId : item.chatId
        if (
          isLocalChat(id) &&
          snap.exportChatId &&
          [...seen].some(
            (other) => other.startsWith("-") && normalizeExportChatId(snap.exportChatId, other)
          )
        )
          continue
        if (seen.has(id) || !snap.lifetime.users[uid]) continue
        const periods: Row["periods"] = {}
        for (const [key, slice] of Object.entries({ all: snap.lifetime, ...snap.yearly })) {
          const stats = slice.users[uid]
          if (stats) periods[key] = { stats, days: slice.dailyByUser[uid] ?? [] }
        }
        if (snap.availableYears.length === 1) periods[String(snap.availableYears[0])] = periods.all
        seen.add(id)
        loaded.push({ id, chatId: item.chatId, title: peer?.name || item.title, periods })
      } catch {
        /* Unavailable or expired snapshots are counted separately. */
      } finally {
        if (!cancelled) done.value++
      }
    }
    if (!cancelled) rows.value = loaded
  },
  { immediate: true }
)

const percent = (count: number) => Math.round((count * 100) / Math.max(1, totals.value.messages))
const search = ref("")
const picking = ref(false)
const available = computed(() => rows.value.filter((row) => row.periods[year.value]))
const choices = computed(() =>
  available.value.filter((row) =>
    name(row).toLowerCase().includes(search.value.trim().toLowerCase())
  )
)
watch(picking, () => (search.value = ""))
const selectVisible = (select: boolean) => {
  const next = new Set(excluded.value)
  for (const row of choices.value) {
    if (select) next.delete(row.id)
    else next.add(row.id)
  }
  excluded.value = [...next]
}
const given = computed(() =>
  selected.value.reduce((sum, row) => sum + row.stats.reactions_given, 0)
)
const words = computed(() => {
  const counts = new Map<string, number>()
  for (const row of selected.value)
    for (const [word, n] of getCleanTopWords(row.stats.top_words, Infinity))
      counts.set(word, (counts.get(word) || 0) + n)
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 25)
})
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <UserAvatar
        :name="me.first_name || t('common.you')"
        :user-id="me.id"
        :photo-url="me.photo_url"
        size-class="size-12"
      />
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-xl font-bold">{{ me.first_name || t("common.you") }}</h2>
        <p
          v-if="me.username"
          class="truncate text-sm text-white/60"
        >
          @{{ me.username }}
        </p>
      </div>
      <button
        type="button"
        class="grid size-10 place-items-center rounded-full bg-white/10"
        :aria-pressed="hidden"
        :aria-label="t('extra.hide')"
        :title="t('extra.hide')"
        @click="hidden = !hidden"
      >
        <EyeOff
          v-if="hidden"
          class="size-5"
        />
        <Eye
          v-else
          class="size-5"
        />
      </button>
    </div>
    <div
      v-if="rows.length"
      class="grid grid-cols-2 gap-2"
    >
      <AppSelect
        v-model="year"
        :label="t('common.period')"
        :options="[
          { value: 'all', label: t('common.allTime') },
          ...years.map((value) => ({ value, label: value }))
        ]"
        class="h-11 bg-white/10! px-4! text-sm!"
      />
      <button
        type="button"
        class="flex h-11 items-center justify-center gap-2 rounded-full bg-white/10 text-sm font-bold"
        @click="picking = true"
      >
        <SlidersHorizontal class="size-4" />
        {{ t("extra.chats") }}
        <span class="text-sky-300">{{ selected.length }} / {{ available.length }}</span>
      </button>
    </div>
    <div
      v-else-if="done < items.length"
      aria-hidden="true"
      class="grid grid-cols-2 gap-2"
    >
      <div
        v-for="i in 2"
        :key="i"
        class="skeleton h-11 rounded-full"
      />
    </div>
    <AppSheet
      :open="picking"
      @close="picking = false"
    >
      <div class="sticky -top-5 z-10 mb-2 bg-[#132238] py-2">
        <div class="flex items-center justify-between">
          <DialogTitle class="font-display font-bold">
            {{ t("extra.chats") }} · {{ selected.length }}
          </DialogTitle>
          <button
            class="rounded-full bg-sky-300 px-4 py-2 text-sm font-bold text-slate-950"
            @click="picking = false"
          >
            {{ t("hub.done") }}
          </button>
        </div>
        <label
          v-if="available.length > 5"
          class="mt-3 flex items-center gap-2 rounded-xl bg-white/10 px-3"
        >
          <Search class="size-4" />
          <input
            type="search"
            class="w-full py-2 outline-none"
            :placeholder="t('hub.search')"
            :aria-label="t('hub.search')"
            v-model="search"
          />
        </label>
        <div class="mt-2 flex justify-between text-sm font-bold text-sky-300">
          <button
            class="py-2"
            @click="selectVisible(true)"
          >
            {{ t("hub.selectAll") }}
          </button>
          <button
            class="py-2"
            @click="selectVisible(false)"
          >
            {{ t("hub.clear") }}
          </button>
        </div>
      </div>
      <AppCheckbox
        v-for="row in choices"
        :key="row.id"
        class="w-full border-t border-white/10 py-3"
        :model-value="!excluded.includes(row.id)"
        @update:model-value="toggle(row.id)"
      >
        <span class="min-w-0 flex-1 truncate">{{ name(row) }}</span>
        <span class="text-sm text-white/65">
          {{ formatNumber(row.periods[year].stats.total_messages) }}
        </span>
      </AppCheckbox>
      <p v-if="!choices.length">{{ t("hub.filterEmpty") }}</p>
    </AppSheet>
    <p
      v-if="done < items.length"
      role="status"
      class="sr-only"
    >
      {{ t("upload.checking") }} {{ done }} / {{ items.length }}
    </p>
    <div
      v-if="!rows.length && done < items.length"
      aria-hidden="true"
      class="grid grid-cols-2 gap-3"
    >
      <div class="skeleton col-span-2 h-[150px] rounded-3xl" />
      <div
        v-for="i in 4"
        :key="i"
        class="skeleton h-[clamp(88px,15dvh,116px)] rounded-3xl"
      />
    </div>
    <div
      v-else-if="selected.length"
      class="profile-grid grid grid-cols-2 gap-3"
    >
      <SummaryTile
        topic="activity"
        :title="t('summary.personal.activityDynamics')"
        :total="totals.messages"
        :points="totals.days"
        :period="year === 'all' ? t('common.allTime') : year"
      >
        <section class="space-y-4">
          <ActivityChart
            :points="totals.days"
            height-class="h-32"
          />
          <div class="stat">
            <CalendarDays />
            <span class="caption">{{ t("slides.rhythm.activeDaysFallback") }}</span>
            <b>{{ totals.days.length }}</b>
          </div>
          <div class="stat">
            <Mic />
            <span class="caption">{{ t("extra.voice") }}</span>
            <b>{{ totals.voice }} {{ t("units.minFull") }}</b>
          </div>
          <div class="stat">
            <PenLine />
            <span class="caption">{{ t("slides.volume.avgChars") }}</span>
            <b>{{ totals.avg }}</b>
          </div>
        </section>
      </SummaryTile>
      <SummaryTile
        topic="duet"
        :title="t('hub.compare')"
      >
        <template #preview>
          <span class="truncate text-base">{{ selected[0].title }}</span>
          <small>{{ percent(selected[0].stats.total_messages) }}%</small>
        </template>

        <article
          class="comparison"
          v-for="{ stats: s, title, id } in selected"
          :key="id"
        >
          <header>
            <b class="truncate">{{ title }}</b>
            <strong>{{ percent(s.total_messages) }}%</strong>
          </header>
          <div class="meter">
            <i :style="{ width: (s.total_messages / Math.max(1, totals.messages)) * 100 + '%' }" />
          </div>
          <div class="numbers">
            <div>
              <MessageCircle />
              <b>{{ formatNumber(s.total_messages) }}</b>
              <span>{{ t("units.messagePlural", s.total_messages) }}</span>
            </div>
            <div>
              <CalendarDays />
              <b>{{ perDay.format(s.total_messages / Math.max(1, s.active_days)) }}</b>
              <span>{{ t("slides.volume.perDay") }}</span>
            </div>
            <div>
              <Mic />
              <b>{{ formatNumber(s.voice_count) }}</b>
              <span>{{ t("extra.voice") }}</span>
            </div>
          </div>
          <div class="tags">
            <span
              v-for="[word] in getCleanTopWords(s.top_words, 3)"
              :key="word"
            >
              {{ word }}
            </span>
            {{ Object.keys(s.top_emojis)[0] }} {{ s.top_stickers[0]?.emoji }}
          </div>
          <div class="flex flex-wrap justify-between gap-1 text-xs text-white/70">
            <span>{{ Math.round(s.avg_message_length) }} {{ t("slides.volume.avgChars") }}</span>
          </div>
        </article>
      </SummaryTile>
      <SummaryTile
        v-if="words.length"
        topic="words"
      >
        <template #preview>
          <span class="truncate">{{ words[0][0] }}</span>
          <small>×{{ formatNumber(words[0][1]) }}</small>
        </template>

        <ol class="ranking">
          <li
            v-for="([word, count], i) in words"
            :key="word"
          >
            <span class="rank">{{ i + 1 }}</span>
            <div class="min-w-0 flex-1">
              <b class="block break-words">{{ word }}</b>
              <div class="meter"><i :style="{ width: (100 * count) / words[0][1] + '%' }" /></div>
            </div>
            <strong>{{ formatNumber(count) }}</strong>
          </li>
        </ol>
      </SummaryTile>
      <SummaryTile
        v-if="totals.reactions || given"
        topic="reactions"
      >
        <template #preview>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="flex items-center gap-1">
              <Heart class="size-4 fill-current" />
              {{ formatNumber(totals.reactions) }}
            </span>
            <small>↗ {{ formatNumber(given) }}</small>
          </span>
        </template>
        <section>
          <div class="stat">
            {{ t("summary.personal.receivedReactions") }}
            <b>{{ formatNumber(totals.reactions) }}</b>
          </div>
          <div class="stat mt-2">
            {{ t("summary.personal.givenCount", { count: formatNumber(given) }) }}
          </div>
        </section>
        <div
          v-for="row in selected"
          :key="row.id"
          class="stat rounded-2xl bg-white/5 p-3"
        >
          <span class="min-w-0 flex-1 truncate">{{ row.title }}</span>
          <Heart class="size-4 text-pink-300" />
          {{ formatNumber(row.stats.reactions_received) }}
          <ArrowUpRight class="size-4 text-sky-300" />
          {{ formatNumber(row.stats.reactions_given) }}
        </div>
      </SummaryTile>
      <SummaryTile
        v-if="!hidden && totals.people.length"
        topic="people"
      >
        <template #preview>
          <span class="truncate text-base">{{ totals.people[0].name }}</span>
          <small>×{{ formatNumber(totals.people[0].count) }}</small>
        </template>

        <ol class="ranking">
          <li
            v-for="(person, i) in totals.people"
            :key="person.id"
          >
            <span class="rank">{{ i + 1 }}</span>
            <UserAvatar
              :name="person.name"
              :user-id="person.id"
              :avatar-chats="person.avatarChats"
              size-class="size-10"
            />
            <div class="min-w-0 flex-1">
              <b class="block truncate">{{ person.name }}</b>
              <span class="text-xs text-white/65">{{ t("extra.chats") }} · {{ person.chats }}</span>
            </div>
            <strong class="flex items-center gap-1">
              <Reply
                class="size-4"
                :aria-label="t('units.replyPlural', person.count)"
              />
              {{ formatNumber(person.count) }}
            </strong>
          </li>
        </ol>
      </SummaryTile>
    </div>
    <p
      v-else-if="done === items.length"
      class="rounded-2xl bg-white/5 p-4 text-center text-sm text-white/70"
    >
      {{ t(!items.length ? "hub.emptyState" : rows.length ? "hub.pickChats" : "hub.noStats") }}
    </p>
    <p
      v-if="rows.length && done === items.length && done > rows.length"
      class="text-xs text-white/55"
    >
      {{ t("extra.skipped") }} · {{ done - rows.length }}
    </p>
  </div>
</template>
<style scoped>
.skeleton {
  background: rgba(255, 255, 255, 0.08);
}
@media (prefers-reduced-motion: no-preference) {
  .skeleton {
    animation: breathe 1s ease-in-out infinite alternate;
  }
}
@keyframes breathe {
  to {
    background-color: rgba(255, 255, 255, 0.14);
  }
}
.profile-grid :deep(button.tile) {
  animation: none;
}
.caption::first-letter {
  text-transform: uppercase;
}
.comparison,
.ranking li {
  --accent: #87e7fc;
  background: #1d304a;
  border-radius: 20px;
  padding: 16px;
}
.comparison:first-of-type,
.ranking li:first-child {
  --accent: #ffeb65;
}
.comparison:nth-of-type(2),
.ranking li:nth-child(2) {
  --accent: #9ef3dc;
}
.comparison:nth-of-type(3),
.ranking li:nth-child(3) {
  --accent: #ffbddd;
}
.comparison header,
.ranking li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.comparison header {
  justify-content: space-between;
  font-size: 17px;
}
.comparison strong,
.ranking strong {
  color: var(--accent);
  font-weight: 850;
  font-variant-numeric: tabular-nums;
}
.meter {
  height: 5px;
  background: #ffffff16;
  border-radius: 8px;
  margin-top: 8px;
  overflow: hidden;
}
.meter i {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: 8px;
  min-width: 2px;
}
.numbers {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin: 14px 0;
}
.numbers div {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #0f2036;
  border-radius: 12px;
  padding: 10px 2px;
  gap: 3px;
}
.numbers svg {
  width: 16px;
  height: 16px;
  color: var(--accent);
}
.numbers span {
  font-size: 11px;
  line-height: 1.15;
  text-align: center;
  opacity: 0.7;
}
.tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 10px;
}
.tags span {
  font-size: 13px;
  background: #ffffff13;
  padding: 4px 9px;
  border-radius: 12px;
  overflow-wrap: anywhere;
}
.ranking {
  display: grid;
  gap: 7px;
}
.ranking li {
  padding: 12px;
  border-radius: 16px;
}
.rank {
  display: grid;
  place-items: center;
  width: 27px;
  height: 27px;
  background: #ffffff0c;
  color: var(--accent);
  font-weight: 800;
  border-radius: 9px;
  font-size: 13px;
}
.ranking li:nth-child(-n + 3) .rank {
  background: var(--accent);
  color: #15243a;
}

.profile-grid {
  container-type: inline-size;
}
.profile-grid :deep(button.tile:last-of-type:nth-of-type(even):not(.activity)) {
  grid-column: 1/-1;
  min-height: 88px;
}
.stat {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
.stat svg {
  width: 17px;
  flex-shrink: 0;
}
.stat b {
  margin-left: auto;
  color: #ffe65a;
  white-space: nowrap;
}
</style>
