import { LoginClient } from "@/components/auth/login-client";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const sp = await searchParams;
  const judgeMode = sp?.mode === "judge";
  // Only expose the configured public Judge Demo password in Judge Demo mode
  const judgeDemoPassword = judgeMode
    ? process.env.JUDGE_DEMO_PUBLIC_PASSWORD?.trim() || null
    : null;

  return <LoginClient judgeMode={judgeMode} judgeDemoPassword={judgeDemoPassword} />;
}
