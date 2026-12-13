<script setup lang="ts">
import {
  Quote,
  ArrowUpRight,
  Reply,
  Users,
  Image as ImageIcon,
  Video,
  CirclePlay,
  AudioLines,
  MessageSquare,
  File,
  Sticker,
  ChartNoAxesColumn
} from "@lucide/vue"

import WebApp from "@twa-dev/sdk"
import gsap from "gsap"
import { computed, ref, onMounted, onBeforeUnmount } from "vue"
import { getIntlLocale } from "@/i18n"
import { useI18n } from "vue-i18n"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { ChatMeta, PeriodDataSlice, UserStats } from "@/types"
const props = defineProps<{
  slice: PeriodDataSlice
  chat?: ChatMeta | null
  stats?: UserStats
  full?: boolean
}>()
const emit = defineEmits<{ pause: [] }>()
const { t, locale } = useI18n()
const dateFormat = computed(
  () =>
    new Intl.DateTimeFormat(getIntlLocale(locale.value), {
      day: "numeric",
      month: "short",
      year: props.full ? "numeric" : undefined
    })
)
const formatDate = (date: string) => {
  const d = new Date(date + "T12:00:00")
  return Number.isFinite(d.getTime()) ? dateFormat.value.format(d) : date
}
const filter = ref("")
const messages = computed(() => {
  if (props.stats?.best) {
    const { best, otherHits, user_id } = props.stats
    const candidates = [
      best,
      ...(otherHits ?? []),
      ...(props.slice.highlights ?? []).filter((h) => h.author === user_id)
    ]
    const unique = new Map(candidates.map((h) => [h.id, h]))
    return [...unique.values()].sort((a, b) => b.total - a.total).slice(0, props.full ? 10 : 3)
  }
  const list = props.slice.highlights || []
  const key = filter.value || (!list.length ? "↩" : "")
  const winner = props.slice.specials?.[key]
  if (winner) return [winner]
  if (key)
    return list.filter((h) => h.reactions[key]).sort((a, b) => b.reactions[key] - a.reactions[key])
  return list.slice(0, props.full ? 20 : 3)
})
const link = computed(() =>
  props.chat?.type === "supergroup" && /^-100[1-9][0-9]*$/.test(props.chat.id)
    ? "https://t.me/c/" + props.chat.id.slice(4) + "/"
    : ""
)
const root = ref<HTMLElement>()
let animation: gsap.Context | undefined
onMounted(() => {
  if (props.full || !root.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return
  animation = gsap.context(() => {
    gsap
      .timeline()
      .from("h2", { opacity: 0, y: 14, duration: 0.35, ease: "power2.out" })
      .from(
        "article",
        {
          opacity: 0,
          x: (i: number) => (i === 1 ? 42 : -42),
          y: 12,
          scale: 0.92,
          duration: 0.45,
          stagger: 0.11,
          ease: "power3.out"
        },
        "-=.15"
      )
      .from(
        ".reaction",
        { scale: 0.6, opacity: 0, stagger: 0.035, duration: 0.25, ease: "back.out(2)" },
        "-=.25"
      )
  }, root.value)
})
onBeforeUnmount(() => animation?.kill(false))
const openMessage = (id: string) => {
  emit("pause")
  const url = link.value + id
  if (WebApp.initData && WebApp.isVersionAtLeast("6.1")) WebApp.openTelegramLink(url)
  else window.open(url, "_blank", "noopener,noreferrer")
}
const mediaIcons: Record<string, typeof File> = {
  photo: ImageIcon,
  video_file: Video,
  video_message: CirclePlay,
  voice_message: AudioLines,
  animation: Video,
  sticker: Sticker,
  text: MessageSquare,
  poll: ChartNoAxesColumn
}
const label = (kind: string) =>
  [
    "photo",
    "video_file",
    "video_message",
    "voice_message",
    "animation",
    "sticker",
    "text",
    "poll"
  ].includes(kind)
    ? t("extra." + kind)
    : t("extra.file")
const choose = (k: string) => {
  emit("pause")
  filter.value = k
}
</script>
<template>
  <section
    v-if="!props.full"
    ref="root"
    class="hits mx-auto max-w-md"
    :style="{ '--count': messages.length }"
  >
    <h2 class="font-display flex items-center gap-3 font-black">
      {{ t(props.stats ? "extra.best" : "extra.highlights") }}
      <Quote
        class="ml-auto size-8 fill-yellow-300 text-yellow-300"
        aria-hidden="true"
      />
    </h2>
    <article
      v-for="(h, i) in messages"
      :key="h.id"
      class="hit"
    >
      <div
        class="rank font-display"
        aria-hidden="true"
      >
        {{ i + 1 }}
      </div>
      <div class="bubble">
        <div class="byline">
          <UserAvatar
            :name="props.stats?.first_name || props.slice.users[h.author]?.first_name || h.author"
            :user-id="h.author"
            size-class="size-7 shrink-0"
          />
          <b class="min-w-0 truncate text-sm">
            {{ props.stats?.first_name || props.slice.users[h.author]?.first_name || h.author }}
          </b>

          <span class="shrink-0 opacity-70">
            {{ formatDate(h.date) }}{{ h.time ? " · " + h.time : "" }}
          </span>
          <button
            v-if="link && /^[0-9]+$/.test(h.id)"
            class="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-black/10"
            :aria-label="t('extra.open')"
            @click.stop="openMessage(h.id)"
          >
            <ArrowUpRight class="size-4" />
          </button>
        </div>
        <div class="quote">
          <StickerPlayer
            v-if="h.file"
            :file="h.file"
            :emoji="h.emoji"
            size-class="size-10 shrink-0"
          />
          <p
            v-if="h.excerpt"
            :class="{ short: h.excerpt.length < 36 }"
          >
            {{ h.excerpt }}
          </p>
          <span
            v-else-if="!h.file"
            class="flex items-center gap-2 font-bold"
          >
            <component
              :is="mediaIcons[h.kind] || File"
              class="size-5"
            />
            {{ label(h.kind) }} {{ h.duration ? h.duration + t("units.secShort") : "" }}
          </span>
        </div>
        <div class="badges">
          <span
            v-if="h.replies"
            class="reaction"
          >
            <Reply class="size-4" />
            {{ h.replies }}
          </span>
          <span
            v-for="[emoji, count] in Object.entries(h.reactions)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)"
            :key="emoji"
            class="reaction"
          >
            {{ emoji }} {{ count }}
          </span>
        </div>
      </div>
    </article>
  </section>
  <div
    v-else
    class="mx-auto w-full max-w-md space-y-3"
  >
    <div
      v-if="!props.stats && Object.keys(props.slice.specials || {}).length"
      class="flex flex-wrap gap-2"
    >
      <button
        v-for="k in ['', ...Object.keys(props.slice.specials || {})]"
        :key="k"
        class="rounded-full bg-white/10 px-3 py-2"
        :class="filter === k ? 'ring-2' : ''"
        @click="choose(k)"
      >
        <Reply
          v-if="k === '↩'"
          class="size-4"
          :aria-label="t('extra.people')"
        />
        <template v-else>{{ k || t("stories.allButton") }}</template>
      </button>
    </div>
    <article
      v-for="(h, index) in messages"
      :key="h.id"
      class="entry rounded-[22px] rounded-bl-md p-4 text-[#1e1544] shadow-lg"
    >
      <div class="meta flex items-center gap-2 text-xs">
        <b
          v-if="!filter"
          class="font-display rounded-lg bg-white/65 px-2 py-1"
        >
          #{{ index + 1 }}
        </b>
        <UserAvatar
          :name="props.stats?.first_name || props.slice.users[h.author]?.first_name || h.author"
          :user-id="h.author"
          size-class="size-7"
        />
        <b class="min-w-0 flex-1 truncate">
          {{ props.stats?.first_name || props.slice.users[h.author]?.first_name || h.author }}
        </b>
        <span class="ml-auto shrink-0 text-right text-[11px] leading-tight opacity-75">
          {{ formatDate(h.date) }}
          <br />
          {{ h.time }}
        </span>
      </div>
      <div class="body">
        <StickerPlayer
          v-if="h.file"
          :size-class="'size-16'"
          :file="h.file"
          :emoji="h.emoji"
        />
        <p
          v-else-if="h.kind !== 'text'"
          class="my-2 rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700"
        >
          <component
            :is="mediaIcons[h.kind] || File"
            class="mr-1 inline size-4"
          />
          {{ label(h.kind) }} {{ h.duration ? h.duration + " " + t("units.secShort") : "" }}
        </p>
        <p
          v-if="h.excerpt"
          class="my-3 text-lg leading-snug font-semibold break-words whitespace-pre-wrap"
        >
          {{ h.excerpt }}
        </p>
      </div>
      <div class="foot mt-3 flex flex-wrap items-center gap-1.5 text-sm">
        <b v-if="h.replies">
          <Reply class="inline size-4" />
          {{ h.replies }}
          <Users class="inline size-4" />
        </b>
        <span
          v-for="[k, n] in Object.entries(h.reactions).sort((a, b) => b[1] - a[1])"
          :key="k"
          class="reaction rounded-full bg-blue-50 px-2 py-1 text-indigo-950"
        >
          {{ k }} {{ n }}
        </span>
        <button
          type="button"
          v-if="link && /^[0-9]+$/.test(h.id)"
          class="ml-auto text-xs font-bold"
          @click.stop="openMessage(h.id)"
        >
          {{ t("extra.open") }}
          <ArrowUpRight class="inline size-4" />
        </button>
      </div>
    </article>

    <p v-if="!messages.length">—</p>
  </div>
</template>

<style scoped>
.entry {
  background: #ffeb65;
}
.entry:nth-of-type(3n + 2) {
  background: #c3f8ef;
  border-radius: 22px 22px 6px 22px;
}
.entry:nth-of-type(3n) {
  background: #ffd0e9;
}

.hits {
  height: 100%;
  container-type: size;
  padding: 10px 20px 22px;
  display: grid;
  grid-template-rows: auto repeat(var(--count), minmax(0, 1fr));
  gap: clamp(16px, 3vh, 27px);
  max-height: calc(80px + var(--count) * 184px);
}
h2 {
  font-size: clamp(20px, 4.8cqh, 30px);
  line-height: 1.1;
}
.hit {
  position: relative;
  display: flex;
  align-items: center;
  --paper: #ffeb65;
  --tilt: -1.6deg;
  padding-left: 13%;
}
.hit:nth-of-type(2) {
  --paper: #c3f8ef;
  --tilt: 1.6deg;
  padding: 0 13% 0 0;
}
.hit:nth-of-type(3) {
  --paper: #ffd0e9;
  --tilt: -1deg;
}
.rank {
  position: absolute;
  top: 15%;
  left: -2%;
  font-size: clamp(34px, 12cqw, 54px);
  letter-spacing: -0.09em;
  font-weight: 900;
  line-height: 1;
  color: var(--paper);
  opacity: 0.75;
  transform: rotate(-9deg);
}
.hit:nth-of-type(2) .rank {
  left: auto;
  right: -1%;
  transform: rotate(9deg);
}
.bubble {
  background: var(--paper);
  color: #1e1544;
  width: 100%;
  height: 100%;
  max-height: 139px;
  position: relative;
  container-type: size;
  transform: rotate(var(--tilt));
  border-radius: 24px 24px 24px 6px;
  box-shadow:
    0 6px 0 #17094742,
    0 12px 24px #16073730;
  padding: 8px 15px 15px;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.bubble:has(.short) {
  max-height: 112px;
}
.hit:nth-of-type(2) .bubble {
  border-radius: 24px 24px 6px 24px;
}
.byline {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  font-weight: 600;
}
.quote {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  min-height: 0;
}
.quote p {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.quote .short {
  font-size: clamp(18px, 7cqw, 25px);
  font-weight: 850;
  letter-spacing: -0.03em;
  -webkit-line-clamp: 3;
}
.badges {
  position: absolute;
  bottom: -11px;
  left: 16px;
  display: flex;
  gap: 5px;
}
.hit:nth-of-type(2) .badges {
  left: auto;
  right: 16px;
}
.reaction {
  display: flex;
  align-items: center;
  gap: 4px;
  background: white;
  padding: 3px 10px;
  border-radius: 30px;
  box-shadow: 0 3px 8px #180d4238;
  font-size: 14px;
  font-weight: 800;
}
@container (max-height:114px) {
  .quote p {
    font-size: 15px;
    -webkit-line-clamp: 3;
  }
  .quote .short {
    font-size: 19px;
    -webkit-line-clamp: 2;
  }
}
@container (max-height:88px) {
  .quote p {
    font-size: 14px;
    -webkit-line-clamp: 2;
  }
  .quote .short {
    font-size: 16px;
  }
}
@container (max-height:70px) {
  .quote p,
  .quote .short {
    -webkit-line-clamp: 1;
    font-size: 14px;
  }
  .byline {
    height: 25px;
  }
  .byline span {
    font-size: 10px;
  }
}
@container (max-height:450px) {
  .bubble {
    padding: 5px 10px 12px;
  }
  .reaction {
    font-size: 12px;
    padding: 2px 8px;
  }
}
</style>
