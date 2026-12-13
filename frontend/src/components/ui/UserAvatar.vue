<script setup lang="ts">
import { isLocalChat } from "@/services/localRecaps"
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
    avatarChats?: string[]
    chatId?: string
    kind?: "member" | "chat"
    name: string
    photoUrl?: string
    sizeClass?: string
    textClass?: string
  }>(),
  {
    userId: "",
    avatarChats: undefined,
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

const animals = Array.from("🦆🐼🦊🐸🐯🐨🐧🐱🐵🐰🐥🐳🐻🦁🦉🦄🐙🐶🐹🐝🦖🐮🐺")
const avatarHash = computed(() => {
  const str = String(props.userId || props.chatId || props.name)
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  return hash
})
const animal = computed(() => animals[avatarHash.value % animals.length])
const gradientClass = computed(() => AVATAR_GRADIENTS[avatarHash.value % AVATAR_GRADIENTS.length])

let requestId = 0
const loadAvatar = async () => {
  const current = ++requestId
  fetchedUrl.value = null
  failed.value = false
  if (activePhotoUrl.value || (props.kind === "member" && !props.userId)) return
  for (const id of props.avatarChats ?? [effectiveChatId.value]) {
    if (!id || isLocalChat(id)) continue
    const url = await recapService.fetchAvatarObjectUrl(props.kind, id, props.userId)
    if (current !== requestId) return
    if (url) {
      fetchedUrl.value = url
      return
    }
  }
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
  [
    () => props.photoUrl,
    () => props.userId,
    effectiveChatId,
    () => props.avatarChats,
    () => props.kind
  ],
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
      class="grid size-full place-items-center leading-none"
      style="container-type: size"
      aria-hidden="true"
    >
      <span style="font-size: 69cqmin">{{ animal }}</span>
    </span>
  </div>
</template>
