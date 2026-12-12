import type { UserAccumulator } from "@/utils/exportMetrics"
import type { DmPairMetrics } from "@/types"

const INITIATION_GAP_MS = 4 * 3600 * 1000
const MAX_REPLY_SESSION_SEC = 6 * 3600
const MAX_REPLY_SAMPLES = 25000

const computeMedian = (values: number[]): number => {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return Math.round(sorted[mid])
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

const computeSignatureWords = (
  users: Map<string, UserAccumulator>
): Record<string, Array<{ word: string; count: number }>> => {
  const list = [...users.values()]
  const out: Record<string, Array<{ word: string; count: number }>> = {}
  if (list.length === 0) return out

  for (const user of list) {
    const other = list.find((u) => u.userId !== user.userId)
    const scored: Array<{ word: string; count: number; score: number }> = []
    for (const [word, count] of user.wordFreq.entries()) {
      if (count < 4) continue
      const otherCount = other?.wordFreq.get(word) ?? 0
      const ratio = (count + 1) / (otherCount + 2)
      if (ratio < 1.35) continue
      scored.push({ word, count, score: count * Math.sqrt(Math.min(ratio, 5)) })
    }
    scored.sort((a, b) => b.score - a.score)
    out[user.userId] = scored
      .slice(0, 3)
      .sort((a, b) => b.count - a.count)
      .map(({ word, count }) => ({ word, count }))
  }
  return out
}

export class DmPeriodTracker {
  private initiations = new Map<string, number>()
  private replyDelays = new Map<string, number[]>()
  private nightMessages = new Map<string, number>()
  private hourly = new Array<number>(24).fill(0)
  private prevUserId: string | null = null
  private prevTimeMs: number | null = null
  private callsCount = 0
  private callsTotalSeconds = 0
  private callsLongestSeconds = 0

  recordCall = (durationSeconds: number): void => {
    this.callsCount += 1
    if (durationSeconds > 0) {
      const sec = Math.round(durationSeconds)
      this.callsTotalSeconds += sec
      if (sec > this.callsLongestSeconds) this.callsLongestSeconds = sec
    }
  }

  record = (userId: string, dateStr: string): void => {
    if (dateStr.length >= 13) {
      const hour = Number(dateStr.slice(11, 13))
      if (Number.isInteger(hour) && hour >= 0 && hour < 24) {
        this.hourly[hour] += 1
        if (hour < 6) {
          this.nightMessages.set(userId, (this.nightMessages.get(userId) ?? 0) + 1)
        }
      }
    }

    const timeMs = dateStr ? Date.parse(dateStr) : NaN
    if (!Number.isFinite(timeMs)) {
      this.prevUserId = userId
      return
    }

    if (this.prevTimeMs === null || timeMs - this.prevTimeMs >= INITIATION_GAP_MS) {
      this.initiations.set(userId, (this.initiations.get(userId) ?? 0) + 1)
    }

    if (this.prevTimeMs !== null && this.prevUserId && this.prevUserId !== userId) {
      const diffSec = (timeMs - this.prevTimeMs) / 1000
      if (diffSec >= 0 && diffSec <= MAX_REPLY_SESSION_SEC) {
        let samples = this.replyDelays.get(userId)
        if (!samples) {
          samples = []
          this.replyDelays.set(userId, samples)
        }
        if (samples.length < MAX_REPLY_SAMPLES) {
          samples.push(diffSec)
        }
      }
    }

    this.prevUserId = userId
    this.prevTimeMs = timeMs
  }

  buildMetrics = (users: Map<string, UserAccumulator>): DmPairMetrics => {
    const initiationsByUser: Record<string, number> = {}
    for (const [uid, cnt] of this.initiations.entries()) {
      initiationsByUser[uid] = cnt
    }

    const medianReplySecondsByUser: Record<string, number> = {}
    for (const [uid, samples] of this.replyDelays.entries()) {
      medianReplySecondsByUser[uid] = computeMedian(samples)
    }

    const nightMessagesByUser: Record<string, number> = {}
    for (const [uid, cnt] of this.nightMessages.entries()) {
      nightMessagesByUser[uid] = cnt
    }

    return {
      initiationsByUser,
      medianReplySecondsByUser,
      nightMessagesByUser,
      hourlyDistribution: [...this.hourly],
      signatureWordsByUser: computeSignatureWords(users),
      callsCount: this.callsCount,
      callsTotalSeconds: this.callsTotalSeconds,
      callsLongestSeconds: this.callsLongestSeconds
    }
  }
}
