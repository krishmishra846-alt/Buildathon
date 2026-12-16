import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { FollowUpsClient } from "@/components/follow-ups/follow-ups-client";
import type { FollowUpDraft } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function FollowUpsPage() {
  const { business } = await getAuthenticatedBusiness();
  if (!business) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from("follow_up_drafts")
    .select("*, lead:leads(*)")
    .eq("business_id", business.id)
    .order("due_at", { ascending: true });

  return <FollowUpsClient initialDrafts={(data ?? []) as FollowUpDraft[]} />;
}
