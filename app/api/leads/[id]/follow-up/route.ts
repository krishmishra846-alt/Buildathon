import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const supabase = await createClient();

    const { data: lead } = await supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("business_id", business.id)
      .single();

    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    let messageText = `Hi ${lead.full_name.replace(" (Demo)", "")}, following up from ${business.name} regarding your ${lead.service_interest} enquiry${lead.location ? ` in ${lead.location}` : ""}. Would you like us to confirm a suitable time slot for you?`;
    let usedFallback = true;

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
        const resp = await ai.models.generateContent({
          model,
          contents: `Write a short, polite, personalized follow-up message (2-3 sentences max) for a customer.
Business: ${business.name} (${business.industry})
Tone: ${business.preferred_tone}
Language: ${business.preferred_language}
Customer Name: ${lead.full_name}
Service Interest: ${lead.service_interest}
Location: ${lead.location || "N/A"}
Notes: ${lead.notes || "N/A"}
Do not invent prices or discounts. Output only the message text.`,
          config: { temperature: 0.4 },
        });
        if (resp.text?.trim()) {
          messageText = resp.text.trim();
          usedFallback = false;
        }
      } catch (err) {
        console.error("Follow-up generation fallback:", err);
      }
    }

    const { data: draft, error } = await supabase
      .from("follow_up_drafts")
      .insert({
        business_id: business.id,
        lead_id: lead.id,
        channel: lead.phone ? "whatsapp" : "telegram",
        message_text: messageText,
        status: "pending",
        due_at: lead.next_follow_up_at || new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("lead_activities").insert({
      business_id: business.id,
      lead_id: lead.id,
      activity_type: "followup_generated",
      title: "Follow-up message drafted",
      description: messageText.slice(0, 120),
    });

    return NextResponse.json({ draft, usedFallback }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate follow-up" },
      { status: 500 }
    );
  }
}
