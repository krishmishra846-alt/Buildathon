export interface TelegramSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

export interface TelegramBotInfo {
  ok: boolean;
  username?: string;
  firstName?: string;
  id?: number;
  error?: string;
}

export interface TelegramWebhookInfo {
  ok: boolean;
  url?: string;
  pendingUpdateCount?: number;
  lastErrorMessage?: string;
  error?: string;
}

function getBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token && token.length > 10 && token.includes(":") ? token : null;
}

function sanitizeTelegramError(message: string, token?: string | null): string {
  if (!token) return message;
  return message.split(token).join("[REDACTED]");
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxAttempts = 3,
  timeoutMs = 15000
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status >= 500 && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Network request failed");
}

async function callTelegramApi<T>(method: string, body?: Record<string, unknown>): Promise<T> {
  const token = getBotToken();
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is missing or invalid (expected <bot_id>:<secret>).");
  }

  let res: Response;
  try {
    res = await fetchWithRetry(`https://api.telegram.org/bot${token}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error calling Telegram API";
    throw new Error(sanitizeTelegramError(msg, token));
  }

  const data = (await res.json()) as T & { ok: boolean; description?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.description || `Telegram API error (${res.status})`);
  }
  return data;
}

export async function sendTelegramMessage(
  chatId: string | number,
  text: string
): Promise<TelegramSendResult> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: { message_id: number };
    }>("sendMessage", {
      chat_id: chatId,
      text,
    });

    return {
      ok: true,
      messageId: String(data.result.message_id),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to send Telegram message",
    };
  }
}

export async function getTelegramMe(): Promise<TelegramBotInfo> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: { id: number; username: string; first_name: string };
    }>("getMe");

    return {
      ok: true,
      id: data.result.id,
      username: data.result.username,
      firstName: data.result.first_name,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to reach Telegram getMe",
    };
  }
}

export async function getTelegramWebhookInfo(): Promise<TelegramWebhookInfo> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: {
        url: string;
        pending_update_count: number;
        last_error_message?: string;
      };
    }>("getWebhookInfo");

    return {
      ok: true,
      url: data.result.url || "",
      pendingUpdateCount: data.result.pending_update_count ?? 0,
      lastErrorMessage: data.result.last_error_message,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to reach Telegram getWebhookInfo",
    };
  }
}

export async function setTelegramWebhook(
  webhookUrl: string,
  secretToken?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await callTelegramApi("setWebhook", {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ["message", "callback_query"],
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to set Telegram webhook",
    };
  }
}

export async function sendTelegramMessageWithButtons(
  chatId: string | number,
  text: string,
  inlineKeyboard: { text: string; callback_data: string }[][]
): Promise<TelegramSendResult> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: { message_id: number };
    }>("sendMessage", {
      chat_id: chatId,
      text,
      reply_markup: {
        inline_keyboard: inlineKeyboard,
      },
    });

    return {
      ok: true,
      messageId: String(data.result.message_id),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to send Telegram message",
    };
  }
}

export async function sendTelegramPhoto(
  chatId: string | number,
  photoUrl: string,
  caption?: string
): Promise<TelegramSendResult> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: { message_id: number };
    }>("sendPhoto", {
      chat_id: chatId,
      photo: photoUrl,
      caption,
    });

    return {
      ok: true,
      messageId: String(data.result.message_id),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to send Telegram photo",
    };
  }
}

export async function sendTelegramPhotoFile(
  chatId: string | number,
  fileBlob: Blob,
  filename: string,
  caption?: string
): Promise<TelegramSendResult> {
  const token = getBotToken();
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is missing or invalid." };
  }

  try {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("photo", fileBlob, filename);
    if (caption) {
      form.append("caption", caption);
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      body: form,
      cache: "no-store",
    });

    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result?: { message_id: number };
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.description || `Telegram sendPhoto error (${res.status})`,
      };
    }

    return {
      ok: true,
      messageId: data.result?.message_id ? String(data.result.message_id) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to upload Telegram photo",
    };
  }
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string
): Promise<void> {
  try {
    await callTelegramApi("answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      text,
    });
  } catch {
    // Non-fatal
  }
}

export async function getTelegramFile(fileId: string): Promise<{
  ok: boolean;
  filePath?: string;
  fileSize?: number;
  error?: string;
}> {
  try {
    const data = await callTelegramApi<{
      ok: boolean;
      result: { file_id: string; file_path?: string; file_size?: number };
    }>("getFile", { file_id: fileId });

    if (!data.result.file_path) {
      return { ok: false, error: "Telegram did not return a file_path" };
    }
    return {
      ok: true,
      filePath: data.result.file_path,
      fileSize: data.result.file_size,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to fetch file metadata",
    };
  }
}

export async function downloadTelegramFileBytes(filePath: string): Promise<{
  ok: boolean;
  bytes?: Uint8Array;
  error?: string;
}> {
  const token = getBotToken();
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is missing or invalid." };
  }

  try {
    const res = await fetchWithRetry(
      `https://api.telegram.org/file/bot${token}/${filePath}`,
      { cache: "no-store" },
      3,
      20000
    );
    if (!res.ok) {
      return { ok: false, error: `Telegram file download failed (${res.status})` };
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    return { ok: true, bytes: buf };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to download Telegram file";
    return {
      ok: false,
      error: sanitizeTelegramError(msg, token),
    };
  }
}

export async function setTelegramMyCommands(
  commands: { command: string; description: string }[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    await callTelegramApi("setMyCommands", { commands });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to setMyCommands",
    };
  }
}
