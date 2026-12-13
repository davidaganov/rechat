<script setup lang="ts">
import UserAvatar from "@/components/ui/UserAvatar.vue"
import { Crown, LocateFixed, X, Play, Pause, RotateCcw } from "@lucide/vue"
import { SliderRoot, SliderTrack, SliderRange, SliderThumb } from "reka-ui"

import { activeChatId } from "@/services/chatVault.service"
import { isLocalChat } from "@/services/localRecaps"
import { ref, onMounted, onBeforeUnmount } from "vue"
import { useI18n } from "vue-i18n"
import { createBattle } from "@/utils/battle"
import { recapService } from "@/services/recap.service"
import type { PeriodDataSlice } from "@/types"
const props = defineProps<{
  slice: PeriodDataSlice
  me: string
  selfPhotoUrl?: string
  chatId: string
}>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const dateFormat = new Intl.DateTimeFormat(locale.value, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC"
})
const canvas = ref<HTMLCanvasElement>()
const speed = ref(1),
  playing = ref(true),
  position = ref(0),
  focus = ref(false)
let width = 360,
  height = 480
let battle = createBattle(props.slice, props.me)
const date = ref("")
const leaders = ref<{ id: string; name: string; count: number }[]>([])
let observer: ResizeObserver
const resize = () => {
  const el = canvas.value
  if (!el || !el.clientWidth || !el.clientHeight) return
  const w = el.clientWidth,
    h = el.clientHeight
  const scale = Math.min(Math.sqrt((w * h) / (360 * 480)), Math.min(w, h) / 250)
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  el.width = Math.round(w * pixelRatio)
  el.height = Math.round(h * pixelRatio)
  if (width !== w / scale || height !== h / scale) {
    width = w / scale
    height = h / scale
    battle = createBattle(props.slice, props.me, width, height)
  }
  draw()
}
const avatars = new Map<string, HTMLImageElement>()
let raf = 0,
  last = 0,
  elapsed = 0
const chatId = props.chatId || activeChatId.value
const requested = new Set<string>()
const pending: string[] = []
let loading = 0
const resolvePhoto = async (id: string) => {
  const image = new Image()
  image.crossOrigin = "anonymous"
  if (id === props.me && props.selfPhotoUrl) {
    image.src = props.selfPhotoUrl
    await image.decode().catch(() => {})
  }
  if (!image.naturalWidth && chatId && !isLocalChat(chatId)) {
    const url = await recapService.fetchAvatarObjectUrl("member", chatId, id)
    if (!url || disposed) return
    image.src = url
    await image.decode()
  }
  if (disposed || !image.naturalWidth) return
  avatars.set(id, image)
  if (!playing.value) draw()
}
const pump = () => {
  while (!disposed && loading < 4 && pending.length) {
    const id = pending.shift()!
    loading++
    void resolvePhoto(id)
      .catch(() => {})
      .finally(() => {
        loading--
        pump()
      })
  }
}
const load = (id: string) => {
  if (requested.has(id)) return
  requested.add(id)
  if ((!chatId || isLocalChat(chatId)) && !(id === props.me && props.selfPhotoUrl)) return
  pending.push(id)
  pump()
}

const winners = ref<{ id: string; name: string }[]>([])
const crown = ref<HTMLElement>()
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
let holder = "",
  fromX = 0,
  fromY = 0,
  x = 0,
  y = 0,
  flight = 0
