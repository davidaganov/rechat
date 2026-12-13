<script setup lang="ts">
import { ChevronDown, Check } from "@lucide/vue"
import {
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectPortal,
  SelectContent,
  SelectViewport,
  SelectItem,
  SelectItemText,
  SelectItemIndicator
} from "reka-ui"
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  label: string
  options: { value: string; label: string }[]
  compactLabel?: string
}>()
const model = defineModel<string>({ required: true })
</script>
<template>
  <SelectRoot v-model="model">
    <SelectTrigger
      v-bind="$attrs"
      :aria-label="props.label"
      class="group inline-flex items-center justify-between gap-1 rounded-full bg-black/25 px-2.5 py-1.5 text-xs font-semibold text-white"
    >
      <span v-if="props.compactLabel">{{ props.compactLabel }}</span>
      <SelectValue
        v-else
        class="truncate"
      />
      <ChevronDown
        class="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180"
        aria-hidden="true"
      />
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        position="popper"
        align="end"
        :side-offset="6"
        :collision-padding="10"
        class="z-[70] max-h-[min(16rem,var(--reka-select-content-available-height))] min-w-36 overflow-hidden rounded-2xl border border-white/10 bg-[#132238] p-1.5 text-white shadow-2xl"
      >
        <SelectViewport>
          <SelectItem
            v-for="opt in props.options"
            :key="opt.value"
            :value="opt.value"
            class="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-sm outline-none data-[highlighted]:bg-white/10 data-[state=checked]:text-sky-300"
          >
            <SelectItemText>{{ opt.label }}</SelectItemText>
            <SelectItemIndicator><Check class="size-4" /></SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
