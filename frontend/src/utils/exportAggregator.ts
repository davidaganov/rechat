import { STOP_WORDS } from "@/constants/stopWords";
import type {
  ChatRecapSnapshot,
  DailyActivityPoint,
  GroupDuetStat,
  GroupReactionPair,
  GroupRecapResponse,
  LeaderboardEntry,
  PeriodDataSlice,
  StickerStat,
  UserDuetStat,
  UserStats,
  YearlyBreakdownItem,
} from "@/types";

export interface RawTelegramMessage {
  id?: number | string;
  type?: string;
  date?: string;
  edited?: string;
  edited_unixtime?: string;
  from?: string | { username?: string; first_name?: string; name?: string };
  from_id?: string;
  reply_to_message_id?: number | string;
  forwarded_from?: string;
  saved_from?: string;
  photo?: string;
  video?: string;
  file?: string;
  media_type?: string;
  sticker_emoji?: string;
  duration_seconds?: number;
  text?: string | Array<string | { type?: string; text?: string; href?: string }>;
  text_entities?: Array<{ type?: string; text?: string; href?: string }>;
  reactions?: Array<{
    type?: string;
    emoji?: string;
    document_id?: string | number;
    count?: number;
    recent?: Array<{ from_id?: string }>;
  }>;
}

interface UserAccumulator {
  userId: string;
  username: string;
  firstName: string;
  totalMessages: number;
  totalChars: number;
  textMessages: number;
  photoCount: number;
  stickerCount: number;
  gifCount: number;
  voiceCount: number;
  voiceDurationSeconds: number;
  videoMessageCount: number;
  videoMessageDurationSeconds: number;
  videoCount: number;
  linkCount: number;
  replyCount: number;
  forwardCount: number;
  editedCount: number;
  consecutiveMax: number;
  questionCount: number;
  exclamationCount: number;
  capsMessages: number;
  totalWordCount: number;
  emojiCount: number;
  dailyActivity: Map<string, number>;
  wordFreq: Map<string, number>;
  emojiUsage: Map<string, number>;
  reactionsGiven: Map<string, number>;
  reactionsReceived: Map<string, number>;
  domains: Map<string, number>;
  stickers: Map<string, number>;
  repliedTo: Map<string, number>;
  repliedFrom: Map<string, number>;
  forwardedFrom: Map<string, number>;
}

interface PeriodAccumulator {
  users: Map<string, UserAccumulator>;
  duets: Map<string, number>;
  reactionPairs: Map<string, Map<string, number>>;
}

const URL_REGEX = /https?:\/\/\S+/gi;
const COMMAND_REGEX = /\/\w+/g;
const EMOJI_REGEX = /[\p{Extended_Pictographic}\u2600-\u26FF\u2700-\u27BF]/gu;
const PUNCT_REGEX = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~«»—–…“”„‘’]/g;

const incMap = (map: Map<string, number>, key: string, delta = 1): void => {
  map.set(key, (map.get(key) ?? 0) + delta);
};

const topMapEntries = (map: Map<string, number>, limit: number): Record<string, number> => {
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const out: Record<string, number> = {};
  for (const [k, v] of sorted) {
    out[k] = v;
  }
  return out;
};

const createUserAcc = (userId: string): UserAccumulator => ({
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
  wordFreq: new Map(),
  emojiUsage: new Map(),
  reactionsGiven: new Map(),
  reactionsReceived: new Map(),
  domains: new Map(),
  stickers: new Map(),
  repliedTo: new Map(),
  repliedFrom: new Map(),
  forwardedFrom: new Map(),
});

const createPeriodAcc = (): PeriodAccumulator => ({
  users: new Map(),
  duets: new Map(),
  reactionPairs: new Map(),
});

