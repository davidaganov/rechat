export interface EmbeddedStickerAsset {
  kind: "lottie" | "image" | "video"
  data: unknown
}

export interface ChatMeta {
  id: string
  title: string
  type: string
  has_photo: boolean
  has_snapshot: boolean
  updated_at?: string
  is_admin?: boolean
  member_count?: number
}

export interface SavedChatVaultItem {
  chatId: string
  key: string
  title: string
  updatedAt?: string
  kind?: "group" | "dm"
  origin?: "uploaded" | "invited"
  peerUserId?: string
  peerName?: string
}

export interface DmParticipantInfo {
  userId: string
  name: string
  username?: string
}

export interface DmPairMetrics {
  initiationsByUser: Record<string, number>
  medianReplySecondsByUser: Record<string, number>
  nightMessagesByUser: Record<string, number>
  hourlyDistribution: number[]
  signatureWordsByUser: Record<string, Array<{ word: string; count: number }>>
  callsCount?: number
  callsTotalSeconds?: number
  callsLongestSeconds?: number
}

export interface Highlight {
  id: string
  author: string
  date: string
  kind: string
  duration?: number
  file?: string
  emoji?: string
  time?: string
  quoteHidden?: boolean
  excerpt?: string
  total: number
  reactions: Record<string, number>
  replies?: number
}
export interface PeriodDataSlice {
  specials?: Record<string, Highlight>
  highlights?: Highlight[]
  months?: Record<string, string>
  speakers?: Record<string, Array<[string, number]>>
  phrases?: Record<string, number>
  users: Record<string, UserStats>
  dailyByUser: Record<string, DailyActivityPoint[]>
  group: GroupRecapResponse
  dmMetrics?: DmPairMetrics
}

export interface ChatRecapSnapshot {
  version: number
  chatName: string
  exportChatId: string
  excerptsEnabled?: boolean
  chatKind?: "group" | "dm"
  dmParticipants?: DmParticipantInfo[]
  availableYears: number[]
  lifetime: PeriodDataSlice
  yearly: Record<string, PeriodDataSlice>
  assets: Record<string, EmbeddedStickerAsset>
}

export interface DailyActivityPoint {
  date: string
  count: number
}

export interface StickerStat {
  file: string
  emoji: string
  count: number
}

export interface UserDuetStat {
  user_id: string
  name: string
  replies_to: number
  replies_from: number
  total: number
}

export interface GroupDuetStat {
  user_a: string
  user_b: string
  name_a: string
  name_b: string
  interactions: number
}

export interface GroupReactionPair {
  reactor_id: string
  author_id: string
  reactor_name: string
  author_name: string
  count: number
  top_emoji: string
}

export interface TelegramUserInfo {
  id: number
  first_name?: string
  last_name?: string
  username?: string
  photo_url?: string
}

export interface UserStats {
  user_id: string
  username: string
  first_name: string
  total_messages: number
  total_chars: number
  avg_message_length: number
  first_message_date: string
  last_message_date: string
  total_days_in_period: number
  active_days: number
  text_messages: number
  photo_count: number
  sticker_count: number
  gif_count: number
  voice_count: number
  voice_duration_seconds: number
  video_message_count: number
  video_message_duration_seconds: number
  video_count: number
  link_count: number
  reply_count: number
  forward_count: number
  edited_count: number
  consecutive_message_max: number
  max_messages_single_day: number
  most_active_date: string
  longest_streak: number
  unique_word_count: number
  total_word_count: number
  vocabulary_richness: number
  question_count: number
  exclamation_count: number
  caps_messages: number
  emoji_count: number
  unique_emoji_count: number
  top_emojis: Record<string, number>
  reactions_given: number
  reactions_received: number
  top_reactions_given: Record<string, number>
  top_reactions_received: Record<string, number>
  wordShares?: Record<string, number>
  signature?: Record<string, number>
  phrases?: Record<string, number>
  otherHits?: Highlight[]
  best?: Highlight
  top_words: Record<string, number>
  top_domains: Record<string, number>
  top_stickers: StickerStat[]
  top_duets: UserDuetStat[]
  top_forwarded_from: Record<string, number>
  message_rank: number
  message_percentile: number
  consistency_rank: number
  consistency_percentile: number
  streak_rank: number
  streak_percentile: number
}

