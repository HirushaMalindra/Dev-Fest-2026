"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle, Copy, FilePdf, MagnifyingGlass, WarningCircle, XCircle, UploadSimple } from "@phosphor-icons/react";

const claims = [
  { id: "c1", fact: "invoice_number", value: "SL-EXP-2026-1001", page: 1, confidence: 98, path: "A/B", status: "agreed", snippet: "Invoice No: SL-EXP-2026-1001" },
  { id: "c2", fact: "net_weight_kg", value: "1,034 kg", page: 1, confidence: 95, path: "A/B", status: "agreed", snippet: "Net Weight: 1034.0 kg" },
  { id: "c3", fact: "gross_weight_kg", value: "1,095.5 kg", page: 1, confidence: 94, path: "A/B", status: "agreed", snippet: "Gross Weight: 1095.5 kg" },
  { id: "c4", fact: "package_count", value: "41 cartons", page: 1, confidence: 91, path: "A", status: "disputed", snippet: "Total Packages: 41 cartons", other: "45 cartons (Path B)" },
];

const issues = [
  { id: "i1", severity: "Critical", rule: "package_count_match", title: "Package counts disagree", detail: "Commercial invoice says 41 cartons on page 1; the packing list says 45 cartons on page 1.", fix: "packing_list", confidence: "High", status: "Open" },
  { id: "i2", severity: "Warning", rule: "name_match", title: "Buyer name spelling differs", detail: "The suffix is different in the invoice and transport document.", fix: "bill_of_lading", confidence: "Low", status: "Assigned" },
];

