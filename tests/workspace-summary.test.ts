import { describe, expect, it } from "vitest";
import { calculateWorkspaceSummary } from "../src/lib/workspace-summary";

const shipment = {
  id: "10000000-0000-4000-8000-000000000001",
  shipment_reference: "SHIP-1",
  status: "draft",
  created_at: "2026-01-01T00:00:00Z",
};

describe("calculateWorkspaceSummary", () => {
  it("uses only supplied organisation data and reports next actions", () => {
    const summary = calculateWorkspaceSummary({
      shipments: [shipment],
      documents: [{
        id: "20000000-0000-4000-8000-000000000001",
        shipment_id: shipment.id,
        doc_type: "commercial_invoice",
        superseded: false,
        processing_status: "failed",
      }],
      claims: [],
      issues: [{
        id: "30000000-0000-4000-8000-000000000001",
        shipment_id: shipment.id,
        severity: "critical",
        status: "open",
        waiver_reason: null,
        explanation: null,
        suggested_fix_document: null,
        created_at: "2026-01-01T00:00:00Z",
      }],
    });

    expect(summary.shipment_count).toBe(1);
    expect(summary.critical_issues).toBe(1);
    expect(summary.documents_to_review).toBe(1);
    expect(summary.ready_for_approval).toBe(0);
    expect(summary.actions.map((action) => action.kind)).toEqual(["issue", "document"]);
  });

  it("excludes superseded documents and waived issues with a written reason", () => {
    const summary = calculateWorkspaceSummary({
      shipments: [shipment],
      documents: [{
        id: "20000000-0000-4000-8000-000000000001",
        shipment_id: shipment.id,
        doc_type: "commercial_invoice",
        superseded: true,
        processing_status: "failed",
      }],
      claims: [],
      issues: [{
        id: "30000000-0000-4000-8000-000000000001",
        shipment_id: shipment.id,
        severity: "critical",
        status: "waived",
        waiver_reason: "Reviewed by owner",
        explanation: null,
        suggested_fix_document: null,
        created_at: "2026-01-01T00:00:00Z",
      }],
    });

    expect(summary.critical_issues).toBe(0);
    expect(summary.documents_to_review).toBe(0);
    expect(summary.actions).toEqual([]);
  });
});
