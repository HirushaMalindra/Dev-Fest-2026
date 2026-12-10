import Link from "next/link";
import { ArrowRight, BoatIcon, CheckCircle, FileText } from "@phosphor-icons/react/dist/ssr";

const steps = [
  ["Create a shipment", "Set the buyer, product, destination and shipment details."],
  ["Upload the documents", "Add the invoice, packing list and transport document."],
  ["Review the evidence", "Inspect each extracted value beside its source."],
  ["Resolve discrepancies", "Confirm facts, correct them or ask a person to check."],
];

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-white text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex max-w-[1320px] items-center justify-between px-5 py-4 sm:px-8" aria-label="Main navigation">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight" aria-label="ExportReady home">
            <span className="grid size-9 place-items-center rounded-md bg-[#10244A] text-white"><BoatIcon size={20} weight="duotone" aria-hidden="true" /></span>
            <span>ExportReady <span className="text-[#2454E6]">AI</span></span>
          </Link>
          <div className="flex items-center gap-5 text-sm font-medium">
            <a href="#how-it-works" className="hidden text-slate-600 hover:text-slate-950 sm:inline">How it works</a>
            <Link href="/login" className="rounded-md border border-slate-300 px-4 py-2 hover:bg-slate-50">Sign in</Link>
            <Link href="/signup" className="rounded-md bg-[#2454E6] px-4 py-2 font-semibold text-white hover:bg-blue-800">Get started</Link>
          </div>
        </nav>
      </header>

      <section className="overflow-hidden bg-[#10244A] text-white">
        <div className="mx-auto grid max-w-[1320px] gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-blue-100">
              <CheckCircle size={15} weight="fill" aria-hidden="true" /> Internal document-readiness check
            </p>
            <h1 className="max-w-[740px] text-4xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-5xl lg:text-6xl">
              Find the mismatch before the documents leave your desk.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-blue-100 sm:text-lg">
              Bring invoice, packing-list and transport details together. Inspect the source, compare values with tested rules, and keep people in control.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex h-12 items-center gap-2 rounded-md bg-[#2454E6] px-5 text-sm font-bold text-white hover:bg-blue-700">
                Create a workspace <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a href="#how-it-works" className="inline-flex h-12 items-center rounded-md border border-white/35 px-5 text-sm font-semibold text-white hover:bg-white/10">How it works</a>
            </div>
            <p className="mt-5 text-xs text-blue-200">AI reads and explains. Code compares. People decide.</p>
          </div>

          <div className="relative mx-auto w-full max-w-[570px]" aria-label="Illustration of comparing export documents" role="img">
            <div className="grid grid-cols-2 gap-3 sm:gap-5">
              {["Commercial invoice", "Packing list"].map((title, index) => (
                <div key={title} className={`relative rounded-xl bg-white p-4 text-slate-900 shadow-xl sm:p-5 ${index === 1 ? "mt-8 border-2 border-[#83A9FF]" : ""}`}>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#10244A]">
                    <FileText size={17} weight="duotone" aria-hidden="true" /> {title}
                  </div>
                  <div className="mt-5 space-y-3" aria-hidden="true">
                    <div className="h-2 w-3/4 rounded bg-slate-200" />
                    <div className="h-2 w-full rounded bg-slate-100" />
                    <div className="h-2 w-5/6 rounded bg-slate-100" />
                    <div className={`mt-4 h-10 rounded-md ${index === 1 ? "border border-[#83A9FF] bg-blue-50" : "bg-slate-50"}`} />
                    <div className="h-2 w-2/3 rounded bg-slate-100" />
                  </div>
                  <p className="mt-4 text-[11px] text-slate-500">Source evidence stays attached to each value</p>
                </div>
              ))}
            </div>
            <div className="mx-auto -mt-2 w-fit rounded-full border border-white/20 bg-[#173566] px-4 py-2 text-xs font-semibold text-blue-100">
              Compare → review → decide
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-[1320px] px-5 py-14 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-tight text-[#14213D]">A clear route from paperwork to review</h2>
          <p className="mt-3 leading-7 text-slate-600">Every value remains traceable to a document. Decisions stay with your team.</p>
        </div>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([title, detail], index) => (
            <li key={title} className="border-t-2 border-[#2454E6] bg-[#F2F6FC] p-5">
              <p className="text-xs font-bold text-[#2454E6]">0{index + 1}</p>
              <h3 className="mt-4 font-bold text-[#14213D]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-slate-200 bg-[#F2F6FC]">
        <div className="mx-auto grid max-w-[1320px] gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#14213D]">Built for export paperwork</h2>
            <p className="mt-3 leading-7 text-slate-600">A focused workspace for teams preparing shipment documents and checking that the details agree.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Gemini reads", "Extracts and explains document values when configured."],
              ["Code compares", "Tested rules find mismatches; no model decides a match."],
              ["People decide", "Review, correct and approve with an accountable person."],
            ].map(([title, detail]) => (
              <div key={title} className="border-l-2 border-[#83A9FF] pl-4">
                <h3 className="font-bold text-[#14213D]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-5 px-5 py-12 sm:px-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#14213D]">Start with the documents you have.</h2>
          <p className="mt-2 text-slate-600">Upload a file and review the evidence it produces.</p>
        </div>
        <Link href="/signup" className="inline-flex h-12 items-center gap-2 rounded-md bg-[#2454E6] px-5 text-sm font-bold text-white hover:bg-blue-800">
          Create a workspace <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
