<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import {
  MessagesSquare,
  AudioLines,
  Camera,
  PencilLine,
  MessageCircleQuestion,
  Megaphone,
  Forward,
  Video,
  Reply
} from "@lucide/vue"
import type { UserStats } from "@/types"
import { formatDuration, formatNumber } from "@/utils/recap.utils"
const props = defineProps<{ stats: UserStats; users?: Record<string, UserStats> }>()
const { t } = useI18n()
const forward = computed(
  () =>
    Object.entries(props.stats.top_forwarded_from || {})
      .filter(
        ([name, count]) =>
          name.toLowerCase() !== props.stats.first_name?.toLowerCase() && count >= 5
      )
      .sort((a, b) => b[1] - a[1])[0]
)
const habits = computed(() => {
  const s = props.stats
  const seconds = (s.voice_duration_seconds || 0) + (s.video_message_duration_seconds || 0)
  const items = [
    { key: "streak", n: s.consecutive_message_max, min: 5, icon: MessagesSquare, emoji: "🤯" },
    { key: "edited", n: s.edited_count, min: 10, icon: PencilLine, emoji: "✍️" },
    {
      key: "voice",
      n: seconds || s.voice_count,
      min: s.voice_count >= 3 ? 1 : seconds ? 30 : 3,
      icon: AudioLines,
      emoji: "🎙️"
    },
    { key: "photos", n: s.photo_count, min: 5, icon: Camera, emoji: "📸" },
    { key: "questions", n: s.question_count, min: 10, icon: MessageCircleQuestion, emoji: "🤔" },
    { key: "caps", n: s.caps_messages, min: 5, icon: Megaphone, emoji: "📣" },
    { key: "video", n: s.video_count, min: 5, icon: Video, emoji: "🎬" },
    { key: "reply", n: s.reply_count, min: 10, icon: Reply, emoji: "↩️" }
  ]

  // Compare rank within each habit so seconds and message counts never compete directly.
  const values: Record<string, (u: UserStats) => number> = {
    streak: (u) => u.consecutive_message_max,
    edited: (u) => u.edited_count,
    voice: (u) =>
      seconds
        ? (u.voice_duration_seconds || 0) + (u.video_message_duration_seconds || 0)
        : u.voice_count,
    photos: (u) => u.photo_count,
    questions: (u) => u.question_count,
    caps: (u) => u.caps_messages,
    video: (u) => u.video_count,
    reply: (u) => u.reply_count
  }
  const peers = Object.values(props.users || {}).filter((u) => u.user_id !== s.user_id)
  const eligible = items.filter((x) => x.n >= x.min)
  const ranked = eligible
    .map((item) => ({ item, behind: peers.filter((u) => values[item.key](u) < item.n).length }))
    .sort((a, b) => b.behind - a.behind)
  // Edits can be a supporting statistic, never the headline.
  if (ranked[0]?.item.key === "edited" && ranked.length > 1) {
    const [edits] = ranked.splice(0, 1)
    ranked.splice(1, 0, edits)
  }
  return ranked
    .map((x) => x.item)
    .slice(0, 4)
    .map((x) => ({
      ...x,
      value: x.key === "voice" && seconds ? formatDuration(seconds) : formatNumber(x.n),
      label:
        x.key === "video"
          ? t("slides.groupMedia.videoStat")
          : x.key === "reply"
            ? t("units.replyPlural", x.n)
            : x.key === "voice" && !seconds
              ? t("extra.voice")
              : t("summary.personal." + x.key + "ChipLabel"),
      detail:
        ["video", "reply"].includes(x.key) || (x.key === "voice" && !seconds)
          ? ""
          : t("slides.habits." + x.key + "Label")
    }))
})
const hero = computed(() => habits.value[0])
</script>
<template>
  <div class="wrap mx-auto h-full max-w-lg">
    <section
      v-if="hero"
      class="sheet"
    >
      <h2 class="font-display">{{ t("slides.habits.title") }}</h2>
      <div class="stage">
        <div class="burst"></div>
        <div class="bubble first">
          <i />
          <i />
          <i />
        </div>
        <div class="bubble last">{{ hero.emoji }}</div>
        <div class="main">
          <strong
            class="font-display"
            :class="{ long: hero.value.length > 4 }"
          >
            {{ hero.value }}
          </strong>
          <b>{{ hero.detail || hero.label }}</b>
        </div>
        <div class="tag font-display">{{ t("storyDetails." + hero.key) }}</div>
      </div>
      <div class="stack">
        <div
          class="ticket"
          v-for="item in habits.slice(1)"
          :key="item.key"
        >
          <component
            :is="item.icon"
            :stroke-width="2.5"
          />
          <b
            class="font-display"
            :class="{ small: item.value.length > 5 }"
          >
            {{ item.value }}
          </b>
          <span>{{ item.label }}</span>
        </div>
      </div>
      <div
        v-if="forward"
        class="forward"
      >
        <Forward
          class="shrink-0"
          :size="18"
        />
        <span>{{ t("slides.habits.topForwards") }}</span>
        <b class="truncate">{{ forward[0] }}</b>
        <b>×{{ formatNumber(forward[1]) }}</b>
      </div>
    </section>
  </div>
