"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import modelConfig from "../../../config/model.json";
import { manualClaimFactSchema } from "../../../src/lib/manual-claims";
import { diffLatestCheckRuns } from "../../../src/lib/check-diff";

const documentStatusSchema = z.object({
  id: z.string().uuid(),
  doc_type: z.string(),
  mime_type: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  version: z.number().int().positive(),
  superseded: z.boolean(),
  processing_status: z.enum(["queued", "reading", "ready", "failed"]),
  processing_error: z.string().nullable(),
  attempt_count: z.number().int().nonnegative(),
  created_at: z.string(),
});
const documentsResponseSchema = z.object({ documents: z.array(documentStatusSchema) });
type ShipmentDocument = z.infer<typeof documentStatusSchema>;
const reviewClaimSchema = z.object({
  id: z.string().uuid(),
  document_id: z.string().uuid(),
  fact: z.string(),
  value: z.unknown(),
  unit: z.string().nullable().optional(),
  path: z.enum(["A", "B", "M"]),
  status: z.string(),
  cache_hit: z.boolean().optional(),
  single_reader: z.boolean().optional(),
});
const checkRunSchema = z.object({
  run_id: z.string().uuid(),
  status: z.enum(["running", "completed", "failed"]),
  created_at: z.string(),
});
const checkSnapshotSchema = z.object({
  run_id: z.string().uuid(),
  rule_code: z.string(),
  result: z.enum(["pass", "fail", "na", "waived"]),
  explanation: z.unknown().nullable().optional(),
});
const shipmentResponseSchema = z.object({
  claims: z.array(reviewClaimSchema),
  check_runs: z.array(checkRunSchema),
  checks: z.array(checkSnapshotSchema),
});
const factOptions = manualClaimFactSchema.options;
type ManualClaimFact = z.infer<typeof manualClaimFactSchema>;

