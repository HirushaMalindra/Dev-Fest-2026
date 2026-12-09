"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArchiveBoxIcon, ArrowRight, Plus, BoatIcon } from "@phosphor-icons/react";

interface Shipment { id: string; shipment_reference: string; status: string; created_at: string }

const demoShipments: Shipment[] = [
  { id: "70000000-0000-4000-8000-000000000001", shipment_reference: "SYN-001", status: "draft", created_at: "2026-12-09T09:10:00Z" },
  { id: "70000000-0000-4000-8000-000000000002", shipment_reference: "SYN-002", status: "review", created_at: "2026-12-08T14:25:00Z" },
];

export default function Home() {
  const [shipments, setShipments] = useState<Shipment[]>(demoShipments);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/shipments").then((r) => r.ok ? r.json() : null).then((p) => { if (p?.shipments?.length) setShipments(p.shipments); }).catch(() => undefined);
  }, []);

  async function createShipment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setCreating(true); setError(null);
    const form = new FormData(event.currentTarget);
    const body = { shipment_reference: form.get("shipment_reference"), buyer_name: form.get("buyer_name"), product_description: form.get("product_description"), quantity: Number(form.get("quantity") || 0), currency: form.get("currency"), destination: form.get("destination"), incoterm: form.get("incoterm"), transport_mode: form.get("transport_mode") };
    const response = await fetch("/api/shipments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json(); setCreating(false);
    if (!response.ok) { setError(payload.error ?? "Could not create shipment"); return; }
    setShipments((current) => [payload.shipment, ...current]); setOpen(false);
  }

  return (
    <div className="min-h-screen pb-14">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3 text-slate-950" aria-label="ExportReady home">
            <span className="grid h-10 w-10 place-items-center rounded-md bg-slate-900 text-white"><BoatIcon size={22} weight="duotone" /></span>
            <span><span className="block text-[15px] font-bold tracking-tight">ExportReady</span><span className="block text-xs text-slate-500">Document workspace</span></span>
          </Link>
          <div className="flex items-center gap-3"><span className="hidden text-xs text-slate-500 sm:block">Demo organisation</span><button className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-800" aria-label="Demo owner profile">DO</button></div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section>
            <div className="mb-7 flex items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-blue-700">Shipment register</p><h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Shipments</h1></div><button onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"><Plus size={18} weight="bold" /> New shipment</button></div>
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="grid grid-cols-[1fr_120px_120px] border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold text-slate-500 sm:px-6"><span>Reference</span><span>Status</span><span className="text-right">Open</span></div>
              {shipments.map((shipment) => (
                <Link key={shipment.id} href={`/shipments/${shipment.id}`} className="group grid grid-cols-[1fr_120px_120px] items-center border-b border-slate-100 px-5 py-5 last:border-0 hover:bg-blue-50/40 sm:px-6">
                  <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 bg-white text-slate-600"><ArchiveBoxIcon size={18} /></span><div><p className="font-bold text-slate-950">{shipment.shipment_reference}</p><p className="mt-1 text-xs text-slate-500">Created {new Date(shipment.created_at).toLocaleDateString()}</p></div></div>
                  <span className="w-fit rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold capitalize text-amber-800">{shipment.status}</span><span className="justify-self-end text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-700"><ArrowRight size={20} /></span>
                </Link>
              ))}
            </div>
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
              <label className="text-sm font-bold text-slate-700">Quantity<input name="quantity" type="number" min="0" placeholder="1000" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600" /></label>
              <label className="text-sm font-bold text-slate-700">Currency<select name="currency" defaultValue="USD" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600"><option>USD</option><option>EUR</option><option>GBP</option></select></label>
              <label className="text-sm font-bold text-slate-700">Incoterm<input name="incoterm" defaultValue="FOB" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600" /></label>
              <label className="text-sm font-bold text-slate-700">Transport mode<select name="transport_mode" defaultValue="Sea Freight" className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-600"><option>Sea Freight</option><option>Air Freight</option></select></label>
            </div>
            {error && <p role="alert" className="mx-6 mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4"><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-md border border-slate-300 px-4 text-sm font-bold text-slate-700">Cancel</button><button disabled={creating} className="h-10 rounded-md bg-blue-700 px-4 text-sm font-bold text-white disabled:opacity-60">{creating ? "Creating…" : "Create shipment"}</button></div>
          </form>
        </div>
      )}
      <footer className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 px-5 py-3 text-center text-xs text-slate-600 backdrop-blur">Internal document-readiness check. Not customs approval.</footer>
    </div>
  );
}
