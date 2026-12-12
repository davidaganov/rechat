<script setup lang="ts">
import gsap from "gsap"
import { toPng } from "html-to-image"
import { computed, onMounted, ref } from "vue"
import RechatLogo from "@/components/ui/RechatLogo.vue"
import type { TelegramUserInfo, UserStats } from "@/types"
import { formatNumber, formatRussianDate, getCleanTopWords } from "@/utils/recap.utils"

const props = defineProps<{
  stats: UserStats
  tgUser: TelegramUserInfo
  periodLabel: string
}>()

const posterRef = ref<HTMLDivElement | null>(null)
const isExporting = ref(false)
const shareHint = ref("")

const displayName = computed(() => {
  if (props.tgUser.username) return `@${props.tgUser.username}`
  if (props.tgUser.first_name) return props.tgUser.first_name
  return props.stats.first_name || "Участник"
})

const yearShort = computed(() => props.periodLabel.replace(" год", ""))
const topWords = computed(() => getCleanTopWords(props.stats.top_words, 3).map(([w]) => w))

const handleShare = async () => {
  if (!posterRef.value || isExporting.value) return
  isExporting.value = true
  shareHint.value = ""

  try {
    const dataUrl = await toPng(posterRef.value, { pixelRatio: 2, cacheBust: true })
    const res = await fetch(dataUrl)
    const blob = await res.blob()
    const file = new File([blob], "rechat-recap.png", { type: "image/png" })

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "ReChat Итоги" })
    } else {
      const link = document.createElement("a")
      link.download = "rechat-recap.png"
      link.href = dataUrl
      link.click()
      shareHint.value = "Картинка сохранена"
    }
  } catch {
    shareHint.value = "Не удалось сохранить картинку"
  } finally {
    isExporting.value = false
  }
}

onMounted(() => {
  if (!posterRef.value) return
  gsap.fromTo(
    posterRef.value,
    { scale: 0.9, rotate: -2, opacity: 0, y: 28 },
    { scale: 1, rotate: 0, opacity: 1, y: 0, duration: 0.65, ease: "power3.out" }
  )
})
</script>

<template>
  <div class="flex min-h-full flex-col items-center justify-center gap-4 px-5 py-4">
    <div
      ref="posterRef"
      class="relative w-full max-w-sm overflow-hidden rounded-[24px] bg-[#f5f3ee] text-[#0b1220] shadow-2xl"
    >
      <div class="flex items-center justify-between bg-[#1772e8] px-5 py-3.5 text-white">
        <div class="flex items-center gap-2">
          <RechatLogo size-class="w-5 h-5" />
          <span class="font-display text-sm font-black tracking-tight">RECHAT</span>
        </div>
        <div class="font-display text-xs font-bold tracking-widest opacity-90">
          {{ yearShort }}
        </div>
      </div>

      <div class="px-5 pt-5 pb-4">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-xs font-semibold text-[#0b1220]/55">Участник</span>
          <span class="font-display max-w-[190px] truncate text-sm font-bold">
            {{ displayName }}
          </span>
        </div>

        <div class="mt-4">
          <div
            class="font-display text-[52px] leading-none font-black tracking-tight text-[#0b1220]"
          >
            {{ formatNumber(props.stats.total_messages) }}
          </div>
          <div class="mt-1.5 flex items-center justify-between">
            <span class="text-xs font-semibold text-[#0b1220]/60">сообщений за период</span>
            <span
              class="font-display rounded-md bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-bold text-[#ffeb3b]"
            >
              #{{ props.stats.message_rank || "—" }} место
            </span>
          </div>
        </div>
      </div>

      <div class="relative my-1 flex items-center">
        <div class="-ml-1 h-7 w-4 shrink-0 rounded-r-full bg-[#0d1829]" />
        <div class="mx-2 flex-1 border-t-2 border-dashed border-[#0b1220]/20" />
        <div class="-mr-1 h-7 w-4 shrink-0 rounded-l-full bg-[#0d1829]" />
      </div>

      <div class="grid grid-cols-3 gap-2 px-5 pt-3 pb-4">
        <div>
          <div class="font-display text-lg font-extrabold text-[#1772e8]">
            {{ props.stats.longest_streak }}д
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Стрик</div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ formatNumber(props.stats.reactions_received) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Реакций</div>
        </div>
        <div>
          <div class="font-display text-lg font-extrabold text-[#0b1220]">
            {{ formatNumber(props.stats.unique_word_count) }}
          </div>
          <div class="text-[11px] font-medium text-[#0b1220]/55">Слов</div>
        </div>
      </div>

      <div class="flex flex-col gap-1.5 bg-[#ebe7df] px-5 py-3.5 text-xs">
        <div
          v-if="topWords.length"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="shrink-0 text-[#0b1220]/55">Топ слов</span>
          <span class="font-display truncate font-bold text-[#0b1220]">
            {{ topWords.join(" · ") }}
          </span>
        </div>
        <div
          v-if="props.stats.most_active_date"
          class="flex items-baseline justify-between gap-2"
        >
          <span class="shrink-0 text-[#0b1220]/55">Пик активности</span>
          <span class="truncate font-semibold text-[#1772e8]">
            {{ formatRussianDate(props.stats.most_active_date) }} ({{
              formatNumber(props.stats.max_messages_single_day)
            }})
          </span>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="font-display w-full max-w-sm rounded-full bg-white py-3.5 text-sm font-bold text-[#0b1220] shadow-xl transition-transform active:scale-[0.98] disabled:opacity-60"
      :disabled="isExporting"
      @click.stop="handleShare"
    >
      {{ isExporting ? "Готовим картинку..." : "Поделиться" }}
    </button>

    <div
      v-if="shareHint"
      class="text-xs text-white/80"
    >
      {{ shareHint }}
    </div>
  </div>
</template>
