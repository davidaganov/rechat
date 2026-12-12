<script setup lang="ts">
import WebApp from "@twa-dev/sdk"
import gsap from "gsap"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { UserStats } from "@/types"
import { EmojiBurstEngine } from "@/utils/emojiBurst"
import type { ReactionDisplayItem } from "@/utils/recap.utils"
import { mapReactions, pluralize } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
}>()

const rootEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const receivedButtons = ref<HTMLButtonElement[]>([])

let engine: EmojiBurstEngine | null = null
let autoBurstTimer: ReturnType<typeof setTimeout> | null = null

const topReceived = computed(() => mapReactions(props.stats.top_reactions_received, 5))
const topGiven = computed(() => mapReactions(props.stats.top_reactions_given, 5))
const reactWord = computed(() =>
  pluralize(props.stats.reactions_received, "реакция", "реакции", "реакций")
)

const triggerHaptic = () => {
  try {
    WebApp.HapticFeedback.impactOccurred("medium")
  } catch {
    // Ignore outside Telegram
  }
}

const pulseElement = (el: HTMLElement | null | undefined) => {
  if (!el) return
  gsap.fromTo(el, { scale: 0.84 }, { scale: 1, duration: 0.5, ease: "elastic.out(1.2, 0.45)" })
}

const burstFromElement = (emoji: string, el: HTMLElement | null | undefined, intensity = 1) => {
  if (!engine || !el) return
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  pulseElement(el)
  triggerHaptic()
  engine.burst(emoji || "✨", cx, cy, intensity)
}

const handleChipClick = (item: ReactionDisplayItem, event: MouseEvent) => {
  const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  burstFromElement(item.emoji, target, 1.15)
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
      rootEl.value.querySelectorAll(".anim-slam"),
      { scale: 1.3, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.55, ease: "expo.out" }
    ).fromTo(
      rootEl.value.querySelectorAll(".anim-chip"),
      { scale: 0.6, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.45, stagger: 0.06, ease: "back.out(1.7)" },
      "-=0.25"
    )
  }

  const firstItem = topReceived.value[0]
  if (firstItem) {
    autoBurstTimer = setTimeout(() => {
      const firstBtn = receivedButtons.value[0]
      if (firstBtn) {
        burstFromElement(firstItem.emoji, firstBtn, 1.15)
      }
    }, 520)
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
    class="flex min-h-full flex-col items-center justify-between px-6 py-7 text-center"
  >
    <canvas
      ref="canvasEl"
      class="pointer-events-none fixed inset-0 z-50"
    />

    <div class="pt-1">
      <p class="text-base font-bold text-white/85">Реакции на ваши сообщения</p>
      <div class="anim-slam font-display mt-3 text-[76px] leading-none font-black tracking-tight">
        <AnimatedCounter :value="props.stats.reactions_received" />
      </div>
      <div class="font-display mt-1.5 text-2xl font-bold text-[#ffd1dc]">
        {{ reactWord }} получено
      </div>
    </div>

    <div
      v-if="topReceived.length"
      class="my-auto flex flex-col items-center gap-3 py-4"
    >
      <div class="flex flex-wrap justify-center gap-3.5">
        <button
          v-for="item in topReceived"
          :key="item.key"
          ref="receivedButtons"
          type="button"
          class="anim-chip inline-flex items-center gap-3 rounded-2xl bg-black/25 px-5 py-3 shadow-lg"
          @click.stop="(e) => handleChipClick(item, e)"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-9 h-9"
          />
          <span
            v-else
            class="text-3xl leading-none"
          >
            {{ item.emoji }}
          </span>
          <span class="font-display text-xl font-black tabular-nums">{{ item.count }}</span>
        </button>
      </div>
      <div class="text-xs text-white/70">Тапай по реакциям</div>
    </div>

    <div
      v-if="props.stats.reactions_given > 0 && topGiven.length"
      class="w-full rounded-3xl bg-black/25 p-5"
    >
      <div class="mb-3 text-sm font-semibold text-white/85">
        Вы поставили {{ props.stats.reactions_given.toLocaleString("ru-RU") }} реакций
      </div>
      <div class="flex flex-wrap justify-center gap-2.5">
        <button
          v-for="item in topGiven"
          :key="item.key"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-base"
          @click.stop="(e) => handleChipClick(item, e)"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-5 h-5"
          />
          <span v-else>{{ item.emoji }}</span>
          <span class="text-sm font-bold tabular-nums">{{ item.count }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
