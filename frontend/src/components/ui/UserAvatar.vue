<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { activeChatId } from "@/services/chatVault.service"
import { recapService } from "@/services/recap.service"

const AVATAR_GRADIENTS = [
  "from-[#ff516a] to-[#ff885e]",
  "from-[#ffa85c] to-[#ffcd6a]",
  "from-[#665fff] to-[#82b1ff]",
  "from-[#54cb68] to-[#a0de7e]",
  "from-[#28c9b7] to-[#53edd6]",
  "from-[#2a9ef1] to-[#72d5fd]",
  "from-[#d669ed] to-[#e0a2f3]"
]

const props = withDefaults(
  defineProps<{
    userId?: string | number
    chatId?: string
    kind?: "member" | "chat"
    name: string
    photoUrl?: string
    sizeClass?: string
    textClass?: string
  }>(),
  {
    userId: "",
    chatId: "",
    kind: "member",
    photoUrl: "",
    sizeClass: "w-12 h-12",
    textClass: "text-sm"
  }
)

const failed = ref(false)
const photoUrlFailed = ref(false)
const fetchedUrl = ref<string | null>(null)

const effectiveChatId = computed(() => props.chatId || activeChatId.value)
const activePhotoUrl = computed(() => (photoUrlFailed.value ? "" : props.photoUrl))
const resolvedSrc = computed(() => activePhotoUrl.value || fetchedUrl.value || "")

const initials = computed(() => {
  // Strip combining diacritics (e.g. Zalgo text) and leading @
  const cleaned = props.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^@/, "")
    .trim()
  if (!cleaned) return "?"
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
})

const gradientClass = computed(() => {
  const str = String(props.chatId || props.userId || props.name)
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]
})

const loadAvatar = async () => {
  failed.value = false
  if (activePhotoUrl.value) {
    fetchedUrl.value = null
    return
  }
  if (!effectiveChatId.value || (props.kind === "member" && !props.userId)) {
    fetchedUrl.value = null
    return
  }
  fetchedUrl.value = await recapService.fetchAvatarObjectUrl(
    props.kind,
    effectiveChatId.value,
    props.userId
  )
}

const handleError = () => {
  if (activePhotoUrl.value) {
    photoUrlFailed.value = true
    void loadAvatar()
    return
  }
  failed.value = true
}

watch(
  () => props.photoUrl,
  () => {
    photoUrlFailed.value = false
  }
)

watch(
  [() => props.photoUrl, () => props.userId, effectiveChatId, () => props.kind],
  () => {
    void loadAvatar()
  },
  { immediate: true }
)
</script>

<template>
  <div
    class="font-display relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-bold text-white shadow-md select-none"
    :class="[props.sizeClass, gradientClass]"
  >
    <img
      v-if="resolvedSrc && !failed"
      class="h-full w-full object-cover"
      alt=""
      loading="lazy"
      :src="resolvedSrc"
      @error="handleError"
    />
    <span
      v-else
      :class="props.textClass"
    >
      {{ initials }}
    </span>
  </div>
</template>