export interface MyRecapResponse {
  found: boolean
  db_user_id: string
  year?: number | "lifetime"
  telegram_user: TelegramUserInfo
  available_years: number[]
  stats?: UserStats
  daily_activity?: DailyActivityPoint[]
}

export interface GroupSummary {
  active_users: number
  total_messages: number
  total_chars: number
  total_words: number
  total_photos: number
  total_stickers: number
  total_gifs: number
  total_voice: number
  total_voice_seconds: number
  total_video_messages: number
  total_video_message_seconds: number
  total_video: number
  total_links: number
  total_edited: number
  total_reactions: number
  total_polls?: number
  top_poll_creator?: { user_id: string; name: string; count: number }
  core_80_writers?: number
  first_message_date: string
  last_message_date: string
}

export interface YearlyBreakdownItem {
  year: number
  active_users: number
  total_messages: number
  total_photos: number
  total_links: number
  total_reactions: number
}

export interface LeaderboardEntry {
  user_id: string
  username: string
  first_name: string
  value: number
}

export interface GroupRecapResponse {
  year: number | "lifetime"
  available_years: number[]
  summary: GroupSummary
  yearly_breakdown: YearlyBreakdownItem[]
  daily_timeline: DailyActivityPoint[]
  peak_day: DailyActivityPoint | null
  top_stickers: StickerStat[]
  top_duets: GroupDuetStat[]
  top_forwarded_from: Array<{ name: string; count: number }>
  top_words: Record<string, number>
  top_emojis: Record<string, number>
  top_reactions: Record<string, number>
  reaction_pairs: GroupReactionPair[]
  leaderboards: {
    messages: LeaderboardEntry[]
    streak: LeaderboardEntry[]
    reactions_received: LeaderboardEntry[]
    reactions_given: LeaderboardEntry[]
    vocabulary: LeaderboardEntry[]
    photos: LeaderboardEntry[]
  }
}

export interface HealthResponse {
  ok: boolean
  mode?: string
  bot_token_configured?: boolean
  db_exists?: boolean
  total_users?: number
  years?: number[]
}

export interface ExportParseProgress {
  phase: "parsing" | "stickers" | "encrypting" | "uploading"
  percent: number
  messagesProcessed: number
}

export interface MediaFileEntry {
  relativePath: string
  file: File
}

export type ExportParseInput =
  | {
      kind: "folder"
      excerpts?: boolean
      expectedKind: "group" | "dm" | "auto"
      currentUserId?: number
      resultFile: File
      mediaFiles: MediaFileEntry[]
    }
  | {
      kind: "zip"
      excerpts?: boolean
      expectedKind: "group" | "dm" | "auto"
      currentUserId?: number
      archiveFile: File
    }

export interface EncryptedSnapshotPayload {
  v: number
  iv: string
  ciphertext: string
}

export interface UploadedSnapshotMetaResponse {
  ok: boolean
  updated_at: string
  expires_in_seconds: number
}

export interface FetchedEncryptedSnapshotResponse {
  chat: ChatMeta | null
  is_admin: boolean
  snapshot: EncryptedSnapshotPayload & { updated_at: string }
}

export interface FetchedDmSnapshotResponse {
  snapshot: EncryptedSnapshotPayload & { updated_at: string }
}

export type ParsedStartParam =
  | { action: "open_with_key"; chatId: string; key: string; kind?: "group" | "dm" }
  | { action: "open_saved"; chatId: string }
  | { action: "upload"; chatId: string }
  | null

export interface RawTelegramMessage {
  id?: number | string
  type?: string
  action?: string
  date?: string
  edited?: string
  edited_unixtime?: string
  from?: string | { username?: string; first_name?: string; name?: string }
  from_id?: string
  reply_to_message_id?: number | string
  forwarded_from?: string
  saved_from?: string
  photo?: string
  video?: string
  file?: string
  media_type?: string
  sticker_emoji?: string
  duration_seconds?: number
  poll?: { question?: string; total_voters?: number }
  text?: string | Array<string | { type?: string; text?: string; href?: string }>
  text_entities?: Array<{ type?: string; text?: string; href?: string }>
  reactions?: Array<{
    type?: string
    emoji?: string
    document_id?: string | number
    count?: number
    recent?: Array<{ from_id?: string }>
  }>
}
