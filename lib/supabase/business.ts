import { createClient } from "@/lib/supabase/server";
import type { Business } from "@/types/database";

export async function getAuthenticatedBusiness(): Promise<{
  user: { id: string; email?: string } | null;
  business: Business | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, business: null };
  }

  const { data: businesses } = await supabase
    .from("businesses")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1);

  return {
    user: { id: user.id, email: user.email },
    business: (businesses?.[0] as Business | undefined) ?? null,
  };
}
