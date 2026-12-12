<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    animated?: boolean;
    animationMode?: "build" | "idle";
    withBadge?: boolean;
    sizeClass?: string;
    planeColor?: string;
    outlineColor?: string;
  }>(),
  {
    animated: false,
    animationMode: "build",
    withBadge: false,
    sizeClass: "w-12 h-12",
    planeColor: "#ffffff",
    outlineColor: "#0d192b",
  },
);
</script>

<template>
  <div
    class="flex items-center justify-center shrink-0"
    :class="[
      props.sizeClass,
      props.withBadge
        ? 'rounded-[24%] bg-gradient-to-b from-[#1a387a] to-[#0d192b] ring-1 ring-white/15 shadow-lg'
        : '',
    ]"
  >
    <svg
      class="block w-full h-full overflow-visible"
      :class="{
        'rechat-logo-build': props.animated && props.animationMode === 'build',
        'rechat-logo-idle': props.animated && props.animationMode === 'idle',
      }"
      :viewBox="props.withBadge ? '-12 -12 124 124' : '0 0 100 100'"
      fill="none"
      aria-hidden="true"
    >
      <g class="tier-bot">
        <path
          :stroke="props.outlineColor"
          stroke-width="2.4"
          stroke-linejoin="round"
          d="M31.0 64.2c10.8-1.5 32.0-2.6 39.6-1.3 5.8 1.0 9.4 5.5 9.8 11.4.4 5.5-3.0 8.7-8.7 9.5l3.7 5.8c.4.6-.3 1.2-.9.8l-6.5-4.2c-9.8.6-28.4 1.3-40.6.8-5.7-.2-8.8-3.8-8.6-9.5.3-7.0 4.8-12.3 12.2-13.3z"
        />
        <path
          fill="#12d883"
          fill-rule="evenodd"
          d="M31.0 64.2c10.8-1.5 32.0-2.6 39.6-1.3 5.8 1.0 9.4 5.5 9.8 11.4.4 5.5-3.0 8.7-8.7 9.5l3.7 5.8c.4.6-.3 1.2-.9.8l-6.5-4.2c-9.8.6-28.4 1.3-40.6.8-5.7-.2-8.8-3.8-8.6-9.5.3-7.0 4.8-12.3 12.2-13.3z M32.4 69.3h31.8a1.7 1.7 0 0 1 0 3.4H32.4a1.7 1.7 0 0 1 0-3.4z M31.2 76.2h19.8a1.7 1.7 0 0 1 0 3.4H31.2a1.7 1.7 0 0 1 0-3.4z"
        />
      </g>

      <g class="tier-mid">
        <path
          :stroke="props.outlineColor"
          stroke-width="2.4"
          stroke-linejoin="round"
          d="M36.5 44.7c7.4-1.0 21.8-1.0 28.6.4 4.8 1.0 7.4 4.7 7.6 9.3.2 4.3-2.5 7.0-7.2 7.2-8.5.4-21.8.2-30.6-.3l-6.3 3.3c-.6.3-1.2-.2-.9-.9l2.0-3.7c-2.2-1.2-3.4-3.4-3.3-6.4.2-4.8 3.6-8.0 10.1-8.9z"
        />
        <path
          fill="#3cd7ff"
          fill-rule="evenodd"
          d="M36.5 44.7c7.4-1.0 21.8-1.0 28.6.4 4.8 1.0 7.4 4.7 7.6 9.3.2 4.3-2.5 7.0-7.2 7.2-8.5.4-21.8.2-30.6-.3l-6.3 3.3c-.6.3-1.2-.2-.9-.9l2.0-3.7c-2.2-1.2-3.4-3.4-3.3-6.4.2-4.8 3.6-8.0 10.1-8.9z M38.2 51.3h23.6a1.6 1.6 0 0 1 0 3.2H38.2a1.6 1.6 0 0 1 0-3.2z"
        />
      </g>

      <g class="tier-top">
        <path
          :stroke="props.outlineColor"
          stroke-width="2.4"
          stroke-linejoin="round"
          d="M44.5 28.4c5.0-1.2 10.8-2.0 14.3-1.4 3.6.6 5.4 3.3 5.2 7.2-.2 2.3-1.2 4.1-2.8 5.4l2.4 3.5c.4.6-.2 1.1-.8.8l-4.4-2.2c-3.8.8-10.9 1.2-17.4 1.2-5.0 0-7.2-2.2-6.8-5.7.5-4.1 3.9-7.2 10.3-8.8z"
        />
        <path
          fill="#ffeb3b"
          d="M44.5 28.4c5.0-1.2 10.8-2.0 14.3-1.4 3.6.6 5.4 3.3 5.2 7.2-.2 2.3-1.2 4.1-2.8 5.4l2.4 3.5c.4.6-.2 1.1-.8.8l-4.4-2.2c-3.8.8-10.9 1.2-17.4 1.2-5.0 0-7.2-2.2-6.8-5.7.5-4.1 3.9-7.2 10.3-8.8z"
        />
      </g>

      <g class="tier-plane">
        <path
          :fill="props.planeColor"
          d="M59.8 10.3c.7-.3 1.3.2 1.0 1.0l-5.3 12.8c-.4 1.0-1.1 1.2-2.0.7l-4.5-2.6-2.4 3.2c-.3.4-.7.3-.7-.2l.3-4.6 9.6-7.9c.3-.3.1-.5-.3-.3l-11.1 6.7-3.8-1.4c-.9-.3-.8-1.0.1-1.3l19.1-6.1z"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.tier-bot,
