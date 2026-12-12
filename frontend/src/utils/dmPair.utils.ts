import type {
  ChatRecapSnapshot,
  DmParticipantInfo,
  PeriodDataSlice,
  TelegramUserInfo,
  UserStats
} from "@/types"

export interface DmResolvedPerson {
  userId: string
  name: string
  username: string
  photoUrl: string
  stats: UserStats | undefined
  initiations: number
  medianReplySec: number
  nightMessages: number
  signatureWords: Array<{ word: string; count: number }>
  audioSeconds: number
}

export interface DmViewData {
  self: DmResolvedPerson
  peer: DmResolvedPerson
  totalMessages: number
  selfPct: number
  peerPct: number
  bestStreak: number
  activeDays: number
  hourlyDistribution: number[]
}

const toPerson = (
  participant: DmParticipantInfo | undefined,
  slice: PeriodDataSlice,
  fallbackName: string,
  photoUrl = ""
): DmResolvedPerson => {
  const uid = participant?.userId || ""
  const stats = uid ? slice.users[uid] : undefined
  const dm = slice.dmMetrics
  return {
    userId: uid,
    name: stats?.first_name || participant?.name || stats?.username || fallbackName,
    username: stats?.username || participant?.username || "",
    photoUrl,
    stats,
    initiations: dm?.initiationsByUser[uid] ?? 0,
    medianReplySec: dm?.medianReplySecondsByUser[uid] ?? 0,
    nightMessages: dm?.nightMessagesByUser[uid] ?? 0,
    signatureWords: [...(dm?.signatureWordsByUser[uid] ?? [])].sort((a, b) => b.count - a.count),
    audioSeconds:
      (stats?.voice_duration_seconds || 0) + (stats?.video_message_duration_seconds || 0)
  }
}

export const resolveDmViewData = (
  snapshot: ChatRecapSnapshot,
  slice: PeriodDataSlice,
  currentUser: TelegramUserInfo,
  fallbacks: { selfName: string; peerName: string }
): DmViewData => {
  const participants = [...(snapshot.dmParticipants || [])]
  if (participants.length === 0) {
    for (const u of Object.values(slice.users).slice(0, 2)) {
      participants.push({
        userId: u.user_id,
        name: u.first_name || u.username || u.user_id,
        username: u.username || undefined
      })
    }
  }

  const currentDbId = currentUser.id ? `user${currentUser.id}` : ""
  const selfIdx = currentDbId ? participants.findIndex((p) => p.userId === currentDbId) : 0
  const resolvedSelfIdx = selfIdx >= 0 ? selfIdx : 0
  const selfParticipant = participants[resolvedSelfIdx]
  const peerParticipant = participants.find((_, idx) => idx !== resolvedSelfIdx)

  const selfDisplayFallback = currentUser.first_name || currentUser.username || fallbacks.selfName
  const peerDisplayFallback = snapshot.chatName || fallbacks.peerName

  const self = toPerson(selfParticipant, slice, selfDisplayFallback, currentUser.photo_url || "")
  const peer = toPerson(peerParticipant, slice, peerDisplayFallback)

  const selfCount = self.stats?.total_messages || 0
  const peerCount = peer.stats?.total_messages || 0
  const pairSum = selfCount + peerCount
  const totalMessages = slice.group.summary.total_messages || pairSum

  const selfPct = pairSum > 0 ? Math.round((selfCount / pairSum) * 100) : 50
  const peerPct = pairSum > 0 ? 100 - selfPct : 50

  const bestStreak = Math.max(self.stats?.longest_streak || 0, peer.stats?.longest_streak || 0)
  const activeDays = Math.max(self.stats?.active_days || 0, peer.stats?.active_days || 0)

  return {
    self,
    peer,
    totalMessages,
    selfPct,
    peerPct,
    bestStreak,
    activeDays,
    hourlyDistribution: slice.dmMetrics?.hourlyDistribution || []
  }
}