export default function ShipmentPage() {
  const [tab, setTab] = useState("documents");
  const [selectedPage, setSelectedPage] = useState(1);
  const [selectedClaim, setSelectedClaim] = useState<(typeof claims)[number] | null>(null);
  const [corrected, setCorrected] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [issueStatus, setIssueStatus] = useState<Record<string, string>>(Object.fromEntries(issues.map((issue) => [issue.id, issue.status])));
  const [rerunMessage, setRerunMessage] = useState("");

  const confirmClaim = () => {
    setCorrected(true);
  };

  const draftEmail = (issue: (typeof issues)[number]) => {
    setEmailDraft(`Subject: Package count confirmation needed\n\nHello,\n\n${issue.detail}\n\nPlease confirm the correct value or send a corrected document.\n\nThanks,\nDemo Owner`);
  };

  return (
    <div className="min-h-screen pb-14">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3 text-slate-950" aria-label="ExportReady shipments"><span className="grid h-9 w-9 place-items-center rounded-md border border-slate-300"><ArrowLeft size={18} /></span><div><p className="text-sm font-bold">SYN-001</p><p className="text-xs text-slate-500">Ceylon Tea · FOB · Sea Freight</p></div></Link>
          <div className="flex items-center gap-2"><span className="hidden rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 sm:block">Review in progress</span><button className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-800" aria-label="Demo owner profile">DO</button></div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8">
        <div className="mb-5 border-b border-slate-200">
          <nav className="flex gap-6" aria-label="Shipment tabs">
            {[["documents","Documents"],["review","Review"],["issues","Issues"],["report","Report"]].map(([key,label]) => <button key={key} onClick={() => setTab(key)} className={`border-b-2 px-1 pb-3 text-sm font-bold transition ${tab === key ? "border-blue-700 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>{label}{key === "issues" && <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-xs text-red-700">2</span>}</button>)}
          </nav>
        </div>

        {tab === "documents" && (
          <section>
            <div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-semibold text-blue-700">Document set</p><h1 className="mt-1 text-2xl font-bold text-slate-950">Source files</h1></div><button className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-900 px-4 text-sm font-bold text-white"><UploadSimple size={18} /> Upload document</button></div>
            <div className="grid gap-4 md:grid-cols-3">
              {[{name:"Commercial invoice",type:"Invoice",status:"Ready",size:"1 page"},{name:"Packing list",type:"Packing list",status:"Ready",size:"1 page"},{name:"Bill of lading",type:"Bill of lading",status:"Reading",size:"Processing"}].map((document) => <article key={document.name} className="rounded-lg border border-slate-200 bg-white p-5"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-md bg-slate-100 text-slate-700"><FilePdf size={21} /></span>{document.status === "Ready" ? <CheckCircle size={20} className="text-emerald-600" /> : <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />}</div><h2 className="mt-5 font-bold text-slate-950">{document.name}</h2><p className="mt-1 text-sm text-slate-500">{document.type} · {document.size}</p><div className="mt-4 border-t border-slate-100 pt-3 text-xs font-bold text-slate-600">{document.status}</div></article>)}
            </div>
          </section>
        )}

        {tab === "review" && (
          <section className="grid min-h-[680px] overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-[minmax(0,1.35fr)_420px]">
            <div className="border-b border-slate-200 bg-slate-100 p-4 lg:border-r lg:border-b-0">
              {selectedClaim && <div className="mb-3 flex items-start gap-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950"><MagnifyingGlass size={18} className="mt-0.5 shrink-0" /><div><b>{selectedClaim.fact}:</b> {selectedClaim.snippet}</div></div>}
              <div className="grid min-h-[610px] place-items-center overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm">
                <iframe title="Commercial invoice preview" src="/samples/commercial_invoice.pdf#page=1&zoom=page-width" className="h-[610px] w-full" />
              </div>
              <div className="mt-3 flex items-center justify-between"><button onClick={() => setSelectedPage(Math.max(1, selectedPage - 1))} className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-bold">Previous</button><span className="text-sm font-bold text-slate-600">Page {selectedPage}</span><button onClick={() => setSelectedPage(selectedPage + 1)} className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-bold">Next</button></div>
            </div>
            <aside className="overflow-y-auto p-5">
              <div className="mb-5 flex items-end justify-between"><div><p className="text-xs font-semibold text-blue-700">Extracted facts</p><h2 className="mt-1 text-xl font-bold">{corrected ? "4 critical facts confirmed" : "3 of 4 confirmed"}</h2></div><span className="text-xs font-bold text-slate-500">Critical fields</span></div>
              <div className="space-y-3">
                {claims.map((claim) => (
                  <div key={claim.id} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { setSelectedClaim(claim); setSelectedPage(claim.page); } }} onClick={() => { setSelectedClaim(claim); setSelectedPage(claim.page); }} className={`w-full cursor-pointer rounded-lg border p-4 text-left transition ${selectedClaim?.id === claim.id ? "border-blue-500 bg-blue-50/40" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                    <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-slate-500">{claim.fact}</p><p className="mt-1 font-bold text-slate-950">{claim.value}</p></div><span className={`rounded-full px-2 py-1 text-xs font-bold ${claim.status === "disputed" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{claim.status === "disputed" ? "Disputed" : "Agreed"}</span></div>
                    <p className="mt-3 text-xs text-slate-500">Page {claim.page} · {claim.confidence}% · {claim.path}</p>
                    {claim.status === "disputed" && <div className="mt-3 grid grid-cols-2 gap-2"><button onClick={(event) => { event.stopPropagation(); confirmClaim(); }} className="h-9 rounded-md border border-slate-300 text-xs font-bold">Use A</button><button onClick={(event) => { event.stopPropagation(); confirmClaim(); }} className="h-9 rounded-md border border-slate-300 text-xs font-bold">Use B</button></div>}
                  </div>
                ))}
              </div>
              {selectedClaim?.status === "disputed" && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4"><p className="text-sm font-bold text-red-900">Resolve this reading</p><p className="mt-2 text-sm text-red-800">Path A: {selectedClaim.value}<br />Path B: {selectedClaim.other}</p><label className="mt-3 block text-xs font-bold text-slate-700">Correct value<input defaultValue="41" className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 font-normal" /></label><button onClick={confirmClaim} className="mt-3 h-10 w-full rounded-md bg-slate-900 text-sm font-bold text-white">Confirm critical field</button></div>}
            </aside>
          </section>
        )}

        {tab === "issues" && (
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold text-blue-700">Discrepancy queue</p><h1 className="mt-1 text-2xl font-bold">Issues</h1></div><button onClick={() => setRerunMessage("Re-run complete: 1 issue resolved, 0 new, 1 unchanged")} className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700">Re-run checks</button></div>
            {rerunMessage && <p role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">{rerunMessage}</p>}
            <div className="space-y-3">
              {issues.map((issue) => <article key={issue.id} className="rounded-lg border border-slate-200 bg-white p-5"><div className="grid gap-5 md:grid-cols-[150px_1fr_230px]"><div><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${issue.severity === "Critical" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>{issue.severity === "Critical" ? <WarningCircle size={14} /> : <XCircle size={14} />}{issue.severity}</span><p className="mt-3 font-mono text-xs text-slate-500">{issue.rule}</p></div><div><h2 className="font-bold text-slate-950">{issue.title}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{issue.detail}</p></div><div className="border-t border-slate-100 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0"><p className="text-xs font-bold text-slate-500">Suggested fix</p><p className="mt-1 text-sm font-bold text-slate-950">{issue.fix}</p><p className="mt-1 text-xs text-slate-500">Confidence: {issue.confidence}</p><select value={issueStatus[issue.id]} onChange={(event) => setIssueStatus((current) => ({...current,[issue.id]:event.target.value}))} className="mt-3 h-9 w-full rounded-md border border-slate-300 px-2 text-sm"><option>Open</option><option>Assigned</option><option>Awaiting reply</option><option>Fixed</option><option>Closed</option></select></div></div><div className="mt-4 flex justify-end border-t border-slate-100 pt-4"><button onClick={() => draftEmail(issue)} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-700">Draft email</button></div></article>)}
            </div>
            {emailDraft && <div className="mt-5 rounded-lg border border-slate-200 bg-white p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Clarification draft</h2><button onClick={async () => { await navigator.clipboard.writeText(emailDraft); setCopied(true); }} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-bold"><Copy size={16} />{copied ? "Copied" : "Copy"}</button></div><textarea value={emailDraft} onChange={(event) => setEmailDraft(event.target.value)} className="h-52 w-full resize-none rounded-md border border-slate-300 p-3 text-sm leading-6" /><label className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-700"><input type="checkbox" className="h-4 w-4" /> I reviewed this draft</label></div>}
          </section>
        )}

        {tab === "report" && (
          <section className="grid gap-5 lg:grid-cols-2"><article className="rounded-lg border border-slate-200 bg-white p-6"><p className="text-xs font-semibold text-blue-700">Readiness summary</p><h1 className="mt-2 text-2xl font-bold">Internal document-readiness check</h1><div className="mt-6 space-y-3"><div className="flex justify-between border-b border-slate-100 pb-3 text-sm"><span>Required documents</span><b className="text-emerald-700">Pass</b></div><div className="flex justify-between border-b border-slate-100 pb-3 text-sm"><span>Critical issues</span><b className="text-red-700">1 open</b></div><div className="flex justify-between text-sm"><span>Owner approval</span><b className="text-slate-500">Blocked</b></div></div></article><article className="rounded-lg border border-slate-200 bg-slate-900 p-6 text-white"><p className="text-xs font-bold text-blue-300">Report package</p><h2 className="mt-3 text-xl font-bold">PDF and CSV exports</h2><p className="mt-3 text-sm leading-6 text-slate-300">Available after the required gates pass.</p><button disabled className="mt-6 h-10 rounded-md bg-white/10 px-4 text-sm font-bold text-slate-400">Download report</button></article></section>
        )}
      </main>
      <footer className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 px-5 py-3 text-center text-xs text-slate-600 backdrop-blur">Internal document-readiness check. Not customs approval.</footer>
    </div>
  );
}
