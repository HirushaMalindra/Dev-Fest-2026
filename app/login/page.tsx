"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import AuthShell from "../../src/components/auth-shell";
import { getBrowserSupabaseClient } from "../../src/lib/db/client";

const sessionSchema = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) });

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ message: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await getBrowserSupabaseClient().auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) throw new Error(signInError.message);
      router.replace("/workspace");
    } catch (cause) {
      setError({
        message: "We couldn’t sign you in. Check your email and password.",
        detail: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setBusy(false);
    }
  }

  async function openSandbox() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/sandbox-login", { method: "POST" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const failure = z.object({
          code: z.string().optional(),
          error: z.string(),
        }).parse(payload);
        const message = failure.code === "SANDBOX_AUTH_FAILED"
          ? "The read-only login credentials were rejected."
          : failure.code === "SANDBOX_ACCOUNT_MISCONFIGURED"
            ? "The read-only account is missing its viewer or sandbox organisation setup."
            : failure.code === "SANDBOX_NOT_CONFIGURED"
              ? "The read-only workspace has not been configured yet."
              : "The read-only workspace could not connect to Supabase.";
        setError({ message, detail: failure.error });
        return;
      }
      const result = z.object({ session: sessionSchema }).parse(payload);
      const { error: sessionError } = await getBrowserSupabaseClient().auth.setSession(result.session);
      if (sessionError) throw new Error(sessionError.message);
      router.replace("/workspace");
    } catch (cause) {
      setError({
        message: "We couldn’t open the read-only workspace.",
        detail: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell heading="Welcome back">
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#14213D]">Sign in</h2>
      <p className="mt-2 text-sm text-slate-600">Use your organisation email and password.</p>
      <form onSubmit={signIn} className="mt-7 space-y-5">
        <label className="block text-sm font-semibold text-slate-700">
          Company email
          <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.currentTarget.value)} className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.currentTarget.value)} className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
        </label>
        <div className="flex justify-end">
          <Link href="/reset-password" className="text-sm font-medium text-[#2454E6] underline underline-offset-2">Forgot password?</Link>
        </div>
        {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950">
          <p>{error.message}</p>
          <details className="mt-2"><summary className="cursor-pointer font-semibold">Details</summary><pre className="mt-2 whitespace-pre-wrap text-xs">{error.detail}</pre></details>
        </div>}
        <button type="submit" disabled={busy} className="h-12 w-full rounded-md bg-[#2454E6] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="mt-5 flex items-center gap-3 text-xs text-slate-500" aria-hidden="true"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
      <button type="button" onClick={() => void openSandbox()} disabled={busy} className="mt-5 h-12 w-full rounded-md border border-slate-300 px-4 text-sm font-semibold text-[#14213D] hover:bg-[#F2F6FC] disabled:opacity-60">
        {busy ? "Opening workspace…" : "Open read-only workspace"}
      </button>
      <p className="mt-6 text-center text-sm text-slate-600">
        New to ExportReady? <Link href="/signup" className="font-semibold text-[#2454E6] underline underline-offset-2">Create an account</Link>
      </p>
    </AuthShell>
  );
}