</template>
<style scoped>
.wrap {
  container-type: size;
}
.sheet h2,
.tag {
  font-weight: 900;
}
.sheet {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 3cqh;
  padding: 3cqh 5cqw 4cqh;
  text-align: center;
  overflow: hidden;
}
h2 {
  font-size: min(6.8cqw, 5cqh);
  line-height: 1.15;
}
.stage {
  flex: 1;
  position: relative;
  display: grid;
  place-content: center;
  justify-items: center;
  isolation: isolate;
}
.burst {
  position: absolute;
  inset: -8% -12%;
  background: repeating-conic-gradient(#7ef5ff38 0deg 7deg, transparent 7deg 17deg);
  mask-image: radial-gradient(ellipse, black 20%, transparent 70%);
  z-index: -1;
}
.main {
  background: #ffea42;
  color: #102750;
  width: 71cqw;
  min-height: 23cqh;
  border-radius: 5cqw 9cqw 7cqw 1cqw;
  box-shadow: 0 1cqh #123963;
  rotate: -5deg;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 1.2cqh;
  padding: 2.7cqh 5cqw 4cqh;
}
.main strong {
  font-size: min(20cqw, 14cqh);
  line-height: 1;
  letter-spacing: -0.06em;
}
.main strong.long {
  font-size: min(8cqw, 7cqh);
}
.main b {
  max-width: 54cqw;
  font-size: min(4.8cqw, 3.2cqh);
  line-height: 1.12;
  text-wrap: balance;
}
.tag {
  position: relative;
  background: #ff9fd1;
  color: #351049;
  padding: 1cqh 4cqw;
  border-radius: 3cqw;
  font-size: min(5.1cqw, 3.6cqh);
  rotate: 4deg;
  box-shadow: 0 0.7cqh #341448;
  margin-top: -1.6cqh;
}
.bubble {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0.6cqh #11275577;
}
.first {
  background: #77ffe3;
  gap: 1cqw;
  top: 12%;
  left: 1%;
  width: 18cqw;
  height: 8cqh;
  rotate: -14deg;
  border-radius: 6cqw 6cqw 6cqw 1cqw;
  z-index: 1;
}
i {
  background: #124966;
  width: 2.4cqw;
  aspect-ratio: 1;
  border-radius: 50%;
}
.last {
  right: 0;
  top: 4%;
  background: white;
  width: min(21cqw, 13cqh);
  aspect-ratio: 1;
  font-size: min(12cqw, 8cqh);
  border-radius: 50% 50% 8% 50%;
  rotate: 13deg;
  z-index: 1;
}
.stack {
  display: flex;
  justify-content: center;
  padding: 0 1cqw 1cqh;
}
.ticket {
  width: 34%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1cqh;
  background: #b4f6eb;
  color: #102750;
  rotate: -6deg;
  border-radius: 4cqw;
  height: 21cqh;
  box-shadow: 0 0.8cqh #081d3955;
}
.ticket:nth-child(2) {
  background: #fef8ee;
  rotate: 2deg;
  translate: 0 -1.6cqh;
  z-index: 1;
}
.ticket:nth-child(3) {
  background: #e2ceff;
  rotate: 7deg;
}
.ticket svg {
  height: min(8cqw, 5cqh);
  width: auto;
}
.ticket b {
  font-size: min(5cqw, 4.3cqh);
  line-height: 1.15;
}
.ticket b.small {
  font-size: 3.2cqw;
}
.ticket span {
  font-size: min(3.6cqw, 2.6cqh);
  font-weight: 700;
  line-height: 1.05;
}
.forward {
  background: #06244980;
  border-radius: 6cqw;
  display: flex;
  align-items: center;
  padding: 1.6cqh 4cqw;
  gap: 1.6cqw;
  font-size: min(3.6cqw, 2.7cqh);
}
.forward span {
  white-space: nowrap;
  margin-right: auto;
}
.forward b {
  color: #ffe947;
}
@media (prefers-reduced-motion: no-preference) {
  .main,
  .ticket,
  .bubble,
  .tag {
    animation: pop 0.52s cubic-bezier(0.24, 1.55, 0.48, 1) both;
  }
  .bubble {
    animation-delay: 0.16s;
  }
  .tag {
    animation-delay: 0.32s;
  }
  .ticket {
    animation-delay: 0.48s;
  }
  .ticket:nth-child(2) {
    animation-delay: 0.56s;
  }
  .ticket:nth-child(3) {
    animation-delay: 0.64s;
  }
  i {
    animation: type 0.65s ease-in-out 3 alternate;
  }
  i:nth-child(2) {
    animation-delay: 0.14s;
  }
  i:nth-child(3) {
    animation-delay: 0.28s;
  }
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(15px) scale(0.55);
  }
}
@keyframes type {
  to {
    transform: translateY(-0.9cqh);
  }
}
</style>