export default function DocumentsClient({ shipmentId }: { shipmentId: string }) {
  const [documents, setDocuments] = useState<ShipmentDocument[]>([]);
  const [claims, setClaims] = useState<z.infer<typeof reviewClaimSchema>[]>([]);
  const [checkRuns, setCheckRuns] = useState<z.infer<typeof checkRunSchema>[]>([]);
  const [checks, setChecks] = useState<z.infer<typeof checkSnapshotSchema>[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [tab, setTab] = useState<"documents" | "review" | "changes">("documents");
  const [fact, setFact] = useState<ManualClaimFact>("invoice_number");
  const [manualValue, setManualValue] = useState("");
  const [manualUnit, setManualUnit] = useState("");
  const [manualDocumentId, setManualDocumentId] = useState("");
  const [savingManual, setSavingManual] = useState(false);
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
      const shipmentResponse = await fetch(`/api/shipments/${shipmentId}`, { cache: "no-store" });
      const shipmentPayload: unknown = await shipmentResponse.json();
      if (!shipmentResponse.ok) {
        throw new Error(z.object({ error: z.string() }).parse(shipmentPayload).error);
      }
      const shipmentData = shipmentResponseSchema.parse(shipmentPayload);
      setClaims(shipmentData.claims);
      setCheckRuns(shipmentData.check_runs);
      setChecks(shipmentData.checks);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    if (!manualDocumentId && documents[0]) setManualDocumentId(documents[0].id);
  }, [documents, manualDocumentId]);

  useEffect(() => {
    void refreshDocuments();
    const timer = window.setInterval(() => void refreshDocuments(), 2000);
    return () => window.clearInterval(timer);
  }, [refreshDocuments]);

  async function uploadSelectedFile(selectedFile: File, previousDocumentId?: string): Promise<boolean> {
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", selectedFile);
      if (previousDocumentId) body.set("previous_document_id", previousDocumentId);
      const response = await fetch(`/api/shipments/${shipmentId}/documents`, {
        method: "POST",
        body,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      await refreshDocuments();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function uploadDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const form = event.currentTarget;
    if (await uploadSelectedFile(file)) {
      setFile(null);
      form.reset();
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

  async function saveManualClaim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingManual(true);
    setError(null);
    try {
      const response = await fetch(`/api/shipments/${shipmentId}/claims/manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: manualDocumentId,
          fact,
          value: manualValue,
          unit: manualUnit,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      setManualValue("");
      setManualUnit("");
      await refreshDocuments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSavingManual(false);
    }
  }

  const checkDiff = diffLatestCheckRuns(checkRuns, checks);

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

      <nav className="mt-6 flex gap-2" aria-label="Shipment workspace tabs">
        <button
          type="button"
          onClick={() => setTab("documents")}
          aria-current={tab === "documents" ? "page" : undefined}
          className={`rounded-md px-3 py-2 text-sm font-bold ${tab === "documents" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}
        >
          Documents
        </button>
        <button
          type="button"
          onClick={() => setTab("review")}
          aria-current={tab === "review" ? "page" : undefined}
          className={`rounded-md px-3 py-2 text-sm font-bold ${tab === "review" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}
        >
          Review
        </button>
        <button
          type="button"
          onClick={() => setTab("changes")}
          aria-current={tab === "changes" ? "page" : undefined}
          className={`rounded-md px-3 py-2 text-sm font-bold ${tab === "changes" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}
        >
          Changes
        </button>
      </nav>

      {tab === "documents" && <>
      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-950">Upload a document</h2>
        <form onSubmit={uploadDocument} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-semibold text-slate-700">
            PDF, JPG, or PNG file
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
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
                  <a
                    href={`/api/shipments/${shipmentId}/documents/${document.id}/file`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-blue-700 hover:text-blue-900"
                  >
                    View file
                  </a>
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
                  {!document.superseded && (
                    <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800">
                      Upload new version
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                        disabled={uploading}
                        aria-label={`Upload new version of ${document.doc_type}`}
                        className="sr-only"
                        onChange={(event) => {
                          const selectedFile = event.currentTarget.files?.[0];
                          event.currentTarget.value = "";
                          if (selectedFile) void uploadSelectedFile(selectedFile, document.id);
                        }}
                      />
                    </label>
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
      </>}

      {tab === "review" && (
        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="font-bold text-slate-950">Extracted claims</h2>
            {claims.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">
                No claims are available. Add a value manually if extraction missed a fact.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200">
                {claims.map((claim) => (
                  <li key={claim.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-mono text-xs text-slate-500">{claim.fact}</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {String(claim.value)}{claim.unit ? ` ${claim.unit}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Path {claim.path} · {claim.status}
                      {claim.single_reader ? " · single reader" : ""}
                      {claim.cache_hit ? " · cached result" : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}

          </div>
          <form onSubmit={saveManualClaim} className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="font-bold text-slate-950">Enter a value manually</h2>
            <p className="mt-2 text-sm text-slate-600">
              Manual values are saved as confirmed claims and checks are recalculated.
            </p>
            {documents.length === 0 ? (
              <p className="mt-4 text-sm font-semibold text-amber-800">
                Upload at least one document before adding a manual claim.
              </p>
            ) : (
              <>
                <label className="mt-4 block text-sm font-semibold text-slate-700">
                  Document
                  <select
                    value={manualDocumentId}
                    onChange={(event) => setManualDocumentId(event.currentTarget.value)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3"
                  >
                    {documents.map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.doc_type.replaceAll("_", " ")} · version {document.version}
                        {document.superseded ? " · superseded" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mt-3 block text-sm font-semibold text-slate-700">
                  Fact
                  <select
                    value={fact}
                    onChange={(event) => setFact(manualClaimFactSchema.parse(event.currentTarget.value))}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3"
                  >
                    {factOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="mt-3 block text-sm font-semibold text-slate-700">
                  Value
                  <input
                    required
                    value={manualValue}
                    onChange={(event) => setManualValue(event.currentTarget.value)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal"
                  />
                </label>
                <label className="mt-3 block text-sm font-semibold text-slate-700">
                  Unit (optional)
                  <input
                    value={manualUnit}
                    onChange={(event) => setManualUnit(event.currentTarget.value)}
                    className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="mt-4 h-10 rounded-md bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  {savingManual ? "Saving…" : "Save and re-check"}
                </button>
              </>
            )}
          </form>
        </section>
      )}

      {tab === "changes" && (
        <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="font-bold text-slate-950">Check run changes</h2>
          {checkDiff.previous && checkDiff.current ? (
            <>
              <p className="mt-2 text-sm text-slate-600">
                Comparing {new Date(checkDiff.previous.created_at).toLocaleString()} with{" "}
                {new Date(checkDiff.current.created_at).toLocaleString()}.
              </p>
              <ul className="mt-4 divide-y divide-slate-200">
                {checkDiff.diffs.map((diff) => (
                  <li key={diff.ruleCode} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-mono text-sm text-slate-900">{diff.ruleCode}</p>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize text-slate-700">
                        {diff.category}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                      <p><b>Previous ({diff.previousResult ?? "missing"}):</b>{" "}
                        <code>{JSON.stringify(diff.previousValues) ?? "—"}</code>
                      </p>
                      <p><b>Current ({diff.currentResult ?? "missing"}):</b>{" "}
                        <code>{JSON.stringify(diff.currentValues) ?? "—"}</code>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-600">
              A second completed check run is needed before changes can be compared.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
