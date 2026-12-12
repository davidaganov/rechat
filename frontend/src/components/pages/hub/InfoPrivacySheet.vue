<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const vibration = useVibration()

const howSteps = computed(() => [
  { id: "local", title: t("info.howStep1Title"), body: t("info.howStep1Body") },
  { id: "crypto", title: t("info.howStep2Title"), body: t("info.howStep2Body") },
  { id: "access", title: t("info.howStep3Title"), body: t("info.howStep3Body") },
  { id: "code", title: t("info.howStep4Title"), body: t("info.howStep4Body") }
])

const policyClauses = computed(() => [
  { num: "01", title: t("info.clauseOperatorTitle"), body: t("info.clauseOperatorBody") },
  { num: "02", title: t("info.clauseConsentTitle"), body: t("info.clauseConsentBody") },
  { num: "03", title: t("info.clauseDataTitle"), body: t("info.clauseDataBody") },
  { num: "04", title: t("info.clauseInfraTitle"), body: t("info.clauseInfraBody") },
  { num: "05", title: t("info.clauseUserDutyTitle"), body: t("info.clauseUserDutyBody") },
  { num: "06", title: t("info.clauseRightsTitle"), body: t("info.clauseRightsBody") },
  { num: "07", title: t("info.clauseDisclaimerTitle"), body: t("info.clauseDisclaimerBody") }
])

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
          :aria-label="t('info.title')"
          class="sheet-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[24px] border-t border-white/10 bg-[#132238] px-6 pt-5 pb-8 text-white shadow-2xl"
        >
          <header class="flex items-start justify-between gap-4 pb-5">
            <div>
              <h2 class="font-display text-lg leading-snug font-bold text-white">
                {{ t("info.title") }}
              </h2>
              <p class="mt-0.5 text-xs text-white/50">
                {{ t("info.updatedLabel") }}
              </p>
            </div>
            <button
              type="button"
              class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.08] text-xs text-white/70 transition-colors hover:bg-white/15 hover:text-white"
              :aria-label="t('common.close')"
              @click="handleClose"
            >
              ✕
            </button>
          </header>

          <section class="mb-6">
            <h3 class="mb-3 text-[13px] font-semibold text-white/80">
              {{ t("info.howHeading") }}
            </h3>

            <div
              class="divide-y divide-white/[0.07] rounded-2xl border border-white/[0.08] bg-[#0d192b]/75"
            >
              <div
                v-for="step in howSteps"
                :key="step.id"
                class="flex items-start gap-3 px-4 py-3.5"
              >
                <div
                  class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[#5cc8ff]"
                >
                  <svg
                    v-if="step.id === 'local'"
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  >
                    <rect
                      x="3"
                      y="4"
                      width="18"
                      height="12"
                      rx="2"
                    />
                    <path
                      stroke-linecap="round"
                      d="M8 20h8M12 16v4"
                    />
                  </svg>
                  <svg
                    v-else-if="step.id === 'crypto'"
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  >
                    <rect
                      x="5"
                      y="11"
                      width="14"
                      height="9"
                      rx="2"
                    />
                    <path
                      stroke-linecap="round"
                      d="M8 11V7a4 4 0 118 0v4"
                    />
                  </svg>
                  <svg
                    v-else-if="step.id === 'access'"
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M12 3l7 3v5c0 4.97-3.05 9.25-7 10.75C8.05 20.25 5 15.97 5 11V6l7-3z"
                    />
                  </svg>
                  <svg
                    v-else
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12"
                    />
                  </svg>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-[13px] font-semibold text-white">{{ step.title }}</div>
                  <p class="mt-0.5 text-xs leading-relaxed text-white/65">{{ step.body }}</p>
                </div>
              </div>
            </div>
          </section>

          <section class="mb-6">
            <h3 class="mb-2 text-[13px] font-semibold text-white/80">
              {{ t("info.policyHeading") }}
            </h3>

            <div class="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
              <div
                v-for="clause in policyClauses"
                :key="clause.num"
                class="flex items-start gap-3 py-3.5"
              >
                <span class="w-5 shrink-0 pt-0.5 font-mono text-[11px] text-white/40 tabular-nums">
                  {{ clause.num }}
                </span>
                <div class="min-w-0 flex-1">
                  <div class="text-[13px] font-semibold text-white/95">{{ clause.title }}</div>
                  <p class="mt-1 text-xs leading-relaxed text-white/65">{{ clause.body }}</p>
                </div>
              </div>
            </div>
          </section>

          <div class="grid grid-cols-2 gap-2.5">
            <a
              href="https://github.com/davidaganov/rechat"
              target="_blank"
              rel="noopener noreferrer"
              class="flex items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] py-3 text-xs font-semibold text-white/90 transition-colors hover:bg-white/12"
            >
              {{ t("info.openGithub") }}
            </a>
            <button
              type="button"
              class="cursor-pointer rounded-xl bg-white py-3 text-xs font-semibold text-[#0d192b] transition-transform active:scale-[0.98]"
              @click="handleClose"
            >
              {{ t("common.close") }}
            </button>
          </div>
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
