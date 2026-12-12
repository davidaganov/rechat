import {
  getEdgeCachedChatInfo,
  getEdgeCachedRole,
  putEdgeCachedChatInfo,
  putEdgeCachedRole
} from "./edgeCache.service"

const tgApiUrl = (token: string, method: string): string =>
  `https://api.telegram.org/bot${token}/${method}`

export type MemberRole = "creator" | "administrator" | "member" | "restricted" | "none"

export interface TgChatInfo {
  id: number
  title?: string
  type: string
  photo?: { small_file_id: string; big_file_id: string }
}

interface TgApiErrorResponse {
  ok?: boolean
  error_code?: number
  parameters?: { retry_after?: number }
  result?: unknown
}

const fetchTelegramJson = async (url: string): Promise<TgApiErrorResponse | null> => {
  const resp = await fetch(url)
  if (resp.status === 429) {
    const errData = (await resp.json().catch(() => null)) as TgApiErrorResponse | null
    const retryAfterSec = errData?.parameters?.retry_after ?? 1
    if (retryAfterSec > 0 && retryAfterSec <= 2) {
      await new Promise((r) => setTimeout(r, retryAfterSec * 1000))
      const retryResp = await fetch(url)
      return (await retryResp.json().catch(() => null)) as TgApiErrorResponse | null
    }
    return errData
  }
  return (await resp.json().catch(() => null)) as TgApiErrorResponse | null
}

export interface ChatAdminMember {
  userId: number
  role: "creator" | "administrator"
}

export const getChatAdministrators = async (
  token: string,
  chatId: string | number
): Promise<ChatAdminMember[] | null> => {
  try {
    const url = new URL(tgApiUrl(token, "getChatAdministrators"))
    url.searchParams.set("chat_id", String(chatId))
    const data = await fetchTelegramJson(url.toString())
    if (!data?.ok || !Array.isArray(data.result)) {
      return null
    }
    const admins: ChatAdminMember[] = []
    for (const item of data.result) {
      if (typeof item !== "object" || item === null) continue
      const rec = item as { status?: string; user?: { id?: number; is_bot?: boolean } }
      if (!rec.user?.id || rec.user.is_bot) continue
      if (rec.status === "creator" || rec.status === "administrator") {
        admins.push({ userId: rec.user.id, role: rec.status })
      }
    }
    return admins
  } catch {
    return null
  }
}

export const getChatMemberRole = async (
  token: string,
  chatId: string | number,
  userId: number,
  options?: { skipCache?: boolean }
): Promise<MemberRole> => {
  if (!options?.skipCache) {
    const cached = await getEdgeCachedRole(chatId, userId)
    if (cached) return cached
  }

  try {
    const url = new URL(tgApiUrl(token, "getChatMember"))
    url.searchParams.set("chat_id", String(chatId))
    url.searchParams.set("user_id", String(userId))
    const data = await fetchTelegramJson(url.toString())
    const result =
      data?.ok && typeof data.result === "object" && data.result !== null
        ? (data.result as { status?: string })
        : null
    const status = result?.status

    let role: MemberRole = "none"
    if (
      status === "creator" ||
      status === "administrator" ||
      status === "member" ||
      status === "restricted"
    ) {
      role = status
    } else if (!data?.ok) {
      // Non-admin bots in supergroups may get 400 on getChatMember; getChatAdministrators still works for admins
      const admins = await getChatAdministrators(token, chatId)
      const adminMatch = admins?.find((a) => a.userId === userId)
      if (adminMatch) {
        role = adminMatch.role
      }
    }

    await putEdgeCachedRole(chatId, userId, role)
    return role
  } catch {
    return "none"
  }
}

export const isAdminRole = (role: MemberRole): boolean =>
  role === "creator" || role === "administrator"

export const isMemberRole = (role: MemberRole): boolean => role !== "none"

export const getChatInfo = async (
  token: string,
  chatId: string | number,
  options?: { skipCache?: boolean }
): Promise<TgChatInfo | null> => {
  if (!options?.skipCache) {
    const cached = await getEdgeCachedChatInfo(chatId)
    if (cached) return cached
  }

  try {
    const url = new URL(tgApiUrl(token, "getChat"))
    url.searchParams.set("chat_id", String(chatId))
    const data = await fetchTelegramJson(url.toString())
    const info =
      data?.ok && typeof data.result === "object" && data.result !== null
        ? (data.result as TgChatInfo)
        : null
    if (info) {
      await putEdgeCachedChatInfo(chatId, info)
    }
    return info
  } catch {
    return null
  }
}

export const sendTelegramMessage = async (
  token: string,
  payload: Record<string, unknown>
): Promise<void> => {
  const resp = await fetch(tgApiUrl(token, "sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  })
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "")
    console.error(`[ReChat] sendMessage failed (${resp.status}): ${errText}`)
  }
}

