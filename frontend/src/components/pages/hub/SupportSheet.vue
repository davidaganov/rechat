<script setup lang="ts">
import WebApp from "@twa-dev/sdk"
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import { recapService } from "@/services/recap.service"

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const STAR_PRESETS = [25, 100, 250, 500] as const
const MIN_STARS = 15
const MAX_STARS = 10000

const SPARKLES = [
  { x: -64, y: -48, dx: -18, dy: -16, size: 11, delay: "0s", dur: "2.8s", color: "#ffeb3b" },
  { x: 66, y: -42, dx: 20, dy: -14, size: 12, delay: "0.4s", dur: "3.1s", color: "#a78bfa" },
  { x: -78, y: 6, dx: -22, dy: 2, size: 9, delay: "0.9s", dur: "2.6s", color: "#5cc8ff" },
  { x: 78, y: 12, dx: 22, dy: 4, size: 10, delay: "1.2s", dur: "2.9s", color: "#ffeb3b" },
  { x: -58, y: 54, dx: -16, dy: 16, size: 12, delay: "1.6s", dur: "3.2s", color: "#a78bfa" },
  { x: 60, y: 52, dx: 16, dy: 18, size: 9, delay: "0.2s", dur: "2.7s", color: "#5cc8ff" },
  { x: -24, y: -68, dx: -8, dy: -20, size: 10, delay: "1.1s", dur: "3.0s", color: "#5cc8ff" },
  { x: 28, y: -66, dx: 10, dy: -18, size: 9, delay: "1.9s", dur: "2.5s", color: "#ffeb3b" },
  { x: -94, y: -20, dx: -18, dy: -6, size: 8, delay: "0.6s", dur: "3.3s", color: "#a78bfa" },
  { x: 94, y: -16, dx: 18, dy: -8, size: 8, delay: "1.5s", dur: "2.8s", color: "#5cc8ff" },
  { x: -26, y: 70, dx: -8, dy: 18, size: 8, delay: "2.1s", dur: "3.0s", color: "#ffeb3b" },
  { x: 28, y: 68, dx: 10, dy: 18, size: 10, delay: "0.7s", dur: "2.9s", color: "#a78bfa" }
] as const

const { t } = useI18n()
const vibration = useVibration()

const customAmountInput = ref("100")
const isSubmitting = ref(false)
const paidSuccess = ref(false)
const errorText = ref("")
const stickerBounce = ref(false)
const backdropPointerDown = ref(false)

const parsedAmount = computed(() => {
  const digits = String(customAmountInput.value ?? "").replace(/[^\d]/g, "")
  return digits ? Number(digits) : 0
})

const isValidAmount = computed(
  () =>
    Number.isInteger(parsedAmount.value) &&
    parsedAmount.value >= MIN_STARS &&
    parsedAmount.value <= MAX_STARS
)

const handleStickerTap = () => {
  vibration.light()
  stickerBounce.value = false
  requestAnimationFrame(() => {
    stickerBounce.value = true
    setTimeout(() => {
      stickerBounce.value = false
    }, 360)
  })
}

const openInvoiceAsync = (url: string): Promise<"paid" | "cancelled" | "failed" | "pending"> =>
  new Promise((resolve) => {
    try {
      WebApp.openInvoice(url, (status) => {
        if (status === "paid" || status === "cancelled" || status === "failed") {
          resolve(status)
        } else {
          resolve("pending")
        }
      })
    } catch {
      resolve("failed")
    }
  })

const handleSelectPreset = (amount: number) => {
  vibration.selection()
  customAmountInput.value = String(amount)
  errorText.value = ""
}

const handleDonateStars = async () => {
  if (isSubmitting.value || !isValidAmount.value) return
  errorText.value = ""
  paidSuccess.value = false

  if (!WebApp.initData || typeof WebApp.openInvoice !== "function") {
    errorText.value = t("support.telegramOnlyError")
    return
  }

  vibration.light()
  isSubmitting.value = true
  try {
    const res = await recapService.createStarDonateInvoice(parsedAmount.value)
    const status = await openInvoiceAsync(res.invoice_url)
    if (status === "paid") {
      vibration.success()
      paidSuccess.value = true
    } else if (status === "failed") {
      vibration.error()
      errorText.value = t("support.paymentFailed")
    }
  } catch {
    vibration.error()
    errorText.value = t("support.paymentFailed")
  } finally {
    isSubmitting.value = false
  }
}

const handleClose = () => {
  backdropPointerDown.value = false
  vibration.light()
  emit("close")
}

const handleBackdropPointerDown = () => {
  backdropPointerDown.value = true
}

const handleBackdropClick = () => {
  if (!backdropPointerDown.value) return
  handleClose()
}
</script>

