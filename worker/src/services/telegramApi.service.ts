const tgApiUrl = (token: string, method: string): string =>
  `https://api.telegram.org/bot${token}/${method}`;

export type MemberRole = "creator" | "administrator" | "member" | "restricted" | "none";

export interface TgChatInfo {
  id: number;
  title?: string;
  type: string;
  photo?: { small_file_id: string; big_file_id: string };
}

export const getChatMemberRole = async (
  token: string,
  chatId: string | number,
  userId: number,
): Promise<MemberRole> => {
  try {
    const url = new URL(tgApiUrl(token, "getChatMember"));
    url.searchParams.set("chat_id", String(chatId));
    url.searchParams.set("user_id", String(userId));
    const resp = await fetch(url.toString());
    const data = (await resp.json()) as {
      ok?: boolean;
      result?: { status?: string };
    };
    if (!data.ok || !data.result?.status) return "none";
    const status = data.result.status;
    if (
      status === "creator" ||
      status === "administrator" ||
      status === "member" ||
      status === "restricted"
    ) {
      return status;
    }
    return "none";
  } catch {
    return "none";
  }
};

export const isAdminRole = (role: MemberRole): boolean =>
  role === "creator" || role === "administrator";

export const isMemberRole = (role: MemberRole): boolean => role !== "none";

export const getChatInfo = async (
  token: string,
  chatId: string | number,
): Promise<TgChatInfo | null> => {
  try {
    const url = new URL(tgApiUrl(token, "getChat"));
    url.searchParams.set("chat_id", String(chatId));
    const resp = await fetch(url.toString());
    const data = (await resp.json()) as { ok?: boolean; result?: TgChatInfo };
    return data.ok && data.result ? data.result : null;
  } catch {
    return null;
  }
};

export const sendTelegramMessage = async (
  token: string,
  payload: Record<string, unknown>,
): Promise<boolean> => {
  const resp = await fetch(tgApiUrl(token, "sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    console.error(`[ReChat] sendMessage failed (${resp.status}): ${errText}`);
    return false;
  }
  return true;
};

export const sendTelegramPhoto = async (
  token: string,
  assets: Fetcher,
  assetPath: string,
  requestUrl: string,
  options: {
    chat_id: number | string;
    caption: string;
    parse_mode?: "HTML";
    reply_markup?: Record<string, unknown>;
  },
): Promise<void> => {
  try {
    const assetUrl = new URL(assetPath, requestUrl).toString();
    const assetResp = await assets.fetch(new Request(assetUrl));
    if (assetResp.ok) {
      const imageBlob = await assetResp.blob();
      const form = new FormData();
      form.append("chat_id", String(options.chat_id));
      form.append("photo", imageBlob, "banner.png");
      form.append("caption", options.caption);
      if (options.parse_mode) {
        form.append("parse_mode", options.parse_mode);
      }
      if (options.reply_markup) {
        form.append("reply_markup", JSON.stringify(options.reply_markup));
      }

      const resp = await fetch(tgApiUrl(token, "sendPhoto"), {
        method: "POST",
        body: form,
      });
      if (resp.ok) return;

      const errText = await resp.text().catch(() => "");
      console.error(`[ReChat] sendPhoto failed (${resp.status}): ${errText}`);
    }
  } catch (err) {
    console.error("[ReChat] sendPhoto error:", err);
  }

  await sendTelegramMessage(token, {
    chat_id: options.chat_id,
    text: options.caption,
    parse_mode: options.parse_mode,
    reply_markup: options.reply_markup,
  });
};

export const downloadTelegramFileById = async (
  token: string,
  fileId: string,
): Promise<ArrayBuffer | null> => {
  try {
    const fileUrl = new URL(tgApiUrl(token, "getFile"));
    fileUrl.searchParams.set("file_id", fileId);
    const fileResp = await fetch(fileUrl.toString());
    const fileData = (await fileResp.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };
    const filePath = fileData.ok ? fileData.result?.file_path : undefined;
    if (!filePath) return null;

    const imgResp = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!imgResp.ok) return null;
    return await imgResp.arrayBuffer();
  } catch {
    return null;
  }
};

export const fetchUserProfilePhotoBytes = async (
  token: string,
  userId: number,
): Promise<ArrayBuffer | null> => {
  try {
    const url = new URL(tgApiUrl(token, "getUserProfilePhotos"));
    url.searchParams.set("user_id", String(userId));
    url.searchParams.set("limit", "1");
    const resp = await fetch(url.toString());
    const data = (await resp.json()) as {
      ok?: boolean;
      result?: { photos?: Array<Array<{ file_id: string }>> };
    };
    const fileId = data.ok ? data.result?.photos?.[0]?.[0]?.file_id : undefined;
    if (!fileId) return null;
    return await downloadTelegramFileById(token, fileId);
  } catch {
    return null;
  }
};