export const sendTelegramPhoto = async (
  token: string,
  assets: Fetcher,
  assetPath: string,
  reqUrl: string,
  payload: Record<string, unknown>
): Promise<void> => {
  try {
    const assetReq = new Request(new URL(assetPath, reqUrl).toString())
    const assetResp = await assets.fetch(assetReq)
    if (!assetResp.ok) {
      await sendTelegramMessage(token, {
        chat_id: payload.chat_id,
        text: payload.caption,
        parse_mode: payload.parse_mode,
        reply_markup: payload.reply_markup
      })
      return
    }

    const imgBytes = await assetResp.arrayBuffer()
    const form = new FormData()
    form.append("photo", new Blob([imgBytes], { type: "image/png" }), "rechat.png")
    for (const [key, val] of Object.entries(payload)) {
      if (val === undefined) continue
      form.append(key, typeof val === "object" ? JSON.stringify(val) : String(val))
    }

    const resp = await fetch(tgApiUrl(token, "sendPhoto"), {
      method: "POST",
      body: form
    })
    if (!resp.ok) {
      const errText = await resp.text().catch(() => "")
      console.error(`[ReChat] sendPhoto failed (${resp.status}): ${errText}`)
    }
  } catch (err) {
    console.error("[ReChat] sendPhoto error:", err)
  }
}

export const downloadTelegramFileById = async (
  token: string,
  fileId: string
): Promise<ArrayBuffer | null> => {
  try {
    const fileUrl = new URL(tgApiUrl(token, "getFile"))
    fileUrl.searchParams.set("file_id", fileId)
    const fileData = await fetchTelegramJson(fileUrl.toString())
    const result =
      fileData?.ok && typeof fileData.result === "object" && fileData.result !== null
        ? (fileData.result as { file_path?: string })
        : null
    const filePath = result?.file_path
    if (!filePath) return null

    const imgResp = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`)
    if (!imgResp.ok) return null
    return await imgResp.arrayBuffer()
  } catch {
    return null
  }
}

export const fetchUserProfilePhotoBytes = async (
  token: string,
  userId: number
): Promise<ArrayBuffer | null> => {
  try {
    const url = new URL(tgApiUrl(token, "getUserProfilePhotos"))
    url.searchParams.set("user_id", String(userId))
    url.searchParams.set("limit", "1")
    const data = await fetchTelegramJson(url.toString())
    const result =
      data?.ok && typeof data.result === "object" && data.result !== null
        ? (data.result as { photos?: Array<Array<{ file_id: string }>> })
        : null
    const sizes = result?.photos?.[0]
    const fileId = sizes?.[Math.min(1, sizes.length - 1)]?.file_id
    if (!fileId) return null
    return await downloadTelegramFileById(token, fileId)
  } catch {
    return null
  }
}

export const savePreparedSharePhoto = async (
  token: string,
  params: {
    userId: number
    photoUrl: string
    id: string
    caption: string
    width?: number
    height?: number
  }
): Promise<{ id: string } | null> => {
  try {
    const resultPayload: Record<string, unknown> = {
      type: "photo",
      id: params.id,
      photo_url: params.photoUrl,
      thumbnail_url: params.photoUrl,
      caption: params.caption
    }
    if (params.width && params.height) {
      resultPayload.photo_width = params.width
      resultPayload.photo_height = params.height
    }

    const resp = await fetch(tgApiUrl(token, "savePreparedInlineMessage"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: params.userId,
        allow_user_chats: true,
        allow_group_chats: true,
        result: resultPayload
      })
    })
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean
      result?: { id?: string }
      description?: string
    } | null
    if (!data?.ok || !data.result?.id) {
      console.error("[ReChat] savePreparedInlineMessage failed:", data)
      return null
    }
    return { id: data.result.id }
  } catch (err) {
    console.error("[ReChat] savePreparedInlineMessage error:", err)
    return null
  }
}

export const sendPhotoBufferToUser = async (
  token: string,
  params: { userId: number; bytes: ArrayBuffer; caption: string }
): Promise<{ ok: boolean; errorCode?: number; description?: string }> => {
  try {
    const form = new FormData()
    form.append("chat_id", String(params.userId))
    form.append("photo", new Blob([params.bytes], { type: "image/jpeg" }), "rechat.jpg")
    if (params.caption) {
      form.append("caption", params.caption)
    }

    const resp = await fetch(tgApiUrl(token, "sendPhoto"), {
      method: "POST",
      body: form
    })
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean
      error_code?: number
      description?: string
    } | null
    return {
      ok: Boolean(data?.ok),
      errorCode: data?.error_code,
      description: data?.description
    }
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : "Failed to send photo"
    }
  }
}

export const getChatMemberCount = async (
  token: string,
  chatId: string | number
): Promise<number | null> => {
  try {
    const url = new URL(tgApiUrl(token, "getChatMemberCount"))
    url.searchParams.set("chat_id", String(chatId))
    const data = await fetchTelegramJson(url.toString())
    return data?.ok && typeof data.result === "number" ? data.result : null
  } catch {
    return null
  }
}

export const createStarInvoiceLink = async (
  token: string,
  params: { title: string; description: string; payload: string; amount: number }
): Promise<string | null> => {
  try {
    const resp = await fetch(tgApiUrl(token, "createInvoiceLink"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: params.title,
        description: params.description,
        payload: params.payload,
        provider_token: "",
        currency: "XTR",
        prices: [{ label: params.title, amount: params.amount }]
      })
    })
    const data = (await resp.json().catch(() => null)) as TgApiErrorResponse | null
    return data?.ok && typeof data.result === "string" ? data.result : null
  } catch {
    return null
  }
}

export const answerPreCheckoutQuery = async (
  token: string,
  preCheckoutQueryId: string,
  ok: boolean,
  errorMessage?: string
): Promise<void> => {
  try {
    await fetch(tgApiUrl(token, "answerPreCheckoutQuery"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pre_checkout_query_id: preCheckoutQueryId,
        ok,
        error_message: ok ? undefined : errorMessage
      })
    })
  } catch {
    // Ignore transient network errors
  }
}
