import WebApp from "@twa-dev/sdk"

const MIN_HAPTIC_VERSION = "6.1"

const isHapticAvailable = (): boolean => {
  try {
    return Boolean(WebApp.HapticFeedback) && WebApp.isVersionAtLeast(MIN_HAPTIC_VERSION)
  } catch {
    return false
  }
}

const triggerHaptic = (action: () => void): void => {
  if (!isHapticAvailable()) return
  try {
    action()
  } catch {
    // Ignore on unsupported clients or outside Telegram
  }
}

export const useVibration = () => {
  const light = () => triggerHaptic(() => WebApp.HapticFeedback.impactOccurred("light"))
  const medium = () => triggerHaptic(() => WebApp.HapticFeedback.impactOccurred("medium"))
  const heavy = () => triggerHaptic(() => WebApp.HapticFeedback.impactOccurred("heavy"))

  const success = () => triggerHaptic(() => WebApp.HapticFeedback.notificationOccurred("success"))
  const error = () => triggerHaptic(() => WebApp.HapticFeedback.notificationOccurred("error"))
  const warning = () => triggerHaptic(() => WebApp.HapticFeedback.notificationOccurred("warning"))

  const selection = () => triggerHaptic(() => WebApp.HapticFeedback.selectionChanged())

  return {
    light,
    medium,
    heavy,
    success,
    error,
    warning,
    selection
  }
}
