<script setup lang="ts">
import { X, Monitor, LockKeyhole, Users, CodeXml } from "@lucide/vue"
import { DialogTitle } from "reka-ui"
import AppSheet from "@/components/ui/AppSheet.vue"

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
  { id: "local", icon: Monitor, title: t("info.howStep1Title"), body: t("info.howStep1Body") },
  { id: "crypto", icon: LockKeyhole, title: t("info.howStep2Title"), body: t("info.howStep2Body") },
  { id: "access", icon: Users, title: t("info.howStep3Title"), body: t("info.howStep3Body") },
  { id: "code", icon: CodeXml, title: t("info.howStep4Title"), body: t("info.howStep4Body") }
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
  <AppSheet
    :open="props.open"
    @close="handleClose"
  >
    <header class="flex items-start justify-between gap-4 pb-5">
      <div>
        <DialogTitle as-child>
          <h2 class="font-display text-lg leading-snug font-bold text-white">
            {{ t("info.title") }}
          </h2>
        </DialogTitle>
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
        <X
          class="size-5"
          aria-hidden="true"
        />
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
          <div class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[#5cc8ff]">
            <component
              :is="step.icon"
              class="size-5"
              aria-hidden="true"
            />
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
  </AppSheet>
</template>