<template>
  <Teleport to="body">
    <Transition
      name="sheet-fade"
      :duration="320"
    >
      <div
        v-if="props.open"
        class="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
        @pointerdown.self="handleBackdropPointerDown"
        @click.self="handleBackdropClick"
      >
        <div
          role="dialog"
          aria-modal="true"
          :aria-label="t('support.title')"
          class="sheet-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[24px] border-t border-white/10 bg-[#132238] px-6 pt-5 pb-8 text-white shadow-2xl"
        >
          <header class="flex items-start justify-between gap-4 pb-2">
            <h2 class="font-display text-lg leading-snug font-bold text-white">
              {{ t("support.title") }}
            </h2>
            <button
              type="button"
              class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.08] text-xs text-white/70 transition-colors hover:bg-white/15 hover:text-white"
              :aria-label="t('common.close')"
              @click="handleClose"
            >
              ✕
            </button>
          </header>

          <div class="flex flex-col items-center py-4 text-center">
            <div class="relative flex h-36 w-full items-center justify-center overflow-visible">
              <div
                class="pointer-events-none absolute h-32 w-32 rounded-full bg-[#a78bfa]/20 blur-2xl"
                aria-hidden="true"
              />

              <svg
                v-for="(sp, idx) in SPARKLES"
                :key="idx"
                class="premium-sparkle pointer-events-none absolute"
                :width="sp.size"
                :height="sp.size"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                :style="{
                  '--sx': `${sp.x}px`,
                  '--sy': `${sp.y}px`,
                  '--dx': `${sp.dx}px`,
                  '--dy': `${sp.dy}px`,
                  animationDelay: sp.delay,
                  animationDuration: sp.dur,
                  color: sp.color
                }"
              >
                <path
                  d="M8 1L9.4 6.6L15 8L9.4 9.4L8 15L6.6 9.4L1 8L6.6 6.6L8 1Z"
                  fill="currentColor"
                />
              </svg>

              <button
                type="button"
                class="sticker-float relative z-10 flex h-28 w-28 cursor-pointer items-center justify-center rounded-[26px] bg-white p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-transform active:scale-95"
                :class="stickerBounce ? 'scale-105' : ''"
                @click="handleStickerTap"
              >
                <img
                  src="/assets/support-sticker.webp"
                  alt=""
                  class="h-full w-full object-contain"
                />
              </button>
            </div>
            <p class="mt-3 max-w-xs text-xs leading-relaxed text-white/70">
              {{ t("support.subtitle") }}
            </p>
          </div>

          <div
            v-if="paidSuccess"
            class="mb-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-center text-xs font-semibold text-emerald-200"
          >
            {{ t("support.paidThanks") }}
          </div>

          <div
            v-if="errorText"
            class="mb-4 rounded-2xl border border-red-400/25 bg-red-500/15 px-4 py-3 text-center text-xs text-red-100"
          >
            {{ errorText }}
          </div>

          <div class="rounded-2xl border border-white/[0.08] bg-[#0d192b]/75 p-4">
            <div class="mb-3 grid grid-cols-4 gap-2">
              <button
                v-for="amt in STAR_PRESETS"
                :key="amt"
                type="button"
                class="font-display cursor-pointer rounded-xl py-2 text-xs font-bold transition-colors"
                :class="
                  parsedAmount === amt
                    ? 'bg-[#ffeb3b] text-[#0d192b]'
                    : 'bg-white/[0.07] text-white/85 hover:bg-white/12'
                "
                @click="() => handleSelectPreset(amt)"
              >
                {{ amt }} ⭐
              </button>
            </div>

            <div
              class="mb-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2"
            >
              <input
                v-model="customAmountInput"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                :placeholder="t('support.customPlaceholder', { min: MIN_STARS })"
                class="font-display w-full bg-transparent text-xs font-bold text-white outline-none placeholder:font-sans placeholder:font-normal placeholder:text-white/40"
              />
              <span class="shrink-0 text-xs font-bold text-[#ffeb3b]">⭐</span>
            </div>

            <p
              v-if="customAmountInput !== '' && !isValidAmount"
              class="mb-2.5 text-[11px] text-amber-300"
            >
              {{ t("support.minStarsHint", { min: MIN_STARS, max: MAX_STARS }) }}
            </p>

            <button
              type="button"
              class="font-display w-full cursor-pointer rounded-xl bg-white py-3 text-xs font-bold text-[#0d192b] transition-transform active:scale-[0.98] disabled:opacity-50"
              :disabled="isSubmitting || !isValidAmount"
              @click="handleDonateStars"
            >
              {{
                isSubmitting
                  ? t("support.openingPayment")
                  : t("support.sendStars", { count: isValidAmount ? parsedAmount : MIN_STARS })
              }}
            </button>
          </div>

          <a
            href="https://github.com/davidaganov/rechat"
            target="_blank"
            rel="noopener noreferrer"
            class="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.05] px-4 py-3.5 transition-colors hover:bg-white/[0.1]"
          >
            <span class="text-xs font-semibold text-white">
              {{ t("support.githubTitle") }}
            </span>
            <span class="shrink-0 text-sm font-bold text-[#ffeb3b]">☆ GitHub</span>
          </a>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-fade-enter-active,
.sheet-fade-leave-active {
  transition: opacity 0.28s ease;
}

.sheet-fade-enter-active .sheet-panel,
.sheet-fade-leave-active .sheet-panel {
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}

.sheet-fade-enter-from .sheet-panel,
.sheet-fade-leave-to .sheet-panel {
  transform: translateY(100%);
}

@keyframes sticker-bob {
  0%,
  100% {
    transform: translateY(0) rotate(-1.5deg);
  }
  50% {
    transform: translateY(-6px) rotate(1.5deg);
  }
}

.sticker-float {
  animation: sticker-bob 3.6s ease-in-out infinite;
}

@keyframes sparkle-drift {
  0% {
    opacity: 0;
    transform: translate(var(--sx), var(--sy)) scale(0.4) rotate(0deg);
  }
  35% {
    opacity: 0.9;
    transform: translate(calc(var(--sx) + var(--dx) * 0.45), calc(var(--sy) + var(--dy) * 0.45))
      scale(1.05) rotate(15deg);
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--sx) + var(--dx)), calc(var(--sy) + var(--dy))) scale(0.35)
      rotate(35deg);
  }
}

.premium-sparkle {
  animation-name: sparkle-drift;
  animation-timing-function: ease-out;
  animation-iteration-count: infinite;
}
</style>
