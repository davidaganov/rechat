import { DmPeriodTracker } from "@/utils/exportDmMetrics"
import {
  createPeriodAcc,
  createUserAcc,
  incMap,
  type PeriodAccumulator,
  serializePeriodSlice,
  type UserAccumulator
} from "@/utils/exportMetrics"
import {
  analyzeMessageText,
  extractDomain,
  extractPlainTextAndLinks,
  normalizeExportRelPath,
  phraseWeight
} from "@/utils/exportText"
import type {
  ChatRecapSnapshot,
  DmParticipantInfo,
  Highlight,
  PeriodDataSlice,
  RawTelegramMessage,
  YearlyBreakdownItem
} from "@/types"

// Bounded heavy hitters keep phrase and month counters small on large exports.
const frequent = (map: Map<string, number>, key: string, limit: number) => {
  if (map.size < limit || map.has(key)) return incMap(map, key)
  for (const [k, n] of map)
    if (n <= 1) map.delete(k)
    else map.set(k, n - 1)
}
const PERSONAL_HITS_LIMIT = 10
export class ExportAggregator {
  constructor(private readonly excerpts = false) {}
  private recordHighlight(
    msg: RawTelegramMessage,
    author: string,
    text: string,
    targets: UserAccumulator[],
    year: PeriodAccumulator | null
  ) {
    if (!msg.reactions?.length || !msg.id) return
    const reactions = new Map<string, number>()
    let total = 0
    for (const r of msg.reactions)
      if (r.count && r.count > 0) {
        total += r.count
        incMap(reactions, r.emoji || "✦", r.count)
      }
    if (!total) return
    const h: Highlight = {
      id: String(msg.id),
      author,
      date: msg.date?.slice(0, 10) || "",
      kind: msg.photo
        ? "photo"
        : msg.media_type ||
          (msg.video ? "video_file" : msg.file ? "file" : msg.poll ? "poll" : "text"),
      duration: msg.duration_seconds,
      emoji: msg.sticker_emoji,
      file: msg.media_type === "sticker" && msg.file ? normalizeExportRelPath(msg.file) : undefined,
      time: msg.date?.match(/T(\d{2}:\d{2})/)?.[1],
      quoteHidden: (!this.excerpts && !!text.trim()) || undefined,
      excerpt: this.excerpts ? text.trim().slice(0, 180) : undefined,
      total,
      reactions: Object.fromEntries(reactions)
    }
    for (const u of targets) {
      const hits = (u.hits ??= [])
      if (hits.length === PERSONAL_HITS_LIMIT && hits[PERSONAL_HITS_LIMIT - 1].total >= total)
        continue
      hits.push(h)
      hits.sort((a, b) => b.total - a.total)
      if (hits.length > PERSONAL_HITS_LIMIT) hits.pop()
    }
    for (const p of [this.lifetime, year])
      if (p) {
        for (const key of ["😂", "❤️", "🔥", "👍"]) {
          if ((h.reactions[key] || 0) > (p.specials[key]?.reactions[key] || 0)) p.specials[key] = h
        }
        const tension = (item: Highlight) =>
          Math.min(
            (item.reactions["👍"] || 0) + (item.reactions["❤️"] || 0),
            item.reactions["👎"] || 0
          )
        if (tension(h) > (p.specials["👍👎"] ? tension(p.specials["👍👎"]) : 0))
          p.specials["👍👎"] = h
        const list = p.highlights
        if (list.length < 20 || total > list[list.length - 1].total) {
          list.push(h)
          list.sort((a, b) => b.total - a.total)
          list.length = Math.min(20, list.length)
        }
      }
  }
  private chatName = ""
  private exportChatId = ""
  private chatKind: "group" | "dm" = "group"
  private lifetime = createPeriodAcc()
  private yearly = new Map<number, PeriodAccumulator>()
  private dmLifetime: DmPeriodTracker | null = null
  private dmYearly = new Map<number, DmPeriodTracker>()
  private userNames = new Map<string, { username: string; firstName: string }>()
  private msgAuthors = new Map<string, string>()
  private prevUserId: string | null = null
  private prevYear: number | null = null
  private currentRun = 0
  private currentYearRun = 0

  setChatMeta = (info: { name?: string; id?: number | string; kind?: "group" | "dm" }): void => {
    if (info.name) this.chatName = info.name
    if (info.id !== undefined) this.exportChatId = String(info.id)
    if (info.kind && info.kind !== this.chatKind) {
      this.chatKind = info.kind
      if (info.kind === "dm" && !this.dmLifetime) {
        this.dmLifetime = new DmPeriodTracker()
      }
    }
  }

