import WebApp from "@twa-dev/sdk";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { Ref } from "vue";

export const useStoriesPlayer = (totalSlides: Ref<number>, durationMs = 7500) => {
  const currentIndex = ref(0);
  const progress = ref(0);
  const isPaused = ref(false);

  let rafId: number | null = null;
  let lastTimestamp = 0;

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const triggerHaptic = () => {
    try {
      WebApp.HapticFeedback.impactOccurred("light");
    } catch {
      // Ignore outside Telegram WebApp
    }
  };

  const goTo = (index: number) => {
    const maxIndex = Math.max(totalSlides.value - 1, 0);
    const nextIdx = Math.max(0, Math.min(index, maxIndex));
    if (nextIdx !== currentIndex.value) {
      triggerHaptic();
    }
    currentIndex.value = nextIdx;
    progress.value = 0;
    lastTimestamp = performance.now();
  };

  const next = () => {
    if (currentIndex.value < totalSlides.value - 1) {
      goTo(currentIndex.value + 1);
    } else {
      progress.value = 1;
      isPaused.value = true;
    }
  };

  const prev = () => {
    if (currentIndex.value > 0) {
      goTo(currentIndex.value - 1);
    } else {
      progress.value = 0;
      lastTimestamp = performance.now();
    }
  };

  const pause = () => {
    isPaused.value = true;
  };

  const resume = () => {
    isPaused.value = false;
    lastTimestamp = performance.now();
  };

  const tick = (now: number) => {
    if (!isPaused.value && totalSlides.value > 0) {
      const delta = now - lastTimestamp;
      progress.value = Math.min(1, progress.value + delta / durationMs);
      if (progress.value >= 1) {
        if (currentIndex.value < totalSlides.value - 1) {
          goTo(currentIndex.value + 1);
        } else {
          isPaused.value = true;
        }
      }
    }
    lastTimestamp = now;
    rafId = requestAnimationFrame(tick);
  };

  const start = () => {
    stopLoop();
    lastTimestamp = performance.now();
    rafId = requestAnimationFrame(tick);
  };

  watch(totalSlides, (count) => {
    if (currentIndex.value >= count) {
      currentIndex.value = Math.max(0, count - 1);
    }
    progress.value = 0;
  });

  onBeforeUnmount(stopLoop);

  const segmentProgress = computed(() =>
    Array.from({ length: totalSlides.value }, (_, idx) => {
      if (idx < currentIndex.value) return 100;
      if (idx > currentIndex.value) return 0;
      return Math.round(progress.value * 100);
    }),
  );

  return {
    currentIndex,
    isPaused,
    segmentProgress,
    goTo,
    next,
    prev,
    pause,
    resume,
    start,
  };
};
