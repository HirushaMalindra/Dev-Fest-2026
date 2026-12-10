"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArchiveBoxIcon, ArrowRight, Plus, BoatIcon, Users } from "@phosphor-icons/react";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticatedFetch, getBrowserSupabaseClient } from "../../src/lib/db/client";

interface Shipment { id: string; shipment_reference: string | null; status: string; created_at: string }
interface WorkspaceSummary {
  shipment_count: number;
  critical_issues: number;
  documents_to_review: number;
  ready_for_approval: number;
  actions: Array<{ id: string; shipment_id: string; shipment_reference: string; label: string; kind: string }>;
}
interface AccessRequest { id: string; user_id: string; email: string; requested_at: string }

export default function WorkspacePage() {
  const router = useRouter();
  const [session, setSession] = useState<import("@supabase/supabase-js").Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<"owner" | "documentation" | "viewer" | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [activity, setActivity] = useState<Array<{ id: string; action: string; entity: string; created_at: string }>>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [accessRoles, setAccessRoles] = useState<Record<string, "documentation" | "viewer">>({});
  const [shipmentsLoading, setShipmentsLoading] = useState(true);
  const [accessRequestError, setAccessRequestError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [accessRequestBusy, setAccessRequestBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      if (!data.session) router.replace("/login");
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
  }, [router]);

  useEffect(() => {
    if (!session) return;

    let active = true;
    void (async () => {
      try {
        const profileResponse = await authenticatedFetch("/api/auth/me", { cache: "no-store" });
        const profilePayload: unknown = await profileResponse.json();
        if (profileResponse.status === 403) {
          router.replace("/onboarding");
          return;
        }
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
        const summaryResponse = await authenticatedFetch("/api/workspace/summary", { cache: "no-store" });
        const summaryPayload: unknown = await summaryResponse.json();
        if (!summaryResponse.ok) throw new Error(z.object({ error: z.string() }).parse(summaryPayload).error);
        const summaryResult = z.object({
          summary: z.object({
            shipment_count: z.number().int().nonnegative(),
            critical_issues: z.number().int().nonnegative(),
            documents_to_review: z.number().int().nonnegative(),
            ready_for_approval: z.number().int().nonnegative(),
            actions: z.array(z.object({
              id: z.string(),
              shipment_id: z.string().uuid(),
              shipment_reference: z.string(),
              label: z.string(),
              kind: z.string(),
            })),
          }),
          activity: z.array(z.object({
            id: z.string().uuid(),
            action: z.string(),
            entity: z.string(),
            created_at: z.string(),
          })),
        }).parse(summaryPayload);
        if (active) {
          setRole(profile.role);
          setShipments(result.shipments);
          setSummary(summaryResult.summary);
          setActivity(summaryResult.activity);
          setError(null);
          setShipmentsLoading(false);
        }

        if (profile.role === "owner") {
          try {
            const accessResponse = await authenticatedFetch("/api/auth/access-requests", { cache: "no-store" });
            const accessPayload: unknown = await accessResponse.json();
            if (!accessResponse.ok) throw new Error(z.object({ error: z.string() }).parse(accessPayload).error);
            const requests = z.object({ requests: z.array(z.object({
              id: z.string().uuid(),
              user_id: z.string().uuid(),
              email: z.string(),
              requested_at: z.string(),
            })) }).parse(accessPayload).requests;
            if (active) {
              setAccessRequests(requests);
              setAccessRequestError(null);
            }
          } catch (cause) {
            if (active) {
              setAccessRequestError(cause instanceof Error ? cause.message : String(cause));
            }
          }
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (active) setShipmentsLoading(false);
      }
    })();

    return () => { active = false; };
  }, [router, session]);

  async function signOut() {
    const { error: signOutError } = await getBrowserSupabaseClient().auth.signOut();
    if (signOutError) setError(signOutError.message);
    else router.replace("/login");
  }

  async function reviewAccessRequest(id: string, decision: "approve" | "reject", memberRole: "documentation" | "viewer" = "documentation") {
    setAccessRequestBusy(id);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/auth/access-requests/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision, role: memberRole }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      setAccessRequests((current) => current.filter((request) => request.id !== id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAccessRequestBusy(null);
    }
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
    return <main aria-label="Opening workspace" aria-busy="true" className="mx-auto min-h-screen max-w-[1440px] px-5 py-12 sm:px-8">
      <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
      <div className="mt-8 h-48 animate-pulse rounded-lg bg-slate-100" />
    </main>;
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
      <main className="mx-auto grid max-w-[1440px] gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="flex flex-col justify-between border-b border-slate-200 pb-5 lg:min-h-[calc(100vh-160px)] lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
          <nav aria-label="Workspace navigation" className="flex gap-2 overflow-x-auto lg:flex-col">
            <a href="#dashboard" className="rounded-md bg-[#E8EFFF] px-3 py-2 text-sm font-semibold text-[#2454E6]">Dashboard</a>
            <a href="#shipments" className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white">Shipments</a>
            {role === "owner" && <a href="#access-requests" className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white">Team access{accessRequests.length > 0 ? ` (${accessRequests.length})` : ""}</a>}
          </nav>
          <div className="hidden border-t border-slate-200 pt-4 text-sm text-slate-700 lg:block">
            <p className="truncate font-semibold">{session.user.email}</p>
            <p className="mt-1 capitalize text-slate-500">{role ?? "Loading role"}</p>
            <button type="button" onClick={() => void signOut()} className="mt-3 text-sm font-semibold text-[#2454E6] underline underline-offset-2">Sign out</button>
          </div>
        </aside>
        <div id="dashboard" className="min-w-0">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div><p className="mb-2 text-sm font-semibold text-[#2454E6]">Workspace</p><h1 className="text-3xl font-bold tracking-tight text-[#14213D] sm:text-4xl">Shipment overview</h1></div>
            {role && role !== "viewer" && <button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-md bg-[#2454E6] px-4 text-sm font-bold text-white hover:bg-blue-800"><Plus size={18} weight="bold" aria-hidden="true" /> New shipment</button>}
          </div>
          {error && <div role="alert" className="mb-5 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-950">
            <p>We couldn’t load the workspace data.</p>
            <details className="mt-2"><summary className="cursor-pointer font-semibold">Technical details</summary><pre className="mt-2 whitespace-pre-wrap text-xs">{error}</pre></details>
            <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-md border border-red-300 bg-white px-3 py-2 font-semibold">Retry</button>
          </div>}
          <section aria-label="Workspace summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Shipments in workspace", summary?.shipment_count],
              ["Critical issues open", summary?.critical_issues],
              ["Documents to review", summary?.documents_to_review],
              ["Ready for approval", summary?.ready_for_approval],
            ].map(([label, value]) => (
              <div key={String(label)} className="border border-slate-200 bg-white p-5">
                <p className="text-sm text-slate-600">{label}</p>
                {summary ? <p className="mt-3 text-3xl font-bold tracking-tight text-[#14213D]">{value}</p> : <div aria-label="Loading summary" className="mt-3 h-9 w-14 animate-pulse rounded bg-slate-100" />}
              </div>
            ))}
          </section>
          <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)]">
            <div className="border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold text-[#14213D]">Next actions</h2>
              {shipmentsLoading || !summary ? (
                <div aria-label="Loading next actions" aria-busy="true" className="mt-4 space-y-3">{[0, 1, 2].map((row) => <div key={row} className="h-12 animate-pulse rounded bg-slate-100" />)}</div>
              ) : summary.actions.length === 0 ? (
                <p className="mt-4 text-sm leading-6 text-slate-600">{shipments.length === 0 ? "Create a shipment to begin, then upload an invoice to start document review." : "No unresolved actions. Upload or review documents as needed."}</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200">
                  {summary.actions.map((action) => (
                    <li key={`${action.kind}-${action.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div><p className="font-semibold text-[#14213D]">{action.label}</p><p className="mt-1 text-sm text-slate-600">{action.shipment_reference}</p></div>
                      <Link href={`/shipments/${action.shipment_id}`} className="inline-flex min-h-10 items-center gap-1 rounded-md border border-slate-300 px-3 text-sm font-semibold text-[#14213D] hover:bg-[#F2F6FC]">Open <ArrowRight size={15} aria-hidden="true" /></Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold text-[#14213D]">Recent activity</h2>
              {shipmentsLoading ? <div aria-label="Loading recent activity" className="mt-4 h-24 animate-pulse rounded bg-slate-100" /> : activity.length === 0 ? (
                <p className="mt-4 text-sm leading-6 text-slate-600">Activity will appear here after your team uploads or reviews a document.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200">
                  {activity.map((item) => <li key={item.id} className="py-3 first:pt-0"><p className="text-sm font-medium text-[#14213D]">{item.action.replaceAll(".", " ")}</p><p className="mt-1 text-xs capitalize text-slate-500">{item.entity} · {new Date(item.created_at).toLocaleString()}</p></li>)}
                </ul>
              )}
            </div>
          </section>

          <section id="shipments" className="mt-6 border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-[#14213D]">Shipments</h2>{role === "viewer" && <span className="text-xs text-slate-500">Read-only access</span>}</div>
            {shipmentsLoading ? (
              <div aria-label="Loading shipments" aria-busy="true" className="mt-4 space-y-3">{[0, 1, 2].map((row) => <div key={row} className="h-14 animate-pulse rounded bg-slate-100" />)}</div>
            ) : shipments.length === 0 && !error ? (
              <p className="mt-4 text-sm leading-6 text-slate-600">No shipments yet. Create a shipment to start uploading documents.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <div className="min-w-[540px]">
                  <div className="grid grid-cols-[1fr_140px_90px] border-b border-slate-200 bg-[#F2F6FC] px-4 py-3 text-xs font-bold text-slate-600"><span>Reference</span><span>Status</span><span className="text-right">Open</span></div>
                  {shipments.map((shipment) => (
                    <Link key={shipment.id} href={`/shipments/${shipment.id}`} className="group grid grid-cols-[1fr_140px_90px] items-center border-b border-slate-100 px-4 py-4 last:border-0 hover:bg-blue-50/50">
                      <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-md border border-slate-200 text-slate-600"><ArchiveBoxIcon size={18} aria-hidden="true" /></span><div><p className="font-semibold text-[#14213D]">{shipment.shipment_reference ?? `Shipment ${shipment.id.slice(0, 8)}`}</p><p className="mt-1 text-xs text-slate-500">Created {new Date(shipment.created_at).toLocaleDateString()}</p></div></div>
                      <span className="w-fit rounded-full bg-[#E8EFFF] px-2.5 py-1 text-xs font-bold capitalize text-[#1E458F]">{shipment.status}</span>
                      <span className="justify-self-end text-slate-500 group-hover:text-[#2454E6]"><span className="sr-only">Open shipment</span><ArrowRight size={19} aria-hidden="true" /></span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          {role === "owner" && <section id="access-requests" className="mt-6 border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2"><Users size={20} aria-hidden="true" className="text-[#2454E6]" /><h2 className="text-lg font-bold text-[#14213D]">Team access requests</h2></div>
            {accessRequestError ? (
              <div role="alert" className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-semibold">
                  {accessRequestError.includes("organisation_access_requests")
                    ? "Team access storage is missing from this Supabase project."
                    : "Team access requests could not be loaded."}
                </p>
                <p className="mt-1">Run <code>supabase/schema.sql</code> in this development project’s Supabase SQL Editor, then retry.</p>
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold">Technical details</summary>
                  <pre className="mt-2 whitespace-pre-wrap text-xs">{accessRequestError}</pre>
                </details>
                <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-md border border-amber-400 bg-white px-3 py-2 font-semibold">Retry</button>
              </div>
            ) : accessRequests.length === 0 ? <p className="mt-3 text-sm text-slate-600">No pending requests.</p> : (
              <ul className="mt-3 divide-y divide-slate-200">
                {accessRequests.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div><p className="font-semibold text-[#14213D]">{item.email}</p><p className="mt-1 text-xs text-slate-500">Requested {new Date(item.requested_at).toLocaleDateString()}</p></div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`role-${item.id}`}>Role for {item.email}</label>
                      <select id={`role-${item.id}`} value={accessRoles[item.id] ?? "documentation"} onChange={(event) => setAccessRoles((current) => ({ ...current, [item.id]: event.currentTarget.value === "viewer" ? "viewer" : "documentation" }))} className="h-10 rounded-md border border-slate-300 px-2 text-sm">
                        <option value="documentation">Documentation</option><option value="viewer">Viewer</option>
                      </select>
                      <button type="button" disabled={accessRequestBusy === item.id} onClick={() => void reviewAccessRequest(item.id, "approve", accessRoles[item.id])} className="h-10 rounded-md bg-[#2454E6] px-3 text-sm font-semibold text-white disabled:opacity-60">Approve</button>
                      <button type="button" disabled={accessRequestBusy === item.id} onClick={() => void reviewAccessRequest(item.id, "reject")} className="h-10 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-60">Reject</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>}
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
