import { eng, rus } from "stopword"
import type { RawTelegramMessage } from "@/types"

const STOP_WORDS = new Set<string>([...eng, ...rus])

const URL_REGEX = /https?:\/\/\S+/gi
const COMMAND_REGEX = /\/\w+/g
const MENTION_REGEX = /@[a-zA-Z0-9_]+/g
const EMOJI_REGEX = /[\p{Extended_Pictographic}\u2600-\u26FF\u2700-\u27BF]/gu
const PUNCT_REGEX = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~«»—–…“”„‘’]/g

export interface TextMetricsSummary {
  charCount: number
  hasQuestion: boolean
  hasExclamation: boolean
  isCaps: boolean
  emojis: string[]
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
    return { text, links }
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

  const emojis = text.match(EMOJI_REGEX) || []
  const cleanedForWords = text
    .replace(URL_REGEX, " ")
    .replace(COMMAND_REGEX, " ")
    .replace(MENTION_REGEX, " ")
    .toLowerCase()
    .replace(PUNCT_REGEX, " ")

  const words = cleanedForWords
    .split(/\s+/)
    .filter((w) => w.length > 1 && !/^\d+$/.test(w) && !STOP_WORDS.has(w))

  return {
    charCount: text.length,
    hasQuestion: text.includes("?"),
    hasExclamation: text.includes("!"),
    isCaps,
    emojis,
    words
  }
}
