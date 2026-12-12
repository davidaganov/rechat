<script setup lang="ts">
import { ref } from "vue"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import SupportSheet from "@/components/pages/hub/SupportSheet.vue"

const props = defineProps<{
  isExporting: boolean
  shareHint: string
}>()

const emit = defineEmits<{
  share: []
}>()

const { t } = useI18n()
const vibration = useVibration()
const isSupportOpen = ref(false)

const handleOpenSupport = () => {
  vibration.light()
  isSupportOpen.value = true
}

const handleCloseSupport = () => {
  isSupportOpen.value = false
}
</script>

<template>
  <div class="flex w-full max-w-sm items-center gap-2.5">
    <button
      type="button"
      class="font-display flex-1 cursor-pointer rounded-full bg-white py-3.5 text-sm font-bold text-[#0b1220] shadow-xl transition-transform active:scale-[0.98] disabled:opacity-60"
      :disabled="props.isExporting"
      @click.stop="emit('share')"
    >
      {{ t("common.share") }}
    </button>
    <button
      type="button"
      class="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/15 text-[#ffeb3b] shadow-xl transition-transform hover:bg-white/20 active:scale-[0.95]"
      :aria-label="t('hub.supportFooter')"
      @click.stop="handleOpenSupport"
    >
      <svg
        class="h-5 w-5"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path
          d="M12 2.5l2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.04l-5.7 3 1.09-6.35L2.78 9.2l6.37-.93L12 2.5z"
        />
      </svg>
    </button>
  </div>

  <div
    v-if="props.shareHint"
    class="text-xs text-white/80"
  >
    {{ props.shareHint }}
  </div>

  <SupportSheet
    :open="isSupportOpen"
    @close="handleCloseSupport"
  />
</template>
