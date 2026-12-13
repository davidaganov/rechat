<script setup lang="ts">
import { Star, Info } from "@lucide/vue"
import { useI18n } from "vue-i18n"
const emit = defineEmits<{ info: []; support: [] }>()
const { t } = useI18n()
</script>
<template>
  <footer
    class="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 pb-2 text-[11px] text-white/55"
  >
    <button
      type="button"
      class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 font-semibold text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white active:scale-[0.98]"
      @click="emit('info')"
    >
      <Info
        class="size-3.5"
        aria-hidden="true"
      />
      {{ t("hub.infoFooter") }}
    </button>
    <button
      type="button"
      class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#ffeb3b]/25 bg-[#ffeb3b]/10 px-3 py-1.5 font-semibold text-[#ffeb3b] transition-colors hover:bg-[#ffeb3b]/20 active:scale-[0.98]"
      @click="emit('support')"
    >
      <Star
        class="inline size-3.5 fill-current"
        aria-hidden="true"
      />
      {{ t("hub.supportFooter") }}
    </button>
  </footer>
</template>
