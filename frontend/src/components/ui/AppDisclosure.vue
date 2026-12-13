<script setup lang="ts">
import { ChevronDown } from "@lucide/vue"
import { CollapsibleRoot, CollapsibleTrigger, CollapsibleContent } from "reka-ui"
</script>
<template>
  <CollapsibleRoot>
    <CollapsibleTrigger
      class="group flex min-h-11 w-full items-center gap-2 text-left font-semibold"
    >
      <slot name="title" />
      <ChevronDown
        class="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
        aria-hidden="true"
      />
    </CollapsibleTrigger>
    <CollapsibleContent><slot /></CollapsibleContent>
  </CollapsibleRoot>
</template>
