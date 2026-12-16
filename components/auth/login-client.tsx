"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LeadPulseLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JudgeDemoCredentialsCard } from "@/components/auth/judge-demo-credentials-card";

const JUDGE_EMAIL = "whiteghostinj@gmail.com";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginClient({
  judgeMode,
  judgeDemoPassword,
}: {
  judgeMode: boolean;
  judgeDemoPassword: string | null;
}) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onSubmit",
    defaultValues: {
      email: judgeMode ? JUDGE_EMAIL : "",
      password: "",
    },
  });

  useEffect(() => {
    if (judgeMode) {
      setValue("email", JUDGE_EMAIL);
      setValue("password", "");
      clearErrors();
    }
  }, [judgeMode, setValue, clearErrors]);

  function activateJudgeLogin() {
    setErrorMsg(null);
    clearErrors();
    router.push("/login?mode=judge");
  }

  function activateOwnLogin() {
    setErrorMsg(null);
    clearErrors();
    setValue("email", "");
    setValue("password", "");
    router.push("/login");
  }

  async function onSubmit(values: LoginValues) {
    if (failedCount >= 6) {
      setErrorMsg("Too many failed login attempts. Please wait a moment before retrying.");
      return;
    }

    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });

      if (error || !data.session) {
        setFailedCount((n) => n + 1);
        setErrorMsg(error?.message || "Invalid login credentials.");
        return;
      }

      router.push("/app/dashboard");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to sign in right now.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F6F8FB] px-4 py-10">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-7 flex justify-center">
          <Link href="/">
            <LeadPulseLogo />
          </Link>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-bold text-[#101828]">
            {judgeMode ? "Judge Demo Account Login" : "Welcome back to LeadPulse AI"}
          </h1>
          <p className="mt-1 text-sm text-[#667085]">
            {judgeMode
              ? "Sign in to explore the pre-configured Ac wala Judge Demo workspace."
              : "Choose the Hackathon Judge Demo Account or sign in with your own LeadPulse account."}
          </p>

          {/* Option 1 & Option 2 Switcher */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div
              className={`rounded-xl border p-3.5 transition-colors ${
                judgeMode
                  ? "border-[#14B8A6] bg-teal-50/50"
                  : "border-[#E4E7EC] bg-[#F9FAFB]"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#101828]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#14B8A6]" />
                Option 1: Judge Demo Account
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-[#475467]">
                {JUDGE_EMAIL}
              </p>
              <button
                type="button"
                onClick={activateJudgeLogin}
                className="mt-2.5 w-full rounded-lg bg-[#101828] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D2939]"
              >
                Continue to Judge Login
              </button>
            </div>

            <div
              className={`rounded-xl border p-3.5 transition-colors ${
                !judgeMode
                  ? "border-[#14B8A6] bg-teal-50/50"
                  : "border-[#E4E7EC] bg-[#F9FAFB]"
              }`}
            >
              <div className="text-xs font-semibold text-[#101828]">
                Option 2: Your Own Account
              </div>
              <p className="mt-1 text-[11px] text-[#475467]">
                Use your own Gmail / work email workspace
              </p>
              <div className="mt-2.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={activateOwnLogin}
                  className="flex-1 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7]"
                >
                  Login
                </button>
                <Link
                  href="/signup"
                  className="flex-1 rounded-lg bg-[#14B8A6] px-2.5 py-1.5 text-center text-xs font-semibold text-white hover:bg-[#0D9488]"
                >
                  Create New Account
                </Link>
              </div>
            </div>
          </div>

          {judgeMode && (
            <div className="mt-5">
              <JudgeDemoCredentialsCard
                email={JUDGE_EMAIL}
                password={judgeDemoPassword}
                showDirectLoginButton
              />
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#344054]">Email</label>
              <Input
                type="email"
                placeholder={judgeMode ? JUDGE_EMAIL : "you@company.com"}
                autoComplete="username"
                {...register("email")}
              />
              {isSubmitted && errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-[#344054]">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#14B8A6] hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="pr-10"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#101828]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {isSubmitted && errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : judgeMode ? (
                "Sign In as Judge (Ac wala)"
              ) : (
                "Sign In"
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[#667085]">
            New to LeadPulse AI?{" "}
            <Link href="/signup" className="font-semibold text-[#14B8A6] hover:underline">
              Create New Account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
