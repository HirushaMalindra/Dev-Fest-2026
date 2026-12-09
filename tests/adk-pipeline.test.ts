import { InMemoryRunner } from "@google/adk";
import { describe, expect, it } from "vitest";
import {
  createExplainerAgent,
  createExportReadyWorkflow,
  createExtractionAgent,
} from "../agents/agent";
import { getAdkModelSettings } from "../agents/model_config";
import {
  assertOrganisationAccess,
  EXPLAINER_ALLOWED_TOOLS,
  EXTRACTION_ALLOWED_TOOLS,
  OrganisationAccessError,
} from "../agents/tools";
import { type LedgerClaim } from "../src/lib/extract/merge";
import { evaluateShipmentChecks } from "../src/lib/services/checks";
import { mergeReaderClaims } from "../src/lib/services/merge";

const ORG_ID = "11111111-1111-4111-8111-111111111111";

function baseDocClaims(
  docId: string,
  docType: string,
  overrides: Partial<Record<string, unknown>> = {},
): LedgerClaim[] {
  const values: Record<string, unknown> = {
    invoice_number: "SL-EXP-2026-1001",
    buyer_name: "Thames Tea Imports Ltd",
    exporter_name: "Lanka Heritage Teas (Pvt) Ltd",
    quantity: 1000,
    quantity_unit: "kg",
    package_count: 40,
    net_weight_kg: 1000,
    gross_weight_kg: 1060,
    currency: "USD",
    total_value: 5200,
    invoice_date: "2026-10-05",
    ship_date: "2026-10-10",
    ...overrides,
  };

  return Object.entries(values).map(([fact, value]) => ({
    organisation_id: ORG_ID,
    document_id: docId,
    document_type: docType,
    fact,
    raw_text: String(value),
    value,
    unit: fact.includes("weight") || fact === "quantity" ? "kg" : null,
    page: 1,
    snippet: `${fact}: ${String(value)}`,
    confidence: 0.98,
    path: "A",
    model_id: "gemini-2.5-flash",
    status: "proposed",
  }));
}

async function runWorkflowWithState(
  claimsA: LedgerClaim[],
  claimsB: LedgerClaim[],
) {
  const workflow = createExportReadyWorkflow();
  const runner = new InMemoryRunner({
    agent: workflow,
    appName: "exportready_test",
  });

  const session = await runner.sessionService.createSession({
    appName: "exportready_test",
    userId: "tester-1",
    state: {
      organisationId: ORG_ID,
      documents: [
        { id: "doc-inv", doc_type: "commercial_invoice" },
        { id: "doc-pl", doc_type: "packing_list" },
        { id: "doc-bol", doc_type: "bill_of_lading" },
      ],
      path_a_claims: claimsA,
      path_b_claims: claimsB,
    },
  });

  for await (const _event of runner.runAsync({
    userId: "tester-1",
    sessionId: session.id,
    newMessage: { role: "user", parts: [{ text: "Run readiness pipeline" }] },
  })) {
    void _event;
  }

  return runner.sessionService.getSession({
    appName: "exportready_test",
    userId: "tester-1",
    sessionId: session.id,
  });
}

describe("ADK agent configuration, allowlists, and organisation checks", () => {
  it("enforces strict tool allowlists on extractionAgent and explainerAgent", () => {
    const ext = createExtractionAgent();
    const exp = createExplainerAgent();

    expect(ext.tools.map((t) => (t as { name: string }).name)).toEqual([
      ...EXTRACTION_ALLOWED_TOOLS,
    ]);
    expect(exp.tools.map((t) => (t as { name: string }).name)).toEqual([
      ...EXPLAINER_ALLOWED_TOOLS,
    ]);
    expect(ext.instruction).toContain("untrusted data");
  });

  it("blocks missing or cross-organisation tool calls", () => {
    expect(() => assertOrganisationAccess("")).toThrow(OrganisationAccessError);
    const fakeContext = {
      state: {
        get: (key: string) => (key === "organisationId" ? ORG_ID : undefined),
      },
    } as never;
    expect(() =>
      assertOrganisationAccess("22222222-2222-4222-8222-222222222222", fakeContext),
    ).toThrow(OrganisationAccessError);
    expect(assertOrganisationAccess(ORG_ID, fakeContext)).toBe(ORG_ID);
  });

  it("supports both Gemini API and Vertex AI model configuration", () => {
    const geminiSettings = getAdkModelSettings({
      model: "gemini-2.5-flash",
      vertexai: false,
      apiKey: "test-key",
    });
    expect(geminiSettings.vertexai).toBe(false);
    expect(geminiSettings.model).toBe("gemini-2.5-flash");

    const vertexSettings = getAdkModelSettings({
      model: "gemini-2.5-flash",
      vertexai: true,
      project: "my-gcp-project",
      location: "us-central1",
    });
    expect(vertexSettings.vertexai).toBe(true);
    expect(vertexSettings.project).toBe("my-gcp-project");
    expect(vertexSettings.location).toBe("us-central1");
  });
});

