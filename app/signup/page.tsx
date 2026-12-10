"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import AuthShell from "../../src/components/auth-shell";
import { getBrowserSupabaseClient } from "../../src/lib/db/client";

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(10, "Use at least 10 characters."),
});

export default function SignupPage() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = signUpSchema.safeParse({
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { data, error: signUpError } = await getBrowserSupabaseClient().auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: { display_name: parsed.data.name },
          emailRedirectTo: `${window.location.origin}/onboarding`,
        },
      });
      if (signUpError) throw new Error(signUpError.message);
      if (data.session) {
        router.replace("/onboarding");
        return;
      }
      setMessage("Check your email to confirm your account, then sign in to continue.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell heading="Create your account">
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#14213D]">Create an account</h2>
      <p className="mt-2 text-sm text-slate-600">Start a workspace or request access to your organisation.</p>
      <form onSubmit={signUp} className="mt-7 space-y-4">
        <label className="block text-sm font-semibold text-slate-700">
          Your name
          <input name="name" autoComplete="name" required minLength={2} maxLength={100} className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Company email
          <input name="email" type="email" autoComplete="email" required className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Password
          <input name="password" type="password" autoComplete="new-password" minLength={10} required className="mt-2 h-12 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
          <span className="mt-1 block text-xs font-normal text-slate-500">At least 10 characters.</span>
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950">{error}</p>}
        {message && <p role="status" className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-950">{message}</p>}
        <button type="submit" disabled={busy} className="h-12 w-full rounded-md bg-[#2454E6] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">Already have an account? <Link href="/login" className="font-semibold text-[#2454E6] underline underline-offset-2">Sign in</Link></p>
    </AuthShell>
  );
}