const computeLongestStreak = (sortedDates: string[]): number => {
  if (!sortedDates.length) return 0;
  let longest = 1;
  let current = 1;
  let prevDay = Date.parse(`${sortedDates[0]}T00:00:00Z`);
  for (let i = 1; i < sortedDates.length; i += 1) {
    const curDay = Date.parse(`${sortedDates[i]}T00:00:00Z`);
    const diffDays = Math.round((curDay - prevDay) / 86400000);
    if (diffDays === 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (diffDays > 1) {
      current = 1;
    }
    prevDay = curDay;
  }
  return longest;
};

const daysBetweenInclusive = (firstDate: string, lastDate: string): number => {
  if (!firstDate || !lastDate) return 1;
  const a = Date.parse(`${firstDate}T00:00:00Z`);
  const b = Date.parse(`${lastDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
};

const extractPlainTextAndLinks = (
  msg: RawTelegramMessage,
): { text: string; links: string[]; hasCommand: boolean } => {
  const links: string[] = [];
  let hasCommand = false;
  let text = "";

  if (Array.isArray(msg.text_entities) && msg.text_entities.length > 0) {
    for (const ent of msg.text_entities) {
      const part = ent.text || "";
      text += part;
      if (ent.type === "link" || ent.type === "text_link") {
        links.push(ent.href || part);
      } else if (ent.type === "bot_command") {
        hasCommand = true;
      }
    }
  } else if (typeof msg.text === "string") {
    text = msg.text;
  } else if (Array.isArray(msg.text)) {
    for (const part of msg.text) {
      if (typeof part === "string") {
        text += part;
      } else if (part && typeof part === "object") {
        text += part.text || "";
        if (part.type === "link" || part.type === "text_link") {
          links.push(part.href || part.text || "");
        } else if (part.type === "bot_command") {
          hasCommand = true;
        }
      }
    }
  }

  return { text, links, hasCommand };
};

const extractDomain = (rawUrl: string): string => {
  try {
    const withProto = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
    return new URL(withProto).hostname.toLowerCase();
  } catch {
    return "";
  }
};

export class ExportAggregator {
  private chatName = "Групповой чат";
  private exportChatId = "";
  private lifetime = createPeriodAcc();
  private yearly = new Map<number, PeriodAccumulator>();
  private userNames = new Map<string, { username: string; firstName: string }>();
  private msgAuthors = new Map<string, string>();
  private prevUserId: string | null = null;
  private prevYear: number | null = null;
  private currentRun = 0;
  private currentYearRun = 0;
  private stickerFileSet = new Set<string>();

  setChatMeta = (info: { name?: string; id?: number | string }) => {
    if (info.name) this.chatName = info.name;
    if (info.id !== undefined) this.exportChatId = String(info.id);
  };

  private getOrCreateUser = (period: PeriodAccumulator, userId: string): UserAccumulator => {
    let acc = period.users.get(userId);
    if (!acc) {
      acc = createUserAcc(userId);
      const known = this.userNames.get(userId);
      if (known) {
        acc.username = known.username;
        acc.firstName = known.firstName;
      }
      period.users.set(userId, acc);
    }
    return acc;
  };

  private getYearPeriod = (year: number): PeriodAccumulator => {
    let p = this.yearly.get(year);
    if (!p) {
      p = createPeriodAcc();
      this.yearly.set(year, p);
    }
    return p;
  };

  private resolveName = (userId: string): string => {
    const info = this.userNames.get(userId);
    if (!info) return userId;
    return info.username || info.firstName || userId;
  };

  processMessage = (msg: RawTelegramMessage): void => {
    if (msg.type !== "message") return;

    const rawFrom = msg.from ?? "Unknown";
    const userId = msg.from_id || `user_${typeof rawFrom === "string" ? rawFrom : "Unknown"}`;

    if (!this.userNames.has(userId)) {
      if (typeof rawFrom === "object" && rawFrom !== null) {
        this.userNames.set(userId, {
          username: rawFrom.username || "",
          firstName: rawFrom.first_name || rawFrom.name || userId,
        });
      } else {
        this.userNames.set(userId, {
          username: "",
          firstName: String(rawFrom),
        });
      }
    }

    const lifeUser = this.getOrCreateUser(this.lifetime, userId);
    const dateStr = msg.date || "";
    const day = dateStr.length >= 10 ? dateStr.slice(0, 10) : "";
    const year = dateStr.length >= 4 ? Number(dateStr.slice(0, 4)) : 0;
    const yearPeriod = year > 1990 ? this.getYearPeriod(year) : null;
    const yearUser = yearPeriod ? this.getOrCreateUser(yearPeriod, userId) : null;

    const targets = yearUser ? [lifeUser, yearUser] : [lifeUser];

    for (const u of targets) {
      u.totalMessages += 1;
      if (day) incMap(u.dailyActivity, day);
    }

    // Consecutive runs
    if (userId === this.prevUserId) {
      this.currentRun += 1;
    } else {
      this.currentRun = 1;
    }
    if (this.currentRun > lifeUser.consecutiveMax) {
      lifeUser.consecutiveMax = this.currentRun;
    }

    if (yearUser) {
      if (userId === this.prevUserId && year === this.prevYear) {
        this.currentYearRun += 1;
      } else {
        this.currentYearRun = 1;
      }
      if (this.currentYearRun > yearUser.consecutiveMax) {
        yearUser.consecutiveMax = this.currentYearRun;
      }
    }
    this.prevUserId = userId;
    this.prevYear = year || null;

    // Replies & Duets
    if (msg.id !== undefined) {
      this.msgAuthors.set(String(msg.id), userId);
    }
    if (msg.reply_to_message_id !== undefined) {
      const targetId = this.msgAuthors.get(String(msg.reply_to_message_id));
      for (const u of targets) {
        u.replyCount += 1;
      }
      if (targetId && targetId !== userId) {
        const pairKey = userId < targetId ? `${userId}|${targetId}` : `${targetId}|${userId}`;
        incMap(lifeUser.repliedTo, targetId);
        incMap(this.getOrCreateUser(this.lifetime, targetId).repliedFrom, userId);
        incMap(this.lifetime.duets, pairKey);

        if (yearPeriod && yearUser) {
          incMap(yearUser.repliedTo, targetId);
          incMap(this.getOrCreateUser(yearPeriod, targetId).repliedFrom, userId);
          incMap(yearPeriod.duets, pairKey);
        }
      }
    }

    // Forwards & Edits
    if (msg.forwarded_from || msg.saved_from) {
      for (const u of targets) {
        u.forwardCount += 1;
        if (typeof msg.forwarded_from === "string" && msg.forwarded_from.trim()) {
          incMap(u.forwardedFrom, msg.forwarded_from.trim());
        }
      }
    }
    if (msg.edited || msg.edited_unixtime) {
      for (const u of targets) {
        u.editedCount += 1;
      }
    }

    // Media & Stickers
    const mediaType = msg.media_type;
    const dur =
      typeof msg.duration_seconds === "number" && msg.duration_seconds > 0
        ? Math.round(msg.duration_seconds)
        : 0;

    if ("photo" in msg) {
      for (const u of targets) u.photoCount += 1;
    }
    if ("sticker_emoji" in msg || mediaType === "sticker") {
      for (const u of targets) u.stickerCount += 1;
      if (
        mediaType === "sticker" &&
        typeof msg.file === "string" &&
        msg.file &&
        !msg.file.startsWith("(File not included")
      ) {
        const normRel = msg.file.replace(/\\/g, "/").replace(/^\/+/, "");
        const emojiChar = msg.sticker_emoji || "✨";
        this.stickerFileSet.add(normRel);
        const sKey = `${normRel}|${emojiChar}`;
        for (const u of targets) incMap(u.stickers, sKey);
      }
    }
    if (mediaType === "animation") {
      for (const u of targets) u.gifCount += 1;
    } else if (mediaType === "voice_message") {
      for (const u of targets) {
        u.voiceCount += 1;
        u.voiceDurationSeconds += dur;
      }
    } else if (mediaType === "video_message") {
      for (const u of targets) {
        u.videoMessageCount += 1;
        u.videoMessageDurationSeconds += dur;
      }
    }
    if (mediaType === "video_file" || "video" in msg) {
      for (const u of targets) u.videoCount += 1;
    }

    // Text, links, emojis, words
    const { text, links } = extractPlainTextAndLinks(msg);
    if (text) {
      const hasQuestion = text.includes("?");
      const hasExcl = text.includes("!");
      const letters = text.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "");
      const isCaps =
        letters.length >= 4 &&
        text === text.toUpperCase() &&
        text !== text.toLowerCase();

      const emojis = text.match(EMOJI_REGEX) || [];
      const cleanedForWords = text
        .replace(URL_REGEX, " ")
        .replace(COMMAND_REGEX, " ")
        .toLowerCase()
        .replace(PUNCT_REGEX, " ");
      const words = cleanedForWords.split(/\s+/).filter(Boolean);

      for (const u of targets) {
        u.textMessages += 1;
        u.totalChars += text.length;
        if (hasQuestion) u.questionCount += 1;
        if (hasExcl) u.exclamationCount += 1;
        if (isCaps) u.capsMessages += 1;
        if (emojis.length) {
          u.emojiCount += emojis.length;
          for (const em of emojis) incMap(u.emojiUsage, em);
        }
        for (const w of words) {
          if (w.length > 1 && !/^\d+$/.test(w) && !STOP_WORDS.has(w)) {
            u.totalWordCount += 1;
            incMap(u.wordFreq, w);
          }
        }
      }
    }

    if (links.length) {
      for (const link of links) {
        const domain = extractDomain(link);
        for (const u of targets) {
          u.linkCount += 1;
          if (domain) incMap(u.domains, domain);
        }
      }
    }

    // Reactions
    if (Array.isArray(msg.reactions)) {
      for (const reaction of msg.reactions) {
        const cnt = typeof reaction.count === "number" ? reaction.count : 0;
        if (cnt <= 0) continue;

        let reactionKey = reaction.emoji || "❤️";
        if (reaction.type === "custom_emoji" && reaction.document_id !== undefined) {
          const doc = String(reaction.document_id);
          if (doc && !doc.startsWith("(File not included")) {
            const norm = doc.replace(/\\/g, "/").replace(/^\/+/, "");
            this.stickerFileSet.add(norm);
            reactionKey = `custom_emoji:${norm}`;
          } else {
            reactionKey = `custom_emoji:${doc}`;
          }
        }

        for (const u of targets) {
          incMap(u.reactionsReceived, reactionKey, cnt);
        }

        if (Array.isArray(reaction.recent)) {
          for (const reactor of reaction.recent) {
            const reactorId = reactor.from_id;
            if (!reactorId) continue;
            const lifeReactor = this.getOrCreateUser(this.lifetime, reactorId);
            incMap(lifeReactor.reactionsGiven, reactionKey);
            if (yearPeriod) {
              const yrReactor = this.getOrCreateUser(yearPeriod, reactorId);
              incMap(yrReactor.reactionsGiven, reactionKey);
            }

            if (reactorId !== userId) {
              const pairKey = `${reactorId}|${userId}`;
              const addPair = (p: PeriodAccumulator) => {
                let m = p.reactionPairs.get(pairKey);
                if (!m) {
                  m = new Map();
                  p.reactionPairs.set(pairKey, m);
                }
                incMap(m, reactionKey);
              };
              addPair(this.lifetime);
              if (yearPeriod) addPair(yearPeriod);
            }
          }
        }
      }
    }
  };

  private buildPeriodSlice = (
    period: PeriodAccumulator,
    yearValue: number | "lifetime",
    yearlyBreakdown: YearlyBreakdownItem[],
  ): PeriodDataSlice => {
    const usersOut: Record<string, UserStats> = {};
    const dailyByUser: Record<string, DailyActivityPoint[]> = {};
    const groupDailyMap = new Map<string, number>();
    const groupStickerMap = new Map<string, { file: string; emoji: string; count: number }>();
    const groupWordsMap = new Map<string, number>();
    const groupEmojisMap = new Map<string, number>();
    const groupReactionsMap = new Map<string, number>();
    const groupForwardsMap = new Map<string, number>();

    let activeUsersCount = 0;
    let totalMessages = 0;
    let totalChars = 0;
    let totalWords = 0;
    let totalPhotos = 0;
    let totalStickers = 0;
    let totalGifs = 0;
    let totalVoice = 0;
    let totalVoiceSeconds = 0;
    let totalVideoMessages = 0;
    let totalVideoMessageSeconds = 0;
    let totalVideo = 0;
    let totalLinks = 0;
    let totalEdited = 0;
    let totalReactions = 0;
    let minDate = "";
    let maxDate = "";

    const tempUsers: UserStats[] = [];

    for (const acc of period.users.values()) {
      if (acc.totalMessages <= 0) continue;
      activeUsersCount += 1;

      const sortedDates = [...acc.dailyActivity.keys()].sort();
      const firstDate = sortedDates[0] || "";
      const lastDate = sortedDates[sortedDates.length - 1] || "";
      if (firstDate && (!minDate || firstDate < minDate)) minDate = firstDate;
      if (lastDate && (!maxDate || lastDate > maxDate)) maxDate = lastDate;

      let mostActiveDate = "";
      let maxSingleDay = 0;
      const dailyPoints: DailyActivityPoint[] = [];
      for (const d of sortedDates) {
        const cnt = acc.dailyActivity.get(d) ?? 0;
        dailyPoints.push({ date: d, count: cnt });
        incMap(groupDailyMap, d, cnt);
        if (cnt > maxSingleDay) {
          maxSingleDay = cnt;
          mostActiveDate = d;
        }
      }
      dailyByUser[acc.userId] = dailyPoints;

      const reactionsGivenTotal = [...acc.reactionsGiven.values()].reduce((a, b) => a + b, 0);
      const reactionsReceivedTotal = [...acc.reactionsReceived.values()].reduce((a, b) => a + b, 0);

      const topStickers: StickerStat[] = [...acc.stickers.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([k, count]) => {
          const sep = k.lastIndexOf("|");
          const file = sep >= 0 ? k.slice(0, sep) : k;
          const emoji = sep >= 0 ? k.slice(sep + 1) : "✨";
          const existing = groupStickerMap.get(file);
          if (existing) existing.count += count;
          else groupStickerMap.set(file, { file, emoji, count });
          return { file, emoji, count };
        });

      const partnerIds = new Set([...acc.repliedTo.keys(), ...acc.repliedFrom.keys()]);
      const topDuets: UserDuetStat[] = [...partnerIds]
        .map((pid) => {
          const to = acc.repliedTo.get(pid) ?? 0;
          const from = acc.repliedFrom.get(pid) ?? 0;
          return {
            user_id: pid,
            name: this.resolveName(pid),
            replies_to: to,
            replies_from: from,
            total: to + from,
          };
        })
        .filter((d) => d.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

      const topWords = topMapEntries(acc.wordFreq, 25);
      const topEmojis = topMapEntries(acc.emojiUsage, 10);
      const topReactionsReceived = topMapEntries(acc.reactionsReceived, 10);
      const topReactionsGiven = topMapEntries(acc.reactionsGiven, 10);
      const topDomains = topMapEntries(acc.domains, 10);
      const topForwarded = topMapEntries(acc.forwardedFrom, 5);

      for (const [w, c] of Object.entries(topWords)) incMap(groupWordsMap, w, c);
      for (const [e, c] of Object.entries(topEmojis)) incMap(groupEmojisMap, e, c);
      for (const [r, c] of Object.entries(topReactionsReceived)) incMap(groupReactionsMap, r, c);
      for (const [f, c] of Object.entries(topForwarded)) incMap(groupForwardsMap, f, c);

      const totalDays = daysBetweenInclusive(firstDate, lastDate);
      const uniqueWordCount = acc.wordFreq.size;
      const vocabRichness = acc.totalWordCount > 0 ? (uniqueWordCount / acc.totalWordCount) * 100 : 0;

      totalMessages += acc.totalMessages;
      totalChars += acc.totalChars;
      totalWords += acc.totalWordCount;
      totalPhotos += acc.photoCount;
      totalStickers += acc.stickerCount;
      totalGifs += acc.gifCount;
      totalVoice += acc.voiceCount;
      totalVoiceSeconds += acc.voiceDurationSeconds;
      totalVideoMessages += acc.videoMessageCount;
      totalVideoMessageSeconds += acc.videoMessageDurationSeconds;
      totalVideo += acc.videoCount;
      totalLinks += acc.linkCount;
      totalEdited += acc.editedCount;
      totalReactions += reactionsGivenTotal;

      tempUsers.push({
        user_id: acc.userId,
        username: acc.username,
        first_name: acc.firstName,
        total_messages: acc.totalMessages,
        total_chars: acc.totalChars,
        avg_message_length: acc.textMessages > 0 ? acc.totalChars / acc.textMessages : 0,
        first_message_date: firstDate,
        last_message_date: lastDate,
        total_days_in_period: totalDays,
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
        vocabulary_richness: vocabRichness,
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
        streak_percentile: 0,
      });
    }

    // Compute ranks
    tempUsers.sort((a, b) => b.total_messages - a.total_messages);
    const totalCount = Math.max(1, tempUsers.length);
    tempUsers.forEach((u, idx) => {
      u.message_rank = idx + 1;
      u.message_percentile = ((totalCount - idx) / totalCount) * 100;
      usersOut[u.user_id] = u;
    });

    const dailyTimeline: DailyActivityPoint[] = [...groupDailyMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));

    let peakDay: DailyActivityPoint | null = null;
    for (const pt of dailyTimeline) {
      if (!peakDay || pt.count > peakDay.count) peakDay = pt;
    }

    const toLeaderboard = (
      selector: (u: UserStats) => number,
      limit = 10,
    ): LeaderboardEntry[] =>
      tempUsers
        .filter((u) => selector(u) > 0)
        .sort((a, b) => selector(b) - selector(a))
        .slice(0, limit)
        .map((u) => ({
          user_id: u.user_id,
          username: u.username,
          first_name: u.first_name,
          value: selector(u),
        }));

    const topDuets: GroupDuetStat[] = [...period.duets.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pairKey, interactions]) => {
        const [ua, ub] = pairKey.split("|");
        return {
          user_a: ua,
          user_b: ub,
          name_a: this.resolveName(ua),
          name_b: this.resolveName(ub),
          interactions,
        };
      });

    const reactionPairs: GroupReactionPair[] = [...period.reactionPairs.entries()]
      .map(([pairKey, cntMap]) => {
        const [reactorId, authorId] = pairKey.split("|");
        const sortedEmoji = [...cntMap.entries()].sort((a, b) => b[1] - a[1]);
        const total = sortedEmoji.reduce((s, [, c]) => s + c, 0);
        return {
          reactor_id: reactorId,
          author_id: authorId,
          reactor_name: this.resolveName(reactorId),
          author_name: this.resolveName(authorId),
          count: total,
          top_emoji: sortedEmoji[0]?.[0] || "✨",
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const group: GroupRecapResponse = {
      year: yearValue,
      available_years: [...this.yearly.keys()].sort((a, b) => b - a),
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
        first_message_date: minDate,
        last_message_date: maxDate,
      },
      yearly_breakdown: yearlyBreakdown,
      daily_timeline: dailyTimeline,
      peak_day: peakDay,
      top_stickers: [...groupStickerMap.values()].sort((a, b) => b.count - a.count).slice(0, 8),
      top_duets: topDuets,
      top_forwarded_from: [...groupForwardsMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count })),
      top_words: topMapEntries(groupWordsMap, 20),
      top_emojis: topMapEntries(groupEmojisMap, 8),
      top_reactions: topMapEntries(groupReactionsMap, 8),
      reaction_pairs: reactionPairs,
      leaderboards: {
        messages: toLeaderboard((u) => u.total_messages, 15),
        streak: toLeaderboard((u) => u.longest_streak, 10),
        reactions_received: toLeaderboard((u) => u.reactions_received, 10),
        reactions_given: toLeaderboard((u) => u.reactions_given, 10),
        vocabulary: toLeaderboard((u) => u.unique_word_count, 10),
        photos: toLeaderboard((u) => u.photo_count, 10),
      },
    };

    return { users: usersOut, dailyByUser, group };
  };

  buildSnapshot = (): Omit<ChatRecapSnapshot, "assets"> => {
    const yearsDesc = [...this.yearly.keys()].sort((a, b) => b - a);
    const yearlySlices: Record<string, PeriodDataSlice> = {};
    const yearlyBreakdown: YearlyBreakdownItem[] = [];

    for (const yr of yearsDesc) {
      const p = this.yearly.get(yr);
      if (!p) continue;
      const slice = this.buildPeriodSlice(p, yr, []);
      yearlySlices[String(yr)] = slice;
      yearlyBreakdown.push({
        year: yr,
        active_users: slice.group.summary.active_users,
        total_messages: slice.group.summary.total_messages,
        total_photos: slice.group.summary.total_photos,
        total_links: slice.group.summary.total_links,
        total_reactions: slice.group.summary.total_reactions,
      });
    }

    const lifetimeSlice = this.buildPeriodSlice(this.lifetime, "lifetime", yearlyBreakdown);
    return {
      version: 1,
      chatName: this.chatName,
      exportChatId: this.exportChatId,
      availableYears: yearsDesc,
      lifetime: lifetimeSlice,
      yearly: yearlySlices,
    };
  };
}
