<script setup lang="ts">
import gsap from "gsap"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import StickerPlayer from "@/components/ui/StickerPlayer.vue"
import type { UserStats } from "@/types"
import { EmojiBurstEngine } from "@/utils/emojiBurst"
import type { ReactionDisplayItem } from "@/utils/recap.utils"
import { formatNumber, mapReactions } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
}>()

const { t } = useI18n()
const vibration = useVibration()
const rootEl = ref<HTMLDivElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const receivedButtons = ref<HTMLButtonElement[]>([])

let engine: EmojiBurstEngine | null = null
let autoBurstTimer: ReturnType<typeof setTimeout> | null = null

const topReceived = computed(() => mapReactions(props.stats.top_reactions_received, 5))
const topGiven = computed(() => mapReactions(props.stats.top_reactions_given, 5))
const reactWord = computed(() => t("units.reactionPlural", props.stats.reactions_received))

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
  vibration.medium()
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
    <Teleport to="body">
      <canvas
        ref="canvasEl"
        class="pointer-events-none fixed inset-0 z-50"
      />
    </Teleport>

    <div class="pt-1">
      <p class="text-base font-bold text-white/85">{{ t("slides.reactions.title") }}</p>
      <div
        class="anim-slam font-display mt-3 text-[clamp(48px,15vw,76px)] leading-none font-black tracking-tight"
      >
        <AnimatedCounter :value="props.stats.reactions_received" />
      </div>
      <div class="font-display mt-1.5 text-2xl font-bold text-[#ffd1dc]">
        {{ t("slides.reactions.receivedSuffix", { word: reactWord }) }}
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
      <div class="text-xs text-white/70">{{ t("slides.reactions.tapHint") }}</div>
    </div>

    <div
      v-if="props.stats.reactions_given > 0 && topGiven.length"
      class="w-full rounded-3xl bg-black/25 p-5"
    >
      <div class="mb-3 text-sm font-semibold text-white/85">
        {{ t("slides.reactions.givenTotal", { count: formatNumber(props.stats.reactions_given) }) }}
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
