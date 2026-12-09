import { createHash, randomUUID } from "node:crypto";
import { getModelConfig } from "./config";
import { extractDocument, extractionToClaims } from "./ai/gemini";
import { explainIssue } from "./ai/explain";
import { extractPathB } from "./extract/pathB";
import { canonicalValue, mergeClaims, type LedgerClaim } from "./extract/merge";
import { exportRules, type RuleContext } from "./rules/rules";
import { createDiscrepancyRecord, groupIssues, type RoutingClaim } from "./rules/route";
import { getRequiredDocumentTypes } from "./checklist";
import type { SupabaseClient } from "@supabase/supabase-js";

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

const documentRanking = [
  "shipment_profile",
  "purchase_order",
  "commercial_invoice",
  "packing_list",
  "bill_of_lading",
];

export function hasGeminiModel(): boolean {
  try {
    return Boolean(getModelConfig().model.trim());
  } catch {
    return false;
  }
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

    const pathB = await extractPathB(bytes, document.mime_type);
    const claimsB: LedgerClaim[] = pathB.map((claim) => ({
      organisation_id: document.organisation_id,
      shipment_id: document.shipment_id,
      document_id: document.id,
      document_type: document.doc_type,
      fact: claim.fact,
      raw_text: claim.raw_text,
      value: claim.value,
      unit: claim.unit,
      page: claim.page,
      snippet: claim.snippet,
      confidence: claim.confidence,
      path: "B",
      model_id: null,
      status: "proposed",
      cache_hit: false,
    }));

    let claimsA: LedgerClaim[] = [];
    let extractionCacheHit = false;
    let pathAError: string | null = null;
    if (hasGeminiModel()) {
      let retryStateError: Error | null = null;
      try {
        const outcome = await extractDocument(bytes, document.mime_type, {
          onRetry: async (nextAttempt, maxAttempts) => {
            const { error } = await supabase
              .from("documents")
              .update({
                processing_error: `waiting for API quota, retrying (attempt ${nextAttempt} of ${maxAttempts})`,
              })
              .eq("id", document.id)
              .eq("organisation_id", document.organisation_id);
            if (error) {
              retryStateError = new Error(error.message);
              throw retryStateError;
            }
          },
        });
        if (outcome.status === "ok") {
          extractionCacheHit = outcome.cached;
          claimsA = extractionToClaims(outcome.data, outcome.model_id, {
            shipment_id: document.shipment_id,
            document_id: document.id,
            organisation_id: document.organisation_id,
          }).map((claim) => ({
            ...claim,
            document_type: document.doc_type,
            cache_hit: outcome.cached,
          }));
        } else {
          pathAError = outcome.error;
        }
      } catch (error) {
        if (retryStateError) throw retryStateError;
        if (!(error instanceof Error) || !error.message.startsWith("Gemini API request failed:")) {
          throw error;
        }
        pathAError = error instanceof Error ? error.message : String(error);
      }
    }

    const merged = mergeClaims(claimsA, claimsB);
    const rows = merged.map((claim) => ({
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

    const { error: auditError } = await supabase.from("audit_events").insert({
      organisation_id: document.organisation_id,
      action: "document.processed",
      entity: "documents",
      entity_id: document.id,
      before: null,
      after: { claimCount: rows.length, sha256, pathAError },
      cache_hit: extractionCacheHit,
    });
    if (auditError) throw new Error(auditError.message);

    const { error: readyError } = await supabase
      .from("documents")
      .update({ processing_status: "ready", processing_error: null })
      .eq("id", document.id)
      .eq("organisation_id", document.organisation_id);
    if (readyError) throw new Error(readyError.message);

    await runChecks(supabase, document.shipment_id, document.organisation_id);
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
  const { data: documents, error: documentsError } = await supabase
    .from("documents")
    .select("id,doc_type,superseded")
    .eq("shipment_id", shipmentId)
    .eq("organisation_id", organisationId);
  if (documentsError) throw new Error(documentsError.message);

  const { data: claimRows, error: claimsError } = await supabase
    .from("claims")
    .select("id,document_id,fact,raw_text,value,unit,page,snippet,confidence,path,model_id,status,confirmed_by")
    .eq("shipment_id", shipmentId)
    .eq("organisation_id", organisationId);
  if (claimsError) throw new Error(claimsError.message);

  const documentTypes = new Map((documents ?? []).map((document) => [document.id, document.doc_type]));
  const claims: LedgerClaim[] = (claimRows ?? []).map((row) => ({
    id: row.id,
    organisation_id: organisationId,
    shipment_id: shipmentId,
    document_id: row.document_id,
    document_type: documentTypes.get(row.document_id),
    fact: row.fact,
    raw_text: row.raw_text,
    value: row.value,
    unit: row.unit,
    page: row.page,
    snippet: row.snippet,
    confidence: row.confidence,
    path: row.path,
    model_id: row.model_id,
    status: row.status,
    confirmed_by: row.confirmed_by,
  }));

  const canonicalValues: Record<string, unknown> = {};
  const facts = new Set(claims.map((claim) => claim.fact));
  for (const fact of facts) {
    const canonical = canonicalValue(fact, claims, documentRanking);
    if (canonical.value !== null) canonicalValues[fact] = canonical.value;
  }

  const presentDocuments = [...new Set((documents ?? [])
    .filter((document) => !document.superseded)
    .map((document) => document.doc_type))];
  const ruleContext: RuleContext = {
    canonicalValues,
    claims,
    requiredDocuments: getRequiredDocumentTypes(),
    presentDocuments,
  };
  const ruleResults = exportRules.map((rule) => ({
    ruleId: rule.id,
    fact: rule.facts[0],
    facts: rule.facts,
    ...rule.comparator(ruleContext),
  }));

  if (ruleResults.length > 0) {
    const checkRows = ruleResults.map((check) => ({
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
  const groups = groupIssues(ruleResults);
  for (const group of groups) {
    const routingClaims: RoutingClaim[] = claims.map((claim) => ({
      fact: claim.fact,
      document_id: claim.document_id,
      document_type: claim.document_type,
      value: claim.value,
      unit: claim.unit,
      page: claim.page,
      status: claim.status,
    }));
    const discrepancy = createDiscrepancyRecord({ ...group, canonicalClaim: undefined }, routingClaims);

    let explanation: string | null = null;
    let explanationError: string | null = null;
    let explanationCacheHit = false;
    if (hasGeminiModel()) {
      try {
        const ai = await explainIssue(discrepancy);
        if (ai.status === "ok") {
          explanation = JSON.stringify(ai.data);
          explanationCacheHit = ai.cached;
        } else {
          explanationError = ai.error;
        }
      } catch (error) {
        explanationError = error instanceof Error ? error.message : String(error);
      }
    }

    const { data: issue, error: issueError } = await supabase.from("issues").insert({
      organisation_id: organisationId,
      shipment_id: shipmentId,
      severity: group.severity,
      status: "open",
      suggested_fix_document: discrepancy.suggested_fix_document,
      explanation,
      cache_hit: explanationCacheHit,
    }).select("id").single();
    if (issueError) throw new Error(issueError.message);
    if (explanation !== null || explanationError !== null) {
      const { error: explanationAuditError } = await supabase.from("audit_events").insert({
        organisation_id: organisationId,
        action: explanationError ? "issue.explanation_failed" : "issue.explanation_generated",
        entity: "issues",
        entity_id: issue.id,
        before: null,
        after: explanationError ? { error: explanationError } : { explanation },
        cache_hit: explanationCacheHit,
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
    after: { runId, checkCount: ruleResults.length, issueCount: groups.length },
  });
  if (checkAuditError) throw new Error(checkAuditError.message);

  const { error: completeError } = await supabase.from("check_runs").update({
    status: "completed",
    check_count: ruleResults.length,
    issue_count: groups.length,
    completed_at: new Date().toISOString(),
  }).eq("run_id", runId).eq("organisation_id", organisationId);
  if (completeError) throw new Error(completeError.message);

  return { runId, checkCount: ruleResults.length, issueCount: groups.length };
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
