<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent } from "reka-ui"
const props = defineProps<{ open: boolean; locked?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const focusHeading = (event: Event) => {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  const heading = target.querySelector("h2")
  if (!heading) return
  event.preventDefault()
  heading.tabIndex = -1
  heading.classList.add("outline-none")
  heading.focus({ preventScroll: true })
}
const onOpenChange = (open: boolean) => {
  if (!open && !props.locked) emit("close")
}
</script>
<template>
  <DialogRoot
    :open="props.open"
    @update:open="onOpenChange"
  >
    <DialogPortal>
      <DialogOverlay class="sheet-overlay fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
      <DialogContent
        :aria-describedby="undefined"
        @open-auto-focus="focusHeading"
        class="sheet-panel fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/10 bg-[#132238] px-6 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] text-white shadow-2xl outline-none"
      >
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .sheet-panel {
    animation: slide-in 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .sheet-panel[data-state="closed"] {
    animation: slide-out 0.16s ease-in;
  }
  .sheet-overlay {
    animation: fade-in 0.2s ease;
  }
  .sheet-overlay[data-state="closed"] {
    animation: fade-out 0.16s ease;
  }
}
@keyframes slide-in {
  from {
    transform: translateY(100%);
  }
}
@keyframes slide-out {
  to {
    transform: translateY(100%);
  }
}
@keyframes fade-in {
  from {
    opacity: 0;
  }
}
@keyframes fade-out {
  to {
    opacity: 0;
  }
}
</style>
