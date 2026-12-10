"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { authenticatedFetch, getBrowserSupabaseClient } from "../../src/lib/db/client";

const onboardingSchema = z.object({
  status: z.enum(["member", "unassigned", "pending"]),
  role: z.enum(["owner", "documentation", "viewer"]).optional(),
  organisation_id: z.string().uuid().optional(),
  organisation_name: z.string().nullable().optional(),
  previous_request_status: z.enum(["pending", "approved", "rejected"]).optional(),
});
const searchResponseSchema = z.object({
  organisations: z.array(z.object({ id: z.string().uuid(), name: z.string() })),
});

type OnboardingState = z.infer<typeof onboardingSchema>;

export default function OnboardingPage() {
  const router = useRouter();
  const [state, setState] = useState<OnboardingState | null>(null);
  const [organisationName, setOrganisationName] = useState("");
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<Array<{ id: string; name: string }>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const response = await authenticatedFetch("/api/auth/onboarding", { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      const result = onboardingSchema.parse(payload);
      if (result.status === "member") {
        router.replace("/workspace");
        return;
      }
      setState(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    void getBrowserSupabaseClient().auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace("/login");
        return;
      }
      void refresh();
    }).catch((cause) => {
      if (active) {
        setError(cause instanceof Error ? cause.message : String(cause));
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [refresh, router]);

  async function createOrganisation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await authenticatedFetch("/api/auth/organisations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: organisationName }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      router.replace("/workspace");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function searchOrganisations(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMatches([]);
    try {
      const response = await authenticatedFetch(`/api/auth/organisations/search?q=${encodeURIComponent(search)}`, { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      const results = searchResponseSchema.parse(payload).organisations;
      setMatches(results);
      if (results.length === 0) setMessage("No organisation matched that name. Check the spelling or create a new organisation.");
      else setMessage(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function requestAccess(organisationId: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await authenticatedFetch("/api/auth/access-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organisation_id: organisationId }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      setMessage("Your request was sent to an organisation owner.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { error: signOutError } = await getBrowserSupabaseClient().auth.signOut();
    if (signOutError) setError(signOutError.message);
    else router.replace("/login");
  }

  if (loading) {
    return <main className="mx-auto max-w-3xl px-5 py-12" aria-label="Loading organisation access" aria-busy="true">
      <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
      <div className="mt-8 h-64 animate-pulse rounded-md bg-slate-100" />
    </main>;
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex items-center justify-between">
        <p className="font-bold text-[#10244A]">ExportReady <span className="text-[#2454E6]">AI</span></p>
        <button type="button" onClick={() => void signOut()} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign out</button>
      </header>
      <h1 className="mt-12 text-3xl font-bold tracking-tight text-[#14213D]">Choose your organisation</h1>
      <p className="mt-3 max-w-2xl leading-7 text-slate-600">Create a new workspace to become its first owner, or request access to an existing organisation. An owner must approve membership requests.</p>

      {error && <div role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-950">
        <p>We couldn’t complete that step. Try again or check the technical details.</p>
        <details className="mt-2"><summary className="cursor-pointer font-semibold">Technical details</summary><pre className="mt-2 whitespace-pre-wrap text-xs">{error}</pre></details>
        <button type="button" onClick={() => void refresh()} className="mt-3 rounded-md border border-red-300 bg-white px-3 py-2 font-semibold">Retry</button>
      </div>}
      {message && <p role="status" className="mt-6 rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">{message}</p>}

      {state?.status === "pending" ? (
        <section className="mt-8 border-l-4 border-[#2454E6] bg-[#F2F6FC] p-6">
          <h2 className="text-lg font-bold text-[#14213D]">Request pending</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">Your request to join <strong>{state.organisation_name ?? "the organisation"}</strong> is waiting for an owner to review it.</p>
          <button type="button" onClick={() => void refresh()} className="mt-5 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">Check request status</button>
        </section>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <section className="border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-[#14213D]">Create an organisation</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">You’ll become its first owner and can approve future members.</p>
            <form onSubmit={createOrganisation} className="mt-5 space-y-3">
              <label className="block text-sm font-semibold text-slate-700">
                Organisation name
                <input value={organisationName} onChange={(event) => setOrganisationName(event.currentTarget.value)} minLength={2} maxLength={100} required className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
              </label>
              <button disabled={busy} className="h-11 w-full rounded-md bg-[#2454E6] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60">{busy ? "Creating…" : "Create workspace"}</button>
            </form>
          </section>
          <section className="border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-[#14213D]">Request access</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Find your organisation by name. An owner must approve your request before you can use the workspace.</p>
            <form onSubmit={searchOrganisations} className="mt-5 space-y-3">
              <label className="block text-sm font-semibold text-slate-700">
                Search organisations
                <input value={search} onChange={(event) => setSearch(event.currentTarget.value)} minLength={2} maxLength={80} required className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#2454E6] focus:ring-2 focus:ring-blue-100" />
              </label>
              <button disabled={busy} className="h-11 w-full rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">{busy ? "Searching…" : "Search"}</button>
            </form>
            {matches.length > 0 && <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
              {matches.map((organisation) => (
                <li key={organisation.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="text-sm font-semibold text-slate-800">{organisation.name}</span>
                  <button type="button" onClick={() => void requestAccess(organisation.id)} disabled={busy} className="rounded-md border border-[#2454E6] px-3 py-2 text-xs font-bold text-[#2454E6] hover:bg-blue-50 disabled:opacity-60">Request access</button>
                </li>
              ))}
            </ul>}
          </section>
        </div>
      )}
    </main>
  );
}
