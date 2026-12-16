import type { SupabaseClient } from "@supabase/supabase-js";
import {
  downloadTelegramFileBytes,
  getTelegramFile,
} from "@/lib/telegram/client";

export const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024; // 8 MB
export const ALLOWED_EVIDENCE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
export const ALLOWED_EVIDENCE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
]);

export type DetectedImageFormat = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

export function detectImageSignature(bytes: Uint8Array): DetectedImageFormat | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

export function validateEvidenceDescriptor(params: {
  mimeType?: string | null;
  filename?: string | null;
  fileSize?: number | null;
}): { ok: boolean; error?: string } {
  if (params.fileSize && params.fileSize > MAX_EVIDENCE_BYTES) {
    return { ok: false, error: "File exceeds maximum allowed size of 8 MB." };
  }

  if (params.mimeType && !ALLOWED_EVIDENCE_MIMES.has(params.mimeType.toLowerCase())) {
    return {
      ok: false,
      error: "Unsupported file type. Please upload a JPEG, PNG, or WebP image.",
    };
  }

  if (params.filename) {
    const ext = params.filename.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EVIDENCE_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: "Unsupported file extension. Allowed: .jpg, .jpeg, .png, .webp.",
      };
    }
  }

  return { ok: true };
}

export async function ingestTelegramPaymentScreenshot(params: {
  supabaseAdmin: SupabaseClient;
  businessId: string;
  leadId: string;
  verificationRequestId: string;
  telegramFileId: string;
  declaredMimeType?: string | null;
  declaredFilename?: string | null;
  declaredFileSize?: number | null;
}): Promise<{
  ok: boolean;
  storagePath?: string;
  mimeType?: string;
  fileSize?: number;
  originalFilename?: string;
  error?: string;
}> {
  const precheck = validateEvidenceDescriptor({
    mimeType: params.declaredMimeType,
    filename: params.declaredFilename,
    fileSize: params.declaredFileSize,
  });
  if (!precheck.ok) {
    return { ok: false, error: precheck.error };
  }

  const fileMeta = await getTelegramFile(params.telegramFileId);
  if (!fileMeta.ok || !fileMeta.filePath) {
    return { ok: false, error: fileMeta.error || "Could not locate file on Telegram." };
  }

  if (fileMeta.fileSize && fileMeta.fileSize > MAX_EVIDENCE_BYTES) {
    return { ok: false, error: "File exceeds maximum allowed size of 8 MB." };
  }

  const dl = await downloadTelegramFileBytes(fileMeta.filePath);
  if (!dl.ok || !dl.bytes) {
    return { ok: false, error: dl.error || "Failed to download screenshot from Telegram." };
  }

  if (dl.bytes.length === 0 || dl.bytes.length > MAX_EVIDENCE_BYTES) {
    return { ok: false, error: "Invalid file size (must be between 1 byte and 8 MB)." };
  }

  const sig = detectImageSignature(dl.bytes);
  if (!sig) {
    return {
      ok: false,
      error: "Invalid or unsupported image file signature. Only JPEG, PNG, and WebP are accepted.",
    };
  }

  const rawName =
    params.declaredFilename ||
    fileMeta.filePath.split("/").pop() ||
    `screenshot.${sig.ext}`;
  const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const storagePath = `${params.businessId}/${params.leadId}/${params.verificationRequestId}/${Date.now()}_${safeName}`;

  const { error: uploadErr } = await params.supabaseAdmin.storage
    .from("payment-evidence")
    .upload(storagePath, dl.bytes, {
      contentType: sig.mime,
      upsert: false,
    });

  if (uploadErr) {
    return { ok: false, error: `Storage upload failed: ${uploadErr.message}` };
  }

  return {
    ok: true,
    storagePath,
    mimeType: sig.mime,
    fileSize: dl.bytes.length,
    originalFilename: safeName,
  };
}
