import { Suspense } from "react";
import DocumentsClient from "./documents-client";

export default function ShipmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<main className="p-8 text-sm text-slate-600">Loading shipment…</main>}>
      <ShipmentContent params={params} />
    </Suspense>
  );
}

async function ShipmentContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentsClient shipmentId={id} />;
}
