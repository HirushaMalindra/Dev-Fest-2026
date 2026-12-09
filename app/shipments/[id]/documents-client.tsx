"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import modelConfig from "../../../config/model.json";

const documentStatusSchema = z.object({
  id: z.string().uuid(),
  doc_type: z.string(),
  version: z.number().int().positive(),
  superseded: z.boolean(),
  processing_status: z.enum(["queued", "reading", "ready", "failed"]),
  processing_error: z.string().nullable(),
  attempt_count: z.number().int().nonnegative(),
  created_at: z.string(),
});
const documentsResponseSchema = z.object({ documents: z.array(documentStatusSchema) });
type ShipmentDocument = z.infer<typeof documentStatusSchema>;

export default function DocumentsClient({ shipmentId }: { shipmentId: string }) {
  const [documents, setDocuments] = useState<ShipmentDocument[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshDocuments = useCallback(async () => {
    try {
      const response = await fetch(`/api/shipments/${shipmentId}/documents`, { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = z.object({ error: z.string() }).parse(payload).error;
        throw new Error(message);
      }
      setDocuments(documentsResponseSchema.parse(payload).documents);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    void refreshDocuments();
    const timer = window.setInterval(() => void refreshDocuments(), 2000);
    return () => window.clearInterval(timer);
  }, [refreshDocuments]);

  async function uploadDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const form = event.currentTarget;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(`/api/shipments/${shipmentId}/documents`, {
        method: "POST",
        body,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      setFile(null);
      form.reset();
      await refreshDocuments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setUploading(false);
    }
  }

  async function retryDocument(documentId: string) {
    setRetryingId(documentId);
    setError(null);
    try {
      const response = await fetch(
        `/api/shipments/${shipmentId}/documents/${documentId}/retry`,
        { method: "POST" },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      await refreshDocuments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRetryingId(null);
    }
  }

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
        <h2 className="font-bold text-slate-950">Upload a document</h2>
        <form onSubmit={uploadDocument} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-semibold text-slate-700">
            PDF file
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
              className="mt-2 block w-full rounded-md border border-slate-300 p-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={!file || uploading}
            className="h-10 rounded-md bg-slate-900 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </form>
        {error && <p role="alert" className="mt-4 text-sm font-semibold text-red-700">{error}</p>}
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-950">Documents</h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-600">Loading document statuses…</p>
        ) : documents.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No documents uploaded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {documents.map((document) => (
              <li key={document.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {document.doc_type.replaceAll("_", " ")} · version {document.version}
                      {document.superseded && " · superseded"}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {document.processing_status} · attempt {document.attempt_count}
                    </p>
                  </div>
                  {document.processing_status === "failed" && (
                    <button
                      type="button"
                      onClick={() => void retryDocument(document.id)}
                      disabled={retryingId === document.id}
                      className="h-9 rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800 disabled:opacity-50"
                    >
                      {retryingId === document.id ? "Retrying…" : "Retry"}
                    </button>
                  )}
                </div>
                {document.processing_error && (
                  <p
                    role="status"
                    className={`mt-2 text-sm ${
                      document.processing_error.startsWith("waiting for API quota")
                        ? "font-semibold text-amber-800"
                        : "text-red-700"
                    }`}
                  >
                    {document.processing_error}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
