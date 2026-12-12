import { getCleanTopWords, getNormalizedDomains } from "@/utils/recap.utils"
import type { GroupRecapResponse, PeriodDataSlice, UserStats } from "@/types"

export type SLIDE_ID =
  | "intro"
  | "volume"
  | "peak-day"
  | "rhythm"
  | "stickers"
  | "words"
  | "reactions"
  | "duets"
  | "habits"
  | "domains"
  | "finale"
  | "group-overview"
  | "group-leaders"
  | "group-duets"
  | "group-reactions"
  | "group-words"
  | "group-forwards"
  | "group-media"
  | "group-finale"
  | "dm-intro"
  | "dm-balance"
  | "dm-speed"
  | "dm-peak"
  | "dm-words"
  | "dm-stickers"
  | "dm-media"
  | "dm-finale"

export interface SlideThemeConfig {
  topHex: `#${string}`
  midHex: `#${string}`
  bottomHex: `#${string}`
  backdrop: "waves" | "arches" | "stripes" | "grid" | "rings" | "clean"
}

export const SLIDE_THEMES: Record<SLIDE_ID, SlideThemeConfig> = {
  intro: { topHex: "#1e88e5", midHex: "#1565c0", bottomHex: "#0b3b75", backdrop: "waves" },
  volume: { topHex: "#d96216", midHex: "#b4430a", bottomHex: "#692103", backdrop: "stripes" },
  "peak-day": { topHex: "#1b47d6", midHex: "#1433a6", bottomHex: "#081759", backdrop: "arches" },
  rhythm: { topHex: "#0e8f6e", midHex: "#09664f", bottomHex: "#043327", backdrop: "waves" },
  stickers: { topHex: "#7332e6", midHex: "#541eb3", bottomHex: "#2b0d61", backdrop: "clean" },
  words: { topHex: "#352ea3", midHex: "#241d78", bottomHex: "#110d42", backdrop: "grid" },
  reactions: { topHex: "#dc1d4c", midHex: "#b3123b", bottomHex: "#630921", backdrop: "rings" },
  duets: { topHex: "#a21caf", midHex: "#7e168a", bottomHex: "#4a044e", backdrop: "arches" },
  habits: { topHex: "#0280c2", midHex: "#036499", bottomHex: "#072b45", backdrop: "arches" },
  domains: { topHex: "#4136c7", midHex: "#2e2a7d", bottomHex: "#1a1747", backdrop: "grid" },
  finale: { topHex: "#122138", midHex: "#0d1829", bottomHex: "#09111f", backdrop: "clean" },
  "group-overview": {
    topHex: "#1c82de",
    midHex: "#135eb5",
    bottomHex: "#0a3670",
    backdrop: "waves"
  },
  "group-leaders": {
    topHex: "#1b47d6",
    midHex: "#1433a6",
    bottomHex: "#081759",
    backdrop: "arches"
  },
  "group-duets": {
    topHex: "#a21caf",
    midHex: "#7e168a",
    bottomHex: "#4a044e",
    backdrop: "stripes"
  },
  "group-reactions": {
    topHex: "#dc1d4c",
    midHex: "#b3123b",
    bottomHex: "#630921",
    backdrop: "rings"
  },
  "group-words": { topHex: "#c2410c", midHex: "#9a3412", bottomHex: "#431407", backdrop: "grid" },
  "group-forwards": {
    topHex: "#0f766e",
    midHex: "#0d5953",
    bottomHex: "#042f2e",
    backdrop: "waves"
  },
  "group-media": { topHex: "#7332e6", midHex: "#541eb3", bottomHex: "#2b0d61", backdrop: "clean" },
  "group-finale": { topHex: "#181d38", midHex: "#11152b", bottomHex: "#0b0e1f", backdrop: "clean" },
  "dm-intro": { topHex: "#e11d48", midHex: "#9f1239", bottomHex: "#4c0519", backdrop: "waves" },
  "dm-balance": { topHex: "#1e88e5", midHex: "#1565c0", bottomHex: "#0b3b75", backdrop: "stripes" },
  "dm-speed": { topHex: "#0e8f6e", midHex: "#09664f", bottomHex: "#043327", backdrop: "waves" },
  "dm-peak": { topHex: "#1b47d6", midHex: "#1433a6", bottomHex: "#081759", backdrop: "arches" },
  "dm-words": { topHex: "#c2410c", midHex: "#9a3412", bottomHex: "#431407", backdrop: "grid" },
  "dm-stickers": { topHex: "#7332e6", midHex: "#541eb3", bottomHex: "#2b0d61", backdrop: "clean" },
  "dm-media": { topHex: "#4338ca", midHex: "#312e81", bottomHex: "#1e1b4b", backdrop: "waves" },
  "dm-finale": { topHex: "#122138", midHex: "#0d1829", bottomHex: "#09111f", backdrop: "clean" }
}

