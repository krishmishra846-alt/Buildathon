"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

interface JudgeDemoCredentialsCardProps {
  email: string;
  password: string | null;
  showDirectLoginButton?: boolean;
  onDirectLoginSuccess?: () => void;
}

export function JudgeDemoCredentialsCard({
  email,
  password,
  showDirectLoginButton = true,
}: JudgeDemoCredentialsCardProps) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"email" | "password" | "both" | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);

  async function copyText(text: string, key: "email" | "password" | "both", label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setToast(`${label} copied to clipboard`);
      setTimeout(() => {
        setCopiedKey(null);
        setToast(null);
      }, 2500);
    } catch {
      setToast("Clipboard permission unavailable — please copy manually.");
      setTimeout(() => setToast(null), 3000);
    }
  }

  async function handleJudgeDemoLogin() {
    if (!password) return;
    if (failedAttempts >= 5) {
      setLoginError("Too many failed login attempts. Please wait a moment and try again.");
      return;
    }

    setLoggingIn(true);
    setLoginError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.session) {
        setFailedAttempts((n) => n + 1);
        setLoginError(
          error?.message || "Authentication failed. Verify the configured Judge Demo password."
        );
        return;
      }

      router.push("/app/dashboard");
      router.refresh();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Unable to sign in right now.");
    } finally {
      setLoggingIn(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#14B8A6]/40 bg-gradient-to-br from-[#F0FDFA] via-white to-[#F8FAFC] p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#101828] px-3 py-1 text-[11px] font-bold tracking-wider text-[#5EEAD4] uppercase">
          <ShieldCheck className="h-3.5 w-3.5 text-[#14B8A6]" />
          JUDGE DEMO ACCESS
        </span>
        <span className="text-xs font-medium text-[#475467]">
          Workspace: <strong className="text-[#101828]">Ac wala</strong> (Synthetic Demo Data)
        </span>
      </div>

      <h2 className="mt-3 text-base font-bold text-[#101828]">
        Judge Demo Login Credentials
      </h2>

      {toast && (
        <div
          role="status"
          className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-900"
        >
          <Check className="h-3.5 w-3.5 text-[#14B8A6]" />
          {toast}
        </div>
      )}

      {loginError && (
        <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {loginError}
        </div>
      )}

      <div className="mt-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
              Email
            </p>
            <p className="truncate font-mono text-sm font-semibold text-[#101828] select-all">
              {email}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => copyText(email, "email", "Judge email")}
          >
            {copiedKey === "email" ? (
              <Check className="h-3.5 w-3.5 text-[#14B8A6]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Copy Email
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
              Password
            </p>
            {password ? (
              <p className="break-all font-mono text-sm font-semibold text-[#101828] select-all">
                {password}
              </p>
            ) : (
              <p className="text-xs font-medium text-amber-800">
                Public demo password is not configured (set{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5">JUDGE_DEMO_PUBLIC_PASSWORD</code>{" "}
                in Vercel environment variables).
              </p>
            )}
          </div>
          {password && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copyText(password, "password", "Judge password")}
            >
              {copiedKey === "password" ? (
                <Check className="h-3.5 w-3.5 text-[#14B8A6]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Password
            </Button>
          )}
        </div>
      </div>

      {password && (
        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              copyText(
                `Email: ${email}\nPassword: ${password}`,
                "both",
                "Demo credentials"
              )
            }
            className="sm:w-auto"
          >
            {copiedKey === "both" ? (
              <Check className="h-4 w-4 text-[#14B8A6]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            Copy Both
          </Button>

          {showDirectLoginButton && (
            <Button
              type="button"
              variant="primary"
              onClick={handleJudgeDemoLogin}
              disabled={loggingIn}
              className="flex-1 bg-[#14B8A6] text-white hover:bg-[#0D9488]"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in to Ac wala...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Login to Judge Demo
                </>
              )}
            </Button>
          )}
        </div>
      )}

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3 text-xs text-[#667085]">
        <span>Want to explore using your own business?</span>
        <Link href="/signup" className="font-semibold text-[#101828] hover:text-[#14B8A6] hover:underline">
          Create Your Own Account →
        </Link>
      </div>
    </div>
  );
}
