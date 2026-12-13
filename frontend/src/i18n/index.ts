import WebApp from "@twa-dev/sdk"
import { createI18n } from "vue-i18n"
import { botName } from "@/utils/bot"
import { type Locale, LOCALES } from "@/types"
import enMessages from "./locales/en.json"
import ruMessages from "./locales/ru.json"
import ukMessages from "./locales/uk.json"
import uzMessages from "./locales/uz.json"

const LOCALE_STORAGE_KEY = "rechat_locale_v1"

export const isLocale = (val: unknown): val is Locale =>
  val === LOCALES.EN || val === LOCALES.RU || val === LOCALES.UK || val === LOCALES.UZ

const mapLangCodeToLocale = (raw: string): Locale => {
  const code = raw.toLowerCase()
  if (code.startsWith("uk")) return LOCALES.UK
  if (code.startsWith("uz")) return LOCALES.UZ
  if (code.startsWith("ru")) return LOCALES.RU
  return LOCALES.EN
}

export const resolveInitialLocale = (): Locale => {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (isLocale(saved)) return saved
  } catch {
    // Ignore storage access errors
  }

  const tgLang = WebApp.initDataUnsafe?.user?.language_code || ""
  if (tgLang) return mapLangCodeToLocale(tgLang)

  const navLang = typeof navigator !== "undefined" ? navigator.language : ""
  return navLang ? mapLangCodeToLocale(navLang) : LOCALES.EN
}

const eastSlavicPluralRule = (choice: number, choicesLength: number): number => {
  const abs = Math.abs(Math.trunc(choice)) % 100
  const mod10 = abs % 10
  if (abs > 10 && abs < 20) return choicesLength > 2 ? 2 : 1
  if (mod10 === 1) return 0
  if (mod10 >= 2 && mod10 <= 4) return 1
  return choicesLength > 2 ? 2 : 1
}

const initialLocale = resolveInitialLocale()
if (typeof document !== "undefined") {
  document.documentElement.lang = initialLocale
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: LOCALES.EN,
  pluralRules: {
    [LOCALES.RU]: eastSlavicPluralRule,
    [LOCALES.UK]: eastSlavicPluralRule
  },
  messages: {
    [LOCALES.EN]: { ...enMessages, botName },
    [LOCALES.RU]: { ...ruMessages, botName },
    [LOCALES.UK]: { ...ukMessages, botName },
    [LOCALES.UZ]: { ...uzMessages, botName }
  }
})

export const getIntlLocale = (localeValue: string = i18n.global.locale.value): string => {
  if (localeValue === LOCALES.RU) return "ru-RU"
  if (localeValue === LOCALES.UK) return "uk-UA"
  if (localeValue === LOCALES.UZ) return "ru-RU"
  return "en-US"
}

export const setAppLocale = (nextLocale: Locale): void => {
  i18n.global.locale.value = nextLocale
  if (typeof document !== "undefined") {
    document.documentElement.lang = nextLocale
  }
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale)
  } catch {
    // Ignore storage errors
  }
}

export const translateError = (err: unknown, fallbackKey: string): string => {
  if (err instanceof Error && err.message) {
    if (err.message.startsWith("errors.zipCompression:")) {
      const method = err.message.slice("errors.zipCompression:".length)
      return i18n.global.t("errors.zipCompression", { method })
    }
    if (err.message.startsWith("errors.")) {
      return i18n.global.t(err.message)
    }
    return err.message
  }
  return i18n.global.t(fallbackKey)
}
