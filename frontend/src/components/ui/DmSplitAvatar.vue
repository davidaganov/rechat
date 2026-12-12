<script setup lang="ts">
import UserAvatar from "@/components/ui/UserAvatar.vue"

const props = withDefaults(
  defineProps<{
    chatId: string
    selfUserId?: string | number
    selfName: string
    selfPhotoUrl?: string
    peerUserId?: string | number
    peerName: string
    sizeClass?: string
  }>(),
  {
    selfUserId: "",
    selfPhotoUrl: "",
    peerUserId: "",
    sizeClass: "w-13 h-13"
  }
)
</script>

<template>
  <div
    class="relative inline-flex shrink-0 overflow-hidden rounded-full bg-black/25 shadow-md ring-2 ring-white/25 select-none"
    :class="props.sizeClass"
  >
    <div
      class="absolute inset-0"
      style="clip-path: polygon(0 0, 62% 0, 38% 100%, 0 100%)"
    >
      <UserAvatar
        :chat-id="props.chatId"
        :user-id="props.selfUserId"
        :name="props.selfName"
        :photo-url="props.selfPhotoUrl"
        size-class="w-full h-full rounded-none shadow-none -translate-x-[10%]"
        text-class="text-[11px] -translate-x-[14%]"
      />
    </div>

    <div
      class="absolute inset-0"
      style="clip-path: polygon(62% 0, 100% 0, 100% 100%, 38% 100%)"
    >
      <UserAvatar
        :chat-id="props.chatId"
        :user-id="props.peerUserId"
        :name="props.peerName"
        size-class="w-full h-full rounded-none shadow-none translate-x-[10%]"
        text-class="text-[11px] translate-x-[14%]"
      />
    </div>

    <svg
      class="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line
        x1="62"
        y1="0"
        x2="38"
        y2="100"
        stroke="rgba(255,255,255,0.6)"
        stroke-width="3"
      />
    </svg>
  </div>
</template>
