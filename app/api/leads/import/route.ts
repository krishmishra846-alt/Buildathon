import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { calculateLeadScore } from "@/lib/ai/scoring";

interface CsvLeadRow {
  full_name: string;
  phone?: string;
  email?: string;
  service_interest: string;
  location?: string;
  estimated_value?: number;
  notes?: string;
}

export async function POST(request: Request) {
  try {
    const { business } = await getAuthenticatedBusiness();
    if (!business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { rows?: CsvLeadRow[] };
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "No valid rows to import" }, { status: 400 });
    }

    const leadsToInsert = rows
      .filter((r) => r.full_name && r.service_interest)
      .slice(0, 100)
      .map((r) => {
        const est = Number(r.estimated_value) || 0;
        const scored = calculateLeadScore({
          serviceInterest: r.service_interest,
          estimatedValue: est,
          typicalMinValue: business.typical_min_value,
          typicalMaxValue: business.typical_max_value,
          fullName: r.full_name,
          phone: r.phone,
          email: r.email,
          location: r.location,
          notes: r.notes,
        });

        return {
          business_id: business.id,
          full_name: r.full_name.trim(),
          phone: r.phone?.trim() || null,
          email: r.email?.trim() || null,
          source: "csv" as const,
          service_interest: r.service_interest.trim(),
          location: r.location?.trim() || null,
          estimated_value: est,
          notes: r.notes?.trim() || null,
          status: "New" as const,
          lead_score: scored.lead_score,
          score_band: scored.score_band,
          score_breakdown: scored.score_breakdown,
          next_follow_up_at: new Date(Date.now() + 86400000).toISOString(),
        };
      });

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("leads")
      .insert(leadsToInsert)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ importedCount: data?.length ?? 0 }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CSV import failed" },
      { status: 500 }
    );
  }
}
