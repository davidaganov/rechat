<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import UserAvatar from "@/components/ui/UserAvatar.vue"
import type { GroupRecapResponse } from "@/types"
import { formatMemberName, formatNumber } from "@/utils/recap.utils"

const props = defineProps<{
  group: GroupRecapResponse
}>()

const { t } = useI18n()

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
          heightClass: "second",
          bgClass: "bg-white/25",
          avatarClass: "w-11 h-11 ring-2 ring-white/40"
        }
      : null,
    first
      ? {
          rank: 1,
          member: first,
          heightClass: "first",
          bgClass: "bg-[#ffeb3b] text-[#091d6b]",
          avatarClass: "w-14 h-14 ring-3 ring-[#ffeb3b]"
        }
      : null,
    third
      ? {
          rank: 3,
          member: third,
          heightClass: "third",
          bgClass: "bg-white/15",
          avatarClass: "w-11 h-11 ring-2 ring-white/30"
        }
      : null
  ].filter((x): x is NonNullable<typeof x> => x !== null)
})
const rest = computed(() => allTop.value.slice(3, 6))
</script>

<template>
  <div class="leaders flex h-full flex-col justify-between">
    <div class="pt-1 text-center">
      <h2 class="anim-up font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("slides.groupLeaders.title") }}
      </h2>
      <p class="anim-up mt-1 text-sm text-white/85">{{ t("slides.groupLeaders.subtitle") }}</p>
    </div>

    <div
      v-if="podium.length"
      class="podium my-auto flex items-end justify-center gap-3"
    >
      <div
        v-for="slot in podium"
        :key="slot.member.user_id"
        :style="{ '--delay': (podium.length - slot.rank) * 105 + 110 + 'ms' }"
        class="lane flex max-w-[120px] min-w-0 flex-1 flex-col items-center"
      >
        <div class="rider flex w-full flex-col items-center">
          <UserAvatar
            :user-id="slot.member.user_id"
            :name="formatMemberName(slot.member)"
            :size-class="`${slot.avatarClass} mb-2`"
            text-class="text-xs"
          />
          <div class="identity w-full truncate text-center text-xs font-bold">
            {{ formatMemberName(slot.member) }}
          </div>
          <div class="identity mb-2 text-[11px] font-semibold text-white/80 tabular-nums">
            {{ formatNumber(slot.member.value) }}
          </div>
        </div>
        <div
          class="shaft w-full overflow-hidden"
          :class="slot.heightClass"
        >
          <div
            class="podium-bar font-display flex h-full w-full items-start justify-center rounded-t-3xl pt-4 text-3xl font-black shadow-xl"
            :class="slot.bgClass"
          >
            {{ slot.rank }}
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="rest.length"
      class="others flex w-full flex-col gap-2 rounded-3xl bg-black/25 p-4"
    >
      <div
        v-for="(member, idx) in rest"
        :key="member.user_id"
        :style="{ '--delay': 440 + idx * 65 + 'ms' }"
        class="runner flex items-center justify-between border-b border-white/10 py-1.5 text-base last:border-b-0"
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

<style scoped>
.leaders {
  container-type: size;
}
.leaders > div {
  margin-inline: 5cqw;
}
.leaders > div:first-child {
  padding-top: 3cqh;
}
.leaders h2 {
  font-size: min(7cqw, 5.2cqh);
}
.podium {
  padding-block: 2cqh;
}
.shaft.first {
  height: min(24cqh, 160px);
}
.shaft.second {
  height: min(17cqh, 112px);
}
.shaft.third {
  height: min(13cqh, 88px);
}
.podium-bar {
  padding-top: min(2.5cqh, 16px);
  font-size: min(7.6cqw, 5cqh);
}
.others {
  margin-bottom: 3cqh;
  width: 90cqw;
  padding: 1.8cqh 4cqw;
  gap: 0.8cqh;
}
.runner {
  padding-block: 0.8cqh;
  font-size: min(4cqw, 3cqh);
}
@container (max-height:530px) {
  .rider > div:first-child {
    width: 9cqh;
    height: 9cqh;
    margin-bottom: 1cqh;
  }
  .lane:nth-child(2) .rider > div:first-child {
    width: 11cqh;
    height: 11cqh;
  }
  .runner {
    padding-block: 0.4cqh;
  }
  .others {
    padding-block: 1cqh;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .anim-up,
  .runner,
  .others {
    animation: rise 430ms var(--delay, 65ms) cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  }
  p.anim-up {
    --delay: 120ms;
  }
  .others {
    --delay: 350ms;
  }
  .podium-bar {
    animation: lift 510ms var(--delay) cubic-bezier(0.19, 0.85, 0.26, 1) backwards;
  }
  .rider {
    animation: ride 510ms var(--delay) cubic-bezier(0.19, 0.85, 0.26, 1) backwards;
  }
  .rider > div:first-child {
    animation: portrait 480ms calc(var(--delay) + 75ms) cubic-bezier(0.19, 1.48, 0.36, 1) backwards;
  }
  .identity {
    animation: rise 330ms calc(var(--delay) + 155ms) ease-out backwards;
  }
  .rider :deep(img),
  .runner :deep(img) {
    animation: resolve 170ms ease-out backwards;
  }
}
@keyframes lift {
  from {
    transform: translateY(100%);
  }
}
@keyframes ride {
  from {
    opacity: 0;
    transform: translateY(7cqh);
  }
}
@keyframes portrait {
  from {
    opacity: 0;
    transform: scale(0.44) rotate(-7deg);
  }
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
@keyframes resolve {
  from {
    opacity: 0;
  }
}
</style>
