import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../../src/lib/db/server";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const context = await getServerContext(request, "write");
    const { data: claim, error } = await context.supabase.from("claims").select("*").eq("id", id).eq("organisation_id", context.organisationId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!claim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    const { data: updated, error: updateError } = await context.supabase.from("claims").update({ status: "confirmed", confirmed_by: context.userId }).eq("id", id).eq("organisation_id", context.organisationId).select("*").single();
    if (updateError) throw new Error(updateError.message);
    await context.supabase.from("audit_events").insert({ organisation_id: context.organisationId, actor: context.userId, action: "claim.confirm", entity: "claims", entity_id: id, before: claim, after: updated });
    return NextResponse.json({ claim: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: getRequestErrorStatus(error) });
  }
}
