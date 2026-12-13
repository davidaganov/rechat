<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: "waves" | "arches" | "stripes" | "grid" | "rings" | "clean"
  }>(),
  {
    variant: "clean"
  }
)
</script>

<template>
  <div class="pointer-events-none absolute inset-0 overflow-hidden">
    <Transition name="backdrop-fade">
      <div
        :key="props.variant"
        class="absolute inset-0"
      >
        <template v-if="props.variant === 'waves'">
          <svg
            class="absolute inset-0 h-full w-full opacity-25"
            viewBox="0 0 400 800"
            preserveAspectRatio="none"
          >
            <path
              d="M-40 160 C 90 80, 220 260, 440 140 L 440 310 C 240 410, 100 260, -40 340 Z"
              fill="white"
              fill-opacity="0.22"
            />
            <path
              d="M-40 540 C 120 460, 260 620, 440 500 L 440 700 C 260 780, 100 630, -40 710 Z"
              fill="black"
              fill-opacity="0.28"
            />
          </svg>
        </template>

        <template v-else-if="props.variant === 'arches'">
          <div
            class="absolute -bottom-16 left-1/2 h-[68%] w-[128%] -translate-x-1/2 rounded-t-[220px] border-2 border-white/20 bg-white/[0.06]"
          />
          <div
            class="absolute -bottom-28 left-1/2 h-[50%] w-[92%] -translate-x-1/2 rounded-t-[180px] border border-white/25 bg-white/[0.07]"
          />
        </template>

        <template v-else-if="props.variant === 'stripes'">
          <div
            class="absolute -inset-24 -rotate-12 opacity-[0.07]"
            style="
              background: repeating-linear-gradient(
                90deg,
                white 0px,
                white 24px,
                transparent 24px,
                transparent 72px
              );
            "
          />
        </template>

        <template v-else-if="props.variant === 'grid'">
          <div class="poster-grid-bg absolute inset-0 opacity-85" />
        </template>

        <template v-else-if="props.variant === 'rings'">
          <div
            class="absolute top-1/2 left-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15"
          />
          <div
            class="absolute top-1/2 left-1/2 h-[480px] w-[480px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10"
          />
          <div
            class="absolute top-1/2 left-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]"
          />
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.backdrop-fade-enter-active,
.backdrop-fade-leave-active {
  transition:
    opacity 0.45s ease,
    transform 0.45s ease;
}

.backdrop-fade-enter-from {
  opacity: 0;
  transform: scale(0.95);
}

.backdrop-fade-leave-to {
  opacity: 0;
  transform: scale(1.04);
}
@media (prefers-reduced-motion: reduce) {
  .backdrop-fade-enter-active,
  .backdrop-fade-leave-active {
    transition: none;
  }
}
</style>
