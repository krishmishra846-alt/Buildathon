import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  downloadTelegramFileBytes,
  getTelegramFile,
} from "@/lib/telegram/client";

export const CONVERSATION_MEDIA_BUCKET = "conversation-media";
export const MAX_VOICE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VOICE_DURATION_SEC = 180; // 3 minutes

export const ALLOWED_AUDIO_MIMES = new Set([
  "audio/ogg",
  "audio/opus",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
]);

export const voiceExtractionSchema = z.object({
  transcript: z.string().min(1),
  detected_language: z.string().optional().default("unknown"),
  service_interest: z.string().nullable().optional(),
  quantity: z.number().int().positive().nullable().optional(),
  urgency: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  budget: z.string().nullable().optional(),
  customer_name: z.string().nullable().optional(),
});

export type VoiceExtractionResult = z.infer<typeof voiceExtractionSchema>;

export function detectAudioSignature(
  bytes: Uint8Array
): { mime: string; format: string } | null {
  if (bytes.length < 12) return null;

  // OGG (Telegram voice notes are OGG/Opus): "OggS"
  if (
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53
  ) {
    return { mime: "audio/ogg", format: "ogg" };
  }

  // MP3: "ID3" or frame sync 0xFF 0xFB / 0xFF 0xF3 / 0xFF 0xF2
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return { mime: "audio/mpeg", format: "mp3" };
  }

  // WAV: "RIFF....WAVE"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return { mime: "audio/wav", format: "wav" };
  }

  // M4A/MP4: "ftyp" at offset 4
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return { mime: "audio/mp4", format: "m4a" };
  }

  // WebM / Matroska: 0x1A 0x45 0xDF 0xA3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { mime: "audio/webm", format: "webm" };
  }

  return null;
}

export function validateAudioDescriptor(params: {
  mimeType?: string | null;
  fileSize?: number | null;
  durationSec?: number | null;
}): { ok: boolean; error?: string } {
  if (params.fileSize && params.fileSize > MAX_VOICE_BYTES) {
    return { ok: false, error: "Voice note exceeds the 10 MB maximum size." };
  }

  if (params.durationSec && params.durationSec > MAX_VOICE_DURATION_SEC) {
    return {
      ok: false,
      error: "Voice note is longer than 3 minutes. Please send a shorter message or type it.",
    };
  }

  if (params.mimeType) {
    const baseMime = params.mimeType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return {
        ok: false,
        error: `Unsupported audio format (${baseMime}).`,
      };
    }
  }

  return { ok: true };
}

export type VoiceProcessingStage =
  | "audio_validation"
  | "telegram_file_lookup"
  | "telegram_file_download"
  | "storage_upload"
  | "gemini_transcription";

export type VoiceProcessingStatus =
  | "ready"
  | "validation_failed"
  | "download_failed"
  | "transcription_failed";

export interface VoiceProcessResult {
  ok: boolean;
  extraction?: VoiceExtractionResult;
  error?: string;
  userMessage?: string;
  stage?: VoiceProcessingStage;
  processingStatus: VoiceProcessingStatus;
  storageBucket?: string;
  storagePath?: string;
  mimeType?: string;
  fileSize?: number;
}

export async function transcribeAudioBufferWithGemini(params: {
  bytes: Uint8Array;
  mimeType: string;
  businessName: string;
  services: string[];
}): Promise<{
  ok: boolean;
  extraction?: VoiceExtractionResult;
  error?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured.",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const base64Audio = Buffer.from(params.bytes).toString("base64");

    const prompt = `Transcribe this customer voice message for "${params.businessName}" (services: ${params.services.join(", ")}) and extract any enquiry details.
The customer may speak English, Hindi, or Hinglish.
Return ONLY valid JSON:
{
  "transcript": "exact transcription in original language/Hinglish",
  "detected_language": "English | Hindi | Hinglish",
  "service_interest": "string or null",
  "quantity": number or null,
  "urgency": "string or null",
  "location": "string or null",
  "budget": "string or null",
  "customer_name": "string or null"
}`;

    const resp = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { data: base64Audio, mimeType: params.mimeType } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const raw = resp.text?.trim() ?? "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    const parsed = voiceExtractionSchema.parse(JSON.parse(jsonMatch ? jsonMatch[0] : raw));

    return { ok: true, extraction: parsed };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gemini audio transcription failed";
    console.error("[Voice-to-Lead] stage=gemini_transcription", msg);
    return { ok: false, error: msg };
  }
}