export const SUMMARY_THEME: SlideThemeConfig = {
  topHex: "#0d192b",
  midHex: "#0a1526",
  bottomHex: "#070f1c",
  backdrop: "clean"
}

const countNotableHabits = (s: UserStats): number => {
  const checks = [
    s.consecutive_message_max >= 5,
    s.photo_count >= 5,
    s.reply_count >= 10,
    s.question_count >= 10,
    s.caps_messages >= 5,
    s.video_count >= 5,
    s.voice_count >= 3
  ]
  return checks.filter(Boolean).length
}

export const getVisiblePersonalSlides = (s: UserStats): SLIDE_ID[] => {
  const list: SLIDE_ID[] = ["intro", "volume"]
  if (s.most_active_date && s.max_messages_single_day >= 10) list.push("peak-day")
  if (s.active_days >= 2) list.push("rhythm")
  if (s.sticker_count >= 5 && (s.top_stickers?.length ?? 0) >= 1) list.push("stickers")
  if (getCleanTopWords(s.top_words, 3).length >= 3) list.push("words")
  if (s.reactions_received + s.reactions_given >= 5) list.push("reactions")
  if ((s.top_duets?.[0]?.total ?? 0) >= 5) list.push("duets")
  if (countNotableHabits(s) >= 2) list.push("habits")
  if (s.link_count >= 5 && getNormalizedDomains(s.top_domains, 2).length >= 2) {
    list.push("domains")
  }
  list.push("finale")
  return list
}

export const getVisibleGroupSlides = (g: GroupRecapResponse): SLIDE_ID[] => {
  const list: SLIDE_ID[] = ["group-overview"]
  if ((g.leaderboards?.messages?.length ?? 0) >= 2) list.push("group-leaders")
  if ((g.top_duets?.length ?? 0) >= 1) list.push("group-duets")
  if (
    g.summary.total_reactions >= 5 &&
    ((g.reaction_pairs?.length ?? 0) >= 1 || Object.keys(g.top_reactions || {}).length >= 1)
  ) {
    list.push("group-reactions")
  }
  if (getCleanTopWords(g.top_words, 3).length >= 3) list.push("group-words")
  if ((g.top_forwarded_from || []).filter((f) => f.count >= 3).length >= 2) {
    list.push("group-forwards")
  }
  const totalAudioSec =
    (g.summary.total_voice_seconds || 0) + (g.summary.total_video_message_seconds || 0)
  const hasAnyMedia =
    (g.top_stickers?.length ?? 0) >= 1 ||
    g.summary.total_stickers > 0 ||
    g.summary.total_photos > 0 ||
    g.summary.total_video > 0 ||
    g.summary.total_gifs > 0 ||
    totalAudioSec >= 60 ||
    g.summary.total_edited > 0
  if (hasAnyMedia) list.push("group-media")
  list.push("group-finale")
  return list
}

export const getVisibleDmSlides = (slice: PeriodDataSlice): SLIDE_ID[] => {
  const g = slice.group
  const list: SLIDE_ID[] = ["dm-intro", "dm-balance"]
  const hasTimelineOrSpeed =
    (g.daily_timeline?.length ?? 0) >= 2 ||
    Object.values(slice.dmMetrics?.medianReplySecondsByUser || {}).some((v) => v > 0)
  if (hasTimelineOrSpeed) list.push("dm-speed")
  if (g.peak_day && g.peak_day.count >= 5) list.push("dm-peak")
  if (getCleanTopWords(g.top_words, 3).length >= 3) list.push("dm-words")
  if ((g.top_stickers?.length ?? 0) >= 1) list.push("dm-stickers")

  const totalAudioSec =
    (g.summary.total_voice_seconds || 0) + (g.summary.total_video_message_seconds || 0)
  const hasDmMedia =
    g.summary.total_photos >= 3 ||
    g.summary.total_reactions >= 3 ||
    totalAudioSec >= 30 ||
    (slice.dmMetrics?.callsCount ?? 0) > 0
  if (hasDmMedia) list.push("dm-media")
  list.push("dm-finale")
  return list
}
