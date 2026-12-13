import { weight } from "@/utils/exportText"
import type {
  DailyActivityPoint,
  GroupDuetStat,
  GroupReactionPair,
  GroupRecapResponse,
  Highlight,
  LeaderboardEntry,
  PeriodDataSlice,
  StickerStat,
  UserDuetStat,
  UserStats,
  YearlyBreakdownItem
} from "@/types"

export interface UserAccumulator {
  userId: string
  username: string
  firstName: string
  totalMessages: number
  totalChars: number
  textMessages: number
  photoCount: number
  stickerCount: number
  gifCount: number
  voiceCount: number
  voiceDurationSeconds: number
  videoMessageCount: number
  videoMessageDurationSeconds: number
  videoCount: number
  linkCount: number
  replyCount: number
  forwardCount: number
  editedCount: number
  consecutiveMax: number
  questionCount: number
  exclamationCount: number
  capsMessages: number
  totalWordCount: number
  emojiCount: number
  dailyActivity: Map<string, number>
  hits?: Highlight[]
  phrases: Map<string, number>
  wordFreq: Map<string, number>
  emojiUsage: Map<string, number>
  reactionsGiven: Map<string, number>
  reactionsReceived: Map<string, number>
  domains: Map<string, number>
  stickers: Map<string, number>
  repliedTo: Map<string, number>
  repliedFrom: Map<string, number>
  forwardedFrom: Map<string, number>
}

export interface PeriodAccumulator {
  users: Map<string, UserAccumulator>
  months: Map<string, Map<string, number>>
  specials: Record<string, Highlight>
  responders: Map<string, string | Set<string>>
  highlights: Highlight[]
  duets: Map<string, number>
  reactionPairs: Map<string, Map<string, number>>
  pollCount: number
  pollCreators: Map<string, number>
}

export const incMap = (map: Map<string, number>, key: string, delta = 1): void => {
  map.set(key, (map.get(key) ?? 0) + delta)
}

export const topMapEntries = (map: Map<string, number>, limit: number): Record<string, number> => {
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
  const out: Record<string, number> = {}
  for (const [k, v] of sorted) out[k] = v
  return out
}

export const createUserAcc = (userId: string): UserAccumulator => ({
  userId,
  username: "",
  firstName: "",
  totalMessages: 0,
  totalChars: 0,
  textMessages: 0,
  photoCount: 0,
  stickerCount: 0,
  gifCount: 0,
  voiceCount: 0,
  voiceDurationSeconds: 0,
  videoMessageCount: 0,
  videoMessageDurationSeconds: 0,
  videoCount: 0,
  linkCount: 0,
  replyCount: 0,
  forwardCount: 0,
  editedCount: 0,
  consecutiveMax: 0,
  questionCount: 0,
  exclamationCount: 0,
  capsMessages: 0,
  totalWordCount: 0,
  emojiCount: 0,
  dailyActivity: new Map(),
  phrases: new Map(),
  wordFreq: new Map(),
  emojiUsage: new Map(),
  reactionsGiven: new Map(),
  reactionsReceived: new Map(),
  domains: new Map(),
  stickers: new Map(),
  repliedTo: new Map(),
  repliedFrom: new Map(),
  forwardedFrom: new Map()
})

export const createPeriodAcc = (): PeriodAccumulator => ({
  users: new Map(),
  months: new Map(),
  specials: {},
  responders: new Map(),
  highlights: [],
  duets: new Map(),
  reactionPairs: new Map(),
  pollCount: 0,
  pollCreators: new Map()
})

const computeLongestStreak = (sortedDates: string[]): number => {
  if (!sortedDates.length) return 0
  let longest = 1
  let current = 1
  let prevDay = Date.parse(`${sortedDates[0]}T00:00:00Z`)
  for (let i = 1; i < sortedDates.length; i += 1) {
    const curDay = Date.parse(`${sortedDates[i]}T00:00:00Z`)
    const diffDays = Math.round((curDay - prevDay) / 86400000)
    if (diffDays === 1) {
      current += 1
      if (current > longest) longest = current
    } else if (diffDays > 1) {
      current = 1
    }
    prevDay = curDay
  }
  return longest
}