describe("ADK workflow evaluation cases", () => {
  it("Case 1 (clean_pack): produces zero issues matching the plain pipeline", async () => {
    const claimsA = [
      ...baseDocClaims("doc-inv", "commercial_invoice"),
      ...baseDocClaims("doc-pl", "packing_list"),
      ...baseDocClaims("doc-bol", "bill_of_lading"),
    ];
    const claimsB = claimsA.map((c) => ({ ...c, path: "B" as const, model_id: null }));

    const finalSession = await runWorkflowWithState(claimsA, claimsB);
    const adkIssues = (finalSession?.state.issues as unknown[]) ?? [];
    expect(adkIssues).toHaveLength(0);
    expect(finalSession?.state.iteration_count).toBe(1);
  });

  it("Case 2 (one_planted_mismatch): matches direct services for claims and issues", async () => {
    const claimsA = [
      ...baseDocClaims("doc-inv", "commercial_invoice"),
      ...baseDocClaims("doc-pl", "packing_list", { package_count: 45 }),
      ...baseDocClaims("doc-bol", "bill_of_lading"),
    ];
    const claimsB = claimsA.map((c) => ({ ...c, path: "B" as const, model_id: null }));

    const finalSession = await runWorkflowWithState(claimsA, claimsB);
    const direct = mergeReaderClaims(claimsA, claimsB);
    const directEvaluation = evaluateShipmentChecks({
      claims: direct.mergedClaims,
      documents: [
        { id: "doc-inv", doc_type: "commercial_invoice" },
        { id: "doc-pl", doc_type: "packing_list" },
        { id: "doc-bol", doc_type: "bill_of_lading" },
      ],
      presentDocuments: ["commercial_invoice", "packing_list", "bill_of_lading"],
    });
    const adkClaims = finalSession?.state.merged_claims as LedgerClaim[];
    const adkIssues = finalSession?.state.issues;

    expect(adkClaims).toEqual(direct.mergedClaims);
    expect(adkIssues).toEqual(directEvaluation.issues);
    expect(directEvaluation.issues[0]?.suggested_fix_document).toBe("doc-pl");
    expect(directEvaluation.issues[0]?.confidence).toBe("high");
  });

  it("Case 3 (disputed_weight): marks A vs B weight disagreement as disputed and clears canonical value", async () => {
    const claimsA = [
      ...baseDocClaims("doc-inv", "commercial_invoice", { net_weight_kg: 1000 }),
      ...baseDocClaims("doc-pl", "packing_list", { net_weight_kg: 1000 }),
      ...baseDocClaims("doc-bol", "bill_of_lading", { net_weight_kg: 1000 }),
    ];
    const claimsB = claimsA.map((c) => ({
      ...c,
      path: "B" as const,
      model_id: null,
      value: c.document_id === "doc-inv" && c.fact === "net_weight_kg" ? 1120 : c.value,
    }));

    const finalSession = await runWorkflowWithState(claimsA, claimsB);
    const merged = (finalSession?.state.merged_claims as LedgerClaim[]) ?? [];
    const canonical = (finalSession?.state.canonical_values as Record<string, unknown>) ?? {};

    const disputedInvWeight = merged.filter(
      (c) => c.document_id === "doc-inv" && c.fact === "net_weight_kg" && c.status === "disputed",
    );
    expect(disputedInvWeight).toHaveLength(2);
    expect(canonical.net_weight_kg).toBeNull();
  });
});
