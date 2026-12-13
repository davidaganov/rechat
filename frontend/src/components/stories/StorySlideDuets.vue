<script setup lang="ts">
import { ArrowRight, ArrowLeft } from "@lucide/vue"

import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { TelegramUserInfo, UserStats } from "@/types"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
  tgUser: TelegramUserInfo
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const selfName = computed(
  () =>
    props.tgUser.first_name || props.tgUser.username || props.stats.first_name || t("common.you")
)

const topDuet = computed(() => props.stats.top_duets?.[0] ?? null)
const otherDuets = computed(() => (props.stats.top_duets || []).slice(1, 4))

const replyWord = computed(() => t("units.replyPlural", topDuet.value?.total ?? 0))

const toPct = computed(() => {
  if (!topDuet.value || !topDuet.value.total) return 50
  return Math.round((topDuet.value.replies_to / topDuet.value.total) * 100)
})

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-hero"),
    { scale: 0.85, y: 26, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.65, ease: "back.out(1.5)" }
  ).fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 20, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
    "-=0.3"
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="anim-up pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.duets.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("slides.duets.subtitle") }}</p>
    </div>

    <div
      v-if="topDuet"
      class="my-auto flex flex-col gap-5 py-4"
    >
      <div class="anim-hero rounded-3xl bg-[#ffeb3b] p-6 text-[#3b0764] shadow-2xl">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-xs font-bold tracking-wider uppercase opacity-70">
              {{ t("slides.duets.topCompanion") }}
            </div>
            <div class="font-display mt-1 truncate text-2xl font-black">
              {{ topDuet.name }}
            </div>
          </div>

          <div class="flex shrink-0 items-center -space-x-3">
            <UserAvatar
              :user-id="props.tgUser.id"
              :name="selfName"
              :photo-url="props.tgUser.photo_url"
              size-class="w-12 h-12 ring-2 ring-[#ffeb3b]"
              text-class="text-xs"
            />
            <UserAvatar
              :user-id="topDuet.user_id"
              :name="topDuet.name"
              size-class="w-12 h-12 ring-2 ring-[#ffeb3b]"
              text-class="text-xs"
            />
          </div>
        </div>

        <div class="mt-4 flex items-baseline gap-2.5">
          <span class="font-display text-5xl leading-none font-black">
            <AnimatedCounter :value="topDuet.total" />
          </span>
          <span class="text-sm font-bold opacity-80">
            {{ t("slides.duets.mutualSuffix", { word: replyWord }) }}
          </span>
        </div>

        <div class="mt-5">
          <div class="mb-1.5 flex justify-between text-xs font-bold">
            <span>
              <i18n-t
                keypath="slides.duets.youArrow"
                scope="global"
              >
                <template #arrow><ArrowRight class="inline size-4" /></template>
                <template #count>{{ formatNumber(topDuet.replies_to) }}</template>
              </i18n-t>
            </span>
            <span>
              <i18n-t
                keypath="slides.duets.arrowYou"
                scope="global"
              >
                <template #arrow><ArrowLeft class="inline size-4" /></template>
                <template #count>{{ formatNumber(topDuet.replies_from) }}</template>
              </i18n-t>
            </span>
          </div>
          <div class="flex h-3.5 w-full overflow-hidden rounded-full bg-[#3b0764]/20">
            <div
              class="h-full bg-[#3b0764]"
              :style="{ width: `${toPct}%` }"
            />
          </div>
        </div>
      </div>

      <div
        v-if="otherDuets.length"
        class="anim-up flex flex-col gap-2.5 rounded-3xl bg-black/25 p-4"
      >
        <div
          v-for="(partner, idx) in otherDuets"
          :key="partner.user_id"
          class="flex items-center justify-between border-b border-white/10 py-1.5 text-base last:border-b-0"
        >
          <div class="flex min-w-0 items-center gap-2.5 pr-3">
            <span class="font-display w-5 shrink-0 font-extrabold text-[#ffeb3b]">
              {{ idx + 2 }}.
            </span>
            <UserAvatar
              :user-id="partner.user_id"
              :name="partner.name"
              size-class="w-8 h-8"
              text-class="text-[11px]"
            />
            <span class="truncate font-semibold">{{ partner.name }}</span>
          </div>
          <span class="font-display shrink-0 font-bold tabular-nums">
            {{ formatNumber(partner.total) }}
          </span>
        </div>
      </div>
    </div>

    <div class="h-1" />
  </div>
</template>
