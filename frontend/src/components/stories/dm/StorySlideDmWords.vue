<script setup lang="ts">
import gsap from "gsap"
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue"
import type { ChatRecapSnapshot, PeriodDataSlice, TelegramUserInfo } from "@/types"
import { resolveDmViewData } from "@/utils/dmPair.utils"
import { formatNumber, getCleanTopWords } from "@/utils/recap.utils"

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

const cleanWords = computed(() => getCleanTopWords(props.slice.group.top_words, 5))
const topWord = computed(() => cleanWords.value[0] ?? null)
const cloudWords = computed(() => cleanWords.value.slice(1, 5))
const timesWord = computed(() => t("units.timePlural", topWord.value?.[1] ?? 0))
const topEmojis = computed(() => Object.entries(props.slice.group.top_emojis || {}).slice(0, 5))

onMounted(() => {
  if (!rootEl.value) return
  gsap.fromTo(
    rootEl.value.querySelectorAll(".anim-up"),
    { y: 20, opacity: 0 },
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
      <h2 class="font-display text-3xl font-black tracking-tight text-[#ffeb3b]">
        {{ t("dmSlides.words.title") }}
      </h2>
      <p class="mt-1 text-base text-white/85">{{ t("dmSlides.words.subtitle") }}</p>
    </div>

    <div class="my-auto flex flex-col gap-5 py-4">
      <div
        v-if="topWord"
        class="anim-up text-center"
      >
        <div
          class="font-display inline-block -rotate-2 text-[clamp(34px,11vw,58px)] leading-none font-black tracking-tight break-words text-[#ffeb3b]"
          style="text-shadow: 0 6px 0 #431407"
        >
          {{ topWord[0] }}
        </div>
        <div class="font-display mt-3 text-base font-bold text-white/90">
          <AnimatedCounter :value="topWord[1]" />
          <span class="ml-1 text-sm font-semibold text-white/80">{{ timesWord }}</span>
        </div>

        <div
          v-if="cloudWords.length"
          class="mt-4 flex flex-wrap justify-center gap-2"
        >
          <span
            v-for="([w, cnt], idx) in cloudWords"
            :key="w"
            class="inline-flex items-baseline gap-1.5 rounded-2xl px-3.5 py-1.5 text-sm font-bold shadow"
            :class="idx === 0 ? 'bg-white text-[#431407]' : 'bg-black/25 text-white'"
          >
            <span class="font-display">{{ w }}</span>
            <span class="text-xs opacity-70">{{ formatNumber(cnt) }}</span>
          </span>
        </div>
      </div>

      <div
        v-if="dm.self.signatureWords.length || dm.peer.signatureWords.length"
        class="anim-up grid grid-cols-2 gap-3"
      >
        <div
          v-if="dm.self.signatureWords.length"
          class="rounded-2xl bg-black/25 p-3.5"
        >
          <div class="mb-2 truncate text-[11px] font-bold text-[#ffeb3b]">
            {{ dm.self.name }}
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <div
              v-for="item in dm.self.signatureWords"
              :key="item.word"
              class="flex justify-between gap-2"
            >
              <span class="truncate font-semibold">{{ item.word }}</span>
              <span class="font-bold tabular-nums opacity-70">×{{ formatNumber(item.count) }}</span>
            </div>
          </div>
        </div>
        <div
          v-if="dm.peer.signatureWords.length"
          class="rounded-2xl bg-black/25 p-3.5"
        >
          <div class="mb-2 truncate text-[11px] font-bold text-white">
            {{ dm.peer.name }}
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <div
              v-for="item in dm.peer.signatureWords"
              :key="item.word"
              class="flex justify-between gap-2"
            >
              <span class="truncate font-semibold">{{ item.word }}</span>
              <span class="font-bold tabular-nums opacity-70">×{{ formatNumber(item.count) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="topEmojis.length"
      class="anim-up rounded-3xl bg-black/25 px-5 py-4"
    >
      <div class="mb-2.5 text-xs font-semibold text-white/75">
        {{ t("slides.words.frequentEmojis") }}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div
          v-for="[emoji, count] in topEmojis"
          :key="emoji"
          class="flex items-center gap-1"
        >
          <span class="text-xl leading-none">{{ emoji }}</span>
          <span class="text-xs font-bold text-white/90 tabular-nums">
            {{ formatNumber(count) }}
          </span>
        </div>
      </div>
    </div>
    <div
      v-else
      class="h-1"
    />
  </div>
</template>
