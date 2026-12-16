import { NextResponse } from "next/server";
import { getAuthenticatedBusiness } from "@/lib/supabase/business";
import { createAdminClient } from "@/lib/supabase/admin";
import { restoreJudgeDemoWorkspace } from "@/lib/judge-demo";

export async function POST() {
  try {
    const { user, business } = await getAuthenticatedBusiness();
    if (!user || !business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!business.is_demo || !business.is_system_managed) {
      return NextResponse.json(
        {
          error:
            "Judge demo restore is restricted strictly to the system-managed Judge Demo workspace.",
        },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const res = await restoreJudgeDemoWorkspace(admin, business.id, user.id);

    return NextResponse.json({
      ok: true,
      ...res,
      message: `Restored ${business.name} with ${res.leadsSeeded} synthetic leads, ${res.conversationsSeeded} sample conversations, and ${res.paymentsSeeded} synthetic payments.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to restore judge demo workspace" },
      { status: 500 }
    );
  }
}
