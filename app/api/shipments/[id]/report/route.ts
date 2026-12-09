import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../../src/lib/db/server";
import { exportReport } from "../../../../../src/lib/report/export";
import { evaluateGates } from "../../../../../src/lib/rules/gates";

const formatSchema = z.enum(["pdf", "csv", "json"]).default("pdf");

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const format = formatSchema.parse(
      request.nextUrl.searchParams.get("format") ?? undefined,
    );

    const context = await getServerContext(request);
    const { data: shipment, error: shipmentError } = await context.supabase
      .from("shipments")
      .select("*")
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();

    if (shipmentError) throw new Error(shipmentError.message);
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    const [documentsRes, claimsRes, issuesRes, approvalsRes, auditRes] = await Promise.all([
      context.supabase
        .from("documents")
        .select("*")
        .eq("shipment_id", id)
        .eq("organisation_id", context.organisationId),
      context.supabase
        .from("claims")
        .select("*")
        .eq("shipment_id", id)
        .eq("organisation_id", context.organisationId),
      context.supabase
        .from("issues")
        .select("*")
        .eq("shipment_id", id)
        .eq("organisation_id", context.organisationId),
      context.supabase
        .from("approvals")
        .select("*")
        .eq("shipment_id", id)
        .eq("organisation_id", context.organisationId)
        .order("created_at", { ascending: false }),
      context.supabase
        .from("audit_events")
        .select("*")
        .eq("organisation_id", context.organisationId)
        .eq("shipment_id", id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    for (const res of [documentsRes, claimsRes, issuesRes, approvalsRes, auditRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const documents = documentsRes.data ?? [];
    const claims = claimsRes.data ?? [];
    const issues = issuesRes.data ?? [];
    const approvals = approvalsRes.data ?? [];
    const auditEvents = auditRes.data ?? [];

    const evaluation = evaluateGates({ documents, claims, issues });

    if (format === "json") {
      return NextResponse.json({
        shipment,
        evaluation,
        approvals,
        auditEvents,
      });
    }

    const report = await exportReport({
      shipment,
      documents,
      claims,
      issues,
      approvals,
      auditEvents,
    });

    if (format === "csv") {
      return new NextResponse(report.csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="readiness-report-${id}.csv"`,
        },
      });
    }

    return new NextResponse(Buffer.from(report.pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="readiness-report-${id}.pdf"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
