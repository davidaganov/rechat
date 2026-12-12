import { type LeaderboardEntry, LOCALES } from "@/types"
import { getIntlLocale, i18n } from "@/i18n"
import { isIgnoredTextEmoji, isLaughterOrNoiseWord, isStopWord } from "./exportText"

export interface ReactionDisplayItem {
  key: string
  count: number
  stickerFile: string | null
  emoji: string
}

const MONTHS_RU = [
  "",
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря"
]

const MONTHS_UK = [
  "",
  "січня",
  "лютого",
  "березня",
  "квітня",
  "травня",
  "червня",
  "липня",
  "серпня",
  "вересня",
  "жовтня",
  "листопада",
  "грудня"
]

const MONTHS_UZ = [
  "",
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr"
]

const MONTHS_EN = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
]

const MONTHS_SHORT_RU = [
  "",
  "ЯНВ",
  "ФЕВ",
  "МАР",
  "АПР",
  "МАЙ",
  "ИЮН",
  "ИЮЛ",
  "АВГ",
  "СЕН",
  "ОКТ",
  "НОЯ",
  "ДЕК"
]

const MONTHS_SHORT_UK = [
  "",
  "СІЧ",
  "ЛЮТ",
  "БЕР",
  "КВІ",
  "ТРА",
  "ЧЕР",
  "ЛИП",
  "СЕР",
  "ВЕР",
  "ЖОВ",
  "ЛИС",
  "ГРУ"
]

const MONTHS_SHORT_UZ = [
  "",
  "YAN",
  "FEV",
  "MAR",
  "APR",
  "MAY",
  "IYN",
  "IYL",
  "AVG",
  "SEN",
  "OKT",
  "NOY",
  "DEC"
]

const MONTHS_SHORT_EN = [
  "",
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC"
]

export const formatNumber = (n: number | undefined): string => {
  return Number(n || 0).toLocaleString(getIntlLocale())
}

export const formatLocalizedDate = (isoDate: string | undefined): string => {
  if (!isoDate || isoDate.length < 10) return isoDate || ""
  const year = isoDate.slice(0, 4)
  const monthIdx = Number(isoDate.slice(5, 7))
  const day = Number(isoDate.slice(8, 10))
  if (!monthIdx || !day || monthIdx > 12) return isoDate
  const loc = i18n.global.locale.value
  if (loc === LOCALES.RU) return `${day} ${MONTHS_RU[monthIdx]} ${year}`
  if (loc === LOCALES.UK) return `${day} ${MONTHS_UK[monthIdx]} ${year}`
  if (loc === LOCALES.UZ) return `${day}-${MONTHS_UZ[monthIdx]}, ${year}`
  return `${MONTHS_EN[monthIdx]} ${day}, ${year}`
}

export const formatShortMonth = (monthIdx: number): string => {
  const loc = i18n.global.locale.value
  if (loc === LOCALES.RU) return MONTHS_SHORT_RU[monthIdx] || ""
  if (loc === LOCALES.UK) return MONTHS_SHORT_UK[monthIdx] || ""
  if (loc === LOCALES.UZ) return MONTHS_SHORT_UZ[monthIdx] || ""
  return MONTHS_SHORT_EN[monthIdx] || ""
}

export const formatYearBadge = (periodLabel: string): string =>
  periodLabel.replace(/(?:\s+(?:год|рік)|-yil)$/i, "")

export const getCleanTopWords = (
  topWords: Record<string, number> | undefined,
  limit = 6
): Array<[string, number]> =>
  Object.entries(topWords || {})
    .filter(
      ([word]) =>
        word.length > 1 &&
        !/^\d+$/.test(word) &&
        !/^[—–\-.,!?]+$/.test(word) &&
        !isStopWord(word) &&
        !isLaughterOrNoiseWord(word)
    )
    .slice(0, limit)

export const getCleanTopEmojis = (
  topEmojis: Record<string, number> | undefined,
  limit = 5
): Array<[string, number]> => {
  const seen = new Map<string, number>()
  for (const [raw, count] of Object.entries(topEmojis || {})) {
    const single = [...raw][0] || raw
    if (isIgnoredTextEmoji(single)) continue
    seen.set(single, (seen.get(single) ?? 0) + count)
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
}

export const mapReactions = (
  source: Record<string, number> | undefined,
  limit = 6
): ReactionDisplayItem[] =>
  Object.entries(source || {})
    .slice(0, limit)
    .map(([key, count]) => {
      if (key.startsWith("custom_emoji:")) {
        const raw = key.slice("custom_emoji:".length)
        const isFile = raw.includes("/") || /\.(tgs|webp|webm|png|jpg)$/i.test(raw)
        return {
          key,
          count,
          stickerFile: isFile ? raw : null,
          emoji: "✨"
        }
      }
      return {
        key,
        count,
        stickerFile: null,
        emoji: key
      }
    })

const DOMAIN_ALIASES: Record<string, string> = {
  "youtu.be": "youtube.com",
  "music.youtube.com": "youtube.com",
  "twitter.com": "x.com",
  "vxtwitter.com": "x.com",
  "fxtwitter.com": "x.com",
  "fixupx.com": "x.com",
  "vm.tiktok.com": "tiktok.com",
  "vt.tiktok.com": "tiktok.com",
  "instagr.am": "instagram.com"
}

export const normalizeDomain = (rawDomain: string): string => {
  const cleaned = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^(www\.|m\.)/, "")
  return DOMAIN_ALIASES[cleaned] || cleaned
}

export const getNormalizedDomains = (
  topDomains: Record<string, number> | undefined,
  limit = 4
): Array<[string, number]> => {
  const merged = new Map<string, number>()
  for (const [domain, count] of Object.entries(topDomains || {})) {
    const key = normalizeDomain(domain)
    if (!key) continue
    merged.set(key, (merged.get(key) ?? 0) + count)
  }
  return [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
}

export const formatDuration = (totalSeconds: number | undefined): string => {
  const sec = Math.max(0, Math.round(totalSeconds || 0))
  const s = i18n.global.t("units.secShort")
  const m = i18n.global.t("units.minShort")
  const mFull = i18n.global.t("units.minFull")
  const h = i18n.global.t("units.hourShort")
  if (sec < 60) return `${sec} ${s}`
  const hours = Math.floor(sec / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  const remSec = sec % 60
  if (hours > 0) return mins > 0 ? `${hours} ${h} ${mins} ${m}` : `${hours} ${h}`
  return remSec > 0 ? `${mins} ${m} ${remSec} ${s}` : `${mins} ${mFull}`
}

export const getChatAgeDays = (firstDate?: string, lastDate?: string): number => {
  if (!firstDate || !lastDate) return 0
  const a = Date.parse(`${firstDate.slice(0, 10)}T00:00:00Z`)
  const b = Date.parse(`${lastDate.slice(0, 10)}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0
  return Math.max(1, Math.round((b - a) / 86400000) + 1)
}

export const formatMemberName = (member: LeaderboardEntry): string => {
  if (member.username) return `@${member.username}`
  if (member.first_name) return member.first_name
  return member.user_id
}
