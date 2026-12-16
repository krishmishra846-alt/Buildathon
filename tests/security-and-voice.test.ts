import { describe, expect, it } from "vitest";
import {
  detectAudioSignature,
  MAX_VOICE_BYTES,
  MAX_VOICE_DURATION_SEC,
  validateAudioDescriptor,
  voiceExtractionSchema,
} from "@/lib/telegram/voice";
import { computeRevenueAndPipelineMetrics } from "@/lib/metrics/revenue";
import { GET as cronGet } from "@/app/api/cron/payment-reminders/route";
import { POST as webhookPost } from "@/app/api/telegram/webhook/route";
import type { Lead } from "@/types/database";

describe("Stage 3 & Stage 7: Voice-to-Lead & Security Tests", () => {
  it("detects valid OGG/Opus, MP3, WAV, and M4A audio signatures", () => {
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0]); // OggS
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]); // ID3
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]); // RIFF..WAVE
    const m4a = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]); // ..ftyp
    const bad = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]); // %PDF

    expect(detectAudioSignature(ogg)).toEqual({ mime: "audio/ogg", format: "ogg" });
    expect(detectAudioSignature(mp3)).toEqual({ mime: "audio/mpeg", format: "mp3" });
    expect(detectAudioSignature(wav)).toEqual({ mime: "audio/wav", format: "wav" });
    expect(detectAudioSignature(m4a)).toEqual({ mime: "audio/mp4", format: "m4a" });
    expect(detectAudioSignature(bad)).toBeNull();
  });

  it("rejects oversized, over-duration, or unsupported audio files", () => {
    expect(
      validateAudioDescriptor({ mimeType: "audio/ogg; codecs=opus", fileSize: 1024, durationSec: 15 }).ok
    ).toBe(true);
    expect(
      validateAudioDescriptor({ mimeType: "audio/ogg", fileSize: MAX_VOICE_BYTES + 1 }).ok
    ).toBe(false);
    expect(
      validateAudioDescriptor({ mimeType: "audio/ogg", durationSec: MAX_VOICE_DURATION_SEC + 1 }).ok
    ).toBe(false);
    expect(validateAudioDescriptor({ mimeType: "application/zip" }).ok).toBe(false);
  });

  it("validates Hindi/Hinglish voice extraction schema", () => {
    const parsed = voiceExtractionSchema.safeParse({
      transcript: "Bhai mujhe kal do split AC install karwane hain Viman Nagar mein. Budget around 35 thousand hai.",
      detected_language: "Hinglish",
      service_interest: "Split AC Installation",
      quantity: 2,
      urgency: "Tomorrow",
      location: "Viman Nagar",
      budget: "₹35,000",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects unauthorized cron invocation when CRON_SECRET is set", async () => {
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test_secret_123";
    try {
      const req = new Request("http://localhost/api/cron/payment-reminders", {
        headers: { authorization: "Bearer wrong_secret" },
      });
      const res = await cronGet(req);
      expect(res.status).toBe(401);
    } finally {
      if (prev === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prev;
    }
  });

  it("rejects invalid Telegram webhook secret with 401", async () => {
    const prev = process.env.TELEGRAM_WEBHOOK_SECRET;
    process.env.TELEGRAM_WEBHOOK_SECRET = "valid_tg_secret";
    try {
      const req = new Request("http://localhost/api/telegram/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": "forged_secret",
        },
        body: JSON.stringify({ update_id: 999999 }),
      });
      const res = await webhookPost(req);
      expect(res.status).toBe(401);
    } finally {
      if (prev === undefined) delete process.env.TELEGRAM_WEBHOOK_SECRET;
      else process.env.TELEGRAM_WEBHOOK_SECRET = prev;
    }
  });

  it("enforces Hot lead threshold >= 75 in Revenue Leakage Radar and computes velocity", () => {
    const fixedNow = new Date("2026-12-13T10:00:00.000Z").getTime();
    const baseLead: Lead = {
      id: "l1",
      business_id: "b1",
      full_name: "Test",
      phone: null,
      email: null,
      telegram_username: null,
      telegram_user_id: null,
      source: "telegram",
      service_interest: "Split AC Installation",
      notes: null,
      location: "Pune",
      urgency: "immediate",
      timeline: null,
      stated_budget: null,
      estimated_value: 20000,
      status: "Qualified",
      lead_score: 72, // Warm (<75), must NOT be in Hot Leakage Radar
      score_band: "Warm",
      score_breakdown: {
        purchase_intent: 20,
        urgency: 20,
        budget_fit: 15,
        engagement: 10,
        information_completeness: 7,
      },
      ai_summary: null,
      recommended_action: null,
      is_demo: false,
      next_follow_up_at: "2026-12-12T10:00:00.000Z",
      last_contacted_at: "2026-12-12T10:30:00.000Z",
      created_at: "2026-12-12T10:00:00.000Z",
      updated_at: "2026-12-12T10:30:00.000Z",
    };

    const hotOverdue: Lead = {
      ...baseLead,
      id: "l2",
      lead_score: 82,
      score_band: "Hot",
      status: "Converted",
      final_deal_value: 20000,
    };

    const hotOpenOverdue: Lead = {
      ...baseLead,
      id: "l3",
      lead_score: 80,
      score_band: "Hot",
      status: "New",
      estimated_value: 15000,
    };

    const m = computeRevenueAndPipelineMetrics([baseLead, hotOverdue, hotOpenOverdue], [], fixedNow);
    expect(m.leakageLeads.map((l) => l.id)).toEqual(["l3"]);
    expect(m.atRiskPipelineValue).toBe(15000);
    expect(m.velocityMetrics.leadsThisWeek).toBe(3);
    expect(m.velocityMetrics.medianFirstResponseMinutes).toBe(30);
    expect(m.velocityMetrics.sourcePerformance[0].confirmedRevenue).toBe(20000);
  });
});
