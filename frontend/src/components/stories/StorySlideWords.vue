<script setup lang="ts">
import { rankedPhrases } from "@/utils/exportText"
import { Crown, Sparkle } from "@lucide/vue"
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { UserStats, PeriodDataSlice } from "@/types"
import { formatNumber, getCleanTopWords } from "@/utils/recap.utils"

const props = defineProps<{ slice: PeriodDataSlice; stats?: UserStats }>()
const { t } = useI18n()
const words = computed(() =>
  getCleanTopWords((props.stats || props.slice.group).top_words, Infinity)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
)

const leader = computed(() => words.value[0])
const owners = computed(() =>
  words.value.map(([word]) => {
    if (props.stats) return
    const top = props.slice.speakers?.[word]?.[0]
    if (!top) return
    const [id, count] = top
    return { id, count, name: props.slice.users[id]?.first_name || id }
  })
)
const phrase = computed(() =>
  rankedPhrases(props.stats ? props.stats.phrases : props.slice.phrases).find(([, n]) => n >= 3)
)
const share = (word: string) => props.stats?.wordShares?.[word]
</script>

<template>
  <div class="dictionary mx-auto h-full max-w-lg text-white">
    <section class="poster">
      <h2 class="font-display text-center font-black">
        {{ t(stats ? "slides.words.title" : "slides.groupWords.title") }}
      </h2>
      <div
        v-if="leader"
        class="winner"
      >
        <div class="emblem">
          <Sparkle
            class="left-star"
            fill="currentColor"
          />
          <Crown
            class="crown"
            fill="currentColor"
          />
          <Sparkle
            class="right-star"
            fill="currentColor"
          />
        </div>
        <strong
          class="font-display"
          :style="{ '--length': leader[0].length }"
        >
          {{ leader[0] }}
        </strong>
        <b class="sticker">× {{ formatNumber(leader[1]) }}</b>
      </div>

      <div
        v-if="leader && (owners[0] || share(leader[0]) != null)"
        class="owner"
      >
        <span>{{ t(stats ? "storyDetails.share" : "storyDetails.speaker") }}</span>
        <template v-if="owners[0]">
          <UserAvatar
            :user-id="owners[0].id"
            :name="owners[0].name"
            size-class="size-[1.8em]"
          />
          <b class="truncate">{{ owners[0].name }}</b>
          <strong>×{{ formatNumber(owners[0].count) }}</strong>
        </template>
        <strong v-else>{{ share(leader[0]) }}%</strong>
      </div>
      <ol
        v-if="words.length > 1"
        start="2"
      >
        <li
          v-for="([word, count], i) in words.slice(1)"
          :key="word"
          :style="{ '--index': i }"
        >
          <span class="font-display">{{ i + 2 }}</span>
          <b class="truncate">{{ word }}</b>
          <strong>{{ formatNumber(count) }}</strong>

          <div
            v-if="owners[i + 1]"
            class="who"
          >
            <UserAvatar
              :user-id="owners[i + 1]!.id"
              :name="owners[i + 1]!.name"
              size-class="size-[1.75em]"
            />
            <b class="truncate">{{ owners[i + 1]!.name }}</b>
          </div>
          <div
            v-else-if="share(word) != null"
            class="who"
          >
            {{ share(word) }}%
          </div>
        </li>
      </ol>

      <div
        v-if="phrase"
        class="phrase"
      >
        <span>{{ t("storyDetails.phrase") }}</span>
        <b class="truncate">«{{ phrase[0] }}»</b>
        <strong>×{{ formatNumber(phrase[1]) }}</strong>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dictionary {
  container-type: size;
}
.poster {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 2.5cqh 5cqw 3.5cqh;
  gap: 1.6cqh;
}
h2 {
  font-size: min(6.6cqw, 5.5cqh);
  line-height: 1.15;
}
.winner {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.2cqh;
  position: relative;
  isolation: isolate;
}
.winner::before {
  content: "";
  position: absolute;
  inset: 0 -7cqw;
  background: repeating-conic-gradient(#ae92ff33 0deg 9deg, transparent 9deg 20deg);
  mask-image: radial-gradient(ellipse, black, transparent 71%);
  z-index: -1;
}
.emblem {
  display: flex;
  gap: 7cqw;
  align-items: center;
  color: #ffdf37;
}
.crown {
  width: min(12cqw, 6cqh);
  height: auto;
  rotate: -9deg;
  filter: drop-shadow(0 3px #b76432);
}
.left-star,
.right-star {
  width: min(5cqw, 4cqh);
  color: #74f7ef;
  translate: 0 1cqh;
}
.right-star {
  color: #ffa8dd;
  translate: 0 -1cqh;
}
.winner strong {
  font-size: min(9.5cqh, 15cqw, max(6cqw, calc(93cqw / var(--length))));
  line-height: 1.14;
  color: #ffe435;
  text-shadow:
    0 0.06em #a04a97,
    0 0.12em #190d58;
  rotate: -4deg;
  letter-spacing: -0.04em;
  overflow-wrap: anywhere;
  text-align: center;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  padding-bottom: 0.15em;
}
.sticker {
  background: white;
  color: #231655;
  border-radius: 99px;
  padding: 0.17em 0.85em;
  font-size: min(6cqw, 4.5cqh);
  font-weight: 900;
  rotate: 5deg;
  box-shadow: 0 4px #14094977;
}
ol {
  display: grid;
  gap: 0.8cqh;
  margin-block: auto;
}
li {
  --ink: #7af5ec;
  display: grid;
  grid-template-columns: 1.1em minmax(0, 1fr) auto auto;
  background: #130a344d;
  border-radius: 3.8cqw;
  padding: 1.25cqh 3cqw;
  align-items: center;
  gap: 0.24em 0.45em;
  font-size: min(5.6cqw, 4.2cqh);
  line-height: 1.15;
}
li:nth-child(2) {
  --ink: #ffa8dc;
}
li:nth-child(3) {
  --ink: #c2aeff;
}
li:nth-child(4) {
  --ink: #a5ecff;
}
li > span {
  color: var(--ink);
  font-size: 1.17em;
}
li strong {
  font-size: 0.83em;
  color: var(--ink);
}

.owner,
.who,
.phrase {
  display: flex;
  align-items: center;
  gap: 1.6cqw;
  font-size: min(3.9cqw, 2.95cqh);
  line-height: 1.15;
}
.owner {
  align-self: center;
  max-width: 100%;
  padding: 1cqh 3cqw;
  background: #15092e66;
  border: 1px solid #ffffff30;
  border-radius: 10cqw;
}
.owner span {
  white-space: nowrap;
}
.owner strong {
  color: #ffe44e;
}
.who {
  width: 26cqw;
  justify-content: flex-end;
  font-size: min(3.6cqw, 2.8cqh);
  font-weight: 700;
}
.phrase {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  background: #fff1a2;
  color: #391636;
  padding: 1.3cqh 4cqw;
  gap: 0.45cqh 2cqw;
  border-radius: 4cqw 4cqw 4cqw 0.8cqw;
  rotate: -1.4deg;
  box-shadow: 0 0.7cqh #16093966;
}
.phrase span {
  font-weight: 600;
}
.phrase b {
  font-size: min(5.2cqw, 3.85cqh);
}
.phrase strong {
  grid-row: 1/3;
  grid-column: 2;
  font-size: 1.32em;
}
@container (max-height:380px) {
  .phrase {
    display: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .winner,
  li {
    animation: arrive 0.48s cubic-bezier(0.2, 0.9, 0.3, 1.24) both;
  }
  li {
    animation-delay: calc(0.22s + var(--index) * 0.08s);
  }
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.85);
  }
}
</style>
