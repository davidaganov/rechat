import { eng, rus, ukr } from "stopword"
import type { RawTelegramMessage } from "@/types"

const EXTRA_STOP_WORDS = ["ибо", "ещё", "еще", "всё", "как"]
const fillers = new Set(
  "чет чёт щас сча чо чё че просто кстати типа короче вообще прям ну реально блин значит ладно".split(
    " "
  )
)
export const weight = (word: string) => (fillers.has(word) ? 0.12 : 1)

const STOP_WORDS = new Set<string>(
  [...eng, ...rus, ...ukr, ...EXTRA_STOP_WORDS].filter((w) => !fillers.has(w))
)

export const isStopWord = (rawWord: string): boolean => STOP_WORDS.has(rawWord.trim().toLowerCase())

// Keep short expressions with a meaningful word, even when the other words are stop words.
const genericPhrases = new Set([
  "я думаю",
  "не знаю",
  "я не знаю",
  "на самом деле",
  "дело в том",
  "потому что",
  "не могу",
  "мне кажется",
  "как дела"
])
export const phraseWeight = (tokens: string[]) => {
  let content = 0
  for (const token of tokens) {
    if (
      token.length > 1 &&
      !STOP_WORDS.has(token) &&
      !fillers.has(token) &&
      !isLaughterOrNoiseWord(token)
    )
      content++
  }
  if (!content || genericPhrases.has(tokens.join(" "))) return 0
  return content >= 2 ? 1 : 0.65
}

export const rankedPhrases = (phrases?: Record<string, number>) =>
  Object.entries(phrases ?? {})
    .map(([phrase, count]) => ({
      phrase,
      count,
      score: count * phraseWeight(phrase.toLowerCase().split(/\s+/))
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .map(({ phrase, count }) => [phrase, count] as const)

const URL_REGEX = /https?:\/\/\S+/gi
const COMMAND_REGEX = /\/\w+/g
const MENTION_REGEX = /@[a-zA-Z0-9_]+/g
const EMOJI_REGEX = /[\p{Extended_Pictographic}\u2600-\u26FF\u2700-\u27BF]/gu
const PUNCT_REGEX = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~«»—–…“”„‘’]/g
const REPEATED_CHAR_REGEX = /^([a-zа-яёіїєґ])\1+$/i
const CYRILLIC_LAUGH_CHARS_REGEX = /^[аеиоуыэюяіїєґпх]{3,}$/i
const CYRILLIC_Z_LAUGH_REGEX = /^(?:а*за(?:за)+з*|буга(?:га)+|г[ыи](?:г[ыи])+)$/i
const LATIN_LAUGH_CHARS_REGEX = /^[aeiouypxh]{3,}$/i

const IGNORED_TEXT_EMOJIS = new Set([
  "➖",
  "➕",
  "✖",
  "➗",
  "▪",
  "▫",
  "◾",
  "◽",
  "◼",
  "◻",
  "⬛",
  "⬜",
  "🔳",
  "🔲"
])

export const isIgnoredTextEmoji = (rawEmoji: string): boolean => {
  const base = ([...rawEmoji][0] || rawEmoji).replace(/\uFE0F/g, "")
  return IGNORED_TEXT_EMOJIS.has(base)
}

export const isLaughterOrNoiseWord = (rawWord: string): boolean => {
  const w = rawWord.trim().toLowerCase()
  if (!w) return true
  if (REPEATED_CHAR_REGEX.test(w)) return true
  if (CYRILLIC_LAUGH_CHARS_REGEX.test(w)) {
    const hCount = w.match(/х/g)?.length ?? 0
    if (hCount >= 2 || /^(?:а+х+а+|х+а+)$/.test(w)) return true
  }
  if (CYRILLIC_Z_LAUGH_REGEX.test(w)) return true
  if (LATIN_LAUGH_CHARS_REGEX.test(w)) {
    const hxCount = w.match(/[hx]/g)?.length ?? 0
    if (hxCount >= 2) return true
  }
  return false
}

export interface TextMetricsSummary {
  charCount: number
  hasQuestion: boolean
  hasExclamation: boolean
  isCaps: boolean
  emojis: string[]
  tokens: string[]
  words: string[]
}

export const normalizeExportRelPath = (rawPath: string): string =>
  rawPath.replace(/\\/g, "/").replace(/^\/+/, "")

export const extractPlainTextAndLinks = (
  msg: RawTelegramMessage
): { text: string; links: string[] } => {
  const links: string[] = []
  let text = ""

  if (Array.isArray(msg.text_entities) && msg.text_entities.length > 0) {
    for (const ent of msg.text_entities) {
      const part = ent.text || ""
      text += part
      if (ent.type === "link" || ent.type === "text_link") {
        links.push(ent.href || part)
      }
    }
    if (text.trim()) return { text, links }
    text = ""
  }

  if (typeof msg.text === "string") {
    return { text: msg.text, links }
  }

  if (Array.isArray(msg.text)) {
    for (const part of msg.text) {
      if (typeof part === "string") {
        text += part
      } else if (part && typeof part === "object") {
        text += part.text || ""
        if (part.type === "link" || part.type === "text_link") {
          links.push(part.href || part.text || "")
        }
      }
    }
  }

  return { text, links }
}

export const extractDomain = (rawUrl: string): string => {
  try {
    const withProto = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`
    return new URL(withProto).hostname.toLowerCase()
  } catch {
    return ""
  }
}

export const analyzeMessageText = (text: string): TextMetricsSummary => {
  const letters = text.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "")
  const isCaps = letters.length >= 4 && text === text.toUpperCase() && text !== text.toLowerCase()

  const emojis = (text.match(EMOJI_REGEX) || []).filter((e) => !isIgnoredTextEmoji(e))
  const cleanedForWords = text
    .replace(URL_REGEX, " ")
    .replace(COMMAND_REGEX, " ")
    .replace(MENTION_REGEX, " ")
    .toLowerCase()
    .replace(PUNCT_REGEX, " ")

  const tokens = cleanedForWords.match(/[\p{L}]+/gu) ?? []
  const words = tokens.filter(
    (w) => w.length > 1 && !/^\d+$/.test(w) && !STOP_WORDS.has(w) && !isLaughterOrNoiseWord(w)
  )

  return {
    tokens,
    charCount: text.length,
    hasQuestion: text.includes("?"),
    hasExclamation: text.includes("!"),
    isCaps,
    emojis,
    words
  }
}