const moveCrown = (leader: ReturnType<typeof battle.advance>["leaders"][number] | undefined) => {
  const el = crown.value
  if (!el) return
  if (!leader) {
    holder = ""
    el.style.visibility = "hidden"
    return
  }
  const scale = el.parentElement!.clientWidth / width
  const tx = Math.max(21, Math.min(width * scale - 21, leader.x * scale))
  const ty = Math.max(21, (leader.y - leader.r * 0.84) * scale - 9)
  if (holder !== leader.id) {
    fromX = x
    fromY = y
    flight = holder && !reduced.matches ? position.value : position.value - 28
    holder = leader.id
  }
  const t = Math.min(1, Math.max(0, (position.value - flight) / 28))
  const ease = t * t * (3 - 2 * t)
  const arc = 4 * t * (1 - t)
  x = fromX + (tx - fromX) * ease
  y = Math.max(20, fromY + (ty - fromY) * ease - arc * Math.min(92, height * scale * 0.21))
  el.style.visibility = "visible"
  el.style.transform =
    "translate3d(" +
    (x - 18) +
    "px," +
    (y - 18) +
    "px,0) rotate(" +
    (-10 + arc * 25) +
    "deg) scale(" +
    (1 + arc * 0.36) +
    ")"
}
const draw = () => {
  const c = canvas.value?.getContext("2d")
  if (!c) return
  const state = battle.advance(position.value)
  moveCrown(state.leaders[0])
  if (state.winners.length || winners.value.length) winners.value = state.winners
  if (date.value !== state.date) {
    date.value = state.date
    leaders.value = state.leaders.map(({ id, name, count }) => ({ id, name, count }))
  }
  c.setTransform(c.canvas.width / width, 0, 0, c.canvas.height / height, 0, 0)
  c.textAlign = "center"
  const bg = c.createRadialGradient(
    width / 2,
    height * 0.45,
    10,
    width / 2,
    height * 0.45,
    Math.hypot(width, height) * 0.55
  )
  bg.addColorStop(0, "#26316a")
  bg.addColorStop(1, "#101638")
  c.fillStyle = bg
  c.fillRect(0, 0, width, height)
  c.fillStyle = "#c7dbff24"
  for (let x = 0; x < width; x += 20)
    for (let y = 0; y < height; y += 20) c.fillRect(x, y, 1.6, 1.6)
  const disc = (x: number, y: number, r: number, color: string) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  for (const a of state.actors) {
    if (a.r < 1) continue
    load(a.id)
    const r = a.r
    c.save()
    c.translate(a.x, a.y)
    if (focus.value && a.id !== props.me) c.globalAlpha = 0.2
    const wobble = 0.024 * Math.sin(position.value * 0.062 + a.x * 0.04)
    c.rotate(a.axis)
    c.scale(1 - a.squeeze + wobble, 1 + a.squeeze - wobble)
    c.rotate(-a.axis)
    if (a.id === props.me) disc(0, 0, r + 2, "#fff")
    disc(0, 2, r, "#08092066")
    disc(0, 0, r, a.color)
    const image = avatars.get(a.id)
    if (image?.naturalWidth) {
      c.save()
      c.beginPath()
      c.arc(0, 0, r * 0.89, 0, Math.PI * 2)
      c.clip()
      const side = Math.min(image.naturalWidth, image.naturalHeight)
      c.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        -r * 0.89,
        -r * 0.89,
        r * 1.78,
        r * 1.78
      )
      c.restore()
    } else {
      for (const side of [-1, 1]) {
        const x = side * r * 0.235,
          y = -r * 0.14
        disc(x, y, r * 0.195, "white")
        disc(x + r * 0.065 * Math.tanh(a.vx), y + r * 0.065 * Math.tanh(a.vy), r * 0.114, "#141239")
      }
      c.beginPath()
      c.arc(0, r * 0.05, r * 0.15, 0.3, Math.PI - 0.3)
      c.lineWidth = r * 0.055
      c.lineCap = "round"
      c.strokeStyle = "#141239"
      c.stroke()
    }
    const shine = c.createLinearGradient(0, -r, 0, r)
    shine.addColorStop(0, "#ffffff70")
    shine.addColorStop(0.32, "#ffffff00")
    shine.addColorStop(0.72, "#160b5300")
    shine.addColorStop(1, "#160b5366")
    c.fillStyle = shine
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
    disc(-r * 0.42, -r * 0.63, r * 0.09, "#ffffffaa")
    if (a.pulse > 0.05) {
      c.strokeStyle = "rgba(255,255,255," + a.pulse * 0.55 + ")"
      c.lineWidth = 2
      c.stroke()
    }
    c.restore()
    if (r >= 19 && (!focus.value || a.id === props.me)) {
      c.font = "800 " + Math.min(14, r * 0.46) + "px Onest,sans-serif"
      const name = Array.from(a.name).slice(0, 12).join("")
      const w = Math.min(r * 1.86, c.measureText(name).width + 12)
      const y = a.y + r * 0.63
      c.fillStyle = "#090c2be6"
      c.beginPath()
      c.roundRect(a.x - w / 2, y - 9, w, 18, 9)
      c.fill()
      c.fillStyle = "#fff"
      c.fillText(name, a.x, y + 4, w - 8)
    }
  }
}
let disposed = false
const frame = (now: number) => {
  if (playing.value) {
    elapsed += Math.min(120, now - last) * speed.value
    if (elapsed >= 1000 / 60) {
      const ticks = Math.floor((elapsed * 60) / 1000)
      elapsed -= (ticks * 1000) / 60
      position.value = Math.min(battle.frames, position.value + ticks)
      draw()
      if (position.value === battle.frames) {
        playing.value = false
      }
    }
  }
  last = now
  raf = requestAnimationFrame(frame)
}
const play = () => {
  if (position.value === battle.frames) {
    position.value = 0
    holder = ""
    focus.value = false
    draw()
  }
  playing.value = !playing.value
}
const find = () => {
  focus.value = !focus.value
  draw()
}
const seek = (values: number[] | undefined) => {
  if (!values?.length) return
  holder = ""
  position.value = values[0]
  playing.value = false
  draw()
}
onMounted(() => {
  if (props.slice.users[props.me]) load(props.me)
  resize()
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value!)
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  observer.disconnect()
})
</script>
<template>
  <section
    class="arena absolute inset-0 flex flex-col bg-[#0c1129] text-white"
    @pointerdown.stop
    @pointerup.stop
  >
    <div class="relative flex h-12 shrink-0 items-center justify-center text-base font-bold">
      <time
        v-if="date"
        :datetime="date"
      >
        {{ dateFormat.format(new Date(date)) }}
      </time>
      <button
        class="absolute right-2 grid size-10 place-items-center rounded-full active:bg-white/10"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <X class="size-5" />
      </button>
    </div>
    <div class="field relative min-h-0 flex-1 overflow-hidden">
      <canvas
        ref="canvas"
        class="absolute inset-0 size-full"
      />
      <div
        ref="crown"
        aria-hidden="true"
        class="pointer-events-none absolute top-0 left-0 size-9 text-yellow-300 drop-shadow-md"
        :class="{ 'opacity-0': winners.length }"
      >
        <Crown
          class="size-full fill-yellow-300 stroke-[#6c390b]"
          :stroke-width="1.3"
        />
      </div>
      <div
        v-if="winners.length"
        class="finish absolute inset-0 flex items-center justify-center overflow-hidden text-center"
        role="status"
      >
        <div
          aria-hidden="true"
          class="rays absolute"
        ></div>
        <i
          v-for="n in 32"
          :key="n"
          aria-hidden="true"
          class="confetti absolute"
          :style="{
            left: ((n * 37) % 100) + '%',
            top: ((n * 61) % 100) + '%',
            background: ['#ffed62', '#ff89b9', '#5cf6dc', '#bda2ff'][n % 4],
            animationDelay: n * 13 + 'ms',
            rotate: n * 47 + 'deg'
          }"
        />
        <div class="victory relative flex w-full flex-col items-center px-5">
          <div class="font-display text-sm font-bold text-yellow-200">
            {{ t(winners.length === 1 ? "extra.battleWinner" : "extra.battleTie") }}
          </div>
          <div class="portraits relative flex justify-center -space-x-4">
            <UserAvatar
              v-for="p in winners.slice(0, 3)"
              :key="p.id"
              :user-id="p.id"
              :name="p.name"
              :photo-url="p.id === me ? selfPhotoUrl : ''"
              :chat-id="chatId"
              size-class="portrait size-[var(--diameter)] ring-4 ring-yellow-300 shadow-xl"
              text-class="text-4xl"
            />
            <Crown
              class="gold absolute left-1/2 -translate-x-1/2 -rotate-12 fill-yellow-300 text-yellow-100 drop-shadow-lg"
            />
          </div>
          <div class="champ font-display max-w-full truncate font-black">
            {{
              winners
                .slice(0, 3)
                .map((p) => p.name)
                .join(" · ")
            }}{{ winners.length > 3 ? " +" + (winners.length - 3) : "" }}
          </div>
          <div
            class="score font-display -rotate-3 rounded-full bg-yellow-300 px-6 font-black text-[#161234]"
          >
            {{ leaders[0]?.count.toLocaleString(locale) }}
          </div>
          <div class="text-xs font-semibold text-white/85">{{ t("extra.window") }}</div>
        </div>
      </div>
    </div>
    <div class="mx-auto w-full max-w-lg px-4 pt-3 pb-2">
      <div
        v-if="leaders.length"
        class="flex gap-2"
        :aria-label="t('extra.window')"
      >
        <div
          v-for="(a, i) in leaders"
          :key="a.id"
          class="min-w-0 flex-1 rounded-2xl px-2 py-2 text-center"
          :class="i === 0 ? 'bg-[#ffea56] text-[#15133a]' : 'bg-[#202746]'"
        >
          <div class="truncate text-xs font-bold">{{ i + 1 }}. {{ a.name }}</div>
          <div class="font-display text-base font-bold tabular-nums">{{ a.count }}</div>
        </div>
      </div>
      <SliderRoot
        :model-value="[position]"
        :max="battle.frames"
        class="relative flex h-9 w-full touch-none items-center"
        @update:model-value="seek"
      >
        <SliderTrack class="relative h-1 grow rounded-full bg-white/20">
          <SliderRange class="absolute h-full rounded-full bg-sky-300" />
        </SliderTrack>
        <SliderThumb
          :aria-label="t('common.period')"
          class="block size-3.5 rounded-full bg-white shadow-lg ring-4 ring-white/10"
        />
      </SliderRoot>
      <div class="flex items-center justify-between gap-2 text-sm font-bold">
        <button
          class="grid size-12 shrink-0 place-items-center rounded-full bg-white text-[#101634] active:scale-95"
          :aria-label="
            t(
              winners.length
                ? 'extra.battleReplay'
                : playing
                  ? 'stories.pauseAria'
                  : 'stories.resumeAria'
            )
          "
          @click="play"
        >
          <Pause
            v-if="playing"
            class="size-5 fill-current"
          />
          <RotateCcw
            v-else-if="position === battle.frames"
            class="size-5"
          />
          <Play
            v-else
            class="size-5 fill-current"
          />
        </button>
        <div class="flex max-w-44 flex-1 rounded-full bg-white/8 p-1">
          <button
            v-for="s in [1, 2, 4]"
            :key="s"
            :aria-pressed="speed === s"
            class="h-9 flex-1 rounded-full transition-colors"
            :class="speed === s ? 'bg-sky-300 text-[#0c1129]' : 'text-white/75'"
            @click="speed = s"
          >
            {{ s }}×
          </button>
        </div>
        <button
          :disabled="!!winners.length"
          :aria-pressed="focus"
          class="flex h-11 items-center gap-1.5 rounded-full px-3 transition-colors"
          :class="focus ? 'bg-yellow-300 text-[#0c1129]' : 'bg-white/8'"
          @click="find"
        >
          <LocateFixed class="size-4" />
          {{ t("common.you") }}
        </button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.arena {
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}

