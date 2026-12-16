import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import type { Lead } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("leads")
    .select("*")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  return (
    <LeadsWorkspace
      initialLeads={(data ?? []) as Lead[]}
      currency={business.currency}
      services={business.services}
      initialSearch={sp.q ?? ""}
    />
  );
}