const daysBetweenInclusive = (firstDate: string, lastDate: string): number => {
  if (!firstDate || !lastDate) return 1
  const a = Date.parse(`${firstDate}T00:00:00Z`)
  const b = Date.parse(`${lastDate}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1
  return Math.max(1, Math.round((b - a) / 86400000) + 1)
}

const buildLeaderboard = (
  users: UserStats[],
  selector: (u: UserStats) => number,
  limit = 10
): LeaderboardEntry[] =>
  users
    .filter((u) => selector(u) > 0)
    .sort((a, b) => selector(b) - selector(a))
    .slice(0, limit)
    .map((u) => ({
      user_id: u.user_id,
      username: u.username,
      first_name: u.first_name,
      value: selector(u)
    }))

export const serializePeriodSlice = (params: {
  period: PeriodAccumulator
  yearValue: number | "lifetime"
  availableYears: number[]
  yearlyBreakdown: YearlyBreakdownItem[]
  resolveName: (userId: string) => string
}): PeriodDataSlice => {
  const { period, yearValue, availableYears, yearlyBreakdown, resolveName } = params
  const usersOut: Record<string, UserStats> = {}
  const dailyByUser: Record<string, DailyActivityPoint[]> = {}
  const groupDailyMap = new Map<string, number>()
  const groupStickerMap = new Map<string, StickerStat>()
  const groupWordsMap = new Map<string, number>()
  const groupEmojisMap = new Map<string, number>()
  const groupReactionsMap = new Map<string, number>()
  const groupForwardsMap = new Map<string, number>()

  const allPhrases = new Map<string, number>()
  for (const u of period.users.values()) {
    for (const [w, n] of u.wordFreq) incMap(groupWordsMap, w, n)
    for (const [w, n] of u.phrases) if (n >= 2) incMap(allPhrases, w, n)
  }
  const ranked = (m: Map<string, number>) =>
    Object.fromEntries([...m].sort(([a, x], [b, y]) => weight(b) * y - weight(a) * x).slice(0, 40))
  let activeUsersCount = 0
  let totalMessages = 0
  let totalChars = 0
  let totalWords = 0
  let totalPhotos = 0
  let totalStickers = 0
  let totalGifs = 0
  let totalVoice = 0
  let totalVoiceSeconds = 0
  let totalVideoMessages = 0
  let totalVideoMessageSeconds = 0
  let totalVideo = 0
  let totalLinks = 0
  let totalEdited = 0
  let totalReactions = 0
  let minDate = ""
  let maxDate = ""

  const tempUsers: UserStats[] = []

  for (const acc of period.users.values()) {
    if (acc.totalMessages <= 0) continue
    activeUsersCount += 1

    const sortedDates = [...acc.dailyActivity.keys()].sort()
    const firstDate = sortedDates[0] || ""
    const lastDate = sortedDates[sortedDates.length - 1] || ""
    if (firstDate && (!minDate || firstDate < minDate)) minDate = firstDate
    if (lastDate && (!maxDate || lastDate > maxDate)) maxDate = lastDate

    let mostActiveDate = ""
    let maxSingleDay = 0
    dailyByUser[acc.userId] = sortedDates.map((date) => {
      const count = acc.dailyActivity.get(date) ?? 0
      incMap(groupDailyMap, date, count)
      if (count > maxSingleDay) {
        maxSingleDay = count
        mostActiveDate = date
      }
      return { date, count }
    })

    const reactionsGivenTotal = [...acc.reactionsGiven.values()].reduce((a, b) => a + b, 0)
    const reactionsReceivedTotal = [...acc.reactionsReceived.values()].reduce((a, b) => a + b, 0)

    const topStickers: StickerStat[] = [...acc.stickers.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, count]) => {
        const sep = k.lastIndexOf("|")
        const file = sep >= 0 ? k.slice(0, sep) : k
        const emoji = sep >= 0 ? k.slice(sep + 1) : "✨"
        const existing = groupStickerMap.get(file)
        if (existing) existing.count += count
        else groupStickerMap.set(file, { file, emoji, count })
        return { file, emoji, count }
      })

    const partnerIds = new Set([...acc.repliedTo.keys(), ...acc.repliedFrom.keys()])
    const topDuets: UserDuetStat[] = [...partnerIds]
      .map((pid) => {
        const repliesTo = acc.repliedTo.get(pid) ?? 0
        const repliesFrom = acc.repliedFrom.get(pid) ?? 0
        return {
          user_id: pid,
          name: resolveName(pid),
          replies_to: repliesTo,
          replies_from: repliesFrom,
          total: repliesTo + repliesFrom
        }
      })
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 15)

    const topWords = ranked(acc.wordFreq)
    const topEmojis = topMapEntries(acc.emojiUsage, 10)
    const topReactionsReceived = topMapEntries(acc.reactionsReceived, 10)
    const topReactionsGiven = topMapEntries(acc.reactionsGiven, 10)
    const topDomains = topMapEntries(acc.domains, 10)
    const topForwarded = topMapEntries(acc.forwardedFrom, 5)

    for (const [e, c] of Object.entries(topEmojis)) incMap(groupEmojisMap, e, c)
    for (const [r, c] of Object.entries(topReactionsReceived)) incMap(groupReactionsMap, r, c)
    for (const [f, c] of acc.forwardedFrom) incMap(groupForwardsMap, f, c)

    const uniqueWordCount = acc.wordFreq.size
    totalMessages += acc.totalMessages
    totalChars += acc.totalChars
    totalWords += acc.totalWordCount
    totalPhotos += acc.photoCount
    totalStickers += acc.stickerCount
    totalGifs += acc.gifCount
    totalVoice += acc.voiceCount
    totalVoiceSeconds += acc.voiceDurationSeconds
    totalVideoMessages += acc.videoMessageCount
    totalVideoMessageSeconds += acc.videoMessageDurationSeconds
    totalVideo += acc.videoCount
    totalLinks += acc.linkCount
    totalEdited += acc.editedCount
    totalReactions += reactionsGivenTotal

    tempUsers.push({
      user_id: acc.userId,
      username: acc.username,
      first_name: acc.firstName,
      total_messages: acc.totalMessages,
      total_chars: acc.totalChars,
      avg_message_length: acc.textMessages > 0 ? acc.totalChars / acc.textMessages : 0,
      first_message_date: firstDate,
      last_message_date: lastDate,
      total_days_in_period: daysBetweenInclusive(firstDate, lastDate),
      active_days: sortedDates.length,
      text_messages: acc.textMessages,
      photo_count: acc.photoCount,
      sticker_count: acc.stickerCount,
      gif_count: acc.gifCount,
      voice_count: acc.voiceCount,
      voice_duration_seconds: acc.voiceDurationSeconds,
      video_message_count: acc.videoMessageCount,
      video_message_duration_seconds: acc.videoMessageDurationSeconds,
      video_count: acc.videoCount,
      link_count: acc.linkCount,
      reply_count: acc.replyCount,
      forward_count: acc.forwardCount,
      edited_count: acc.editedCount,
      consecutive_message_max: acc.consecutiveMax,
      max_messages_single_day: maxSingleDay,
      most_active_date: mostActiveDate,
      longest_streak: computeLongestStreak(sortedDates),
      unique_word_count: uniqueWordCount,
      total_word_count: acc.totalWordCount,
      vocabulary_richness:
        acc.totalWordCount > 0 ? (uniqueWordCount / acc.totalWordCount) * 100 : 0,
      question_count: acc.questionCount,
      exclamation_count: acc.exclamationCount,
      caps_messages: acc.capsMessages,
      emoji_count: acc.emojiCount,
      unique_emoji_count: acc.emojiUsage.size,
      top_emojis: topEmojis,
      reactions_given: reactionsGivenTotal,
      reactions_received: reactionsReceivedTotal,
      top_reactions_given: topReactionsGiven,
      top_reactions_received: topReactionsReceived,
      best: acc.hits?.[0],
      otherHits: acc.hits?.slice(1),
      wordShares: Object.fromEntries(
        Object.entries(topWords).map(([w, n]) => [
          w,
          Math.round((100 * n) / (groupWordsMap.get(w) || n))
        ])
      ),
      phrases: topMapEntries(new Map([...acc.phrases].filter(([, n]) => n >= 2)), 8),
      top_words: topWords,
      top_domains: topDomains,
      top_stickers: topStickers,
      top_duets: topDuets,
      top_forwarded_from: topForwarded,
      message_rank: 0,
      message_percentile: 0,
      consistency_rank: 0,
      consistency_percentile: 0,
      streak_rank: 0,
      streak_percentile: 0
    })
  }

  tempUsers.sort((a, b) => b.total_messages - a.total_messages)
  const totalCount = Math.max(1, tempUsers.length)
  tempUsers.forEach((u, idx) => {
    u.message_rank = idx + 1
    u.message_percentile = ((totalCount - idx) / totalCount) * 100
    usersOut[u.user_id] = u
  })

  const dailyTimeline: DailyActivityPoint[] = [...groupDailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, count]) => ({ date, count }))

  let peakDay: DailyActivityPoint | null = null
  for (const pt of dailyTimeline) {
    if (!peakDay || pt.count > peakDay.count) peakDay = pt
  }

  const topDuets: GroupDuetStat[] = [...period.duets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([pairKey, interactions]) => {
      const [ua, ub] = pairKey.split("|")
      return {
        user_a: ua,
        user_b: ub,
        name_a: resolveName(ua),
        name_b: resolveName(ub),
        interactions
      }
    })

  const reactionPairs: GroupReactionPair[] = [...period.reactionPairs.entries()]
    .map(([pairKey, cntMap]) => {
      const [reactorId, authorId] = pairKey.split("|")
      const sortedEmoji = [...cntMap.entries()].sort((a, b) => b[1] - a[1])
      return {
        reactor_id: reactorId,
        author_id: authorId,
        reactor_name: resolveName(reactorId),
        author_name: resolveName(authorId),
        count: sortedEmoji.reduce((s, [, c]) => s + c, 0),
        top_emoji: sortedEmoji[0]?.[0] || "✨"
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const sortedUsersByMsg = [...tempUsers].sort((a, b) => b.total_messages - a.total_messages)
  const target80 = totalMessages * 0.8
  let cumMsgs = 0
  let core80Writers = 0
  for (const u of sortedUsersByMsg) {
    if (u.total_messages <= 0) break
    core80Writers += 1
    cumMsgs += u.total_messages
    if (cumMsgs >= target80) break
  }

  let topPollCreator: { user_id: string; name: string; count: number } | undefined
  for (const [uid, cnt] of period.pollCreators.entries()) {
    if (!topPollCreator || cnt > topPollCreator.count) {
      topPollCreator = { user_id: uid, name: resolveName(uid), count: cnt }
    }
  }

  const group: GroupRecapResponse = {
    year: yearValue,
    available_years: availableYears,
    summary: {
      active_users: activeUsersCount,
      total_messages: totalMessages,
      total_chars: totalChars,
      total_words: totalWords,
      total_photos: totalPhotos,
      total_stickers: totalStickers,
      total_gifs: totalGifs,
      total_voice: totalVoice,
      total_voice_seconds: totalVoiceSeconds,
      total_video_messages: totalVideoMessages,
      total_video_message_seconds: totalVideoMessageSeconds,
      total_video: totalVideo,
      total_links: totalLinks,
      total_edited: totalEdited,
      total_reactions: totalReactions,
      total_polls: period.pollCount,
      top_poll_creator: topPollCreator,
      core_80_writers: core80Writers,
      first_message_date: minDate,
      last_message_date: maxDate
    },
    yearly_breakdown: yearlyBreakdown,
    daily_timeline: dailyTimeline,
    peak_day: peakDay,
    top_stickers: [...groupStickerMap.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    top_duets: topDuets,
    top_forwarded_from: [...groupForwardsMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count })),
    top_words: ranked(groupWordsMap),
    top_emojis: topMapEntries(groupEmojisMap, 8),
    top_reactions: topMapEntries(groupReactionsMap, 8),
    reaction_pairs: reactionPairs,
    leaderboards: {
      messages: buildLeaderboard(tempUsers, (u) => u.total_messages, 15),
      streak: buildLeaderboard(tempUsers, (u) => u.longest_streak, 10),
      reactions_received: buildLeaderboard(tempUsers, (u) => u.reactions_received, 10),
      reactions_given: buildLeaderboard(tempUsers, (u) => u.reactions_given, 10),
      vocabulary: buildLeaderboard(tempUsers, (u) => u.unique_word_count, 10),
      photos: buildLeaderboard(tempUsers, (u) => u.photo_count, 10)
    }
  }

  const speakers: NonNullable<PeriodDataSlice["speakers"]> = {}
  for (const w of Object.keys(group.top_words)) {
    const people: Array<[string, number]> = []
    for (const u of period.users.values()) {
      const count = u.wordFreq.get(w)
      if (count) people.push([u.userId, count])
    }
    speakers[w] = people.sort((a, b) => b[1] - a[1]).slice(0, 6)
  }
  const months: Record<string, string> = {}
  for (const [date, freq] of period.months) {
    let max = 0
    for (const [w, n] of freq) {
      const score = (Math.log1p(n) * weight(w) * n) / ((groupWordsMap.get(w) ?? n) + 8)
      if (n >= 3 && score > max) {
        max = score
        months[date] = w
      }
    }
  }
  return {
    users: usersOut,
    dailyByUser,
    group,
    months,
    speakers,
    phrases: topMapEntries(allPhrases, 10),
    specials: period.specials,
    highlights: period.highlights
  }
}
