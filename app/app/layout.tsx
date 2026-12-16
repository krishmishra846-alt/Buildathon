import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, business } = await getAuthenticatedBusiness();

  if (!user) {
    redirect("/login");
  }

  if (!business) {
    redirect("/onboarding");
  }

  const supabase = await createClient();

  const now = new Date();
  const endOfTodayIso = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).toISOString();

  const [{ count: unreadInboxCount }, { count: dueFollowUpCount }] = await Promise.all([
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .gt("unread_count", 0),
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .not("status", "in", '("Converted","Lost")')
      .lte("next_follow_up_at", endOfTodayIso),
  ]);

  return (
    <AppShell
      business={business}
      userEmail={user.email}
      unreadInboxCount={unreadInboxCount ?? 0}
      dueFollowUpCount={dueFollowUpCount ?? 0}
    >
      {children}
    </AppShell>
  );
}
