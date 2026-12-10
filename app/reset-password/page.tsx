"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthShell from "../../src/components/auth-shell";
import { getBrowserSupabaseClient } from "../../src/lib/db/client";

export default function ResetPasswordPage() {
  const [recoverySession, setRecoverySession] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabaseClient();
    void supabase.auth.getSession().then(({ data }) => setRecoverySession(Boolean(data.session)));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setRecoverySession(Boolean(session));
    });
    return () => subscription.unsubscribe();
  }, []);

  async function sendReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { error: resetError } = await getBrowserSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw new Error(resetError.message);
      setMessage("If an account exists for that address, a password reset link has been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < 10) {
      setError("Use at least 10 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: updateError } = await getBrowserSupabaseClient().auth.updateUser({ password });
      if (updateError) throw new Error(updateError.message);
      setMessage("Your password has been updated. Sign in with your new password.");
      await getBrowserSupabaseClient().auth.signOut();
      setRecoverySession(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell heading={recoverySession ? "Choose a new password" : "Account recovery"}>
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#14213D]">{recoverySession ? "Set a new password" : "Reset your password"}</h2>
      <p className="mt-2 text-sm text-slate-600">{recoverySession ? "Choose a password you have not used here before." : "We’ll send a password reset link if the account exists."}</p>
      <form onSubmit={recoverySession ? savePassword : sendReset} className="mt-7 space-y-5">
        {recoverySession ? (
          <label className="block text-sm font-semibold text-slate-700">
            New password
            <input name="password" type="password" autoComplete="new-password" minLength={10} required className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
            <span className="mt-1 block text-xs font-normal text-slate-500">At least 10 characters.</span>
          </label>
        ) : (
          <label className="block text-sm font-semibold text-slate-700">
            Company email
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.currentTarget.value)} className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
          </label>
        )}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950">{error}</p>}
        {message && <p role="status" className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-950">{message}</p>}
        <button type="submit" disabled={busy} className="h-12 w-full rounded-md bg-[#2454E6] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Saving…" : recoverySession ? "Save password" : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600"><Link href="/login" className="font-semibold text-[#2454E6] underline underline-offset-2">Back to sign in</Link></p>
    </AuthShell>
  );
}
