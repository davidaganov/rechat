<script setup lang="ts">
import RechatLogo from "@/components/ui/RechatLogo.vue";

const props = withDefaults(
  defineProps<{
    visible: boolean;
  }>(),
  {
    visible: true,
  },
);
</script>

<template>
  <Transition name="splash-fade">
    <div
      v-if="props.visible"
      class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d192b] text-white"
    >
      <RechatLogo
        animated
        animation-mode="build"
        size-class="w-[46vw] max-w-[220px] aspect-square mb-7"
      />
      <div class="w-36 h-1 rounded-full bg-white/15 overflow-hidden">
        <div class="splash-bar h-full w-1/2 rounded-full bg-[#12d883]" />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.splash-fade-leave-active {
  transition: opacity 0.35s ease;
}

.splash-fade-leave-to {
  opacity: 0;
}

@keyframes splash-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(260%);
  }
}

.splash-bar {
  animation: splash-slide 1.1s ease-in-out infinite;
}
</style>