  private getDmYearTracker = (year: number): DmPeriodTracker => {
    let t = this.dmYearly.get(year)
    if (!t) {
      t = new DmPeriodTracker()
      this.dmYearly.set(year, t)
    }
    return t
  }

  private getOrCreateUser = (period: PeriodAccumulator, userId: string): UserAccumulator => {
    let acc = period.users.get(userId)
    if (!acc) {
      acc = createUserAcc(userId)
      const known = this.userNames.get(userId)
      if (known) {
        acc.username = known.username
        acc.firstName = known.firstName
      }
      period.users.set(userId, acc)
    }
    return acc
  }

  private getYearPeriod = (year: number): PeriodAccumulator => {
    let p = this.yearly.get(year)
    if (!p) {
      p = createPeriodAcc()
      this.yearly.set(year, p)
    }
    return p
  }

  private resolveName = (userId: string): string => {
    const info = this.userNames.get(userId)
    if (!info) return userId
    return info.username || info.firstName || userId
  }

  private registerSender = (msg: RawTelegramMessage): string => {
    const rawFrom = msg.from ?? "Unknown"
    const userId = msg.from_id || `user_${typeof rawFrom === "string" ? rawFrom : "Unknown"}`
    if (!this.userNames.has(userId)) {
      if (typeof rawFrom === "object" && rawFrom !== null) {
        this.userNames.set(userId, {
          username: rawFrom.username || "",
          firstName: rawFrom.first_name || rawFrom.name || userId
        })
      } else {
        this.userNames.set(userId, { username: "", firstName: String(rawFrom) })
      }
    }
    return userId
  }

  private recordConsecutiveAndReplies = (
    msg: RawTelegramMessage,
    userId: string,
    year: number,
    lifeUser: UserAccumulator,
    yearUser: UserAccumulator | null,
    yearPeriod: PeriodAccumulator | null,
    targets: UserAccumulator[]
  ): void => {
    this.currentRun = userId === this.prevUserId ? this.currentRun + 1 : 1
    if (this.currentRun > lifeUser.consecutiveMax) lifeUser.consecutiveMax = this.currentRun

    if (yearUser) {
      this.currentYearRun =
        userId === this.prevUserId && year === this.prevYear ? this.currentYearRun + 1 : 1
      if (this.currentYearRun > yearUser.consecutiveMax) {
        yearUser.consecutiveMax = this.currentYearRun
      }
    }
    this.prevUserId = userId
    this.prevYear = year || null

    if (msg.id !== undefined) this.msgAuthors.set(String(msg.id), userId)
    if (msg.reply_to_message_id === undefined) return

    const targetId = this.msgAuthors.get(String(msg.reply_to_message_id))
    for (const u of targets) u.replyCount += 1
    if (!targetId || targetId === userId) return

    const original = String(msg.reply_to_message_id)
    for (const p of [this.lifetime, yearPeriod])
      if (p) {
        const previous = p.responders.get(original)
        if (previous === userId) continue
        const responders =
          typeof previous === "string"
            ? new Set([previous, userId])
            : (previous?.add(userId) ?? userId)
        p.responders.set(original, responders)
        const replies = typeof responders === "string" ? 1 : responders.size
        if (replies > (p.specials["↩"]?.replies || 0)) {
          p.specials["↩"] = {
            id: original,
            author: targetId,
            date: "",
            kind: "text",
            total: 0,
            reactions: {},
            replies
          }
        }
      }
    const pairKey = userId < targetId ? `${userId}|${targetId}` : `${targetId}|${userId}`
    incMap(lifeUser.repliedTo, targetId)
    incMap(this.getOrCreateUser(this.lifetime, targetId).repliedFrom, userId)
    incMap(this.lifetime.duets, pairKey)

    if (yearPeriod && yearUser) {
      incMap(yearUser.repliedTo, targetId)
      incMap(this.getOrCreateUser(yearPeriod, targetId).repliedFrom, userId)
      incMap(yearPeriod.duets, pairKey)
    }
  }

  private recordMedia = (msg: RawTelegramMessage, targets: UserAccumulator[]): void => {
    const mediaType = msg.media_type
    const dur =
      typeof msg.duration_seconds === "number" && msg.duration_seconds > 0
        ? Math.round(msg.duration_seconds)
        : 0

    if (msg.photo) {
      for (const u of targets) u.photoCount += 1
    }
    if (msg.sticker_emoji || mediaType === "sticker") {
      for (const u of targets) u.stickerCount += 1
      if (
        mediaType === "sticker" &&
        typeof msg.file === "string" &&
        msg.file &&
        !msg.file.startsWith("(File not included")
      ) {
        const sKey = `${normalizeExportRelPath(msg.file)}|${msg.sticker_emoji || "✨"}`
        for (const u of targets) incMap(u.stickers, sKey)
      }
    }
    if (mediaType === "animation") {
      for (const u of targets) u.gifCount += 1
    } else if (mediaType === "voice_message") {
      for (const u of targets) {
        u.voiceCount += 1
        u.voiceDurationSeconds += dur
      }
    } else if (mediaType === "video_message") {
      for (const u of targets) {
        u.videoMessageCount += 1
        u.videoMessageDurationSeconds += dur
      }
    }
    if (mediaType === "video_file" || msg.video) {
      for (const u of targets) u.videoCount += 1
    }
  }

