import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LedgerClaim } from "./extract/merge";
import { readPathAClaims } from "./services/extraction";
import { runExportReadyWorkflow, type ExportReadyWorkflowState } from "../../agents/runner";

export { hasGeminiModel } from "./services/extraction";

export interface PipelineDocument {
  id: string;
  organisation_id: string;
  shipment_id: string;
  storage_path: string;
  mime_type: string;
  doc_type: string;
  sha256: string | null;
  attempt_count: number;
}

export interface PipelineResult {
  documentId: string;
  status: "ready" | "failed";
  claimCount: number;
  error?: string;
}

function toLedgerClaims(
  rows: Array<Record<string, unknown>>,
  organisationId: string,
  shipmentId: string,
  documentTypes: Map<string, string>,
): LedgerClaim[] {
  return rows.map((row) => ({
    id: String(row.id),
    organisation_id: organisationId,
    shipment_id: shipmentId,
    document_id: typeof row.document_id === "string" ? row.document_id : undefined,
    document_type: typeof row.document_id === "string" ? documentTypes.get(row.document_id) : undefined,
    fact: String(row.fact),
    raw_text: typeof row.raw_text === "string" ? row.raw_text : null,
    value: row.value,
    unit: typeof row.unit === "string" ? row.unit : null,
    page: typeof row.page === "number" ? row.page : null,
    snippet: typeof row.snippet === "string" ? row.snippet : null,
    confidence: typeof row.confidence === "number" ? row.confidence : null,
    path: row.path as LedgerClaim["path"],
    model_id: typeof row.model_id === "string" ? row.model_id : null,
    status: row.status as LedgerClaim["status"],
    confirmed_by: typeof row.confirmed_by === "string" ? row.confirmed_by : null,
    singleReader: row.single_reader === true,
    cache_hit: row.cache_hit === true,
  }));
}

