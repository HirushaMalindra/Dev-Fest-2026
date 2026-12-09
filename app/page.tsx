"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArchiveBoxIcon, ArrowRight, Plus, BoatIcon } from "@phosphor-icons/react";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticatedFetch, getBrowserSupabaseClient } from "../src/lib/db/client";

interface Shipment { id: string; shipment_reference: string | null; status: string; created_at: string }

export default function Home() {
  const [session, setSession] = useState<import("@supabase/supabase-js").Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<"owner" | "documentation" | "viewer" | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [shipmentsLoading, setShipmentsLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    let active = true;
    let supabase: SupabaseClient;
    try {
      supabase = getBrowserSupabaseClient();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      queueMicrotask(() => {
        if (active) {
          setError(message);
          setAuthReady(true);
        }
      });
      return () => { active = false; };
    }
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setShipmentsLoading(Boolean(data.session));
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setShipmentsLoading(Boolean(nextSession));
      if (!nextSession) {
        setShipments([]);
        setRole(null);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) return;

    let active = true;
    void (async () => {
      try {
        const profileResponse = await authenticatedFetch("/api/auth/me", { cache: "no-store" });
        const profilePayload: unknown = await profileResponse.json();
        if (!profileResponse.ok) throw new Error(z.object({ error: z.string() }).parse(profilePayload).error);
        const profile = z.object({ role: z.enum(["owner", "documentation", "viewer"]) }).parse(profilePayload);
        const shipmentResponse = await authenticatedFetch("/api/shipments", { cache: "no-store" });
        const shipmentPayload: unknown = await shipmentResponse.json();
        if (!shipmentResponse.ok) throw new Error(z.object({ error: z.string() }).parse(shipmentPayload).error);
        const result = z.object({ shipments: z.array(z.object({
          id: z.string().uuid(),
          shipment_reference: z.string().nullable(),
          status: z.string(),
          created_at: z.string(),
        })) }).parse(shipmentPayload);
        if (active) {
          setRole(profile.role);
          setShipments(result.shipments);
          setError(null);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (active) setShipmentsLoading(false);
      }
    })();

    return () => { active = false; };
  }, [session]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const { data, error: signInError } = await getBrowserSupabaseClient().auth.signInWithPassword({ email, password });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      setSession(data.session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function signOut() {
    const { error: signOutError } = await getBrowserSupabaseClient().auth.signOut();
    if (signOutError) setError(signOutError.message);
  }

  async function createShipment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role || role === "viewer") return;
    setCreating(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const body = {
      shipment_reference: form.get("shipment_reference"),
      buyer_name: form.get("buyer_name"),
      product_description: form.get("product_description"),
      quantity: form.get("quantity") ? Number(form.get("quantity")) : undefined,
      currency: form.get("currency"),
      destination: form.get("destination"),
      incoterm: form.get("incoterm"),
      transport_mode: form.get("transport_mode"),
    };
    try {
      const response = await authenticatedFetch("/api/shipments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      const shipment = z.object({ shipment: z.object({
        id: z.string().uuid(),
        shipment_reference: z.string().nullable(),
        status: z.string(),
        created_at: z.string(),
      }) }).parse(payload).shipment;
      setShipments((current) => [shipment, ...current]);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCreating(false);
    }
  }

  if (!authReady) {
    return <main aria-label="Loading account" aria-busy="true" className="mx-auto min-h-screen w-full max-w-[1440px] px-5 py-12 sm:px-8">
      <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
      <div className="mt-8 h-48 animate-pulse rounded-lg bg-slate-100" />
    </main>;
  }

  if (!session) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <form onSubmit={signIn} className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-7 shadow-sm">
          <p className="text-sm font-bold text-blue-700">ExportReady</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-950">Sign in</h1>
          <p className="mt-2 text-sm text-slate-600">Use your organisation account to continue.</p>
          <label className="mt-6 block text-sm font-semibold text-slate-700">
            Email
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.currentTarget.value)} className="mt-1 h-11 w-full rounded-md border border-slate-300 px-3" />
          </label>
          <label className="mt-4 block text-sm font-semibold text-slate-700">
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.currentTarget.value)} className="mt-1 h-11 w-full rounded-md border border-slate-300 px-3" />
          </label>
          {error && <div role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950">
            <p>{error.includes("environment variables are not configured") ? "Sign-in is unavailable because authentication configuration is missing." : "We couldn’t sign you in. Check your details and try again."}</p>
            <details className="mt-2"><summary className="cursor-pointer font-semibold">Technical details</summary><pre className="mt-2 whitespace-pre-wrap text-xs">{error}</pre></details>
          </div>}
          <button type="submit" className="mt-6 h-11 w-full rounded-md bg-slate-900 px-4 text-sm font-bold text-white">Sign in</button>
        </form>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3 text-slate-950" aria-label="ExportReady home">
            <span className="grid h-10 w-10 place-items-center rounded-md bg-slate-900 text-white"><BoatIcon size={22} weight="duotone" /></span>
            <span><span className="block text-[15px] font-bold tracking-tight">ExportReady</span><span className="block text-xs text-slate-500">Document workspace</span></span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:block">{session.user.email} · {role ?? "loading role"}</span>
            <button type="button" onClick={() => void signOut()} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section>
            <div className="mb-7 flex items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-blue-700">Shipment register</p><h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Shipments</h1></div>{role && role !== "viewer" && <button onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"><Plus size={18} weight="bold" /> New shipment</button>}</div>
            {error && <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-950">
              <p>We couldn’t load the shipment list.</p>
              <details className="mt-2"><summary className="cursor-pointer font-semibold">Technical details</summary><pre className="mt-2 whitespace-pre-wrap text-xs">{error}</pre></details>
              <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-md border border-red-300 bg-white px-3 py-2 font-semibold">Retry</button>
            </div>}
            {shipmentsLoading ? (
              <div aria-label="Loading shipments" aria-busy="true" className="space-y-3">
                {[0, 1, 2].map((row) => <div key={row} className="h-20 animate-pulse rounded-lg bg-slate-100" />)}
              </div>
            ) : shipments.length === 0 && !error ? (
              <p className="mb-4 rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-700">No shipments yet. Create a shipment to start uploading documents.</p>
            ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="grid grid-cols-[1fr_120px_120px] border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold text-slate-500 sm:px-6"><span>Reference</span><span>Status</span><span className="text-right">Open</span></div>
              {shipments.map((shipment) => (
                <Link key={shipment.id} href={`/shipments/${shipment.id}`} className="group grid grid-cols-[1fr_120px_120px] items-center border-b border-slate-100 px-5 py-5 last:border-0 hover:bg-blue-50/40 sm:px-6">
                  <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 bg-white text-slate-600"><ArchiveBoxIcon size={18} /></span><div><p className="font-bold text-slate-950">{shipment.shipment_reference ?? `Shipment ${shipment.id.slice(0, 8)}`}</p><p className="mt-1 text-xs text-slate-500">Created {new Date(shipment.created_at).toLocaleDateString()}</p></div></div>
                  <span className="w-fit rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold capitalize text-amber-800">{shipment.status}</span><span className="justify-self-end text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-700"><ArrowRight size={20} /></span>
                </Link>
              ))}
            </div>
            )}
          </section>
          <aside className="h-fit rounded-lg border border-slate-200 bg-slate-900 p-6 text-white"><p className="text-xs font-bold text-blue-300">Readiness status</p><p className="mt-5 text-5xl font-bold tracking-tight">{shipments.length}</p><p className="mt-1 text-sm text-slate-300">shipments in this workspace</p><div className="mt-8 border-t border-white/10 pt-5"><p className="text-sm leading-6 text-slate-300">Compare source documents, resolve discrepancies, and keep people in the approval loop.</p></div></aside>
        </div>
      </main>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="new-shipment-title">
          <form onSubmit={createShipment} className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-lg bg-white shadow-2xl">
            <div className="sticky top-0 border-b border-slate-200 bg-white px-6 py-5"><h2 id="new-shipment-title" className="text-xl font-bold text-slate-950">New shipment</h2></div>
            <div className="grid gap-4 px-6 py-6 sm:grid-cols-2">
              {[["shipment_reference","Shipment reference","SYN-003"],["buyer_name","Buyer","Buyer name"],["product_description","Product","Ceylon Tea"],["destination","Destination","Rotterdam, Netherlands"]].map(([name,label,placeholder]) => <label key={name} className="text-sm font-bold text-slate-700">{label}<input name={name} placeholder={placeholder} required className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600" /></label>)}
              <label className="text-sm font-bold text-slate-700">Quantity<input name="quantity" type="number" min="0.01" step="any" placeholder="1000" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600" /></label>
              <label className="text-sm font-bold text-slate-700">Currency<select name="currency" defaultValue="USD" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600"><option>USD</option><option>EUR</option><option>GBP</option></select></label>
              <label className="text-sm font-bold text-slate-700">Incoterm<input name="incoterm" defaultValue="FOB" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600" /></label>
              <label className="text-sm font-bold text-slate-700">Transport mode<select name="transport_mode" defaultValue="Sea Freight" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600"><option>Sea Freight</option><option>Air Freight</option></select></label>
            </div>
            {error && <p role="alert" className="mx-6 mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4"><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-md border border-slate-300 px-4 text-sm font-bold text-slate-700">Cancel</button><button disabled={creating} className="h-10 rounded-md bg-blue-700 px-4 text-sm font-bold text-white disabled:opacity-60">{creating ? "Creating…" : "Create shipment"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
