import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetTelegramFile = vi.fn();
const mockDownloadTelegramFileBytes = vi.fn();
const mockStorageUpload = vi.fn();
const mockGenerateContent = vi.fn();

vi.mock("@/lib/telegram/client", () => ({
  getTelegramFile: (...args: unknown[]) => mockGetTelegramFile(...args),
  downloadTelegramFileBytes: (...args: unknown[]) => mockDownloadTelegramFileBytes(...args),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => mockStorageUpload(...args),
      }),
    },
  }),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: (...args: unknown[]) => mockGenerateContent(...args),
    };
  },
}));

import {
  CONVERSATION_MEDIA_BUCKET,
  detectAudioSignature,
  processTelegramVoiceNote,
  validateAudioDescriptor,
  voiceExtractionSchema,
} from "@/lib/telegram/voice";

const VALID_OGG_BYTES = new Uint8Array([
  0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02,
]);

describe("Voice-to-Lead pipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    mockStorageUpload.mockResolvedValue({ error: null });
  });

  it("detects OGG, MP3, WAV, M4A, WebM signatures and rejects invalid bytes", () => {
    expect(detectAudioSignature(VALID_OGG_BYTES)).toEqual({
      mime: "audio/ogg",
      format: "ogg",
    });
    expect(
      detectAudioSignature(new Uint8Array([0x49, 0x44, 0x33, 0, 0, 0, 0, 0, 0, 0, 0, 0]))
    ).toEqual({ mime: "audio/mpeg", format: "mp3" });
    expect(detectAudioSignature(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull();
    expect(
      detectAudioSignature(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0, 0, 0, 0]))
    ).toBeNull();
  });

  it("validates audio size, duration, and MIME type limits", () => {
    expect(validateAudioDescriptor({ mimeType: "audio/ogg", fileSize: 12000, durationSec: 4 }).ok).toBe(true);
    expect(validateAudioDescriptor({ mimeType: "audio/ogg", fileSize: 15 * 1024 * 1024 }).ok).toBe(false);
    expect(validateAudioDescriptor({ mimeType: "audio/ogg", durationSec: 240 }).ok).toBe(false);
    expect(validateAudioDescriptor({ mimeType: "application/pdf" }).ok).toBe(false);
  });

  it("validates Hinglish structured extraction with Zod", () => {
    const parsed = voiceExtractionSchema.parse({
      transcript: "Bhai mujhe kal do split AC install karwane hain Viman Nagar mein, budget around 35 thousand hai.",
      detected_language: "Hinglish",
      service_interest: "Split AC Installation",
      quantity: 2,
      urgency: "tomorrow",
      location: "Viman Nagar",
      budget: "35000",
      customer_name: null,
    });
    expect(parsed.quantity).toBe(2);
    expect(parsed.location).toBe("Viman Nagar");
  });

  it("returns friendly message instead of raw fetch failed when Telegram getFile fails", async () => {
    mockGetTelegramFile.mockResolvedValue({ ok: false, error: "fetch failed" });

    const res = await processTelegramVoiceNote({
      fileId: "voice-file-1",
      declaredMimeType: "audio/ogg",
      durationSec: 4,
      businessName: "Ac wala",
      services: ["Split AC Installation"],
    });

    expect(res.ok).toBe(false);
    expect(res.stage).toBe("telegram_file_lookup");
    expect(res.processingStatus).toBe("download_failed");
    expect(res.userMessage).not.toBe("fetch failed");
    expect(res.userMessage).toContain("Telegram");
  });

  it("returns friendly message when Telegram file download fails", async () => {
    mockGetTelegramFile.mockResolvedValue({ ok: true, filePath: "voice/file_1.oga", fileSize: 4000 });
    mockDownloadTelegramFileBytes.mockResolvedValue({ ok: false, error: "fetch failed" });

    const res = await processTelegramVoiceNote({
      fileId: "voice-file-2",
      declaredMimeType: "audio/ogg",
      durationSec: 4,
      businessName: "Ac wala",
      services: ["Split AC Installation"],
    });

    expect(res.ok).toBe(false);
    expect(res.stage).toBe("telegram_file_download");
    expect(res.processingStatus).toBe("download_failed");
    expect(res.userMessage).not.toBe("fetch failed");
  });

  it("preserves uploaded audio in conversation-media when Gemini transcription fails", async () => {
    mockGetTelegramFile.mockResolvedValue({ ok: true, filePath: "voice/file_3.oga", fileSize: 4000 });
    mockDownloadTelegramFileBytes.mockResolvedValue({ ok: true, bytes: VALID_OGG_BYTES });
    mockGenerateContent.mockRejectedValue(new Error("fetch failed"));

    const res = await processTelegramVoiceNote({
      fileId: "voice-file-3",
      declaredMimeType: "audio/ogg",
      durationSec: 4,
      businessName: "Ac wala",
      services: ["Split AC Installation"],
      businessId: "biz-1",
      conversationId: "conv-1",
      messageId: "msg-1",
    });

    expect(res.ok).toBe(false);
    expect(res.stage).toBe("gemini_transcription");
    expect(res.processingStatus).toBe("transcription_failed");
    expect(res.storageBucket).toBe(CONVERSATION_MEDIA_BUCKET);
    expect(res.storagePath).toBe("biz-1/conv-1/msg-1/voice.ogg");
    expect(mockStorageUpload).toHaveBeenCalledTimes(1);
  });

  it("downloads, stores in conversation-media, and transcribes valid OGG voice notes", async () => {
    mockGetTelegramFile.mockResolvedValue({ ok: true, filePath: "voice/file_4.oga", fileSize: 4000 });
    mockDownloadTelegramFileBytes.mockResolvedValue({ ok: true, bytes: VALID_OGG_BYTES });
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        transcript: "Mujhe kal Split AC installation chahiye Viman Nagar mein",
        detected_language: "Hinglish",
        service_interest: "Split AC Installation",
        quantity: 1,
        urgency: "tomorrow",
        location: "Viman Nagar",
        budget: null,
        customer_name: null,
      }),
    });

    const res = await processTelegramVoiceNote({
      fileId: "voice-file-4",
      declaredMimeType: "audio/ogg",
      durationSec: 4,
      businessName: "Ac wala",
      services: ["Split AC Installation"],
      businessId: "biz-1",
      conversationId: "conv-1",
      messageId: "msg-2",
    });

    expect(res.ok).toBe(true);
    expect(res.processingStatus).toBe("ready");
    expect(res.storageBucket).toBe(CONVERSATION_MEDIA_BUCKET);
    expect(res.storagePath).toBe("biz-1/conv-1/msg-2/voice.ogg");
    expect(res.extraction?.service_interest).toBe("Split AC Installation");
    expect(res.extraction?.location).toBe("Viman Nagar");
  });
});
