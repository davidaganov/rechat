import WebApp from "@twa-dev/sdk"

interface TelegramWebAppExtended {
  setBottomBarColor?: (color: string) => void
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppExtended
    }
  }
}

export const applyTelegramChromeColors = (
  headerHex: `#${string}`,
  bottomHex: `#${string}`
): void => {
  try {
    WebApp.setHeaderColor(headerHex)
    WebApp.setBackgroundColor(bottomHex)
    window.Telegram?.WebApp?.setBottomBarColor?.(bottomHex)
  } catch {
    // Ignore outside Telegram WebApp or on older clients
  }
}
