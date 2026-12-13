<script setup lang="ts">
import lottie from "lottie-web/build/player/lottie_light"
import type { AnimationItem } from "lottie-web/build/player/lottie_light"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { activeSnapshotAssets } from "@/services/chatVault.service"

const SAFE_IMAGE_DATA_URL = /^data:image\/(?:webp|png|jpeg|jpg|gif);base64,[A-Za-z0-9+/=]+$/i
const SAFE_VIDEO_DATA_URL = /^data:video\/(?:webm|mp4);base64,[A-Za-z0-9+/=]+$/i

const props = withDefaults(
  defineProps<{
    file: string
    emoji?: string
    sizeClass?: string
  }>(),
  {
    emoji: "✨",
    sizeClass: "w-16 h-16"
  }
)

const lottieContainer = ref<HTMLDivElement | null>(null)
const hasError = ref(false)
let animInstance: AnimationItem | null = null

const asset = computed(() => {
  const map = activeSnapshotAssets.value
  return map[props.file] || map[props.file.replace(/\\/g, "/")] || null
})

const stringSrc = computed(() => {
  if (!asset.value || typeof asset.value.data !== "string") return ""
  const val = asset.value.data
  if (asset.value.kind === "image") return SAFE_IMAGE_DATA_URL.test(val) ? val : ""
  if (asset.value.kind === "video") return SAFE_VIDEO_DATA_URL.test(val) ? val : ""
  return ""
})

const destroyLottie = () => {
  if (animInstance) {
    animInstance.destroy()
    animInstance = null
  }
}

const mountLottie = () => {
  destroyLottie()
  hasError.value = false
  if (
    asset.value?.kind !== "lottie" ||
    !lottieContainer.value ||
    typeof asset.value.data !== "object" ||
    asset.value.data === null
  ) {
    return
  }

  try {
    animInstance = lottie.loadAnimation({
      container: lottieContainer.value,
      renderer: "svg",
      loop: true,
      autoplay: true,
      animationData: asset.value.data
    })
  } catch {
    hasError.value = true
  }
}

const handleMediaError = () => {
  hasError.value = true
}

watch([() => props.file, asset], () => {
  hasError.value = false
  if (asset.value?.kind === "lottie") {
    void Promise.resolve().then(mountLottie)
  } else {
    destroyLottie()
  }
})

onMounted(() => {
  if (asset.value?.kind === "lottie") {
    mountLottie()
  }
})

onBeforeUnmount(() => {
  // Vue retains the outgoing slide while Lottie clears its container on destroy.
  const container = lottieContainer.value
  const frame = container?.closest("main") ? container.firstElementChild : null
  destroyLottie()
  if (frame && container) container.replaceChildren(frame)
})
</script>

<template>
  <div
    class="inline-flex shrink-0 items-center justify-center"
    :class="props.sizeClass"
  >
    <span
      v-if="!asset || hasError || (asset.kind !== 'lottie' && !stringSrc)"
      class="text-3xl leading-none"
    >
      {{ props.emoji }}
    </span>
    <div
      v-else-if="asset.kind === 'lottie'"
      ref="lottieContainer"
      class="h-full w-full"
    />
    <video
      v-else-if="asset.kind === 'video' && stringSrc"
      class="h-full w-full object-contain"
      autoplay
      loop
      muted
      playsinline
      :src="stringSrc"
      @error="handleMediaError"
    />
    <img
      v-else-if="asset.kind === 'image' && stringSrc"
      class="h-full w-full object-contain"
      alt="sticker"
      :src="stringSrc"
      @error="handleMediaError"
    />
  </div>
</template>
