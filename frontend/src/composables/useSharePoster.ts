import { ref } from "vue"
import WebApp from "@twa-dev/sdk"
import { toJpeg } from "html-to-image"
import { useI18n } from "vue-i18n"
import { useVibration } from "@/composables/useVibration"
import { recapService } from "@/services/recap.service"

const shareMessageAsync = (msgId: string): Promise<boolean> => {
  return new Promise((resolve) => {
    try {
      WebApp.shareMessage(msgId, (isSent) => resolve(Boolean(isSent)))
    } catch {
      resolve(false)
    }
  })
}

const requestWriteAccessAsync = (): Promise<boolean> => {
  return new Promise((resolve) => {
    try {
      WebApp.requestWriteAccess((granted) => resolve(Boolean(granted)))
    } catch {
      resolve(false)
    }
  })
}

const triggerFileDownload = (dataUrl: string, filename: string): void => {
  const link = document.createElement("a")
  link.download = filename
  link.href = dataUrl
  link.click()
}

export const useSharePoster = () => {
  const { t } = useI18n()
  const vibration = useVibration()
  const isExporting = ref(false)
  const shareHint = ref("")

  const sharePoster = async (
    el: HTMLElement | null,
    options: { filename: string; caption: string }
  ): Promise<void> => {
    if (!el || isExporting.value) return
    isExporting.value = true
    shareHint.value = ""
    vibration.light()

    try {
      const width = Math.max(200, Math.round(el.offsetWidth * 2))
      const height = Math.max(200, Math.round(el.offsetHeight * 2))
      const dataUrl = await toJpeg(el, {
        pixelRatio: 2,
        cacheBust: true,
        quality: 0.92,
        backgroundColor: "#f5f3ee",
        style: { borderRadius: "0px" }
      })

      if (WebApp.initData) {
        if (typeof WebApp.shareMessage === "function" && WebApp.isVersionAtLeast("8.0")) {
          try {
            const prepared = await recapService.prepareShareCard(dataUrl, options.caption, {
              width,
              height
            })
            const sent = await shareMessageAsync(prepared.prepared_message_id)
            if (sent) {
              vibration.success()
              shareHint.value = t("share.sentToChat")
            }
            return
          } catch {
            // Fall through to bot DM fallback if shareMessage fails
          }
        }

        try {
          await recapService.sendShareCardToDm(dataUrl, options.caption)
          vibration.success()
          shareHint.value = t("share.sentToBotDm")
          return
        } catch (dmErr) {
          const msg = dmErr instanceof Error ? dmErr.message.toLowerCase() : ""
          if (msg.includes("forbidden") || msg.includes("initiate") || msg.includes("403")) {
            const granted = await requestWriteAccessAsync()
            if (granted) {
              await recapService.sendShareCardToDm(dataUrl, options.caption)
              vibration.success()
              shareHint.value = t("share.sentToBotDm")
              return
            }
          }
        }
      }

      triggerFileDownload(dataUrl, options.filename)
      vibration.success()
      shareHint.value = t("share.savedLocally")
    } catch {
      vibration.error()
      shareHint.value = t("share.failed")
    } finally {
      isExporting.value = false
    }
  }

  return {
    isExporting,
    shareHint,
    sharePoster
  }
}