export async function processDocument(
  supabase: SupabaseClient,
  document: PipelineDocument,
): Promise<PipelineResult> {
  try {
    const { error: startError } = await supabase
      .from("documents")
      .update({
        processing_status: "reading",
        processing_error: null,
        attempt_count: document.attempt_count + 1,
      })
      .eq("id", document.id)
      .eq("organisation_id", document.organisation_id);
    if (startError) throw new Error(startError.message);

    const download = await supabase.storage.from("documents").download(document.storage_path);
    if (download.error) throw new Error(download.error.message);
    const bytes = new Uint8Array(await download.data.arrayBuffer());

    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const { error: hashError } = await supabase
      .from("documents")
      .update({ sha256 })
      .eq("id", document.id)
      .eq("organisation_id", document.organisation_id);
    if (hashError) throw new Error(hashError.message);

    const [documentsResult, claimsResult] = await Promise.all([
      supabase
        .from("documents")
        .select("id,doc_type,mime_type,superseded")
        .eq("shipment_id", document.shipment_id)
        .eq("organisation_id", document.organisation_id),
      supabase
        .from("claims")
        .select("id,document_id,fact,raw_text,value,unit,page,snippet,confidence,path,model_id,status,confirmed_by,single_reader,cache_hit")
        .eq("shipment_id", document.shipment_id)
        .eq("organisation_id", document.organisation_id),
    ]);
    if (documentsResult.error) throw new Error(documentsResult.error.message);
    if (claimsResult.error) throw new Error(claimsResult.error.message);

    const documentTypes = new Map(
      (documentsResult.data ?? []).map((item) => [item.id, item.doc_type]),
    );
    const retainedClaims = toLedgerClaims(
      (claimsResult.data ?? []).filter(
        (claim) => claim.document_id !== document.id || claim.path === "M",
      ),
      document.organisation_id,
      document.shipment_id,
      documentTypes,
    );
    const workflowDocuments = (documentsResult.data ?? []).map((item) => ({
      id: item.id,
      doc_type: item.doc_type,
      mime_type: item.id === document.id ? document.mime_type : item.mime_type,
      superseded: item.superseded,
      ...(item.id === document.id
        ? { pdf_base64: Buffer.from(bytes).toString("base64") }
        : {}),
    }));

    const workflowState = await runExportReadyWorkflow(
      {
        organisationId: document.organisation_id,
        shipmentId: document.shipment_id,
        documents: workflowDocuments,
        manual_claims: retainedClaims,
      },
      {
        pathAReader: async (workflowDocument, organisationId) => readPathAClaims(
          Buffer.from(workflowDocument.pdf_base64 ?? "", "base64"),
          workflowDocument.mime_type ?? document.mime_type,
          {
            organisation_id: organisationId,
            shipment_id: document.shipment_id,
            document_id: workflowDocument.id,
            document_type: workflowDocument.doc_type,
          },
          async (nextAttempt, maxAttempts) => {
            const { error } = await supabase
              .from("documents")
              .update({
                processing_error: `waiting for API quota, retrying (attempt ${nextAttempt} of ${maxAttempts})`,
              })
              .eq("id", workflowDocument.id)
              .eq("organisation_id", organisationId);
            if (error) throw new Error(error.message);
          },
        ),
      },
    );

    const documentClaims = (workflowState.merged_claims ?? [])
      .filter((claim) => claim.document_id === document.id && claim.path !== "M");
    const rows = documentClaims.map((claim) => ({
      organisation_id: document.organisation_id,
      shipment_id: document.shipment_id,
      document_id: document.id,
      fact: claim.fact,
      raw_text: claim.raw_text,
      value: claim.value,
      unit: claim.unit,
      page: claim.page,
      snippet: claim.snippet,
      confidence: claim.confidence,
      path: claim.path,
      model_id: claim.model_id,
      cache_hit: claim.cache_hit ?? false,
      single_reader: claim.singleReader ?? false,
      status: claim.status,
    }));

    if (rows.length > 0) {
      const { error } = await supabase
        .from("claims")
        .upsert(rows, { onConflict: "document_id,fact,path" });
      if (error) throw new Error(error.message);
    }

    const extractionCacheHit = (workflowState.path_a_claims ?? [])
      .some((claim) => claim.cache_hit === true);
    const { error: auditError } = await supabase.from("audit_events").insert({
      organisation_id: document.organisation_id,
      action: "document.processed",
      entity: "documents",
      entity_id: document.id,
      before: null,
      after: {
        claimCount: rows.length,
        sha256,
        pathAError: workflowState.path_a_error ?? null,
      },
      cache_hit: extractionCacheHit,
    });
    if (auditError) throw new Error(auditError.message);

    const { error: readyError } = await supabase
      .from("documents")
      .update({ processing_status: "ready", processing_error: null })
      .eq("id", document.id)
      .eq("organisation_id", document.organisation_id);
    if (readyError) throw new Error(readyError.message);

    await runChecks(
      supabase,
      document.shipment_id,
      document.organisation_id,
      workflowState,
    );
    return { documentId: document.id, status: "ready", claimCount: rows.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const { error: failureError } = await supabase
      .from("documents")
      .update({ processing_status: "failed", processing_error: message })
      .eq("id", document.id)
      .eq("organisation_id", document.organisation_id);
    const finalMessage = failureError
      ? `${message}; could not persist failed status: ${failureError.message}`
      : message;
    return { documentId: document.id, status: "failed", claimCount: 0, error: finalMessage };
  }
}

export async function runChecks(
  supabase: SupabaseClient,
  shipmentId: string,
  organisationId: string,
  completedWorkflow?: ExportReadyWorkflowState,
): Promise<{ runId: string; checkCount: number; issueCount: number }> {
  const runId = randomUUID();
  const { error: runInsertError } = await supabase.from("check_runs").insert({
    run_id: runId,
    organisation_id: organisationId,
    shipment_id: shipmentId,
    status: "running",
  });
  if (runInsertError) throw new Error(runInsertError.message);

  try {
    let workflowState = completedWorkflow;
    if (!workflowState) {
      const [documentsResult, claimsResult] = await Promise.all([
        supabase
          .from("documents")
          .select("id,doc_type,superseded")
          .eq("shipment_id", shipmentId)
          .eq("organisation_id", organisationId),
        supabase
          .from("claims")
          .select("id,document_id,fact,raw_text,value,unit,page,snippet,confidence,path,model_id,status,confirmed_by,single_reader,cache_hit")
          .eq("shipment_id", shipmentId)
          .eq("organisation_id", organisationId),
      ]);
      if (documentsResult.error) throw new Error(documentsResult.error.message);
      if (claimsResult.error) throw new Error(claimsResult.error.message);

      const documentTypes = new Map(
        (documentsResult.data ?? []).map((item) => [item.id, item.doc_type]),
      );
      const claims = toLedgerClaims(
        (claimsResult.data ?? []) as Array<Record<string, unknown>>,
        organisationId,
        shipmentId,
        documentTypes,
      );
      workflowState = await runExportReadyWorkflow({
        organisationId,
        shipmentId,
        documents: documentsResult.data ?? [],
        path_a_claims: [],
        path_b_claims: [],
        manual_claims: claims,
      });
    }

    const checks = workflowState.checks ?? [];
    const issues = workflowState.issues ?? [];
    const explanations = workflowState.explained_issues ?? [];
    const explanationErrors = workflowState.explanation_errors ?? [];

    if (checks.length > 0) {
      const checkRows = checks.map((check) => ({
        organisation_id: organisationId,
        shipment_id: shipmentId,
        fact: check.fact,
        result: check.status,
        severity: check.severity,
        rule_code: check.ruleId,
        explanation: JSON.stringify(check.valuesCompared),
        run_id: runId,
      }));
      const { error } = await supabase.from("checks").insert(checkRows);
      if (error) throw new Error(error.message);
    }

    const { error: clearIssuesError } = await supabase.from("issues").delete()
      .eq("shipment_id", shipmentId).eq("organisation_id", organisationId);
    if (clearIssuesError) throw new Error(clearIssuesError.message);

    for (const issue of issues) {
      const explanationResult = explanations.find(
        (explanation) => explanation.rule === issue.record.rule,
      );
      const explanationError = explanationErrors.find(
        (failure) => failure.rule === issue.record.rule,
      )?.error ?? null;
      const explanation = explanationResult
        ? JSON.stringify({
            summary: explanationResult.summary,
            why_it_matters: explanationResult.why_it_matters,
            suggested_action: explanationResult.suggested_action,
          })
        : null;
      const { data: insertedIssue, error: issueError } = await supabase.from("issues").insert({
        organisation_id: organisationId,
        shipment_id: shipmentId,
        severity: issue.severity,
        status: "open",
        suggested_fix_document: issue.suggested_fix_document,
        explanation,
        cache_hit: explanationResult?.cached ?? false,
      }).select("id").single();
      if (issueError) throw new Error(issueError.message);
      if (explanation !== null || explanationError !== null) {
        const { error: explanationAuditError } = await supabase.from("audit_events").insert({
          organisation_id: organisationId,
          action: explanationError ? "issue.explanation_failed" : "issue.explanation_generated",
          entity: "issues",
          entity_id: insertedIssue.id,
          before: null,
          after: explanationError ? { error: explanationError } : { explanation },
          cache_hit: explanationResult?.cached ?? false,
        });
        if (explanationAuditError) throw new Error(explanationAuditError.message);
      }
    }

    const { error: checkAuditError } = await supabase.from("audit_events").insert({
      organisation_id: organisationId,
      action: "shipment.checked",
      entity: "shipments",
      entity_id: shipmentId,
      before: null,
      after: { runId, checkCount: checks.length, issueCount: issues.length },
    });
    if (checkAuditError) throw new Error(checkAuditError.message);

    const { error: completeError } = await supabase.from("check_runs").update({
      status: "completed",
      check_count: checks.length,
      issue_count: issues.length,
      completed_at: new Date().toISOString(),
    }).eq("run_id", runId).eq("organisation_id", organisationId);
    if (completeError) throw new Error(completeError.message);

    return { runId, checkCount: checks.length, issueCount: issues.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const { error: failUpdateError } = await supabase.from("check_runs").update({
      status: "failed",
      completed_at: new Date().toISOString(),
    }).eq("run_id", runId).eq("organisation_id", organisationId);
    if (failUpdateError) {
      throw new Error(`${message}; could not persist failed check run: ${failUpdateError.message}`);
    }
    throw error;
  }
}
