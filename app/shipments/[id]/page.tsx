import Link from "next/link";
import modelConfig from "../../../config/model.json";

export default function ShipmentPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-6 py-12">
      <Link href="/" className="text-sm font-semibold text-blue-700 hover:text-blue-900">
        Back to shipments
      </Link>
      <header className="mt-8 border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold text-blue-700">Shipment workspace</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">
          Internal document-readiness check
        </h1>
        {modelConfig.useCache && (
          <span className="mt-4 inline-flex rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">
            Cached results (development mode)
          </span>
        )}
      </header>
      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-950">No processed documents yet</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Upload shipment documents to generate claims and checks from their contents.
          Nothing is preloaded into this workspace.
        </p>
      </section>
    </main>
  );
}