  private recordReactions = (
    msg: RawTelegramMessage,
    authorId: string,
    yearPeriod: PeriodAccumulator | null,
    targets: UserAccumulator[]
  ): void => {
    if (!Array.isArray(msg.reactions)) return
    for (const reaction of msg.reactions) {
      const cnt = typeof reaction.count === "number" ? reaction.count : 0
      if (cnt <= 0) continue

      let reactionKey = reaction.emoji || "❤️"
      if (reaction.type === "custom_emoji" && reaction.document_id !== undefined) {
        const doc = String(reaction.document_id)
        const normalized =
          doc && !doc.startsWith("(File not included") ? normalizeExportRelPath(doc) : doc
        reactionKey = `custom_emoji:${normalized}`
      }

      for (const u of targets) incMap(u.reactionsReceived, reactionKey, cnt)

      if (!Array.isArray(reaction.recent)) continue
      for (const reactor of reaction.recent) {
        const reactorId = reactor.from_id
        if (!reactorId) continue
        incMap(this.getOrCreateUser(this.lifetime, reactorId).reactionsGiven, reactionKey)
        if (yearPeriod) {
          incMap(this.getOrCreateUser(yearPeriod, reactorId).reactionsGiven, reactionKey)
        }
        if (reactorId !== authorId) {
          const pairKey = `${reactorId}|${authorId}`
          const addPair = (p: PeriodAccumulator) => {
            let m = p.reactionPairs.get(pairKey)
            if (!m) {
              m = new Map()
              p.reactionPairs.set(pairKey, m)
            }
            incMap(m, reactionKey)
          }
          addPair(this.lifetime)
          if (yearPeriod) addPair(yearPeriod)
        }
      }
    }
  }

  processMessage = (msg: RawTelegramMessage): void => {
    const dateStr = msg.date || ""
    const year = dateStr.length >= 4 ? Number(dateStr.slice(0, 4)) : 0

    if (msg.type === "service") {
      if (msg.action === "phone_call" && this.chatKind === "dm" && this.dmLifetime) {
        const dur = typeof msg.duration_seconds === "number" ? msg.duration_seconds : 0
        this.dmLifetime.recordCall(dur)
        if (year > 1990) {
          this.getDmYearTracker(year).recordCall(dur)
        }
      }
      return
    }

    if (msg.type !== "message") return
    const userId = this.registerSender(msg)
    const lifeUser = this.getOrCreateUser(this.lifetime, userId)

    const day = dateStr.length >= 10 ? dateStr.slice(0, 10) : ""
    const yearPeriod = year > 1990 ? this.getYearPeriod(year) : null
    const yearUser = yearPeriod ? this.getOrCreateUser(yearPeriod, userId) : null
    const targets = yearUser ? [lifeUser, yearUser] : [lifeUser]

    for (const u of targets) {
      u.totalMessages += 1
      if (day) incMap(u.dailyActivity, day)
    }

    if (this.chatKind === "dm" && this.dmLifetime) {
      this.dmLifetime.record(userId, dateStr)
      if (yearPeriod) {
        this.getDmYearTracker(year).record(userId, dateStr)
      }
    }

    this.recordConsecutiveAndReplies(msg, userId, year, lifeUser, yearUser, yearPeriod, targets)

    if (msg.forwarded_from || msg.saved_from) {
      for (const u of targets) {
        u.forwardCount += 1
        if (typeof msg.forwarded_from === "string" && msg.forwarded_from.trim()) {
          incMap(u.forwardedFrom, msg.forwarded_from.trim())
        }
      }
    }
    if (msg.edited || msg.edited_unixtime) {
      for (const u of targets) u.editedCount += 1
    }
    if (msg.poll) {
      this.lifetime.pollCount += 1
      incMap(this.lifetime.pollCreators, userId)
      if (yearPeriod) {
        yearPeriod.pollCount += 1
        incMap(yearPeriod.pollCreators, userId)
      }
    }

    this.recordMedia(msg, targets)

    const { text, links } = extractPlainTextAndLinks(msg)
    if (text) {
      const metrics = analyzeMessageText(text)
      if (day && yearPeriod) {
        const month = day.slice(0, 7)
        let freq = yearPeriod.months.get(month)
        if (!freq) {
          freq = new Map()
          yearPeriod.months.set(month, freq)
          this.lifetime.months.set(month, freq)
        }
        for (const w of metrics.words) frequent(freq, w, 2048)
      }
      for (let i = 0; i < metrics.tokens.length - 1; i++) {
        for (const length of [2, 3]) {
          if (i + length > metrics.tokens.length) continue
          const tokens = metrics.tokens.slice(i, i + length)
          if (!phraseWeight(tokens)) continue
          const phrase = tokens.join(" ")
          if (phrase.length >= 6 && phrase.length <= 48)
            for (const u of targets) frequent(u.phrases, phrase, 512)
        }
      }
      for (const u of targets) {
        u.textMessages += 1
        u.totalChars += metrics.charCount
        if (metrics.hasQuestion) u.questionCount += 1
        if (metrics.hasExclamation) u.exclamationCount += 1
        if (metrics.isCaps) u.capsMessages += 1
        if (metrics.emojis.length) {
          u.emojiCount += metrics.emojis.length
          for (const em of metrics.emojis) incMap(u.emojiUsage, em)
        }
        for (const w of metrics.words) {
          u.totalWordCount += 1
          incMap(u.wordFreq, w)
        }
      }
    }

    for (const link of links) {
      const domain = extractDomain(link)
      for (const u of targets) {
        u.linkCount += 1
        if (domain) incMap(u.domains, domain)
      }
    }

    this.recordHighlight(msg, userId, text, targets, yearPeriod)
    this.recordReactions(msg, userId, yearPeriod, targets)
  }

