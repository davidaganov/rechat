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
  { num: "01", title: t("info.howStep1Title"), body: t("info.howStep1Body") },
  { num: "02", title: t("info.howStep2Title"), body: t("info.howStep2Body") },
  { num: "03", title: t("info.howStep3Title"), body: t("info.howStep3Body") },
  { num: "04", title: t("info.howStep4Title"), body: t("info.howStep4Body") }
])

const policyClauses = computed(() => [
  { title: t("info.clauseOperatorTitle"), body: t("info.clauseOperatorBody") },
  { title: t("info.clauseConsentTitle"), body: t("info.clauseConsentBody") },
  { title: t("info.clauseDataTitle"), body: t("info.clauseDataBody") },
  { title: t("info.clauseInfraTitle"), body: t("info.clauseInfraBody") },
  { title: t("info.clauseUserDutyTitle"), body: t("info.clauseUserDutyBody") },
  { title: t("info.clauseRightsTitle"), body: t("info.clauseRightsBody") },
  { title: t("info.clauseDisclaimerTitle"), body: t("info.clauseDisclaimerBody") }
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
          class="sheet-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[30px] bg-[#132238] p-6 pb-8 text-white shadow-2xl"
        >
          <div class="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 class="font-display text-xl leading-tight font-black">{{ t("info.title") }}</h2>
              <p class="mt-1 text-[11px] font-medium text-white/55">
                {{ t("info.updatedLabel") }}
              </p>
            </div>
            <button
              type="button"
              class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/15"
              :aria-label="t('common.close')"
              @click="handleClose"
            >
              ✕
            </button>
          </div>

          <section class="mb-6">
            <div class="mb-2.5 flex items-center justify-between gap-2">
              <h3 class="text-xs font-bold tracking-wider text-white/70 uppercase">
                {{ t("info.howHeading") }}
              </h3>
              <span
                class="font-display rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300"
              >
                {{ t("info.howBadge") }}
              </span>
            </div>

            <div class="flex flex-col gap-2">
              <div
                v-for="step in howSteps"
                :key="step.num"
                class="rounded-2xl border border-white/10 bg-black/25 p-3.5"
              >
                <div class="flex items-start gap-3">
                  <span
                    class="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2aabee]/20 text-[10px] font-black text-[#5cc8ff]"
                  >
                    {{ step.num }}
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="font-display text-xs font-bold text-white">{{ step.title }}</div>
                    <p class="mt-1 text-xs leading-relaxed text-white/75">{{ step.body }}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section class="mb-6">
            <h3 class="mb-2.5 text-xs font-bold tracking-wider text-white/70 uppercase">
              {{ t("info.policyHeading") }}
            </h3>

            <div class="flex flex-col gap-2">
              <div
                v-for="(clause, idx) in policyClauses"
                :key="idx"
                class="rounded-2xl border border-white/10 bg-black/20 p-3.5"
              >
                <div class="font-display text-xs font-bold text-white">{{ clause.title }}</div>
                <p class="mt-1 text-xs leading-relaxed text-white/75">{{ clause.body }}</p>
              </div>
            </div>
          </section>

          <div class="flex flex-col gap-2">
            <a
              href="https://github.com/davidaganov/rechat"
              target="_blank"
              rel="noopener noreferrer"
              class="font-display flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 py-3 text-xs font-bold text-white transition-colors hover:bg-white/15"
            >
              {{ t("info.openGithub") }}
            </a>
            <button
              type="button"
              class="font-display w-full cursor-pointer rounded-full bg-white py-3 text-xs font-bold text-[#0d192b] transition-transform active:scale-[0.98]"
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
