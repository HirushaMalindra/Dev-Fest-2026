import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const context = await getServerContext(request);

    const { data: shipment, error: shipmentError } = await context.supabase
      .from("shipments")
      .select("*")
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (shipmentError) throw new Error(shipmentError.message);
    if (!shipment) return NextResponse.json({ error: "Shipment not found" }, { status: 404 });

    const [documents, claims, checks, issues, checkRuns, parties, auditEvents] = await Promise.all([
      context.supabase.from("documents").select("*").eq("shipment_id", id).eq("organisation_id", context.organisationId),
      context.supabase.from("claims").select("*").eq("shipment_id", id).eq("organisation_id", context.organisationId),
      context.supabase.from("checks").select("*").eq("shipment_id", id).eq("organisation_id", context.organisationId),
      context.supabase.from("issues").select("*").eq("shipment_id", id).eq("organisation_id", context.organisationId),
      context.supabase.from("check_runs").select("*").eq("shipment_id", id).eq("organisation_id", context.organisationId).order("created_at", { ascending: true }),
      context.supabase.from("shipment_parties").select("party_type,legal_name,address,country").eq("shipment_id", id).eq("organisation_id", context.organisationId),
      context.supabase.from("audit_events").select("id,shipment_id,actor,action,entity,entity_id,before,after,cache_hit,created_at").eq("shipment_id", id).eq("organisation_id", context.organisationId).order("created_at", { ascending: false }),
    ]);

    for (const response of [documents, claims, checks, issues, checkRuns, parties, auditEvents]) {
      if (response.error) throw new Error(response.error.message);
    }

    return NextResponse.json({
      shipment,
      documents: documents.data ?? [],
      claims: claims.data ?? [],
      checks: checks.data ?? [],
      issues: issues.data ?? [],
      check_runs: checkRuns.data ?? [],
      parties: parties.data ?? [],
      audit_events: auditEvents.data ?? [],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
