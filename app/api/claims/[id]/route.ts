import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const body = z.object({
      action: z.enum(["confirm", "correct"]),
      value: z.unknown().optional(),
      unit: z.string().trim().nullable().optional(),
    }).parse(await request.json());
    const context = await getServerContext(request, "write");

    const { data: claim, error } = await context.supabase
      .from("claims")
      .select("*")
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!claim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

    const update = body.action === "confirm"
      ? { status: "confirmed", confirmed_by: context.userId }
      : { status: "corrected", value: body.value, unit: body.unit ?? claim.unit, confirmed_by: context.userId };

    const { data: updated, error: updateError } = await context.supabase
      .from("claims")
      .update(update)
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .select("*")
      .single();
    if (updateError) throw new Error(updateError.message);

    await context.supabase.from("audit_events").insert({
      organisation_id: context.organisationId,
      actor: context.userId,
      action: `claim.${body.action}`,
      entity: "claims",
      entity_id: id,
      before: claim,
      after: updated,
    });

    return NextResponse.json({ claim: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
