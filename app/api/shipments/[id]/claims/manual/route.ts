import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../../../src/lib/db/server";
import { manualClaimInputSchema, parseManualClaimValue } from "../../../../../../src/lib/manual-claims";
import { runChecks } from "../../../../../../src/lib/pipeline";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const body = manualClaimInputSchema.parse(await request.json());
    const context = await getServerContext(request, "write");
    if (!context.userId) {
      return NextResponse.json({ error: "Sign in before adding a manual claim" }, { status: 401 });
    }

    const { data: document, error: documentError } = await context.supabase
      .from("documents")
      .select("id")
      .eq("id", body.document_id)
      .eq("shipment_id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (documentError) throw new Error(documentError.message);
    if (!document) return NextResponse.json({ error: "Document not found for this shipment" }, { status: 404 });

    const { data: before, error: existingError } = await context.supabase
      .from("claims")
      .select("*")
      .eq("document_id", body.document_id)
      .eq("fact", body.fact)
      .eq("path", "M")
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    const { data: claim, error: claimError } = await context.supabase
      .from("claims")
      .upsert({
        organisation_id: context.organisationId,
        shipment_id: id,
        document_id: body.document_id,
        fact: body.fact,
        raw_text: body.value,
        value: parseManualClaimValue(body.fact, body.value),
        unit: body.unit || null,
        page: null,
        snippet: null,
        confidence: null,
        path: "M",
        model_id: null,
        cache_hit: false,
        single_reader: false,
        status: "confirmed",
        confirmed_by: context.userId,
      }, { onConflict: "document_id,fact,path" })
      .select("*")
      .single();
    if (claimError) throw new Error(claimError.message);

    const { error: auditError } = await context.supabase.from("audit_events").insert({
      organisation_id: context.organisationId,
      actor: context.userId,
      action: "claim.manual_entry",
      entity: "claims",
      entity_id: claim.id,
      before,
      after: claim,
      cache_hit: false,
    });
    if (auditError) throw new Error(auditError.message);

    await runChecks(context.supabase, id, context.organisationId);
    return NextResponse.json({ claim }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
