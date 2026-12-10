import { evaluateGates } from "./rules/gates";

export interface WorkspaceShipment {
  id: string;
  shipment_reference: string | null;
  status: string;
  created_at: string;
}

export interface WorkspaceDocument {
  id: string;
  shipment_id: string;
  doc_type: string;
  superseded: boolean;
  processing_status: string;
}

export interface WorkspaceClaim {
  id: string;
  shipment_id: string;
  document_id: string;
  fact: string;
  status: string;
}

export interface WorkspaceIssue {
  id: string;
  shipment_id: string;
  severity: string;
  status: string;
  waiver_reason: string | null;
  explanation: string | null;
  suggested_fix_document: string | null;
  created_at: string;
}

export interface WorkspaceAction {
  id: string;
  shipment_id: string;
  shipment_reference: string;
  label: string;
  kind: "issue" | "document" | "claim";
}

function isOpenIssue(issue: WorkspaceIssue): boolean {
  if (issue.status === "fixed" || issue.status === "closed") return false;
  if (issue.status !== "waived") return true;
  return !(issue.waiver_reason ?? issue.explanation ?? "").trim();
}

export function calculateWorkspaceSummary(input: {
  shipments: WorkspaceShipment[];
  documents: WorkspaceDocument[];
  claims: WorkspaceClaim[];
  issues: WorkspaceIssue[];
  approvedShipmentIds?: string[];
}): {
  shipment_count: number;
  critical_issues: number;
  documents_to_review: number;
  ready_for_approval: number;
  actions: WorkspaceAction[];
} {
  const shipmentsById = new Map(input.shipments.map((shipment) => [shipment.id, shipment]));
  const activeDocuments = input.documents.filter((document) => !document.superseded);
  const openIssues = input.issues.filter(isOpenIssue);
  const unresolvedClaims = input.claims.filter((claim) =>
    claim.status === "disputed" || claim.status === "proposed",
  );
  const approvedShipmentIds = new Set(input.approvedShipmentIds ?? []);
  const reviewDocumentIds = new Set([
    ...activeDocuments.filter((document) => document.processing_status === "failed").map((document) => document.id),
    ...unresolvedClaims.map((claim) => claim.document_id),
  ]);
  const readyForApproval = input.shipments.filter((shipment) => {
    if (approvedShipmentIds.has(shipment.id)) return false;
    const docs = input.documents.filter((document) => document.shipment_id === shipment.id);
    const activeIds = new Set(docs.filter((document) => !document.superseded).map((document) => document.id));
    const claims = input.claims.filter((claim) => claim.shipment_id === shipment.id);
    const issues = input.issues.filter((issue) => issue.shipment_id === shipment.id);
    return evaluateGates({
      documents: docs,
      claims: claims.filter((claim) => activeIds.size === 0 || activeIds.has(claim.document_id)),
      issues,
    }).passed;
  }).length;

  const actions: WorkspaceAction[] = [
    ...openIssues.flatMap((issue): WorkspaceAction[] => {
      const shipment = shipmentsById.get(issue.shipment_id);
      return shipment ? [{
        id: issue.id,
        shipment_id: shipment.id,
        shipment_reference: shipment.shipment_reference ?? `Shipment ${shipment.id.slice(0, 8)}`,
        label: issue.severity === "critical" ? "Review critical discrepancy" : "Review flagged item",
        kind: "issue" as const,
      }] : [];
    }),
    ...activeDocuments.filter((document) => document.processing_status === "failed").flatMap((document): WorkspaceAction[] => {
      const shipment = shipmentsById.get(document.shipment_id);
      return shipment ? [{
        id: document.id,
        shipment_id: shipment.id,
        shipment_reference: shipment.shipment_reference ?? `Shipment ${shipment.id.slice(0, 8)}`,
        label: `Retry ${document.doc_type.replaceAll("_", " ")}`,
        kind: "document" as const,
      }] : [];
    }),
    ...unresolvedClaims.flatMap((claim): WorkspaceAction[] => {
      const shipment = shipmentsById.get(claim.shipment_id);
      return shipment ? [{
        id: claim.id,
        shipment_id: shipment.id,
        shipment_reference: shipment.shipment_reference ?? `Shipment ${shipment.id.slice(0, 8)}`,
        label: claim.status === "disputed" ? `Confirm disputed ${claim.fact.replaceAll("_", " ")}` : `Review ${claim.fact.replaceAll("_", " ")}`,
        kind: "claim" as const,
      }] : [];
    }),
  ].slice(0, 6);

  return {
    shipment_count: input.shipments.length,
    critical_issues: openIssues.filter((issue) => issue.severity === "critical").length,
    documents_to_review: reviewDocumentIds.size,
    ready_for_approval: readyForApproval,
    actions,
  };
}
