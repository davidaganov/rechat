<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { GroupRecapResponse } from "@/types"
import { formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const allDuets = computed(() => {
  const list = (props.group.top_duets || []).slice(0, 4)
  const max = Math.max(1, ...list.map((d) => d.interactions))
  return list.map((d) => ({
    ...d,
    widthPct: Math.max(20, Math.round((d.interactions / max) * 100))
  }))
})

const heroDuet = computed(() => allDuets.value[0] ?? null)
const otherDuets = computed(() => allDuets.value.slice(1, 4))
const replyWord = computed(() => t("units.replyPlural", heroDuet.value?.interactions ?? 0))

onMounted(() => {
  if (!rootEl.value) return
  const tl = gsap.timeline()
  tl.fromTo(
    rootEl.value.querySelectorAll(".anim-hero"),
    { scale: 0.85, y: 24, opacity: 0 },
    { scale: 1, y: 0, opacity: 1, duration: 0.65, ease: "back.out(1.5)" }
  ).fromTo(
    rootEl.value.querySelectorAll(".duet-bar"),
    { scaleX: 0, transformOrigin: "left center" },
    { scaleX: 1, duration: 0.7, stagger: 0.09, ease: "power3.out" },
    "-=0.3"
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="pt-1">
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.groupDuets.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("slides.groupDuets.subtitle") }}</p>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div
        v-if="heroDuet"
        class="anim-hero rounded-3xl bg-[#ffeb3b] p-6 text-[#3b0764] shadow-2xl"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="text-xs font-bold tracking-wider uppercase opacity-70">
            {{ t("slides.groupDuets.topBadge") }}
          </div>
          <div class="flex shrink-0 items-center -space-x-3">
            <UserAvatar
              :user-id="heroDuet.user_a"
              :name="heroDuet.name_a"
              size-class="w-12 h-12 ring-2 ring-[#ffeb3b]"
              text-class="text-xs"
            />
            <UserAvatar
              :user-id="heroDuet.user_b"
              :name="heroDuet.name_b"
              size-class="w-12 h-12 ring-2 ring-[#ffeb3b]"
              text-class="text-xs"
            />
          </div>
        </div>

        <div class="font-display mt-2 text-xl leading-snug font-black break-words">
          {{ heroDuet.name_a }}
          <span class="mx-1 opacity-60">×</span>
          {{ heroDuet.name_b }}
        </div>
        <div class="mt-4 flex items-baseline gap-2.5">
          <span class="font-display text-5xl leading-none font-black">
            <AnimatedCounter :value="heroDuet.interactions" />
          </span>
          <span class="text-sm font-bold opacity-80">{{ replyWord }}</span>
        </div>
      </div>

      <div
        v-if="otherDuets.length"
        class="flex flex-col gap-4"
      >
        <div
          v-for="(duet, idx) in otherDuets"
          :key="`${duet.user_a}-${duet.user_b}`"
          class="flex flex-col gap-1.5"
        >
          <div class="flex items-center justify-between gap-2 text-sm font-bold">
            <div class="flex min-w-0 items-center gap-2">
              <div class="flex shrink-0 items-center -space-x-2">
                <UserAvatar
                  :user-id="duet.user_a"
                  :name="duet.name_a"
                  size-class="w-6 h-6 ring-1 ring-black/30"
                  text-class="text-[9px]"
                />
                <UserAvatar
                  :user-id="duet.user_b"
                  :name="duet.name_b"
                  size-class="w-6 h-6 ring-1 ring-black/30"
                  text-class="text-[9px]"
                />
              </div>
              <span class="truncate">
                <span class="mr-1 text-[#ffeb3b]">{{ idx + 2 }}.</span>
                {{ duet.name_a }} × {{ duet.name_b }}
              </span>
            </div>
            <span
              class="font-display shrink-0 text-base font-extrabold text-[#ffeb3b] tabular-nums"
            >
              {{ formatNumber(duet.interactions) }}
            </span>
          </div>
          <div class="h-4 w-full overflow-hidden rounded-full bg-black/30">
            <div
              class="duet-bar h-full rounded-full bg-white/85"
              :style="{ width: `${duet.widthPct}%` }"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="h-1" />
  </div>
</template>