.tier-mid,
.tier-top,
.tier-plane {
  transform-box: fill-box;
  transform-origin: center;
}

@keyframes tier-pop {
  0% {
    transform: translateY(5px) scale(0.92);
  }
  65% {
    transform: translateY(-2px) scale(1.03);
  }
  100% {
    transform: translateY(0) scale(1);
  }
}

@keyframes plane-land {
  0% {
    transform: translate(-4px, 4px) scale(0.9) rotate(-6deg);
  }
  65% {
    transform: translate(1px, -2px) scale(1.05) rotate(2deg);
  }
  100% {
    transform: translate(0, 0) scale(1) rotate(0deg);
  }
}

@keyframes plane-hover {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-2.5px) rotate(2.5deg);
  }
}

@keyframes tier-breathe {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-1.2px);
  }
}

.rechat-logo-build .tier-bot {
  animation: tier-pop 0.36s cubic-bezier(0.22, 1.35, 0.36, 1) both;
}

.rechat-logo-build .tier-mid {
  animation: tier-pop 0.36s cubic-bezier(0.22, 1.35, 0.36, 1) 0.06s both;
}

.rechat-logo-build .tier-top {
  animation: tier-pop 0.36s cubic-bezier(0.22, 1.35, 0.36, 1) 0.12s both;
}

.rechat-logo-build .tier-plane {
  animation:
    plane-land 0.4s cubic-bezier(0.22, 1.25, 0.36, 1) 0.18s both,
    plane-hover 3.2s ease-in-out 0.65s infinite;
}

.rechat-logo-idle .tier-bot {
  animation: tier-breathe 3.8s ease-in-out infinite;
}

.rechat-logo-idle .tier-mid {
  animation: tier-breathe 3.8s ease-in-out 0.3s infinite;
}

.rechat-logo-idle .tier-top {
  animation: tier-breathe 3.8s ease-in-out 0.6s infinite;
}

.rechat-logo-idle .tier-plane {
  animation: plane-hover 3.2s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .rechat-logo-build .tier-bot,
  .rechat-logo-build .tier-mid,
  .rechat-logo-build .tier-top,
  .rechat-logo-build .tier-plane,
  .rechat-logo-idle .tier-bot,
  .rechat-logo-idle .tier-mid,
  .rechat-logo-idle .tier-top,
  .rechat-logo-idle .tier-plane {
    animation: none;
  }
}
</style>
