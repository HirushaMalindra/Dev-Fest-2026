import { FunctionTool, type Context } from "@google/adk";
import { z } from "zod/v4";
import { draftEmail } from "../src/lib/ai/explain";
import type { DiscrepancyRecord } from "../src/lib/rules/route";

export class OrganisationAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrganisationAccessError";
  }
}

export function assertOrganisationAccess(
  requestedOrgId: string,
  toolContext?: Context,
): string {
  const trimmed = requestedOrgId.trim();
  if (!trimmed) {
    throw new OrganisationAccessError("organisation_id is required for every tool call");
  }

  const sessionOrgId = toolContext?.state.get<string>("organisationId");
  if (sessionOrgId && sessionOrgId !== trimmed) {
    throw new OrganisationAccessError(
      `Cross-organisation access denied: session belongs to ${sessionOrgId}, requested ${trimmed}`,
    );
  }

  return trimmed;
}

const discrepancyRecordSchema = z.object({
  rule: z.string(),
  severity: z.enum(["critical", "warning", "info"]),
  canonical: z.object({
    doc: z.string().nullable(),
    value: z.unknown(),
    page: z.number().nullable(),
  }),
  conflicts: z.array(
    z.object({
      doc: z.string(),
      value: z.unknown(),
      page: z.number().nullable(),
    }),
  ),
  suggested_fix: z.string(),
  suggested_fix_document: z.string().nullable(),
  confidence: z.enum(["high", "low", "none"]),
});

export const draftClarificationEmailTool = new FunctionTool({
  name: "draft_clarification_email",
  description:
    "Drafts a polite clarification email for ONE discrepancy record. Never sends anything.",
  parameters: z.object({
    organisation_id: z.string().describe("Organisation UUID owning the issue."),
    recipient_role: z.string().describe("Recipient role, e.g. forwarder, buyer, warehouse."),
    record: discrepancyRecordSchema.describe("Discrepancy record JSON."),
  }),
  execute: async ({ organisation_id, recipient_role, record }, toolContext) => {
    assertOrganisationAccess(organisation_id, toolContext);
    return draftEmail(record as DiscrepancyRecord, recipient_role);
  },
});

export const createReviewTaskTool = new FunctionTool({
  name: "create_review_task",
  description:
    "Creates a review task for an open discrepancy inside the authorised organisation.",
  parameters: z.object({
    organisation_id: z.string().describe("Organisation UUID owning the task."),
    shipment_id: z.string().describe("Shipment ID."),
    title: z.string().describe("Short task title."),
    suggested_fix_document: z.string().nullable().optional(),
  }),
  execute: async ({ organisation_id, shipment_id, title, suggested_fix_document }, toolContext) => {
    const orgId = assertOrganisationAccess(organisation_id, toolContext);
    const task = {
      organisation_id: orgId,
      shipment_id,
      title,
      suggested_fix_document: suggested_fix_document ?? null,
      status: "open",
    };

    const existing = toolContext?.state.get<unknown[]>("review_tasks") ?? [];
    toolContext?.state.set("review_tasks", [...existing, task]);
    return { status: "created", task };
  },
});

export const EXTRACTION_ALLOWED_TOOLS = [] as const;
export const EXPLAINER_ALLOWED_TOOLS = [
  "draft_clarification_email",
  "create_review_task",
] as const;
