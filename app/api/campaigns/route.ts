import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { campaignInputSchema } from "@/schemas";

export async function POST(request: Request) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = campaignInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid campaign input" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let generatedContent = {
      instagram_caption: `Beat the heat with ${business.name}! Book ${input.service_name} today. ${input.offer_details || "Fast, reliable local service."} Message us on Telegram to book!`,
      facebook_post: `Looking for trusted ${input.service_name} for ${input.target_audience}? ${business.name} is here to help in ${business.location || "your area"}. ${input.offer_details || ""}`,
      whatsapp_message: `Hi! ${business.name} is offering ${input.service_name}. ${input.offer_details || "Reply to schedule a quick visit!"}`,
      headlines: [
        `Fast & Reliable ${input.service_name} by ${business.name}`,
        `Book ${input.service_name} in Minutes`,
      ],
      ctas: ["Message Us on Telegram", "Book Your Slot Today"],
      schedule_suggestions: [
        "Tuesday 10:00 AM — Peak homeowner planning window",
        "Friday 5:00 PM — Weekend booking reminder",
      ],
    };

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
        const resp = await ai.models.generateContent({
          model,
          contents: `Generate marketing copy for "${business.name}" (${business.industry}, ${business.location || "Local"}).
Service: ${input.service_name}
Goal: ${input.campaign_goal}
Audience: ${input.target_audience}
Offer: ${input.offer_details || "None specified"}
Platform focus: ${input.platform}
Language: ${input.language}
Tone: ${input.tone}

Return ONLY valid JSON:
{
  "instagram_caption": "string",
  "facebook_post": "string",
  "whatsapp_message": "string",
  "headlines": ["string", "string"],
  "ctas": ["string", "string"],
  "schedule_suggestions": ["string", "string"]
}`,
          config: { responseMimeType: "application/json", temperature: 0.6 },
        });
        const text = resp.text?.trim() ?? "";
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          generatedContent = JSON.parse(match[0]);
        }
      } catch (err) {
        console.error("Campaign generation fallback:", err);
      }
    }

    const supabase = await createClient();
    const { data: saved, error } = await supabase
      .from("campaign_drafts")
      .insert({
        business_id: business.id,
        service_name: input.service_name,
        campaign_goal: input.campaign_goal,
        target_audience: input.target_audience,
        offer_details: input.offer_details || null,
        platform: input.platform,
        language: input.language,
        tone: input.tone,
        generated_content: generatedContent,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ campaign: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate campaign" },
      { status: 500 }
    );
  }
}
