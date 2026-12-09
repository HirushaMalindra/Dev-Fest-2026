import { getRequiredDocumentTypes } from "../checklist";
import type { LedgerClaim } from "../extract/merge";
import { evaluateGates } from "../rules/gates";
import {
  createDiscrepancyRecord,
  groupIssues,
  suggestFix,
  type DiscrepancyRecord,
  type RoutedIssue,
} from "../rules/route";
import { exportRules, type RuleContext } from "../rules/rules";
import { mergeReaderClaims } from "./merge";

export interface CheckDocument {
  id: string;
  doc_type: string;
  superseded?: boolean;
}

export interface EvaluatedIssue extends RoutedIssue {
  suggested_fix: string;
  suggested_fix_document: string | null;
  confidence: "high" | "low" | "none";
  record: DiscrepancyRecord;
}

export function evaluateShipmentChecks(input: {
  claims: LedgerClaim[];
  documents: CheckDocument[];
  presentDocuments: string[];
}) {
  const { canonicalValues } = mergeReaderClaims([], [], input.claims);
  const ruleContext: RuleContext = {
    canonicalValues,
    claims: input.claims,
    requiredDocuments: getRequiredDocumentTypes(),
    presentDocuments: input.presentDocuments,
  };
  const checks = exportRules.map((rule) => ({
    ruleId: rule.id,
    fact: rule.facts[0],
    facts: rule.facts,
    ...rule.comparator(ruleContext),
  }));
  const groups = groupIssues(checks);
  const routingClaims = input.claims.map((claim) => ({
    fact: claim.fact,
    document_id: claim.document_id,
    document_type: claim.document_type,
    value: claim.value,
    unit: claim.unit,
    page: claim.page,
    status: claim.status,
  }));
  const issues: EvaluatedIssue[] = groups.map((group) => {
    const fix = suggestFix(group, routingClaims);
    return {
      ...group,
      suggested_fix: fix.message,
      suggested_fix_document: fix.suggested_fix_document,
      confidence: fix.confidence,
      record: createDiscrepancyRecord(group, routingClaims),
    };
  });
  const gates = evaluateGates({
    documents: input.documents,
    claims: input.claims,
    issues: issues.map((issue) => ({
      severity: issue.severity,
      status: "open",
    })),
    requiredDocuments: getRequiredDocumentTypes(),
  });

  return { canonicalValues, checks, issues, gates };
}
