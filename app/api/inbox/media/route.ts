import { NextResponse } from "next/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CONVERSATION_MEDIA_BUCKET,
  transcribeAudioBufferWithGemini,
} from "@/lib/telegram/voice";

export async function GET(request: Request) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const messageId = searchParams.get("messageId")?.trim();
    if (!messageId) {
      return NextResponse.json({ error: "messageId is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: msg, error } = await admin
      .from("conversation_messages")
      .select("id, business_id, conversation_id, metadata")
      .eq("id", messageId)
      .eq("business_id", business.id)
      .maybeSingle();

    if (error || !msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const meta = (msg.metadata ?? {}) as Record<string, unknown>;
    const bucket =
      typeof meta.storage_bucket === "string" && meta.storage_bucket
        ? meta.storage_bucket
        : CONVERSATION_MEDIA_BUCKET;
    const storagePath = typeof meta.storage_path === "string" ? meta.storage_path : null;

    if (!storagePath || !storagePath.startsWith(`${business.id}/`)) {
      return NextResponse.json(
        { error: "Audio file is not stored for this message." },
        { status: 404 }
      );
    }

    const { data: signed, error: signErr } = await admin.storage
      .from(bucket)
      .createSignedUrl(storagePath, 300);

    if (signErr || !signed?.signedUrl) {
      console.error("[Inbox Media] stage=inbox_media_retrieval", signErr?.message);
      return NextResponse.json(
        { error: "Unable to generate playback URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      signedUrl: signed.signedUrl,
      expiresInSeconds: 300,
      mimeType: typeof meta.mime_type === "string" ? meta.mime_type : "audio/ogg",
    });
  } catch (err) {
    console.error("[Inbox Media] GET failed:", err);
    return NextResponse.json({ error: "Unable to retrieve audio" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { messageId?: string };
    const messageId = body.messageId?.trim();
    if (!messageId) {
      return NextResponse.json({ error: "messageId is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: msg, error } = await admin
      .from("conversation_messages")
      .select("id, business_id, conversation_id, metadata")
      .eq("id", messageId)
      .eq("business_id", business.id)
      .maybeSingle();

    if (error || !msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const meta = (msg.metadata ?? {}) as Record<string, unknown>;
    const bucket =
      typeof meta.storage_bucket === "string" && meta.storage_bucket
        ? meta.storage_bucket
        : CONVERSATION_MEDIA_BUCKET;
    const storagePath = typeof meta.storage_path === "string" ? meta.storage_path : null;
    const mimeType = typeof meta.mime_type === "string" ? meta.mime_type : "audio/ogg";

    if (!storagePath || !storagePath.startsWith(`${business.id}/`)) {
      return NextResponse.json(
        { error: "No stored audio available to retry transcription." },
        { status: 404 }
      );
    }

    const { data: blob, error: dlErr } = await admin.storage
      .from(bucket)
      .download(storagePath);

    if (dlErr || !blob) {
      return NextResponse.json({ error: "Unable to retrieve audio from storage." }, { status: 500 });
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const tx = await transcribeAudioBufferWithGemini({
      bytes,
      mimeType,
      businessName: business.name,
      services: business.services,
    });

    if (!tx.ok || !tx.extraction) {
      await admin
        .from("conversation_messages")
        .update({
          metadata: {
            ...meta,
            processing_status: "transcription_failed",
            failure_stage: "gemini_transcription",
            error: tx.error ?? "Transcription failed",
          },
        })
        .eq("id", msg.id)
        .eq("business_id", business.id);

      return NextResponse.json(
        { error: "Transcription failed — retry available" },
        { status: 422 }
      );
    }

    const updatedMetadata = {
      ...meta,
      processing_status: "ready",
      transcript: tx.extraction.transcript,
      detected_language: tx.extraction.detected_language,
      extracted_fields: {
        service_interest: tx.extraction.service_interest ?? null,
        quantity: tx.extraction.quantity ?? null,
        urgency: tx.extraction.urgency ?? null,
        location: tx.extraction.location ?? null,
        budget: tx.extraction.budget ?? null,
        customer_name: tx.extraction.customer_name ?? null,
      },
      error: null,
    };

    await admin
      .from("conversation_messages")
      .update({
        content: tx.extraction.transcript,
        metadata: updatedMetadata,
      })
      .eq("id", msg.id)
      .eq("business_id", business.id);

    return NextResponse.json({
      ok: true,
      transcript: tx.extraction.transcript,
      metadata: updatedMetadata,
    });
  } catch (err) {
    console.error("[Inbox Media] Retry failed:", err);
    return NextResponse.json({ error: "Unable to retry transcription" }, { status: 500 });
  }
}
