<script setup lang="ts">
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { DialogTitle } from "reka-ui"
import {
  ArrowUpRight,
  X,
  Activity,
  Quote,
  MessagesSquare,
  UsersRound,
  Heart,
  Images,
  Fingerprint,
  Forward,
  BookOpen
} from "@lucide/vue"
import AppSheet from "@/components/ui/AppSheet.vue"
import type { DailyActivityPoint } from "@/types"
import { formatNumber } from "@/utils/recap.utils"
const icons = {
  activity: Activity,
  words: BookOpen,
  hits: Quote,
  people: UsersRound,
  duet: MessagesSquare,
  reactions: Heart,
  media: Images,
  habits: Fingerprint,
  forwards: Forward
}
const props = defineProps<{
  topic: keyof typeof icons
  title?: string
  total?: number
  points?: DailyActivityPoint[]
  period?: string
}>()
const open = ref(false)
const { t } = useI18n()
const label = computed(() => props.title || t("explore." + props.topic))
const bars = computed(() => {
  const days = props.points || []
  if (days.length < 2) return []
  const bins = Array<number>(Math.min(32, days.length)).fill(0)
  days.forEach((day, i) => (bins[Math.floor((i * bins.length) / days.length)] += day.count))
  const max = Math.max(1, ...bins)
  return bins.map((n) => Math.max(6, (n / max) * 100))
})
</script>
<template>
  <button
    type="button"
    class="tile"
    :class="topic"
    aria-haspopup="dialog"
    @click="open = true"
  >
    <span class="flex w-full items-center gap-2">
      <component
        :is="icons[topic]"
        class="size-[1.25em] shrink-0"
        :stroke-width="2.3"
      />
      <span
        class="min-w-0 flex-1 leading-tight font-bold"
        :class="topic === 'activity' ? 'truncate' : 'break-words'"
      >
        {{ label }}
      </span>
      <ArrowUpRight class="size-[1.1em] shrink-0 opacity-70" />
    </span>
    <template v-if="total != null">
      <span class="period">{{ period }}</span>
      <span class="flex flex-wrap items-baseline gap-x-2">
        <b class="font-display text-[clamp(25px,8cqw,40px)] leading-tight">
          {{ formatNumber(total) }}
        </b>
        <span class="font-semibold">{{ t("units.messagePlural", total) }}</span>
      </span>
      <span
        v-if="bars.length"
        class="spark"
        aria-hidden="true"
      >
        <i
          v-for="(height, i) in bars"
          :key="i"
          :class="{ peak: height === 100 }"
          :style="{ height: height + '%' }"
        />
      </span>
    </template>
    <span
      v-else
      class="sample"
    >
      <slot name="preview" />
    </span>
  </button>
  <AppSheet
    :open="open"
    @close="open = false"
  >
    <div class="sticky -top-5 z-20 -mx-2 mb-3 flex items-center gap-3 bg-[#132238] px-2 py-2">
      <component
        :is="icons[topic]"
        class="size-5 shrink-0 text-sky-300"
      />
      <DialogTitle
        class="font-display min-w-0 flex-1 text-base leading-tight font-bold break-words"
      >
        {{ label }}
      </DialogTitle>
      <button
        type="button"
        class="grid size-9 place-items-center rounded-full bg-white/10"
        :aria-label="t('common.close')"
        @click="open = false"
      >
        <X class="size-5" />
      </button>
    </div>
    <div class="details flex flex-col gap-3"><slot /></div>
  </AppSheet>
</template>
<style scoped>
.tile {
  --paper: #b1f5e9;
  color: #101b3d;
  background: var(--paper);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
  text-align: left;
  min-width: 0;
  gap: 12px;
  border-radius: 22px;
  padding: clamp(12px, 4cqw, 18px);
  font-size: clamp(13px, 3.9cqw, 16px);
  line-height: 1.15;
  min-height: clamp(88px, 15dvh, 116px);
  position: relative;
  transition: transform 0.16s ease;
}
.tile:active {
  transform: scale(0.965);
}
.activity {
  order: -1;
  grid-column: 1/-1;
  isolation: isolate;
  overflow: hidden;
  background: linear-gradient(115deg, #3831bd, #6746ef);
  color: white;
  gap: 5px;
  min-height: 126px;
}
.period {
  font-weight: 600;
  opacity: 0.8;
  font-size: 0.9em;
}
.spark {
  display: flex;
  gap: 3px;
  height: clamp(32px, 6vh, 54px);
  width: 100%;
  align-items: end;
  margin-top: 5px;
}
.spark i {
  flex: 1;
  max-width: 17%;
  border-radius: 5px 5px 2px 2px;
  background: #a8b5ff;
}
.spark i.peak {
  background: #ffe644;
}
.words {
  --paper: #ffe752;
}
.hits {
  --paper: #cfc2ff;
}
.people {
  --paper: #a6e4ff;
}
.reactions {
  --paper: #ffb2ce;
}
.forwards {
  --paper: #bdeeda;
}
.sample {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 6px;
  font-size: clamp(16px, 5.6cqw, 24px);
  font-weight: 850;
  line-height: 1.18;
}
.tile.media {
  --paper: #ffd1b9;
}
.tile.habits {
  --paper: #b9f3c2;
}
.sample :deep(small) {
  font-size: 13px;
  font-weight: 700;
  opacity: 0.8;
}
.details :deep(section:not(.grid):not(.duet-detail)) {
  background: #1c304c;
  padding: 16px;
  border-radius: 22px;
}
@container (max-width:315px) {
  .tile {
    padding: 11px;
    font-size: 13px;
  }
  .tile > span:first-child {
    gap: 4px;
  }
  .sample {
    font-size: 16px;
    gap: 4px;
  }
  .sample :deep(.size-8) {
    height: 26px;
    width: 26px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .tile {
    animation: appear 0.42s cubic-bezier(0.2, 0.74, 0.23, 1) backwards;
  }
  .tile:not(.activity) {
    animation-delay: 0.08s;
  }
  .spark i {
    transform-origin: bottom;
    animation: grow 0.6s 0.13s cubic-bezier(0.2, 0.78, 0.23, 1) backwards;
  }
  @keyframes appear {
    from {
      opacity: 0;
      translate: 0 14px;
    }
  }
  @keyframes grow {
    from {
      transform: scaleY(0);
    }
  }
}
</style>