  buildSnapshot = (): Omit<ChatRecapSnapshot, "assets"> => {
    const yearsDesc = [...this.yearly.keys()].sort((a, b) => b - a)
    const yearlySlices: Record<string, PeriodDataSlice> = {}
    const yearlyBreakdown: YearlyBreakdownItem[] = []

    const hasMultipleYears = yearsDesc.length > 1
    if (hasMultipleYears) {
      for (const yr of yearsDesc) {
        const p = this.yearly.get(yr)
        if (!p) continue
        const slice = serializePeriodSlice({
          period: p,
          yearValue: yr,
          availableYears: yearsDesc,
          yearlyBreakdown: [],
          resolveName: this.resolveName
        })
        const dmYear = this.dmYearly.get(yr)
        if (this.chatKind === "dm" && dmYear) {
          slice.dmMetrics = dmYear.buildMetrics(p.users)
        }
        yearlySlices[String(yr)] = slice
        yearlyBreakdown.push({
          year: yr,
          active_users: slice.group.summary.active_users,
          total_messages: slice.group.summary.total_messages,
          total_photos: slice.group.summary.total_photos,
          total_links: slice.group.summary.total_links,
          total_reactions: slice.group.summary.total_reactions
        })
      }
    }

    const lifetimeSlice = serializePeriodSlice({
      period: this.lifetime,
      yearValue: "lifetime",
      availableYears: yearsDesc,
      yearlyBreakdown,
      resolveName: this.resolveName
    })
    if (!hasMultipleYears && yearsDesc.length === 1) {
      const s = lifetimeSlice.group.summary
      lifetimeSlice.group.yearly_breakdown = [
        {
          year: yearsDesc[0],
          active_users: s.active_users,
          total_messages: s.total_messages,
          total_photos: s.total_photos,
          total_links: s.total_links,
          total_reactions: s.total_reactions
        }
      ]
    }
    if (this.chatKind === "dm" && this.dmLifetime) {
      lifetimeSlice.dmMetrics = this.dmLifetime.buildMetrics(this.lifetime.users)
    }

    let dmParticipants: DmParticipantInfo[] | undefined
    if (this.chatKind === "dm") {
      dmParticipants = [...this.lifetime.users.values()].slice(0, 2).map((u) => ({
        userId: u.userId,
        name: u.firstName || u.username || u.userId,
        username: u.username || undefined
      }))
      if (
        dmParticipants.length === 1 &&
        this.exportChatId &&
        `user${this.exportChatId}` !== dmParticipants[0].userId
      ) {
        dmParticipants.push({
          userId: `user${this.exportChatId}`,
          name: this.chatName || `user${this.exportChatId}`
        })
      }
    }

    return {
      version: 1,
      chatName: this.chatName,
      exportChatId: this.exportChatId,
      excerptsEnabled: this.excerpts,
      chatKind: this.chatKind,
      dmParticipants,
      availableYears: yearsDesc,
      lifetime: lifetimeSlice,
      yearly: yearlySlices
    }
  }
}
