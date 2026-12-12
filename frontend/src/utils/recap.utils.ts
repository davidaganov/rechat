import type { LeaderboardEntry } from "@/types";

export interface ReactionDisplayItem {
  key: string;
  count: number;
  stickerFile: string | null;
  emoji: string;
}

const MONTHS_GENITIVE = [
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
  "декабря",
];

export const formatNumber = (n: number | undefined): string =>
  Number(n || 0).toLocaleString("ru-RU");

export const pluralize = (n: number, one: string, few: string, many: string): string => {
  const abs = Math.abs(Math.trunc(n)) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (mod10 > 1 && mod10 < 5) return few;
  if (mod10 === 1) return one;
  return many;
};

export const formatRussianDate = (isoDate: string | undefined): string => {
  if (!isoDate || isoDate.length < 10) return isoDate || "";
  const year = isoDate.slice(0, 4);
  const monthIdx = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  if (!monthIdx || !day || monthIdx > 12) return isoDate;
  return `${day} ${MONTHS_GENITIVE[monthIdx]} ${year}`;
};

export const getCleanTopWords = (
  topWords: Record<string, number> | undefined,
  limit = 6,
): Array<[string, number]> =>
  Object.entries(topWords || {})
    .filter(([word]) => word.length > 1 && !/^\d+$/.test(word) && !/^[—–\-.,!?]+$/.test(word))
    .slice(0, limit);

export const mapReactions = (
  source: Record<string, number> | undefined,
  limit = 6,
): ReactionDisplayItem[] =>
  Object.entries(source || {})
    .slice(0, limit)
    .map(([key, count]) => {
      if (key.startsWith("custom_emoji:")) {
        const raw = key.slice("custom_emoji:".length);
        const isFile = raw.includes("/") || /\.(tgs|webp|webm|png|jpg)$/i.test(raw);
        return {
          key,
          count,
          stickerFile: isFile ? raw : null,
          emoji: "✨",
        };
      }
      return {
        key,
        count,
        stickerFile: null,
        emoji: key,
      };
    });

const DOMAIN_ALIASES: Record<string, string> = {
  "youtu.be": "youtube.com",
  "music.youtube.com": "youtube.com",
  "twitter.com": "x.com",
  "vxtwitter.com": "x.com",
  "fxtwitter.com": "x.com",
  "fixupx.com": "x.com",
  "vm.tiktok.com": "tiktok.com",
  "vt.tiktok.com": "tiktok.com",
  "instagr.am": "instagram.com",
};

export const normalizeDomain = (rawDomain: string): string => {
  const cleaned = rawDomain.trim().toLowerCase().replace(/^(www\.|m\.)/, "");
  return DOMAIN_ALIASES[cleaned] || cleaned;
};

export const getNormalizedDomains = (
  topDomains: Record<string, number> | undefined,
  limit = 4,
): Array<[string, number]> => {
  const merged = new Map<string, number>();
  for (const [domain, count] of Object.entries(topDomains || {})) {
    const key = normalizeDomain(domain);
    if (!key) continue;
    merged.set(key, (merged.get(key) ?? 0) + count);
  }
  return [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
};

export const formatDurationRu = (totalSeconds: number | undefined): string => {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec < 60) return `${sec} с`;
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hours > 0) return mins > 0 ? `${hours} ч ${mins} м` : `${hours} ч`;
  return remSec > 0 ? `${mins} м ${remSec} с` : `${mins} мин`;
};

export const formatMemberName = (member: LeaderboardEntry): string => {
  if (member.username) return `@${member.username}`;
  if (member.first_name) return member.first_name;
  return member.user_id;
};
