import { Suspense } from "react";
import DocumentsClient from "./documents-client";

export default function ShipmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<main aria-label="Loading shipment" aria-busy="true" className="mx-auto w-full max-w-[1440px] px-5 py-8 sm:px-8">
      <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
      <div className="mt-8 h-64 animate-pulse rounded-lg bg-slate-100" />
    </main>}>
      <ShipmentContent params={params} />
    </Suspense>
  );
}

async function ShipmentContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentsClient shipmentId={id} />;
}
