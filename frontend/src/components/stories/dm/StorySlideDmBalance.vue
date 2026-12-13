<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const msgWord = computed(() => t("units.messagePlural", dm.value.totalMessages))
const totalInit = computed(() => dm.value.self.initiations + dm.value.peer.initiations)
const selfInitPct = computed(() =>
  totalInit.value > 0 ? Math.round((dm.value.self.initiations / totalInit.value) * 100) : 50
)

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-slam"),
    { scale: 1.09, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.6, ease: "expo.out" }
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 22, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.25"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-bar"),
      { scaleX: 0, transformOrigin: "left center" },
      { scaleX: 1, duration: 0.75, ease: "power3.out" },
      "-=0.25"
    )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="pt-1">
      <div
        class="anim-slam font-display text-[clamp(42px,13vw,68px)] leading-none font-black tracking-tight text-[#ffeb3b]"
      >
        <AnimatedCounter :value="dm.totalMessages" />
      </div>
      <div class="anim-up font-display mt-1.5 text-2xl font-bold text-white">
        {{ msgWord }}
      </div>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div class="anim-up rounded-3xl bg-black/25 p-5">
        <div class="mb-2 flex items-baseline justify-between text-xs font-bold">
          <span class="truncate pr-2 text-[#ffeb3b]">{{ dm.self.name }} · {{ dm.selfPct }}%</span>
          <span class="truncate pl-2 text-white/90">{{ dm.peerPct }}% · {{ dm.peer.name }}</span>
        </div>

        <div class="flex h-5 w-full overflow-hidden rounded-full bg-white/20">
          <div
            class="anim-bar h-full bg-[#ffeb3b]"
            :style="{ width: `${dm.selfPct}%` }"
          />
        </div>

        <div class="mt-3 grid grid-cols-2 gap-3 text-xs text-white/80">
          <div>
            <div class="font-display text-lg font-extrabold text-white">
              {{ formatNumber(dm.self.stats?.total_messages) }}
            </div>
            <div>
              ~{{ Math.round(dm.self.stats?.avg_message_length || 0) }}
              {{ t("dmSlides.balance.charsUnit") }}
            </div>
          </div>
          <div class="text-right">
            <div class="font-display text-lg font-extrabold text-white">
              {{ formatNumber(dm.peer.stats?.total_messages) }}
            </div>
            <div>
              ~{{ Math.round(dm.peer.stats?.avg_message_length || 0) }}
              {{ t("dmSlides.balance.charsUnit") }}
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="totalInit > 0"
        class="anim-up rounded-3xl bg-[#ffeb3b] p-5 text-[#0b2b5e] shadow-xl"
      >
        <div class="text-xs font-bold tracking-wider uppercase opacity-70">
          {{ t("dmSlides.balance.starterTitle") }}
        </div>
        <div class="font-display mt-1 text-xl font-black">
          {{
            dm.self.initiations >= dm.peer.initiations
              ? t("dmSlides.balance.startedPct", { name: dm.self.name, pct: selfInitPct })
              : t("dmSlides.balance.startedPct", { name: dm.peer.name, pct: 100 - selfInitPct })
          }}
        </div>
        <div class="mt-2 flex justify-between text-xs font-bold opacity-80">
          <span>{{ dm.self.name }}: {{ formatNumber(dm.self.initiations) }}</span>
          <span>{{ dm.peer.name }}: {{ formatNumber(dm.peer.initiations) }}</span>
        </div>
      </div>
    </div>

    <div class="h-1" />
  </div>
</template>
