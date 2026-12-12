<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { GroupRecapResponse } from "@/types"
import { formatMemberName, formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()
const rootEl = ref<HTMLDivElement | null>(null)

const allTop = computed(() => (props.group.leaderboards?.messages || []).slice(0, 6))
const podium = computed(() => {
  const first = allTop.value[0]
  const second = allTop.value[1]
  const third = allTop.value[2]
  return [
    second
      ? {
          rank: 2,
          member: second,
          heightClass: "h-28",
          bgClass: "bg-white/25",
          avatarClass: "w-11 h-11 ring-2 ring-white/40"
        }
      : null,
    first
      ? {
          rank: 1,
          member: first,
          heightClass: "h-40",
          bgClass: "bg-[#ffeb3b] text-[#091d6b]",
          avatarClass: "w-14 h-14 ring-3 ring-[#ffeb3b]"
        }
      : null,
    third
      ? {
          rank: 3,
          member: third,
          heightClass: "h-22",
          bgClass: "bg-white/15",
          avatarClass: "w-11 h-11 ring-2 ring-white/30"
        }
      : null
  ].filter((x): x is NonNullable<typeof x> => x !== null)
})
const rest = computed(() => allTop.value.slice(3, 6))

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 22, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.08, ease: "power3.out" }
  )
  gsap.fromTo(
    rootEl.value.querySelectorAll(".podium-bar"),
    { scaleY: 0, transformOrigin: "bottom center" },
    { scaleY: 1, duration: 0.65, stagger: 0.1, delay: 0.15, ease: "power3.out" }
  )
})
</script>

<template>
  <div
    ref="rootEl"
    class="flex min-h-full flex-col justify-between px-6 py-7"
  >
    <div class="pt-1 text-center">
      <h2 class="anim-up font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.groupLeaders.title") }}
      </h2>
      <p class="anim-up mt-1 text-sm text-white/85">{{ t("slides.groupLeaders.subtitle") }}</p>
    </div>

    <div
      v-if="podium.length"
      class="my-auto flex items-end justify-center gap-3 py-4"
    >
      <div
        v-for="slot in podium"
        :key="slot.member.user_id"
        class="flex max-w-[120px] min-w-0 flex-1 flex-col items-center"
      >
        <UserAvatar
          :user-id="slot.member.user_id"
          :name="formatMemberName(slot.member)"
          :size-class="`${slot.avatarClass} mb-2`"
          text-class="text-xs"
        />
        <div class="w-full truncate text-center text-xs font-bold">
          {{ formatMemberName(slot.member) }}
        </div>
        <div class="mb-2 text-[11px] font-semibold text-white/80 tabular-nums">
          {{ formatNumber(slot.member.value) }}
        </div>
        <div
          class="podium-bar font-display flex w-full items-start justify-center rounded-t-3xl pt-4 text-3xl font-black shadow-xl"
          :class="[slot.heightClass, slot.bgClass]"
        >
          {{ slot.rank }}
        </div>
      </div>
    </div>

    <div
      v-if="rest.length"
      class="anim-up flex w-full flex-col gap-2 rounded-3xl bg-black/25 p-4"
    >
      <div
        v-for="(member, idx) in rest"
        :key="member.user_id"
        class="flex items-center justify-between border-b border-white/10 py-1.5 text-base last:border-b-0"
      >
        <div class="flex min-w-0 items-center gap-2.5 pr-3">
          <span class="font-display w-5 shrink-0 font-extrabold text-[#ffeb3b]">
            {{ idx + 4 }}.
          </span>
          <UserAvatar
            :user-id="member.user_id"
            :name="formatMemberName(member)"
            size-class="w-7 h-7"
            text-class="text-[10px]"
          />
          <span class="truncate font-semibold">{{ formatMemberName(member) }}</span>
        </div>
        <span class="font-display shrink-0 font-bold tabular-nums">
          {{ formatNumber(member.value) }}
        </span>
      </div>
    </div>
  </div>
</template>
