"use client";

// Signup page — lives at the route "/signup".
// Step 0: choose account type (patient or provider).
// Step 1: email + password.
// On success: patients go to /onboarding, providers go to /onboarding/provider.

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";

type AccountType = "patient" | "provider";

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1>(0);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleChooseType(type: AccountType) {
    setAccountType(type);
    setStep(1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signUp({ email, password });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    // Route based on account type chosen in step 0
    if (accountType === "provider") {
      router.push("/onboarding/provider");
    } else {
      router.push("/onboarding");
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-gray-50">
      <div className="w-full max-w-sm space-y-6 bg-white p-8 rounded-2xl shadow-sm">
        {/* Heart icon — shown on both steps */}
        <div className="flex justify-center">
          <Image
            src="/plain-heart-logo.png"
            alt="Know by Heart"
            height={60}
            width={60}
            style={{ height: "60px", width: "auto" }}
            className="mix-blend-multiply"
          />
        </div>

        {/* ── Step 0: choose account type ── */}
        {step === 0 && (
          <>
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold text-gray-900">Create an account</h1>
              <p className="text-sm text-gray-500">Who are you signing up as?</p>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => handleChooseType("patient")}
                className="w-full rounded-xl border-2 border-gray-200 p-5 text-left hover:border-rose-300 hover:bg-rose-50 transition-colors group"
              >
                <p className="font-semibold text-gray-900 group-hover:text-rose-700">I'm a patient</p>
                <p className="text-sm text-gray-500 mt-0.5">
                  Log daily symptoms, track medications, and share reports with my care team.
                </p>
              </button>

              <button
                onClick={() => handleChooseType("provider")}
                className="w-full rounded-xl border-2 border-gray-200 p-5 text-left hover:border-rose-300 hover:bg-rose-50 transition-colors group"
              >
                <p className="font-semibold text-gray-900 group-hover:text-rose-700">I'm a healthcare provider</p>
                <p className="text-sm text-gray-500 mt-0.5">
                  View patient check-ins, trends, and reports. Message patients securely.
                </p>
              </button>
            </div>

            <p className="text-center text-sm text-gray-500">
              Already have an account?{" "}
              <Link href="/login" className="text-rose-600 hover:underline font-medium">
                Log in
              </Link>
            </p>
          </>
        )}

        {/* ── Step 1: email + password ── */}
        {step === 1 && (
          <>
            <div className="space-y-1">
              <button
                onClick={() => setStep(0)}
                className="text-xs text-gray-400 hover:text-gray-600 mb-1 flex items-center gap-1"
              >
                ← Back
              </button>
              <h1 className="text-2xl font-semibold text-gray-900">Create an account</h1>
              <p className="text-sm text-gray-500">
                Signing up as a{" "}
                <span className="font-medium text-rose-600">
                  {accountType === "provider" ? "healthcare provider" : "patient"}
                </span>
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="email" className="block text-base font-medium text-gray-700">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="password" className="block text-base font-medium text-gray-700">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="new-password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  placeholder="At least 6 characters"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-base font-medium text-white hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? "Creating account…" : "Create account"}
              </button>
            </form>

            <p className="text-center text-sm text-gray-500">
              Already have an account?{" "}
              <Link href="/login" className="text-rose-600 hover:underline font-medium">
                Log in
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
