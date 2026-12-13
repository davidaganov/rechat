<script setup lang="ts">
import { ArrowRight } from "@lucide/vue"

import gsap from "gsap"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { GroupReactionPair, GroupRecapResponse } from "@/types"
import { EmojiBurstEngine } from "@/utils/emojiBurst"
import type { ReactionDisplayItem } from "@/utils/recap.utils"
import { formatMemberName, formatNumber, mapReactions } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const vibration = useVibration()
const rootEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const chipButtons = ref<HTMLButtonElement[]>([])

let engine: EmojiBurstEngine | null = null
let autoBurstTimer: ReturnType<typeof setTimeout> | null = null

const topReactions = computed(() => mapReactions(props.group.top_reactions, 4))

const parsePairEmoji = (raw: string): { stickerFile: string | null; emoji: string } => {
  if (raw.startsWith("custom_emoji:")) {
    const file = raw.slice("custom_emoji:".length)
    const isFile = file.includes("/") || /\.(tgs|webp|webm|png|jpg)$/i.test(file)
    return { stickerFile: isFile ? file : null, emoji: "✨" }
  }
  return { stickerFile: null, emoji: raw || "✨" }
}

const fanPairs = computed(() =>
  (props.group.reaction_pairs || []).slice(0, 3).map((pair: GroupReactionPair) => ({
    ...pair,
    visual: parsePairEmoji(pair.top_emoji)
  }))
)

const topReceiver = computed(() => props.group.leaderboards?.reactions_received?.[0] ?? null)
const topGiver = computed(() => props.group.leaderboards?.reactions_given?.[0] ?? null)

const burstFromElement = (emoji: string, el: HTMLElement | null | undefined, intensity = 1) => {
  if (!engine || !el) return
  const rect = el.getBoundingClientRect()
  gsap.fromTo(el, { scale: 0.9 }, { scale: 1, duration: 0.45, ease: "elastic.out(1.2, 0.45)" })
  vibration.medium()
  engine.burst(emoji || "✨", rect.left + rect.width / 2, rect.top + rect.height / 2, intensity)
}

const handleChipClick = (item: ReactionDisplayItem, event: MouseEvent) => {
  const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  burstFromElement(item.emoji, target, 1.1)
}

const handlePairClick = (emoji: string, event: MouseEvent) => {
  const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  burstFromElement(emoji, target, 1.0)
}

const handleResize = () => {
  engine?.resize()
}

onMounted(() => {
  if (canvasEl.value) {
    engine = new EmojiBurstEngine(canvasEl.value)
    window.addEventListener("resize", handleResize)
  }

  if (rootEl.value) {
    const tl = gsap.timeline()
    tl.fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" }
    )
  }

  const first = topReactions.value[0]
  if (first) {
    autoBurstTimer = setTimeout(() => {
      burstFromElement(first.emoji, chipButtons.value[0], 1.05)
    }, 480)
  }
})

onBeforeUnmount(() => {
  if (autoBurstTimer) clearTimeout(autoBurstTimer)
  window.removeEventListener("resize", handleResize)
  engine?.destroy()
  engine = null
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-5 py-7"
  >
    <Teleport to="body">
      <canvas
        ref="canvasEl"
        class="pointer-events-none fixed inset-0 z-50"
      />
    </Teleport>

    <div class="anim-up px-1 pt-2">
      <div class="flex items-end justify-between gap-2">
        <div>
          <h2 class="font-display text-3xl leading-none font-black tracking-tight text-[#ffd1dc]">
            {{ t("slides.groupReactions.title") }}
          </h2>
          <p class="mt-1.5 text-sm text-white/80">{{ t("slides.groupReactions.subtitle") }}</p>
        </div>
        <span class="font-display text-4xl leading-none font-black text-white tabular-nums">
          <AnimatedCounter :value="props.group.summary.total_reactions" />
        </span>
      </div>

      <div
        v-if="topReactions.length"
        class="mt-5 flex flex-wrap gap-2.5"
      >
        <button
          v-for="item in topReactions"
          :key="item.key"
          ref="chipButtons"
          type="button"
          class="inline-flex items-center gap-2.5 rounded-2xl bg-black/25 px-4 py-2.5 shadow-md"
          @click.stop="(e) => handleChipClick(item, e)"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-7 h-7"
          />
          <span
            v-else
            class="text-2xl leading-none"
          >
            {{ item.emoji }}
          </span>
          <span class="font-display text-base font-black tabular-nums">{{ item.count }}</span>
        </button>
      </div>
    </div>

    <div
      v-if="fanPairs.length"
      class="my-auto flex flex-col gap-3 py-3"
    >
      <button
        v-for="(pair, idx) in fanPairs"
        :key="`${pair.reactor_id}-${pair.author_id}`"
        type="button"
        class="anim-up flex w-full items-center justify-between gap-2.5 rounded-3xl px-4 py-3.5 text-left shadow-lg"
        :class="idx === 0 ? 'bg-[#ffeb3b] text-[#4c0519]' : 'bg-black/25 text-white'"
        @click.stop="(e) => handlePairClick(pair.visual.emoji, e)"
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
          <div class="mt-1 text-[11px] font-semibold opacity-75">
            {{ t("slides.groupReactions.pairCount", { count: formatNumber(pair.count) }) }}
          </div>
        </div>
        <div class="shrink-0">
          <StickerPlayer
            v-if="pair.visual.stickerFile"
            :file="pair.visual.stickerFile"
            :emoji="pair.visual.emoji"
            size-class="w-8 h-8"
          />
          <span
            v-else
            class="text-2xl leading-none"
          >
            {{ pair.visual.emoji }}
          </span>
        </div>
      </button>
    </div>

    <div
      v-if="topReceiver || topGiver"
      class="anim-up grid grid-cols-2 gap-2.5 pb-1"
    >
      <div
        v-if="topReceiver"
        class="flex min-w-0 items-center gap-2.5 rounded-2xl bg-black/25 p-3"
      >
        <UserAvatar
          :user-id="topReceiver.user_id"
          :name="formatMemberName(topReceiver)"
          size-class="w-9 h-9"
          text-class="text-[11px]"
        />
        <div class="min-w-0">
          <div class="text-[10px] text-white/70">{{ t("slides.groupReactions.mostReceived") }}</div>
          <div class="truncate text-xs font-bold">{{ formatMemberName(topReceiver) }}</div>
          <div class="font-display text-xs font-extrabold text-[#ffeb3b]">
            {{ formatNumber(topReceiver.value) }}
          </div>
        </div>
      </div>

      <div
        v-if="topGiver"
        class="flex min-w-0 items-center gap-2.5 rounded-2xl bg-black/25 p-3"
      >
        <UserAvatar
          :user-id="topGiver.user_id"
          :name="formatMemberName(topGiver)"
          size-class="w-9 h-9"
          text-class="text-[11px]"
        />
        <div class="min-w-0">
          <div class="text-[10px] text-white/70">{{ t("slides.groupReactions.mostGenerous") }}</div>
          <div class="truncate text-xs font-bold">{{ formatMemberName(topGiver) }}</div>
          <div class="font-display text-xs font-extrabold text-[#ffd1dc]">
            {{ formatNumber(topGiver.value) }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
