import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateWorkspaceSummary } from "../../../../src/lib/workspace-summary";
import { getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";

const shipmentSchema = z.object({
  id: z.string().uuid(),
  shipment_reference: z.string().nullable(),
  status: z.string(),
  created_at: z.string(),
});
const documentSchema = z.object({
  id: z.string().uuid(),
  shipment_id: z.string().uuid(),
  doc_type: z.string(),
  superseded: z.boolean(),
  processing_status: z.string(),
});
const claimSchema = z.object({
  id: z.string().uuid(),
  shipment_id: z.string().uuid(),
  document_id: z.string().uuid(),
  fact: z.string(),
  status: z.string(),
});
const issueSchema = z.object({
  id: z.string().uuid(),
  shipment_id: z.string().uuid(),
  severity: z.string(),
  status: z.string(),
  waiver_reason: z.string().nullable(),
  explanation: z.string().nullable(),
  suggested_fix_document: z.string().nullable(),
  created_at: z.string(),
});

export async function GET(request: NextRequest) {
  try {
    const context = await getServerContext(request);
    const [shipments, documents, claims, issues, approvals, activity] = await Promise.all([
      context.supabase.from("shipments").select("id,shipment_reference,status,created_at").eq("organisation_id", context.organisationId).order("created_at", { ascending: false }),
      context.supabase.from("documents").select("id,shipment_id,doc_type,superseded,processing_status").eq("organisation_id", context.organisationId),
      context.supabase.from("claims").select("id,shipment_id,document_id,fact,status").eq("organisation_id", context.organisationId),
      context.supabase.from("issues").select("id,shipment_id,severity,status,explanation,suggested_fix_document,created_at").eq("organisation_id", context.organisationId),
      context.supabase.from("approvals").select("shipment_id,decision").eq("organisation_id", context.organisationId),
      context.supabase.from("audit_events").select("id,action,entity,created_at").eq("organisation_id", context.organisationId).order("created_at", { ascending: false }).limit(5),
    ]);
    for (const result of [shipments, documents, claims, issues, approvals, activity]) {
      if (result.error) throw new Error(result.error.message);
    }

    return NextResponse.json({
      summary: calculateWorkspaceSummary({
        shipments: z.array(shipmentSchema).parse(shipments.data ?? []),
        documents: z.array(documentSchema).parse(documents.data ?? []),
        claims: z.array(claimSchema).parse(claims.data ?? []),
        issues: z.array(issueSchema).parse((issues.data ?? []).map((issue) => ({ ...issue, waiver_reason: null }))),
        approvedShipmentIds: [...new Set((approvals.data ?? [])
          .filter((approval) => approval.decision === "approved")
          .map((approval) => approval.shipment_id))],
      }),
      activity: activity.data ?? [],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
