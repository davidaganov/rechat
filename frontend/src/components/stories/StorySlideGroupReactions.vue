<script setup lang="ts">
import WebApp from "@twa-dev/sdk";
import gsap from "gsap";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import AnimatedCounter from "@/components/ui/AnimatedCounter.vue";
import StickerPlayer from "@/components/ui/StickerPlayer.vue";
import UserAvatar from "@/components/ui/UserAvatar.vue";
import type { GroupReactionPair, GroupRecapResponse } from "@/types";
import { EmojiBurstEngine } from "@/utils/emojiBurst";
import type { ReactionDisplayItem } from "@/utils/recap.utils";
import { formatMemberName, formatNumber, mapReactions } from "@/utils/recap.utils";

const props = defineProps<{
  group: GroupRecapResponse;
}>();

const rootEl = ref<HTMLDivElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const chipButtons = ref<HTMLButtonElement[]>([]);

let engine: EmojiBurstEngine | null = null;
let autoBurstTimer: ReturnType<typeof setTimeout> | null = null;

const topReactions = computed(() => mapReactions(props.group.top_reactions, 4));

const parsePairEmoji = (raw: string): { stickerFile: string | null; emoji: string } => {
  if (raw.startsWith("custom_emoji:")) {
    const file = raw.slice("custom_emoji:".length);
    const isFile = file.includes("/") || /\.(tgs|webp|webm|png|jpg)$/i.test(file);
    return { stickerFile: isFile ? file : null, emoji: "✨" };
  }
  return { stickerFile: null, emoji: raw || "✨" };
};

const fanPairs = computed(() =>
  (props.group.reaction_pairs || []).slice(0, 3).map((pair: GroupReactionPair) => ({
    ...pair,
    visual: parsePairEmoji(pair.top_emoji),
  })),
);

const topReceiver = computed(() => props.group.leaderboards?.reactions_received?.[0] ?? null);
const topGiver = computed(() => props.group.leaderboards?.reactions_given?.[0] ?? null);

const burstFromElement = (emoji: string, el: HTMLElement | null | undefined, intensity = 1) => {
  if (!engine || !el) return;
  const rect = el.getBoundingClientRect();
  gsap.fromTo(el, { scale: 0.9 }, { scale: 1, duration: 0.45, ease: "elastic.out(1.2, 0.45)" });
  try {
    WebApp.HapticFeedback.impactOccurred("medium");
  } catch {
    // Ignore outside Telegram
  }
  engine.burst(emoji || "✨", rect.left + rect.width / 2, rect.top + rect.height / 2, intensity);
};

const handleChipClick = (item: ReactionDisplayItem, event: MouseEvent) => {
  burstFromElement(item.emoji, event.currentTarget as HTMLElement | null, 1.1);
};

const handlePairClick = (emoji: string, event: MouseEvent) => {
  burstFromElement(emoji, event.currentTarget as HTMLElement | null, 1.0);
};

const handleResize = () => {
  engine?.resize();
};

onMounted(() => {
  if (canvasEl.value) {
    engine = new EmojiBurstEngine(canvasEl.value);
    window.addEventListener("resize", handleResize);
  }

  if (rootEl.value) {
    const tl = gsap.timeline();
    tl.fromTo(
      rootEl.value.querySelectorAll(".anim-up"),
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" },
    );
  }

  const first = topReactions.value[0];
  if (first) {
    autoBurstTimer = setTimeout(() => {
      burstFromElement(first.emoji, chipButtons.value[0], 1.05);
    }, 480);
  }
});

onBeforeUnmount(() => {
  if (autoBurstTimer) clearTimeout(autoBurstTimer);
  window.removeEventListener("resize", handleResize);
  engine?.destroy();
  engine = null;
});
</script>

