<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { formatDuration, formatNumber } from "@/utils/recap.utils"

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

const streakWord = computed(() => t("units.dayStreakPlural", dm.value.bestStreak))
const totalNight = computed(() => dm.value.self.nightMessages + dm.value.peer.nightMessages)

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 24, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-up pt-1">
      <div class="text-sm font-bold text-white/80">{{ t("dmSlides.speed.title") }}</div>
      <div
        class="font-display mt-2 text-[clamp(42px,13vw,64px)] leading-none font-black text-[#a7f3d0]"
      >
        <AnimatedCounter :value="dm.bestStreak >= 2 ? dm.bestStreak : dm.activeDays" />
      </div>
      <div class="font-display mt-1 text-xl font-bold text-white">
        {{ dm.bestStreak >= 2 ? streakWord : t("slides.rhythm.activeDaysFallback") }}
      </div>
    </div>

    <div class="anim-up my-auto flex flex-col gap-3.5 py-4">
      <div class="rounded-3xl bg-black/25 p-5">
        <ActivityChart
          :points="props.slice.group.daily_timeline"
          bar-color-class="bg-white/35"
          peak-color-class="bg-[#a7f3d0]"
          height-class="h-40"
        />
      </div>

      <div
        v-if="dm.self.medianReplySec > 0 || dm.peer.medianReplySec > 0"
        class="grid grid-cols-2 gap-3"
      >
        <div class="rounded-2xl bg-black/25 p-4">
          <div class="truncate text-[11px] font-semibold text-white/70">
            {{ t("dmSlides.speed.replyLabel", { name: dm.self.name }) }}
          </div>
          <div class="font-display mt-1 text-xl font-black text-[#a7f3d0]">
            {{ dm.self.medianReplySec > 0 ? formatDuration(dm.self.medianReplySec) : "—" }}
          </div>
        </div>
        <div class="rounded-2xl bg-black/25 p-4">
          <div class="truncate text-[11px] font-semibold text-white/70">
            {{ t("dmSlides.speed.replyLabel", { name: dm.peer.name }) }}
          </div>
          <div class="font-display mt-1 text-xl font-black text-white">
            {{ dm.peer.medianReplySec > 0 ? formatDuration(dm.peer.medianReplySec) : "—" }}
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="totalNight > 0"
      class="anim-up flex items-center justify-between rounded-2xl bg-black/25 px-5 py-3.5 text-sm"
    >
      <span class="font-semibold text-white/85">{{ t("dmSlides.speed.nightLabel") }}</span>
      <span class="font-display font-black text-[#ffeb3b]">{{ formatNumber(totalNight) }}</span>
    </div>
    <div
      v-else
      class="h-1"
    />
  </div>
</template>
