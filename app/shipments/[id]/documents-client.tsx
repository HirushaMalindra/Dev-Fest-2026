"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import modelConfig from "../../../config/model.json";
import { getChecklistStatus, shipmentChecklist } from "../../../src/lib/checklist";
import { authenticatedFetch, getBrowserSupabaseClient } from "../../../src/lib/db/client";
import { manualClaimFactSchema } from "../../../src/lib/manual-claims";
import { diffLatestCheckRuns } from "../../../src/lib/check-diff";
import { formatStudyDuration } from "../../../src/lib/study-measurement";
import { CRITICAL_FACTS, evaluateGates } from "../../../src/lib/rules/gates";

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
  confidence: z.number().min(0).max(1).nullable().optional(),
  page: z.number().int().nullable().optional(),
  snippet: z.string().nullable().optional(),
  cache_hit: z.boolean().optional(),
  single_reader: z.boolean().optional(),
});
const issueSchema = z.object({
  id: z.string().uuid(),
  severity: z.enum(["critical", "warning", "info"]),
  status: z.enum(["open", "assigned", "awaiting_reply", "fixed", "closed", "waived"]),
  waiver_reason: z.string().nullable().optional(),
  suggested_fix_document: z.string().nullable().optional(),
  explanation: z.string().nullable().optional(),
  cache_hit: z.boolean().optional(),
  created_at: z.string(),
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
  shipment: z.object({
    shipment_reference: z.string().nullable().optional(),
    status: z.string(),
    product_description: z.string().nullable().optional(),
    incoterm: z.string().nullable().optional(),
    transport_mode: z.string().nullable().optional(),
  }),
  parties: z.array(z.object({
    party_type: z.string(),
    address: z.string().nullable(),
    legal_name: z.string().nullable().optional(),
  })),
  claims: z.array(reviewClaimSchema),
  check_runs: z.array(checkRunSchema),
  checks: z.array(checkSnapshotSchema),
  issues: z.array(issueSchema),
  audit_events: z.array(z.object({
    id: z.string().uuid(),
    actor: z.string().uuid().nullable(),
    action: z.string(),
    entity: z.string(),
    entity_id: z.string().uuid().nullable(),
    before: z.unknown().nullable(),
    after: z.unknown().nullable(),
    cache_hit: z.boolean().nullable(),
    created_at: z.string(),
  })),
});
const factOptions = manualClaimFactSchema.options;
type ManualClaimFact = z.infer<typeof manualClaimFactSchema>;
type WorkspaceTab = "overview" | "documents" | "review" | "issues" | "checklist" | "report" | "audit";

function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-label="Loading" aria-busy="true" className="mt-5 space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-14 animate-pulse rounded-md bg-slate-100" />
      ))}
    </div>
  );
}

function StatusBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warning" | "bad" }) {
  const styles = {
    neutral: "bg-slate-100 text-slate-800",
    good: "bg-green-100 text-green-900",
    warning: "bg-amber-100 text-amber-950",
    bad: "bg-red-100 text-red-900",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${styles[tone]}`}>{children}</span>;
}

function ErrorNotice({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-950">
      <p className="font-semibold">We couldn’t complete that request.</p>
      <details className="mt-2">
        <summary className="cursor-pointer font-semibold">Technical details</summary>
        <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">{error}</pre>
      </details>
      <button type="button" onClick={onRetry} className="mt-3 rounded-md border border-red-300 bg-white px-3 py-2 font-semibold hover:bg-red-100">
        Refresh data
      </button>
    </div>
  );
}

function explanationSummary(value: string | null | undefined): string {
  if (!value) return "";
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === "object" && parsed !== null && "summary" in parsed && typeof parsed.summary === "string") {
      return parsed.summary;
    }
  } catch {
    return value;
  }
  return value;
}

function draftTextForIssue(issue: z.infer<typeof issueSchema>): string {
  const summary = explanationSummary(issue.explanation);
  if (!summary && !issue.suggested_fix_document) return "";
  const action = (() => {
    try {
      const parsed: unknown = JSON.parse(issue.explanation ?? "");
      return typeof parsed === "object" && parsed !== null && "suggested_action" in parsed && typeof parsed.suggested_action === "string"
        ? parsed.suggested_action
        : "";
    } catch {
      return "";
    }
  })();
  return [
    "Subject: Shipment document clarification",
    "",
    "Hello,",
    "",
    "During our internal document-readiness check, we identified an item that needs review.",
    summary ? `Details: ${summary}` : "",
    issue.suggested_fix_document ? `Document to review: ${issue.suggested_fix_document.replaceAll("_", " ")}.` : "",
    action ? `Requested action: ${action}` : "",
    "",
    "Could you please review and advise?",
    "",
    "Thank you",
  ].filter(Boolean).join("\n");
}

export default function DocumentsClient({ shipmentId }: { shipmentId: string }) {
  const router = useRouter();
  const [documents, setDocuments] = useState<ShipmentDocument[]>([]);
  const [claims, setClaims] = useState<z.infer<typeof reviewClaimSchema>[]>([]);
  const [checkRuns, setCheckRuns] = useState<z.infer<typeof checkRunSchema>[]>([]);
  const [checks, setChecks] = useState<z.infer<typeof checkSnapshotSchema>[]>([]);
  const [parties, setParties] = useState<z.infer<typeof shipmentResponseSchema>["parties"]>([]);
  const [auditEvents, setAuditEvents] = useState<z.infer<typeof shipmentResponseSchema>["audit_events"]>([]);
  const [issues, setIssues] = useState<z.infer<typeof issueSchema>[]>([]);
  const [shipmentName, setShipmentName] = useState("Shipment");
  const [role, setRole] = useState<"owner" | "documentation" | "viewer" | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [manualValues, setManualValues] = useState<Record<string, string>>({});
  const [manualDocumentId, setManualDocumentId] = useState("");
  const [savingManual, setSavingManual] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [studyElapsedSeconds, setStudyElapsedSeconds] = useState(0);
  const [studyStartedAt, setStudyStartedAt] = useState<number | null>(null);
  const [studyRunning, setStudyRunning] = useState(false);
  const [studySteps, setStudySteps] = useState(0);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerDocumentId, setViewerDocumentId] = useState<string | null>(null);
  const [viewerFailedDocumentId, setViewerFailedDocumentId] = useState<string | null>(null);
  const [viewerRetryCount, setViewerRetryCount] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [claimCorrections, setClaimCorrections] = useState<Record<string, string>>({});
  const [reviewedDrafts, setReviewedDrafts] = useState<Record<string, boolean>>({});
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [reportFormat, setReportFormat] = useState<"pdf" | "csv" | null>(null);
  const selectedManualDocumentId = manualDocumentId || documents.find((document) => !document.superseded)?.id || documents[0]?.id || "";

  const refreshDocuments = useCallback(async () => {
    try {
      const response = await authenticatedFetch(`/api/shipments/${shipmentId}/documents`, { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = z.object({ error: z.string() }).parse(payload).error;
        throw new Error(message);
      }
      const currentDocuments = documentsResponseSchema.parse(payload).documents;
      setDocuments(currentDocuments);
      setSelectedDocumentId((current) =>
        current && currentDocuments.some((document) => document.id === current)
          ? current
          : currentDocuments.find((document) => !document.superseded)?.id ?? currentDocuments[0]?.id ?? null,
      );
      const shipmentResponse = await authenticatedFetch(`/api/shipments/${shipmentId}`, { cache: "no-store" });
      const shipmentPayload: unknown = await shipmentResponse.json();
      if (!shipmentResponse.ok) {
        throw new Error(z.object({ error: z.string() }).parse(shipmentPayload).error);
      }
      const shipmentData = shipmentResponseSchema.parse(shipmentPayload);
      setShipmentName(shipmentData.shipment.shipment_reference || `Shipment ${shipmentId.slice(0, 8)}`);
      setClaims(shipmentData.claims);
      setCheckRuns(shipmentData.check_runs);
      setChecks(shipmentData.checks);
      setIssues(shipmentData.issues);
      setParties(shipmentData.parties);
      setAuditEvents(shipmentData.audit_events);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void Promise.resolve().then(() => {
      if (!active) return;
      const supabase = getBrowserSupabaseClient();
      void supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (sessionError) throw sessionError;
        if (active) setEmail(data.session?.user.email ?? null);
      }).catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      });
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setEmail(session?.user.email ?? null);
        if (!session) router.replace("/");
      });
      unsubscribe = () => subscription.unsubscribe();
      void authenticatedFetch("/api/auth/me", { cache: "no-store" })
        .then(async (response) => {
          const payload: unknown = await response.json();
          if (response.status === 403) {
            router.replace("/onboarding");
            return;
          }
          if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
          const profile = z.object({ role: z.enum(["owner", "documentation", "viewer"]) }).parse(payload);
          if (active) setRole(profile.role);
        })
        .catch((cause) => {
          if (active) setError(cause instanceof Error ? cause.message : String(cause));
        });
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : String(cause));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(refreshDocuments);
    const timer = window.setInterval(() => void refreshDocuments(), 2000);
    return () => window.clearInterval(timer);
  }, [refreshDocuments]);

  useEffect(() => {
    if (!studyRunning || studyStartedAt === null) return;
    const updateElapsed = () => {
      setStudyElapsedSeconds(Math.floor((Date.now() - studyStartedAt) / 1000));
    };
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [studyRunning, studyStartedAt]);

  function startStudyTimer() {
    setStudyStartedAt(Date.now() - studyElapsedSeconds * 1000);
    setStudyRunning(true);
  }

  function pauseStudyTimer() {
    if (studyStartedAt !== null) {
      setStudyElapsedSeconds(Math.floor((Date.now() - studyStartedAt) / 1000));
    }
    setStudyRunning(false);
  }

  function resetStudyMeasurement() {
    setStudyElapsedSeconds(0);
    setStudyStartedAt(null);
    setStudyRunning(false);
    setStudySteps(0);
  }

  function recordStudyStep() {
    setStudySteps((count) => count + 1);
  }

  async function uploadSelectedFile(selectedFile: File, previousDocumentId?: string): Promise<boolean> {
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", selectedFile);
      if (previousDocumentId) body.set("previous_document_id", previousDocumentId);
      const response = await authenticatedFetch(`/api/shipments/${shipmentId}/documents`, {
        method: "POST",
        body,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      await refreshDocuments();
      recordStudyStep();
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
      const response = await authenticatedFetch(
        `/api/shipments/${shipmentId}/documents/${documentId}/retry`,
        { method: "POST" },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      await refreshDocuments();
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRetryingId(null);
    }
  }

  async function saveManualClaim(fact: ManualClaimFact, value: string) {
    if (!selectedManualDocumentId || !value.trim()) return;
    setSavingManual(true);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/shipments/${shipmentId}/claims/manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: selectedManualDocumentId,
          fact,
          value: value.trim(),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      setManualValues((current) => ({ ...current, [fact]: "" }));
      await refreshDocuments();
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSavingManual(false);
    }
  }

  async function viewDocument(documentId: string) {
    setSelectedDocumentId(documentId);
    setTab("review");
  }

  useEffect(() => {
    if (tab !== "review" || !selectedDocumentId) return;
    let active = true;
    void (async () => {
      try {
        const response = await authenticatedFetch(
          `/api/shipments/${shipmentId}/documents/${selectedDocumentId}/file`,
          { cache: "no-store" },
        );
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
        const { url } = z.object({ url: z.string().url() }).parse(payload);
        if (active) {
          setViewerUrl(url);
          setViewerDocumentId(selectedDocumentId);
          setViewerFailedDocumentId(null);
          recordStudyStep();
        }
      } catch (cause) {
        if (active) {
          setViewerFailedDocumentId(selectedDocumentId);
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    })();
    return () => { active = false; };
  }, [selectedDocumentId, shipmentId, tab, viewerRetryCount]);

  async function approveShipment() {
    setApproving(true);
    setError(null);
    setApprovalMessage(null);
    try {
      const response = await authenticatedFetch(`/api/shipments/${shipmentId}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      setApprovalMessage("Shipment approved.");
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setApproving(false);
    }
  }

  async function updateClaim(claimId: string, value?: string) {
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/claims/${claimId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value === undefined ? { action: "confirm" } : { action: "correct", value }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(payload).error);
      await refreshDocuments();
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function downloadReport(format: "pdf" | "csv") {
    setReportFormat(format);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/shipments/${shipmentId}/report?format=${format}`);
      if (!response.ok) {
        const payload: unknown = await response.json();
        throw new Error(z.object({ error: z.string() }).parse(payload).error);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `readiness-report-${shipmentId}.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setReportFormat(null);
    }
  }

  async function copyDraft(issueId: string) {
    try {
      await navigator.clipboard.writeText(drafts[issueId] ?? "");
      setCopyMessage(`Draft copied for issue ${issueId.slice(0, 8)}.`);
      recordStudyStep();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function signOut() {
    const { error: signOutError } = await getBrowserSupabaseClient().auth.signOut();
    if (signOutError) setError(signOutError.message);
    else router.replace("/login");
  }

  const checkDiff = diffLatestCheckRuns(checkRuns, checks);
  const canWrite = role === "owner" || role === "documentation";
  const checklistStatus = getChecklistStatus(documents);
  const destination = parties.find((party) => party.party_type === "consignee")?.address ?? "Not entered";
  const buyer = parties.find((party) => party.party_type === "buyer")?.legal_name ?? "Buyer not entered";
  const activeDocuments = documents.filter((document) => !document.superseded);
  const activeDocumentIds = new Set(activeDocuments.map((document) => document.id));
  const readinessClaims = activeDocuments.length > 0
    ? claims.filter((claim) => activeDocumentIds.has(claim.document_id))
    : claims;
  const missingFacts = useMemo(
    () => factOptions.filter((factOption) => !readinessClaims.some((claim) => claim.fact === factOption)),
    [readinessClaims],
  );
  const missingCriticalFacts = CRITICAL_FACTS.filter((criticalFact) => missingFacts.includes(criticalFact as ManualClaimFact));
  const confirmedCriticalCount = CRITICAL_FACTS.filter((criticalFact) =>
    readinessClaims.some((claim) => claim.fact === criticalFact && ["confirmed", "corrected"].includes(claim.status)),
  ).length;
  const displayedClaims = useMemo(() => [...claims].sort((left, right) => {
    if (left.status === "disputed" && right.status !== "disputed") return -1;
    if (right.status === "disputed" && left.status !== "disputed") return 1;
    return (left.confidence ?? Number.POSITIVE_INFINITY) - (right.confidence ?? Number.POSITIVE_INFINITY);
  }), [claims]);
  const gateEvaluation = useMemo(
    () => evaluateGates({ documents, claims, issues }),
    [documents, claims, issues],
  );
  const pendingIssues = issues.filter((issue) => {
    if (issue.status === "fixed" || issue.status === "closed") return false;
    if (issue.status === "waived") {
      return !(issue.waiver_reason ?? issue.explanation ?? "").trim();
    }
    return true;
  });
  const failedDocuments = activeDocuments.filter((document) => document.processing_status === "failed");
  const processingDocuments = activeDocuments.filter((document) =>
    document.processing_status === "queued" || document.processing_status === "reading",
  );
  const missingDocuments = checklistStatus.filter((item) => item.status === "missing");
  const unresolvedCriticalClaims = readinessClaims.filter((claim) =>
    CRITICAL_FACTS.includes(claim.fact as (typeof CRITICAL_FACTS)[number]) &&
    !["confirmed", "corrected"].includes(claim.status),
  );
  const nextAction = missingDocuments.length > 0
    ? { label: `Upload ${missingDocuments[0].document_type.replaceAll("_", " ")}`, tab: "documents" as const }
    : failedDocuments.length > 0
      ? { label: `Retry ${failedDocuments.length} failed document${failedDocuments.length === 1 ? "" : "s"}`, tab: "documents" as const }
      : processingDocuments.length > 0
        ? { label: `Wait for ${processingDocuments.length} document${processingDocuments.length === 1 ? "" : "s"} to finish reading`, tab: "documents" as const }
        : unresolvedCriticalClaims.length > 0 || missingCriticalFacts.length > 0
          ? { label: `Review ${unresolvedCriticalClaims.length + missingCriticalFacts.length} disputed or missing critical fact${unresolvedCriticalClaims.length + missingCriticalFacts.length === 1 ? "" : "s"}`, tab: "review" as const }
          : pendingIssues.length > 0
            ? { label: `Review ${pendingIssues.length} open issue${pendingIssues.length === 1 ? "" : "s"}`, tab: "issues" as const }
            : null;
  const selectedDocument = documents.find((document) => document.id === selectedDocumentId) ?? null;
  const tabItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "documents", label: "Documents" },
    { id: "review", label: "Review" },
    { id: "issues", label: "Issues" },
    { id: "checklist", label: "Checklist" },
    { id: "report", label: "Report" },
    { id: "audit", label: "Audit" },
  ];

  return (
    <main className="mx-auto w-full max-w-[1440px] px-5 py-6 sm:px-8 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
      <aside className="flex flex-col justify-between border-b border-slate-200 pb-4 lg:min-h-[calc(100vh-160px)] lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
        <nav aria-label="Workspace navigation" className="flex gap-2 overflow-x-auto lg:flex-col">
          <Link href="/workspace" className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white">Dashboard</Link>
          <Link href="/workspace#shipments" className="rounded-md bg-[#E8EFFF] px-3 py-2 text-sm font-semibold text-[#2454E6]">Shipments</Link>
        </nav>
        <div className="border-t border-slate-200 pt-4 text-sm text-slate-700 lg:mt-auto">
          <p className="truncate font-semibold">{email ?? "Current user"}</p>
          <p className="mt-1 capitalize text-slate-500">{role ?? "Loading role"}</p>
          <button type="button" onClick={() => void signOut()} className="mt-3 text-sm font-semibold text-[#2454E6] underline underline-offset-2">Sign out</button>
        </div>
      </aside>
      <div className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link href="/workspace" className="text-sm font-semibold text-[#2454E6] hover:text-blue-900">Shipments</Link>
          <p className="mt-3 text-sm font-semibold text-slate-600">Shipment workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#14213D]">{shipmentName}</h1>
          <p className="mt-1 text-sm text-slate-600">{buyer} · {destination}</p>
          <p className="mt-1 text-xs text-slate-500">internal document-readiness check</p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge tone={gateEvaluation.passed ? "good" : "warning"}>{gateEvaluation.passed ? "Gates pass" : "Under review"}</StatusBadge>
        </div>
      </header>
      {error && <ErrorNotice error={error} onRetry={() => void refreshDocuments()} />}
      <details className="mt-4 text-xs text-slate-600">
        <summary className="w-fit cursor-pointer font-semibold">Developer settings</summary>
        <p className="mt-2">Result caching is {modelConfig.useCache ? "on" : "off"} in <code>config/model.json</code>. It is off by default.</p>
      </details>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Shipment workspace tabs">
        {tabItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? "page" : undefined}
            className={`min-h-10 rounded-md px-3 py-2 text-sm font-bold transition-colors ${tab === item.id ? "bg-[#2454E6] text-white" : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {loading ? (
        <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
          <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
          <SkeletonRows />
        </section>
      ) : (
      <>
      {tab === "overview" && (
        <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-950">Readiness gates</h2>
              <StatusBadge tone={gateEvaluation.passed ? "good" : "warning"}>{gateEvaluation.passed ? "Ready for review" : "Action needed"}</StatusBadge>
            </div>
            <ul className="mt-5 divide-y divide-slate-200">
              {gateEvaluation.gates.map((gate) => (
                <li key={gate.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-semibold text-slate-900">{gate.id.replaceAll("_", " ")}</p>
                    <p className="mt-1 text-sm text-slate-700">{gate.reason}</p>
                  </div>
                  <StatusBadge tone={gate.status === "pass" ? "good" : "bad"}>{gate.status === "pass" ? "Pass" : "Fail"}</StatusBadge>
                </li>
              ))}
            </ul>
          </div>
          <aside className="h-fit rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-950">Next action</h2>
            {nextAction ? (
              <button type="button" onClick={() => setTab(nextAction.tab)} className="mt-4 w-full rounded-md bg-slate-900 px-4 py-3 text-left text-sm font-bold text-white hover:bg-slate-800">
                {nextAction.label}
              </button>
            ) : (
              <>
                <p className="mt-3 text-sm text-slate-700">No unresolved readiness action remains.</p>
                <button
                  type="button"
                  onClick={() => void approveShipment()}
                  disabled={role !== "owner" || approving}
                  title={role !== "owner" ? "Only an owner can approve this shipment." : undefined}
                  className="mt-4 h-11 w-full rounded-md bg-slate-900 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {approving ? "Approving…" : "Approve as owner"}
                </button>
                {approvalMessage && <p role="status" className="mt-3 text-sm font-semibold text-green-800">{approvalMessage}</p>}
              </>
            )}
          </aside>
        </section>
      )}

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
            disabled={!file || uploading || !canWrite}
            title={!canWrite ? "Your viewer role is read-only." : undefined}
            className="h-10 rounded-md bg-slate-900 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </form>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-950">Documents</h2>
        {documents.length === 0 ? (
          <p className="mt-4 text-sm text-slate-700">Upload an invoice to begin. Add packing lists and transport documents as available.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {documents.map((document) => (
              <li key={document.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {document.doc_type.replaceAll("_", " ")} · version {document.version}
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                      <StatusBadge tone={document.processing_status === "ready" ? "good" : document.processing_status === "failed" ? "bad" : "warning"}>{document.processing_status}</StatusBadge>
                      {document.superseded && <StatusBadge>superseded</StatusBadge>}
                      <span>Attempt {document.attempt_count}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void viewDocument(document.id)}
                    className="text-sm font-bold text-blue-700 hover:text-blue-900"
                  >
                    View file
                  </button>
                  {document.processing_status === "failed" && (
                    <button
                      type="button"
                      onClick={() => void retryDocument(document.id)}
                      disabled={!canWrite || retryingId === document.id}
                      title={!canWrite ? "Your viewer role is read-only." : undefined}
                      className="h-9 rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800 disabled:opacity-50"
                    >
                      {retryingId === document.id ? "Retrying…" : "Retry"}
                    </button>
                  )}
                  {!document.superseded && (
                    <label
                      title={!canWrite ? "Your viewer role is read-only." : undefined}
                      className={`inline-flex h-9 items-center rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800 ${canWrite ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
                    >
                      Upload new version
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                        disabled={!canWrite || uploading}
                        title={!canWrite ? "Your viewer role is read-only." : undefined}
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
                      document.processing_error.toLowerCase().startsWith("waiting for api quota")
                        ? "font-semibold text-amber-800"
                        : "text-red-700"
                    }`}
                  >
                    {document.processing_error.toLowerCase().startsWith("waiting for api quota")
                      ? `Waiting for API quota, retrying · attempt ${document.attempt_count}: ${document.processing_error}`
                      : document.processing_error}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      </>}

      {tab === "review" && (
        <>
          <section className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-950">Document viewer</h2>
                {selectedDocument && <StatusBadge tone={selectedDocument.processing_status === "ready" ? "good" : selectedDocument.processing_status === "failed" ? "bad" : "warning"}>{selectedDocument.processing_status}</StatusBadge>}
              </div>
              {documents.length === 0 ? (
                <p className="mt-4 rounded-md bg-slate-50 p-4 text-sm text-slate-700">Upload an invoice to begin reviewing source documents.</p>
              ) : (
                <>
                  <label className="mt-4 block text-sm font-semibold text-slate-800">
                    Document
                    <select
                      value={selectedDocumentId ?? ""}
                      onChange={(event) => setSelectedDocumentId(event.currentTarget.value)}
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3"
                    >
                      {documents.map((document) => (
                        <option key={document.id} value={document.id}>
                          {document.doc_type.replaceAll("_", " ")} · version {document.version}{document.superseded ? " · superseded" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="mt-4 grid min-h-[420px] place-items-center overflow-hidden rounded-md border border-slate-200 bg-slate-100 xl:min-h-[min(68vh,760px)]">
                    {selectedDocumentId && viewerDocumentId !== selectedDocumentId && viewerFailedDocumentId !== selectedDocumentId ? (
                      <div className="w-full p-5"><SkeletonRows rows={8} /></div>
                    ) : viewerUrl && viewerDocumentId === selectedDocumentId && selectedDocument?.mime_type.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={viewerUrl} alt={`${selectedDocument.doc_type.replaceAll("_", " ")} version ${selectedDocument.version}`} className="max-h-[min(68vh,760px)] w-full object-contain" />
                    ) : viewerUrl && viewerDocumentId === selectedDocumentId ? (
                      <iframe title={`${selectedDocument?.doc_type.replaceAll("_", " ") ?? "Shipment"} document`} src={viewerUrl} className="h-[min(68vh,760px)] w-full bg-white" />
                    ) : viewerFailedDocumentId === selectedDocumentId ? (
                      <div className="p-6 text-center">
                        <p className="text-sm text-slate-800">Could not load this file.</p>
                        <button type="button" onClick={() => { setViewerFailedDocumentId(null); setViewerRetryCount((count) => count + 1); }} className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">Retry viewer</button>
                      </div>
                    ) : (
                      <p className="p-6 text-center text-sm text-slate-700">
                        {selectedDocument?.processing_status === "failed" ? "This file could not be loaded. Use Retry in Documents." : "Choose a document to view it here."}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-6">
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-950">Review facts</h2>
                  {claims.some((claim) => claim.cache_hit) && <StatusBadge tone="warning">Cached results (development mode)</StatusBadge>}
                </div>
                <div className="mt-4">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-semibold text-slate-800">Confirmed critical fields</span>
                    <span>{confirmedCriticalCount} of {CRITICAL_FACTS.length}</span>
                  </div>
                  <progress aria-label="Confirmed critical fields" max={CRITICAL_FACTS.length} value={confirmedCriticalCount} className="mt-2 h-2 w-full accent-green-700" />
                </div>
                {missingFacts.length > 0 && (
                  <div className="mt-5 rounded-md border border-amber-200 bg-amber-50 p-4">
                    <h3 className="font-bold text-slate-950">Missing facts</h3>
                    <p className="mt-1 text-sm text-slate-700">Enter a value from the source document; it will be saved as a confirmed manual claim and checks will run again.</p>
                    {canWrite && activeDocuments.length > 0 && (
                      <label className="mt-3 block text-sm font-semibold text-slate-800">
                        Source document
                        <select
                          value={selectedManualDocumentId}
                          onChange={(event) => setManualDocumentId(event.currentTarget.value)}
                          className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3"
                        >
                          {activeDocuments.map((document) => <option key={document.id} value={document.id}>{document.doc_type.replaceAll("_", " ")} · version {document.version}</option>)}
                        </select>
                      </label>
                    )}
                    <ul className="mt-3 space-y-3">
                      {missingFacts.map((missingFact) => (
                        <li key={missingFact} className="rounded-md border border-amber-200 bg-white p-3">
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              void saveManualClaim(missingFact, manualValues[missingFact] ?? "");
                            }}
                            className="flex flex-wrap items-end gap-3"
                          >
                            <label className="min-w-[140px] flex-1 text-sm font-semibold text-slate-800">
                              {missingFact.replaceAll("_", " ")}
                              <input
                                aria-label={`Enter value for ${missingFact.replaceAll("_", " ")}`}
                                value={manualValues[missingFact] ?? ""}
                                onChange={(event) => setManualValues((current) => ({ ...current, [missingFact]: event.currentTarget.value }))}
                                disabled={!canWrite || activeDocuments.length === 0}
                                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal"
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={!canWrite || activeDocuments.length === 0 || savingManual || !(manualValues[missingFact] ?? "").trim()}
                              title={!canWrite ? "Your viewer role is read-only." : activeDocuments.length === 0 ? "Upload a document before entering a value." : undefined}
                              className="h-10 rounded-md bg-slate-900 px-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {savingManual ? "Saving…" : "Enter value"}
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                    {activeDocuments.length === 0 && <p className="mt-3 text-sm text-amber-950">Upload a document before adding manual claims.</p>}
                  </div>
                )}
                {claims.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-700">No extracted facts yet. Upload a document to begin, or enter missing values above.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-200">
                    {displayedClaims.map((claim) => (
                      <li key={claim.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold capitalize text-slate-950">{claim.fact.replaceAll("_", " ")}</p>
                          <StatusBadge tone={claim.status === "disputed" ? "bad" : ["confirmed", "corrected"].includes(claim.status) ? "good" : "warning"}>{claim.status}</StatusBadge>
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">{String(claim.value ?? "No value")}{claim.unit ? ` ${claim.unit}` : ""}</p>
                        <p className="mt-1 text-xs text-slate-700">
                          Path {claim.path} · {claim.confidence === null || claim.confidence === undefined ? "confidence unavailable" : `${Math.round(claim.confidence * 100)}% confidence`}
                          {claim.single_reader ? " · single reader" : ""}
                          {claim.cache_hit ? " · cached result" : ""}
                          {claim.page ? ` · page ${claim.page}` : ""}
                        </p>
                        {claim.snippet && <blockquote className="mt-2 border-l-2 border-slate-300 pl-3 text-sm text-slate-700">{claim.snippet}</blockquote>}
                        {canWrite && !["confirmed", "corrected"].includes(claim.status) && claim.status !== "disputed" && (
                          <button type="button" onClick={() => void updateClaim(claim.id)} className="mt-3 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                            Confirm value
                          </button>
                        )}
                        {claim.status === "disputed" && (
                          <form onSubmit={(event) => { event.preventDefault(); void updateClaim(claim.id, claimCorrections[claim.id] ?? String(claim.value ?? "")); }} className="mt-3 flex flex-wrap items-end gap-2">
                            <label className="min-w-[140px] flex-1 text-sm font-semibold text-slate-800">
                              Correct value
                              <input
                                value={claimCorrections[claim.id] ?? String(claim.value ?? "")}
                                onChange={(event) => setClaimCorrections((current) => ({ ...current, [claim.id]: event.currentTarget.value }))}
                                disabled={!canWrite}
                                className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal"
                              />
                            </label>
                            <button type="submit" disabled={!canWrite} title={!canWrite ? "Your viewer role is read-only." : undefined} className="h-10 rounded-md bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-50">
                              Save correction
                            </button>
                          </form>
                        )}
                        {!canWrite && <p className="mt-2 text-xs text-slate-600">Viewer access is read-only.</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </section>
          <aside aria-label="Timing (evaluation)" className="fixed bottom-16 right-4 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-slate-300 bg-white p-4 shadow-lg">
            <h2 className="text-sm font-bold text-slate-950">Timing (evaluation)</h2>
            <div className="mt-2 flex items-center justify-between gap-3">
              <output aria-label="Elapsed study time" className="font-mono text-xl font-bold text-slate-950">{formatStudyDuration(studyElapsedSeconds)}</output>
              <p aria-live="polite" className="text-xs font-semibold text-slate-700">{studySteps} steps</p>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={startStudyTimer} disabled={studyRunning} className="h-9 flex-1 rounded-md bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-50">Start</button>
              <button type="button" onClick={pauseStudyTimer} disabled={!studyRunning} className="h-9 flex-1 rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800 disabled:opacity-50">Stop</button>
              <button type="button" onClick={resetStudyMeasurement} className="h-9 flex-1 rounded-md border border-slate-300 px-3 text-sm font-bold text-slate-800">Reset</button>
            </div>
          </aside>
        </>
      )}

      {tab === "issues" && (
        <div className="mt-8 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-950">Open issues</h2>
            {issues.length === 0 ? (
              <p className="mt-3 text-sm text-slate-700">No issues are recorded. Upload or correct a document to run a new check.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200">
                {issues.map((issue) => {
                  const initialDraft = draftTextForIssue(issue);
                  const draft = drafts[issue.id] ?? initialDraft;
                  return (
                    <li key={issue.id} className="py-5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone={issue.severity === "critical" ? "bad" : issue.severity === "warning" ? "warning" : "neutral"}>{issue.severity}</StatusBadge>
                          <StatusBadge tone={["fixed", "closed"].includes(issue.status) ? "good" : "warning"}>{issue.status}</StatusBadge>
                          {issue.cache_hit && <StatusBadge tone="warning">Cached results (development mode)</StatusBadge>}
                        </div>
                        <time className="text-xs text-slate-600">{new Date(issue.created_at).toLocaleString()}</time>
                      </div>
                      <p className="mt-3 text-sm text-slate-800">{explanationSummary(issue.explanation) || "No explanation was saved for this issue."}</p>
                      {issue.suggested_fix_document && <p className="mt-2 text-sm text-slate-700">Suggested document: {issue.suggested_fix_document.replaceAll("_", " ")}</p>}
                      {!["fixed", "closed", "waived"].includes(issue.status) && (
                        <button
                          type="button"
                          onClick={() => setTab(issue.suggested_fix_document ? "documents" : "review")}
                          className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          {issue.suggested_fix_document ? "Open documents to upload a correction" : "Review source claims"}
                        </button>
                      )}
                      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4">
                        <h3 className="font-semibold text-slate-950">Email draft</h3>
                        <p className="mt-1 text-sm text-slate-700">Review and edit this message before copying. Nothing is sent from the app.</p>
                        <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={reviewedDrafts[issue.id] ?? false}
                            onChange={(event) => setReviewedDrafts((current) => ({ ...current, [issue.id]: event.currentTarget.checked }))}
                          />
                          I reviewed this
                        </label>
                        <label className="mt-3 block text-sm font-semibold text-slate-800">
                          Message
                          <textarea
                            rows={7}
                            value={draft}
                            onChange={(event) => setDrafts((current) => ({ ...current, [issue.id]: event.currentTarget.value }))}
                            disabled={!canWrite}
                            title={!canWrite ? "Your viewer role is read-only." : undefined}
                            placeholder="Write a message using the saved issue details."
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white p-3 font-normal disabled:bg-slate-100"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void copyDraft(issue.id)}
                          disabled={!canWrite || !reviewedDrafts[issue.id] || !draft.trim()}
                          title={!canWrite ? "Your viewer role is read-only." : !reviewedDrafts[issue.id] ? "Review the message before copying it." : undefined}
                          className="mt-3 h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Copy
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {copyMessage && <p role="status" className="mt-3 text-sm font-semibold text-green-800">{copyMessage}</p>}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-950">Document version history</h2>
            {documents.length === 0 ? (
              <p className="mt-3 text-sm text-slate-700">Upload a document to start a version history.</p>
            ) : (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {documents.map((document) => (
                  <li key={document.id} className="rounded-md border border-slate-200 p-4">
                    <p className="font-semibold capitalize text-slate-950">{document.doc_type.replaceAll("_", " ")}</p>
                    <p className="mt-1 text-sm text-slate-700">Version {document.version} · {new Date(document.created_at).toLocaleString()}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <StatusBadge>{document.superseded ? "superseded" : "current version"}</StatusBadge>
                      <StatusBadge tone={document.processing_status === "ready" ? "good" : document.processing_status === "failed" ? "bad" : "warning"}>{document.processing_status}</StatusBadge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-950">Check run changes</h2>
            {checkDiff.previous && checkDiff.current ? (
              <>
                <p className="mt-2 text-sm text-slate-700">
                  Comparing {new Date(checkDiff.previous.created_at).toLocaleString()} with {new Date(checkDiff.current.created_at).toLocaleString()}.
                </p>
                {checkDiff.diffs.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-700">No rule results changed between these check runs.</p>
                ) : (
                  <div className="mt-4 grid gap-4 lg:grid-cols-3">
                    {(["resolved", "new", "unchanged"] as const).map((category) => {
                      const items = checkDiff.diffs.filter((diff) => diff.category === category);
                      return (
                        <section key={category} className="rounded-md border border-slate-200 p-4">
                          <h3 className="font-bold capitalize text-slate-950">{category} <span className="text-sm font-normal text-slate-700">({items.length})</span></h3>
                          {items.length === 0 ? <p className="mt-2 text-sm text-slate-700">No {category} items.</p> : (
                            <ul className="mt-3 space-y-3">
                              {items.map((diff) => (
                                <li key={diff.ruleCode} className="border-t border-slate-200 pt-3 first:border-0 first:pt-0">
                                  <p className="font-mono text-sm font-semibold text-slate-950">{diff.ruleCode}</p>
                                  <p className="mt-1 text-sm text-slate-700">Previous: {diff.previousResult ?? "missing"} · Current: {diff.currentResult ?? "missing"}</p>
                                  <details className="mt-2 text-xs text-slate-700">
                                    <summary className="cursor-pointer font-semibold">Show values</summary>
                                    <p className="mt-2 break-all"><b>Previous:</b> {JSON.stringify(diff.previousValues) ?? "—"}</p>
                                    <p className="mt-1 break-all"><b>Current:</b> {JSON.stringify(diff.currentValues) ?? "—"}</p>
                                  </details>
                                </li>
                              ))}
                            </ul>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-700">A second completed check run is needed before changes can be compared.</p>
            )}
          </section>
        </div>
      )}

      {tab === "checklist" && (
        <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-bold text-slate-950">{shipmentChecklist.category} checklist</h2>
              <p className="mt-1 text-sm text-slate-600">Destination: {destination}</p>
            </div>
            <p className="text-xs text-slate-500">Checklist version date: {shipmentChecklist.version_date}</p>
          </div>
          {documents.length === 0 && <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950">Upload the listed documents to update their status. Items without a source link say “verify with your broker”.</p>}
          <ul className="mt-5 divide-y divide-slate-200">
            {checklistStatus.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {item.last_reviewed ? `Last reviewed ${item.last_reviewed}` : "Not reviewed"}
                    {item.verification ? ` · ${item.verification}` : ""}
                  </p>
                  {item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-blue-700 underline">Open source guidance</a>}
                </div>
                <StatusBadge tone={item.status === "present" ? "good" : "warning"}>{item.status}</StatusBadge>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "report" && (
        <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-slate-950">Export report</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-700">Download a snapshot of this shipment’s documents, claims, issues, approvals and audit history.</p>
          {documents.length === 0 && <p className="mt-3 text-sm text-slate-700">No documents have been uploaded yet. You can still download the current report snapshot.</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={() => void downloadReport("pdf")} disabled={reportFormat !== null} className="h-11 rounded-md bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">
              {reportFormat === "pdf" ? "Preparing PDF…" : "Download PDF report"}
            </button>
            <button type="button" onClick={() => void downloadReport("csv")} disabled={reportFormat !== null} className="h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 disabled:opacity-50">
              {reportFormat === "csv" ? "Preparing CSV…" : "Download CSV"}
            </button>
          </div>
        </section>
      )}

      {tab === "audit" && (
        <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="font-bold text-slate-950">Audit trail</h2>
          <p className="mt-1 text-sm text-slate-600">Events filtered to this shipment. Entries are append-only.</p>
          {auditEvents.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">No audit events are recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-200">
              {auditEvents.map((event) => (
                <li key={event.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-semibold text-slate-900">{event.action}</p>
                    <time className="text-xs text-slate-500">{new Date(event.created_at).toLocaleString()}</time>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Actor {event.actor ?? "system"} · {event.entity} {event.entity_id ?? ""}
                    {event.cache_hit === null ? "" : ` · cache ${event.cache_hit ? "hit" : "miss"}`}
                  </p>
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <p><b>Before:</b> <code className="break-all">{JSON.stringify(event.before) ?? "—"}</code></p>
                    <p><b>After:</b> <code className="break-all">{JSON.stringify(event.after) ?? "—"}</code></p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      </>
      )}
      </div>
      </div>
    </main>
  );
}