export async function processTelegramVoiceNote(params: {
  fileId: string;
  declaredMimeType?: string | null;
  declaredFileSize?: number | null;
  durationSec?: number | null;
  businessName: string;
  services: string[];
  businessId?: string;
  conversationId?: string;
  messageId?: string;
}): Promise<VoiceProcessResult> {
  const precheck = validateAudioDescriptor({
    mimeType: params.declaredMimeType,
    fileSize: params.declaredFileSize,
    durationSec: params.durationSec,
  });
  if (!precheck.ok) {
    console.warn("[Voice-to-Lead] stage=audio_validation", precheck.error);
    return {
      ok: false,
      stage: "audio_validation",
      processingStatus: "validation_failed",
      error: precheck.error,
      userMessage: precheck.error,
    };
  }

  const fileMeta = await getTelegramFile(params.fileId);
  if (!fileMeta.ok || !fileMeta.filePath) {
    console.error("[Voice-to-Lead] stage=telegram_file_lookup", fileMeta.error);
    return {
      ok: false,
      stage: "telegram_file_lookup",
      processingStatus: "download_failed",
      error: fileMeta.error || "Could not locate voice file on Telegram.",
      userMessage:
        "I couldn't retrieve that voice note from Telegram right now. Please try sending it again or type your enquiry here!",
    };
  }

  if (fileMeta.fileSize && fileMeta.fileSize > MAX_VOICE_BYTES) {
    return {
      ok: false,
      stage: "audio_validation",
      processingStatus: "validation_failed",
      error: "Voice note exceeds 10 MB limit.",
      userMessage: "Voice note exceeds 10 MB limit. Please send a shorter voice note or type your enquiry.",
    };
  }

  const dl = await downloadTelegramFileBytes(fileMeta.filePath);
  if (!dl.ok || !dl.bytes || dl.bytes.length === 0) {
    console.error("[Voice-to-Lead] stage=telegram_file_download", dl.error);
    return {
      ok: false,
      stage: "telegram_file_download",
      processingStatus: "download_failed",
      error: dl.error || "Failed to download voice note.",
      userMessage:
        "I had trouble downloading your voice note. Please try sending it again or type your enquiry here!",
    };
  }

  const sig = detectAudioSignature(dl.bytes);
  if (!sig) {
    console.warn("[Voice-to-Lead] stage=audio_validation", "Unrecognized audio signature");
    return {
      ok: false,
      stage: "audio_validation",
      processingStatus: "validation_failed",
      error: "Unrecognized audio file format.",
      userMessage:
        "Unrecognized audio file format. Please send a standard voice note or type your enquiry.",
    };
  }

  let storageBucket: string | undefined;
  let storagePath: string | undefined;

  if (params.businessId && params.conversationId && params.messageId) {
    try {
      const admin = createAdminClient();
      const targetPath = `${params.businessId}/${params.conversationId}/${params.messageId}/voice.${sig.format}`;
      const { error: uploadErr } = await admin.storage
        .from(CONVERSATION_MEDIA_BUCKET)
        .upload(targetPath, Buffer.from(dl.bytes), {
          contentType: sig.mime,
          upsert: true,
        });
      if (uploadErr) {
        console.error("[Voice-to-Lead] stage=storage_upload", uploadErr.message);
      } else {
        storageBucket = CONVERSATION_MEDIA_BUCKET;
        storagePath = targetPath;
      }
    } catch (storageErr) {
      console.error(
        "[Voice-to-Lead] stage=storage_upload",
        storageErr instanceof Error ? storageErr.message : "Storage upload failed"
      );
    }
  }

  const tx = await transcribeAudioBufferWithGemini({
    bytes: dl.bytes,
    mimeType: sig.mime,
    businessName: params.businessName,
    services: params.services,
  });

  if (!tx.ok || !tx.extraction) {
    return {
      ok: false,
      stage: "gemini_transcription",
      processingStatus: "transcription_failed",
      error: tx.error || "Transcription failed.",
      userMessage:
        "I received your voice note, but couldn't clearly transcribe it. Please type your enquiry so I can help you right away!",
      storageBucket,
      storagePath,
      mimeType: sig.mime,
      fileSize: dl.bytes.length,
    };
  }

  return {
    ok: true,
    extraction: tx.extraction,
    processingStatus: "ready",
    storageBucket,
    storagePath,
    mimeType: sig.mime,
    fileSize: dl.bytes.length,
  };
}