.field {
  container-type: size;
}
.finish {
  background: radial-gradient(ellipse, #5529bcec, #131337f5);
  backdrop-filter: blur(6px);
}
.rays {
  width: 160cqmax;
  aspect-ratio: 1;
  background: repeating-conic-gradient(#ffffff10 0deg 9deg, transparent 9deg 20deg);
  mask-image: radial-gradient(black, transparent 68%);
}
.victory {
  gap: min(3cqh, 14px);
  --diameter: min(28cqh, 26cqw, 126px);
}
.portraits {
  margin-top: min(10cqh, 48px);
}
.gold {
  width: calc(var(--diameter) * 0.62);
  height: auto;
  top: calc(var(--diameter) * -0.44);
}
.champ {
  font-size: min(8cqw, 7cqh);
  text-shadow: 0 4px #27104b;
}
.score {
  font-size: min(8cqh, 10cqw);
  box-shadow: 0 5px #b86331;
}
.confetti {
  width: 5px;
  height: 12px;
  border-radius: 2px;
}
@container (height < 280px) {
  .victory {
    gap: 3px;
    --diameter: 21cqh;
  }
  .portraits {
    margin-top: 8cqh;
  }
  .champ,
  .score {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .finish {
    animation: reveal 0.36s both;
  }
  .victory {
    animation: win 0.64s 0.08s cubic-bezier(0.2, 0.9, 0.26, 1.24) both;
  }
  .rays {
    animation: spin 48s linear infinite;
  }
  .confetti {
    animation: fall 2.6s ease-out both;
  }
}
@keyframes reveal {
  from {
    opacity: 0;
  }
}
@keyframes win {
  from {
    opacity: 0;
    transform: translateY(24px) scale(0.68);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes fall {
  from {
    transform: translateY(-70cqh) rotate(0);
    opacity: 0;
  }
  30% {
    opacity: 1;
  }
  to {
    transform: translateY(8cqh) rotate(320deg);
    opacity: 0.68;
  }
}
</style>
