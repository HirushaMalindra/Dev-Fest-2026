import Link from "next/link";
import { BoatIcon, Check } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

export default function AuthShell({ children, heading }: { children: ReactNode; heading: string }) {
  return (
    <main className="grid min-h-[calc(100vh-49px)] bg-white lg:grid-cols-[1fr_0.95fr]">
      <section className="relative hidden min-h-[640px] flex-col justify-between overflow-hidden bg-[#10244A] p-10 text-white lg:flex xl:p-16">
        <Link href="/" className="flex w-fit items-center gap-3 font-bold tracking-tight" aria-label="ExportReady home">
          <span className="grid size-10 place-items-center rounded-lg bg-[#2454E6]"><BoatIcon size={22} weight="duotone" aria-hidden="true" /></span>
          <span>ExportReady <span className="text-[#83A9FF]">AI</span></span>
        </Link>
        <div className="relative z-10 max-w-xl">
          <p className="mb-5 text-sm font-semibold text-[#B9D0FF]">Export paperwork, kept in view</p>
          <h1 className="text-4xl font-bold leading-tight tracking-[-0.03em] xl:text-5xl">
            Find the mismatch before the documents leave your desk.
          </h1>
          <ul className="mt-8 space-y-4 text-sm text-blue-100">
            {["AI reads and explains", "Code compares the values", "People decide"].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="grid size-7 place-items-center rounded-md bg-white/10 text-[#83A9FF]"><Check size={16} weight="bold" aria-hidden="true" /></span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-blue-200">An internal document-readiness check for export teams.</p>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-20 size-96 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-6 size-64 rounded-full border border-white/10" />
      </section>

      <section className="flex min-h-[calc(100vh-49px)] flex-col justify-center px-5 py-10 sm:px-10 lg:px-14 xl:px-24">
        <div className="mx-auto w-full max-w-[430px]">
          <Link href="/" className="mb-10 inline-flex items-center gap-2 font-bold tracking-tight text-[#10244A] lg:hidden">
            <span className="grid size-9 place-items-center rounded-md bg-[#10244A] text-white"><BoatIcon size={19} weight="duotone" aria-hidden="true" /></span>
            ExportReady <span className="text-[#2454E6]">AI</span>
          </Link>
          <p className="inline-flex rounded-full bg-[#E8EFFF] px-3 py-1 text-xs font-semibold text-[#2454E6]">{heading}</p>
          {children}
          <p className="mt-8 text-center text-xs text-slate-500">
            Values are reviewed by your team as part of an internal document-readiness check.
          </p>
        </div>
      </section>
    </main>
  );
}
