import WebApp from "@twa-dev/sdk";

interface TelegramWebAppExtended {
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
}

export const applyTelegramChromeColors = (headerHex: string, bottomHex: string): void => {
  try {
    WebApp.setHeaderColor(headerHex as `#${string}`);
    WebApp.setBackgroundColor(bottomHex as `#${string}`);

    const rawTg = (window as unknown as { Telegram?: { WebApp?: TelegramWebAppExtended } })
      .Telegram?.WebApp;
    rawTg?.setBottomBarColor?.(bottomHex);
  } catch {
    // Ignore outside Telegram WebApp or on older clients
  }
};
