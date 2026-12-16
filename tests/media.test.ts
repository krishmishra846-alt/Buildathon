import { describe, expect, it } from "vitest";
import {
  detectImageSignature,
  MAX_EVIDENCE_BYTES,
  validateEvidenceDescriptor,
} from "@/lib/telegram/media";

describe("Telegram Payment Evidence Media Validation", () => {
  it("detects valid JPEG, PNG, and WebP magic-byte signatures", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    ]);

    expect(detectImageSignature(jpeg)).toEqual({ mime: "image/jpeg", ext: "jpg" });
    expect(detectImageSignature(png)).toEqual({ mime: "image/png", ext: "png" });
    expect(detectImageSignature(webp)).toEqual({ mime: "image/webp", ext: "webp" });
  });

  it("rejects non-image signatures such as PDF or EXE", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0, 0, 0, 0]);
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]);

    expect(detectImageSignature(pdf)).toBeNull();
    expect(detectImageSignature(exe)).toBeNull();
  });

  it("enforces 8 MB max size, allowed MIME types, and allowed extensions", () => {
    expect(
      validateEvidenceDescriptor({
        mimeType: "image/png",
        filename: "proof.png",
        fileSize: 1024 * 500,
      }).ok
    ).toBe(true);

    expect(
      validateEvidenceDescriptor({
        mimeType: "application/pdf",
        filename: "receipt.pdf",
        fileSize: 1000,
      }).ok
    ).toBe(false);

    expect(
      validateEvidenceDescriptor({
        mimeType: "image/jpeg",
        filename: "huge.jpg",
        fileSize: MAX_EVIDENCE_BYTES + 1,
      }).ok
    ).toBe(false);
  });
});
