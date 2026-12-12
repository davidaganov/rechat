<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import ActivityChart from "@/components/ui/ActivityChart.vue"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { GroupRecapResponse } from "@/types"
import { formatNumber, formatRussianDate, pluralize } from "@/utils/recap.utils"

const props = withDefaults(
  defineProps<{
    group: GroupRecapResponse
    periodLabel: string
    chatTitle?: string
    chatId?: string
  }>(),
  {
    chatTitle: "",
    chatId: ""
  }
)

const rootEl = ref<HTMLDivElement | null>(null)

const msgWord = computed(() =>
  pluralize(props.group.summary.total_messages, "сообщение", "сообщения", "сообщений")
)

const usersWord = computed(() =>
  pluralize(props.group.summary.active_users, "участника", "участников", "участников")
)

const showYearly = computed(() => (props.group.yearly_breakdown || []).length >= 2)

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 22, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.09, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col items-center justify-between px-6 py-7 text-center"
  >
    <div class="flex flex-col items-center pt-1">
      <div
        v-if="props.chatTitle"
        class="anim-up mb-2 inline-flex max-w-xs items-center gap-2 rounded-full bg-black/25 px-3 py-1"
      >
        <UserAvatar
          kind="chat"
          :chat-id="props.chatId"
          :name="props.chatTitle"
          size-class="w-5 h-5"
          text-class="text-[9px]"
        />
        <span class="truncate text-xs font-bold text-white">{{ props.chatTitle }}</span>
      </div>
      <p class="anim-up text-sm font-bold text-white/80">История чата · {{ props.periodLabel }}</p>

      <div
        class="anim-up font-display mt-2 text-[clamp(44px,13.5vw,64px)] leading-none font-black tracking-tight"
      >
        <AnimatedCounter :value="props.group.summary.total_messages" />
      </div>
      <div class="anim-up font-display mt-1.5 text-xl font-bold text-white/95">
        {{ msgWord }} от {{ props.group.summary.active_users }} {{ usersWord }}
      </div>
    </div>

    <div class="anim-up my-auto w-full py-4">
      <div class="rounded-3xl bg-black/25 p-5">
        <ActivityChart
          :points="props.group.daily_timeline"
          bar-color-class="bg-white/35"
          peak-color-class="bg-[#ffeb3b]"
          height-class="h-44"
        />
      </div>
    </div>

    <div class="flex w-full flex-col items-center gap-3 pb-1">
      <div
        v-if="props.group.peak_day"
        class="anim-up flex w-full items-center justify-between rounded-2xl bg-black/25 px-4 py-3 text-sm font-bold"
      >
        <span class="text-white/75">Пиковый день</span>
        <span class="text-[#ffeb3b]">
          {{ formatRussianDate(props.group.peak_day.date) }} ·
          {{ formatNumber(props.group.peak_day.count) }}
        </span>
      </div>

      <div
        v-if="showYearly"
        class="anim-up flex flex-wrap justify-center gap-4 text-xs"
      >
        <div
          v-for="yr in props.group.yearly_breakdown"
          :key="yr.year"
        >
          <span class="text-white/75">{{ yr.year }}:</span>
          <span class="ml-1 font-bold tabular-nums">{{ formatNumber(yr.total_messages) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
