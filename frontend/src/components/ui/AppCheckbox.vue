<script setup lang="ts">
import { Check } from "@lucide/vue"
import { CheckboxRoot, CheckboxIndicator } from "reka-ui"
const model = defineModel<boolean>()
</script>
<template>
  <CheckboxRoot
    v-model="model"
    class="group flex min-h-8 items-center gap-2 text-left"
  >
    <span
      class="grid size-5 shrink-0 place-items-center rounded-md border border-white/30 bg-black/20 group-data-[state=checked]:bg-sky-300 group-data-[state=checked]:text-slate-950"
    >
      <CheckboxIndicator><Check class="size-4" /></CheckboxIndicator>
    </span>
    <slot />
  </CheckboxRoot>
</template>
