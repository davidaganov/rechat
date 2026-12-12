<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import {
  formatLocalizedDate,
  formatNumber,
  formatYearBadge,
  getChatAgeDays
} from "@/utils/recap.utils"

const props = defineProps<{
  snapshot: ChatRecapSnapshot
  slice: PeriodDataSlice
  tgUser: TelegramUserInfo
  periodLabel: string
}>()

const emit = defineEmits<{
  next: []
}>()

const { t } = useI18n()
const vibration = useVibration()
const rootEl = ref<HTMLDivElement | null>(null)

const dm = computed(() =>
  resolveDmViewData(props.snapshot, props.slice, props.tgUser, {
    selfName: t("common.you"),
    peerName: t("common.member")
  })
)

const yearBadge = computed(() => formatYearBadge(props.periodLabel))
const chatAgeDays = computed(() =>
  getChatAgeDays(
    props.slice.group.summary.first_message_date,
    props.slice.group.summary.last_message_date
  )
)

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
      { y: 38, opacity: 0 },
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
        class="anim-badge font-display inline-flex items-center gap-2 rounded-full bg-[#ffeb3b] px-4 py-1.5 text-xs font-black tracking-tight text-[#4c0519] shadow-lg"
      >
        <span>RECHAT</span>
        <span>·</span>
        <span>DM</span>
        <span>·</span>
        <span>{{ yearBadge }}</span>
      </div>
    </div>

    <div class="my-auto py-4">
      <div
        class="anim-title font-display text-[clamp(30px,9vw,48px)] leading-[1.04] font-black tracking-tight text-white"
      >
        {{ t("dmSlides.intro.topLine") }}
      </div>
      <div
        class="anim-title font-display mt-1 text-[clamp(30px,9vw,48px)] leading-[1.04] font-black tracking-tight text-[#ffeb3b]"
      >
        {{ t("dmSlides.intro.bottomLine") }}
      </div>

      <div class="anim-title mt-8 flex items-center gap-4 rounded-3xl bg-black/25 p-5">
        <div class="flex shrink-0 items-center -space-x-3">
          <UserAvatar
            :user-id="dm.self.userId"
            :name="dm.self.name"
            :photo-url="dm.self.photoUrl"
            size-class="w-13 h-13 ring-2 ring-white/40"
            text-class="text-sm"
          />
          <UserAvatar
            :user-id="dm.peer.userId"
            :name="dm.peer.name"
            size-class="w-13 h-13 ring-2 ring-[#ffeb3b]/60"
            text-class="text-sm"
          />
        </div>
        <div class="min-w-0">
          <div class="font-display truncate text-lg font-bold">
            {{ dm.self.name }} × {{ dm.peer.name }}
          </div>
          <div class="mt-0.5 text-xs text-white/80">
            {{ formatLocalizedDate(props.slice.group.summary.first_message_date) }} —
            {{ formatLocalizedDate(props.slice.group.summary.last_message_date) }}
          </div>
          <div
            v-if="chatAgeDays >= 2"
            class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#ffeb3b]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#ffeb3b]"
          >
            {{
              t("dmSlides.intro.togetherDays", {
                count: formatNumber(chatAgeDays),
                dayWord: t("units.dayWordPlural", chatAgeDays)
              })
            }}
          </div>
        </div>
      </div>
    </div>

    <div class="anim-cta pb-1">
      <button
        type="button"
        class="font-display w-full rounded-full bg-white py-4 text-base font-black tracking-tight text-[#4c0519] shadow-xl transition-transform active:scale-[0.98]"
        @click.stop="handleStart"
      >
        {{ t("slides.intro.cta") }}
      </button>
    </div>
  </div>
</template>