<template>
  <div ref="rootEl" class="min-h-full flex flex-col justify-between px-5 py-7">
    <canvas ref="canvasEl" class="pointer-events-none fixed inset-0 z-50" />

    <div class="anim-up pt-2 px-1">
      <div class="flex items-end justify-between gap-2">
        <div>
          <h2 class="font-display text-3xl font-black text-[#ffd1dc] tracking-tight leading-none">
            Реакции чата
          </h2>
          <p class="text-sm text-white/80 mt-1.5">Самые популярные эмоции</p>
        </div>
        <span class="font-display text-4xl font-black text-white tabular-nums leading-none">
          <AnimatedCounter :value="props.group.summary.total_reactions" />
        </span>
      </div>

      <div v-if="topReactions.length" class="flex flex-wrap gap-2.5 mt-5">
        <button
          v-for="item in topReactions"
          :key="item.key"
          ref="chipButtons"
          type="button"
          class="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/25 shadow-md"
          @click.stop="(e) => handleChipClick(item, e)"
        >
          <StickerPlayer
            v-if="item.stickerFile"
            :file="item.stickerFile"
            :emoji="item.emoji"
            size-class="w-7 h-7"
          />
          <span v-else class="text-2xl leading-none">{{ item.emoji }}</span>
          <span class="font-display text-base font-black tabular-nums">{{ item.count }}</span>
        </button>
      </div>
    </div>

    <div v-if="fanPairs.length" class="my-auto py-3 flex flex-col gap-3">
      <button
        v-for="(pair, idx) in fanPairs"
        :key="`${pair.reactor_id}-${pair.author_id}`"
        type="button"
        class="anim-up w-full text-left rounded-3xl px-4 py-3.5 flex items-center justify-between gap-2.5 shadow-lg"
        :class="idx === 0 ? 'bg-[#ffeb3b] text-[#4c0519]' : 'bg-black/25 text-white'"
        @click.stop="(e) => handlePairClick(pair.visual.emoji, e)"
      >
        <div class="flex items-center gap-2 min-w-0">
          <UserAvatar
            :user-id="pair.reactor_id"
            :name="pair.reactor_name"
            size-class="w-9 h-9"
            text-class="text-[11px]"
          />
          <span class="text-xs font-black opacity-60 shrink-0">→</span>
          <UserAvatar
            :user-id="pair.author_id"
            :name="pair.author_name"
            size-class="w-9 h-9"
            text-class="text-[11px]"
          />
          <div class="min-w-0 ml-1">
            <div class="text-xs font-bold truncate">
              {{ pair.reactor_name }} → {{ pair.author_name }}
            </div>
            <div class="text-[11px] font-semibold opacity-75">
              {{ formatNumber(pair.count) }} реакций
            </div>
          </div>
        </div>

        <div class="shrink-0">
          <StickerPlayer
            v-if="pair.visual.stickerFile"
            :file="pair.visual.stickerFile"
            :emoji="pair.visual.emoji"
            size-class="w-8 h-8"
          />
          <span v-else class="text-2xl leading-none">{{ pair.visual.emoji }}</span>
        </div>
      </button>
    </div>

    <div v-if="topReceiver || topGiver" class="anim-up grid grid-cols-2 gap-2.5 pb-1">
      <div v-if="topReceiver" class="rounded-2xl bg-black/25 p-3 flex items-center gap-2.5 min-w-0">
        <UserAvatar
          :user-id="topReceiver.user_id"
          :name="formatMemberName(topReceiver)"
          size-class="w-9 h-9"
          text-class="text-[11px]"
        />
        <div class="min-w-0">
          <div class="text-[10px] text-white/70">Собрал больше всех</div>
          <div class="text-xs font-bold truncate">{{ formatMemberName(topReceiver) }}</div>
          <div class="font-display text-xs font-extrabold text-[#ffeb3b]">
            {{ formatNumber(topReceiver.value) }}
          </div>
        </div>
      </div>

      <div v-if="topGiver" class="rounded-2xl bg-black/25 p-3 flex items-center gap-2.5 min-w-0">
        <UserAvatar
          :user-id="topGiver.user_id"
          :name="formatMemberName(topGiver)"
          size-class="w-9 h-9"
          text-class="text-[11px]"
        />
        <div class="min-w-0">
          <div class="text-[10px] text-white/70">Самый щедрый</div>
          <div class="text-xs font-bold truncate">{{ formatMemberName(topGiver) }}</div>
          <div class="font-display text-xs font-extrabold text-[#ffd1dc]">
            {{ formatNumber(topGiver.value) }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
