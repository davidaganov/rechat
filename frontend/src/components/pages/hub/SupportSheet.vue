<script setup lang="ts">
import WebApp from "@twa-dev/sdk"
import { ref } from "vue"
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

const { t } = useI18n()
const vibration = useVibration()

const selectedAmount = ref<number>(100)
const isSubmitting = ref(false)
const paidSuccess = ref(false)
const errorText = ref("")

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
  selectedAmount.value = amount
  errorText.value = ""
}

const handleDonateStars = async () => {
  if (isSubmitting.value) return
  errorText.value = ""
  paidSuccess.value = false

  if (!WebApp.initData || typeof WebApp.openInvoice !== "function") {
    errorText.value = t("support.telegramOnlyError")
    return
  }

  vibration.light()
  isSubmitting.value = true
  try {
    const res = await recapService.createStarDonateInvoice(selectedAmount.value)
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
  vibration.light()
  emit("close")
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
        @click.self="handleClose"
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

          <div class="flex flex-col items-center py-3 text-center">
            <img
              src="/assets/support-sticker.webp"
              alt=""
              class="h-32 w-32 -rotate-2 object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
            />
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
            <div
              class="mb-2.5 flex items-center justify-between text-xs font-semibold text-white/85"
            >
              <span>{{ t("support.starsHeading") }}</span>
              <span class="text-[#ffeb3b]">Telegram Stars</span>
            </div>

            <div class="mb-3 grid grid-cols-4 gap-2">
              <button
                v-for="amt in STAR_PRESETS"
                :key="amt"
                type="button"
                class="font-display cursor-pointer rounded-xl py-2 text-xs font-bold transition-colors"
                :class="
                  selectedAmount === amt
                    ? 'bg-[#ffeb3b] text-[#0d192b]'
                    : 'bg-white/[0.07] text-white/85 hover:bg-white/12'
                "
                @click="() => handleSelectPreset(amt)"
              >
                {{ amt }} ⭐
              </button>
            </div>

            <button
              type="button"
              class="font-display w-full cursor-pointer rounded-xl bg-white py-3 text-xs font-bold text-[#0d192b] transition-transform active:scale-[0.98] disabled:opacity-60"
              :disabled="isSubmitting"
              @click="handleDonateStars"
            >
              {{
                isSubmitting
                  ? t("support.openingPayment")
                  : t("support.sendStars", { count: selectedAmount })
              }}
            </button>
          </div>

          <a
            href="https://github.com/davidaganov/rechat"
            target="_blank"
            rel="noopener noreferrer"
            class="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.05] px-4 py-3.5 transition-colors hover:bg-white/[0.1]"
          >
            <div class="min-w-0">
              <div class="text-xs font-semibold text-white">
                {{ t("support.githubTitle") }}
              </div>
              <div class="mt-0.5 text-[11px] text-white/60">
                {{ t("support.githubSubtitle") }}
              </div>
            </div>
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
</style>
