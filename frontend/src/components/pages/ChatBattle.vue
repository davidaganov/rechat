<script setup lang="ts">
import { Circle, Square, Download, TriangleAlert, X, Play, Pause, RotateCcw } from "@lucide/vue"
import { SliderRoot, SliderTrack, SliderRange, SliderThumb } from "reka-ui"

import { botName } from "@/utils/bot"
import { ref, onMounted, onBeforeUnmount } from "vue"
import { useI18n } from "vue-i18n"
import { createBattle } from "@/utils/battle"
import { recapService } from "@/services/recap.service"
import type { PeriodDataSlice } from "@/types"
const props = defineProps<{ slice: PeriodDataSlice; me: string; chatId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const canvas = ref<HTMLCanvasElement>()
const speed = ref(1),
  playing = ref(true),
  position = ref(0),
  focus = ref(false)
const battle = createBattle(props.slice, props.me)
const avatars = new Map<string, HTMLImageElement>()
let raf = 0,
  last = 0,
  elapsed = 0
const load = (id: string) => {
  if (avatars.has(id) || avatars.size >= 64) return
  const image = new Image()
  avatars.set(id, image)
  void recapService
    .fetchAvatarObjectUrl("member", props.chatId, id)
    .then((url) => {
      if (url) image.src = url
    })
    .catch(() => {})
}
const draw = () => {
  const c = canvas.value?.getContext("2d")
  if (!c) return
  const state = battle.advance(position.value)
  c.setTransform(2, 0, 0, 2, 0, 0)
  const bg = c.createRadialGradient(180, 285, 0, 180, 285, 310)
  bg.addColorStop(0, "#192652")
  bg.addColorStop(1, "#070a20")
  c.fillStyle = bg
  c.fillRect(0, 0, 360, 600)
  c.textAlign = "center"
  c.fillStyle = "white"
  c.font = "bold 21px sans-serif"
  c.fillText(state.date, 180, 30)
  c.save()
  c.translate(0, 45)
  for (const a of state.actors) {
    load(a.id)
    const r = a.r
    c.save()
    c.translate(a.x, a.y)
    if (focus.value && a.id !== props.me) c.globalAlpha = 0.18
    c.fillStyle = a.color
    c.strokeStyle = a.id === props.me ? "#ffed70" : a.color
    c.lineWidth = a.id === props.me ? 3 : 1
    for (let i = 0; i < 6; i++) {
      const k = (i * Math.PI) / 3 + position.value * 0.02
      const d = r * (1 + a.pulse * 0.9)
      c.beginPath()
      c.arc(Math.cos(k) * d, Math.sin(k) * d, 2, 0, Math.PI * 2)
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.save()
    c.clip()
    const image = avatars.get(a.id)
    if (image?.naturalWidth) c.drawImage(image, -r, -r, r * 2, r * 2)
    const shade = c.createLinearGradient(0, -r, 0, r)
    shade.addColorStop(0, "#ffffff55")
    shade.addColorStop(0.5, "#00000000")
    shade.addColorStop(1, "#000000aa")
    c.fillStyle = shade
    c.fillRect(-r, -r, r * 2, r * 2)
    c.font = "bold " + Math.min(14, r * 0.65) + "px sans-serif"
    c.fillStyle = "white"
    c.shadowColor = "black"
    c.shadowBlur = 4
    c.fillText(r < 19 ? a.name.slice(0, 2) : a.name.split(" ")[0], 0, r * 0.32, r * 1.72)
    c.restore()
    c.restore()
  }
  c.restore()
  state.leaders.forEach((a, i) => {
    c.fillStyle = a.color
    c.font = "bold 13px sans-serif"
    c.fillText(i + 1 + ". " + a.name, 60 + i * 120, 549, 108)
    c.fillStyle = "white"
    c.fillText(String(a.count), 60 + i * 120, 566)
  })
  c.font = "11px sans-serif"
  c.fillStyle = "#bbcbee"
  c.fillText(t("extra.window") + "  ·  @" + botName, 180, 591)
}
const videoSupported =
  typeof MediaRecorder !== "undefined" &&
  typeof HTMLCanvasElement.prototype.captureStream === "function"
const recording = ref(false)
const download = ref("")
const failed = ref(false)
let recorder: MediaRecorder | undefined
let disposed = false
const stop = () => {
  if (recorder?.state === "recording") recorder.stop()
}
const record = () => {
  if (recording.value) {
    stop()
    return
  }
  const el = canvas.value
  if (!el) return
  const chunks: Blob[] = []
  let stream: MediaStream | undefined
  try {
    failed.value = false
    if (download.value) URL.revokeObjectURL(download.value)
    download.value = ""
    stream = el.captureStream(30)
    const session = new MediaRecorder(
      stream,
      MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
        ? { mimeType: "video/webm;codecs=vp8" }
        : {}
    )
    recorder = session
    session.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    session.onerror = () => {
      failed.value = true
      stop()
    }
    session.onstop = () => {
      stream?.getTracks().forEach((track) => track.stop())
      recording.value = false
      if (!disposed && chunks.length)
        download.value = URL.createObjectURL(new Blob(chunks, { type: session.mimeType }))
    }
    position.value = 0
    elapsed = 0
    playing.value = true
    draw()
    session.start(500)
    recording.value = true
  } catch {
    failed.value = true
    stream?.getTracks().forEach((track) => track.stop())
  }
}
const frame = (now: number) => {
  if (playing.value) {
    elapsed += Math.min(120, now - last) * speed.value
    if (elapsed >= 1000 / 30) {
      const ticks = Math.floor((elapsed * 30) / 1000)
      elapsed -= (ticks * 1000) / 30
      position.value = Math.min(battle.frames, position.value + ticks)
      draw()
      if (position.value === battle.frames) {
        playing.value = false
        stop()
      }
    }
  }
  last = now
  raf = requestAnimationFrame(frame)
}
const play = () => {
  if (position.value === battle.frames) position.value = 0
  playing.value = !playing.value
}
const find = () => {
  focus.value = !focus.value
  draw()
}
const seek = (values: number[] | undefined) => {
  if (!values?.length) return
  position.value = values[0]
  playing.value = false
  draw()
}
onMounted(() => {
  draw()
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  stop()
  if (download.value) URL.revokeObjectURL(download.value)
})
</script>
<template>
  <section
    class="absolute inset-0 z-50 flex flex-col items-center bg-[#070a20] p-3 text-white"
    @pointerdown.stop
    @pointerup.stop
  >
    <header class="flex w-full max-w-md items-center justify-between">
      <b class="font-display text-sm">{{ t("extra.battle") }}</b>
      <button
        v-if="videoSupported"
        class="rounded-full bg-white/10 px-2 py-1 text-xs"
        @click="record"
      >
        <Square
          v-if="recording"
          class="inline size-3 fill-current"
        />
        <Circle
          v-else
          class="inline size-3 fill-red-500 text-red-500"
        />
        {{ recording ? "Stop recording" : "Record video" }}
      </button>
      <a
        v-if="download"
        :href="download"
        :download="recorder?.mimeType.includes('mp4') ? 'rechat.mp4' : 'rechat.webm'"
        class="text-sm"
      >
        <Download class="inline size-4" />
        {{ t("extra.video_file") }}
      </a>
      <TriangleAlert
        v-if="failed"
        class="size-4"
      />
      <button
        class="p-2"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <X class="size-5" />
      </button>
    </header>
    <canvas
      ref="canvas"
      width="720"
      height="1200"
      class="min-h-0 w-full flex-1 object-contain"
    />
    <SliderRoot
      :model-value="[position]"
      :max="battle.frames"
      :disabled="recording"
      class="relative my-2 flex h-8 w-full max-w-md touch-none items-center"
      @update:model-value="seek"
    >
      <SliderTrack class="relative h-1.5 grow rounded-full bg-white/20">
        <SliderRange class="absolute h-full rounded-full bg-sky-400" />
      </SliderTrack>
      <SliderThumb
        :aria-label="t('common.period')"
        class="block size-4 rounded-full bg-white shadow-lg"
      />
    </SliderRoot>
    <div class="flex items-center gap-2 pb-3 text-sm">
      <button
        class="rounded-full bg-white px-4 py-2 text-black"
        :aria-label="t(playing ? 'stories.pauseAria' : 'stories.resumeAria')"
        @click="play"
      >
        <Pause
          v-if="playing"
          class="size-4 fill-current"
        />
        <RotateCcw
          v-else-if="position === battle.frames"
          class="size-4"
        />
        <Play
          v-else
          class="size-4 fill-current"
        />
      </button>
      <button
        v-for="s in [1, 2, 4]"
        :key="s"
        class="rounded-full bg-white/10 p-2"
        :class="speed === s ? 'ring-2' : ''"
        @click="speed = s"
      >
        {{ s }}×
      </button>
      <button
        class="rounded-full bg-yellow-300 px-3 py-2 text-black"
        @click="find"
      >
        {{ t("common.you") }}
      </button>
    </div>
  </section>
</template>
