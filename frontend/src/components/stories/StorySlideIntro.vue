<script setup lang="ts">
import { ArrowRight } from "@lucide/vue"

import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { TelegramUserInfo, UserStats } from "@/types"
import { formatLocalizedDate, formatYearBadge } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
  tgUser: TelegramUserInfo
  periodLabel: string
}>()

const emit = defineEmits<{
  next: []
}>()

const { t } = useI18n()
const vibration = useVibration()
const rootEl = ref<HTMLDivElement | null>(null)

const displayName = computed(() => {
  if (props.tgUser.first_name) return props.tgUser.first_name
  if (props.tgUser.username) return `@${props.tgUser.username}`
  return props.stats.first_name || t("common.member")
})

const yearBadge = computed(() => formatYearBadge(props.periodLabel))

const handleStart = () => {
  vibration.light()
  emit("next")
}

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-badge"),
    { scale: 0.7, opacity: 0, rotate: -6 },
    { scale: 1, opacity: 1, rotate: -2, duration: 0.55, ease: "back.out(1.8)" }
  )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-title"),
      { y: 40, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.65, stagger: 0.08, ease: "power4.out" },
      "-=0.25"
    )
    .fromTo(
      rootEl.value.querySelectorAll(".anim-cta"),
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, ease: "power3.out" },
      "-=0.25"
    )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="flex items-center justify-between pt-2">
      <div
        class="anim-badge font-display inline-flex items-center gap-2 rounded-full bg-[#ffeb3b] px-4 py-1.5 text-xs font-black tracking-tight text-[#0b2b5e] shadow-lg"
      >
        <span>RECHAT</span>
        <span>·</span>
        <span>{{ yearBadge }}</span>
      </div>
    </div>

    <div class="my-auto py-4">
      <div
        class="anim-title font-display text-[clamp(32px,9.8vw,52px)] leading-[1.02] font-black tracking-tight text-white"
      >
        {{ t("slides.intro.topLine") }}
      </div>
      <div
        class="anim-title font-display mt-1 text-[clamp(32px,9.8vw,52px)] leading-[1.02] font-black tracking-tight text-[#ffeb3b]"
      >
        {{ t("slides.intro.bottomLine") }}
      </div>

      <div class="anim-title mt-8 flex items-center gap-4 rounded-3xl bg-black/25 p-5">
        <UserAvatar
          :user-id="props.tgUser.id"
          :name="displayName"
          :photo-url="props.tgUser.photo_url"
          size-class="w-14 h-14 ring-2 ring-white/30"
          text-class="text-lg"
        />
        <div class="min-w-0">
          <div class="font-display truncate text-xl font-bold">{{ displayName }}</div>
          <div class="mt-0.5 text-xs text-white/80">
            {{ formatLocalizedDate(props.stats.first_message_date) }} —
            {{ formatLocalizedDate(props.stats.last_message_date) }}
          </div>
        </div>
      </div>
    </div>

    <div class="anim-cta pb-1">
      <button
        type="button"
        class="font-display w-full rounded-full bg-white py-4 text-base font-black tracking-tight text-[#0b3b75] shadow-xl transition-transform active:scale-[0.98]"
        @click.stop="handleStart"
      >
        {{ t("slides.intro.cta") }}
        <ArrowRight class="inline size-4" />
      </button>
    </div>
  </div>
</template>
