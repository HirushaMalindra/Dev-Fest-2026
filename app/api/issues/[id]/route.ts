import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";
import { draftEmail } from "../../../../src/lib/ai/explain";

const emailSchema = z.object({
  recipientRole: z.enum(["buyer", "forwarder", "documentation_team"]),
  record: z.object({
    rule: z.string().min(1),
    severity: z.enum(["critical", "warning", "info"]),
    canonical: z.object({ doc: z.string().nullable(), value: z.unknown(), page: z.number().int().nullable() }),
    conflicts: z.array(z.object({ doc: z.string(), value: z.unknown(), page: z.number().int().nullable() })),
    suggested_fix: z.string(),
    suggested_fix_document: z.string().nullable(),
    confidence: z.enum(["high", "low", "none"]),
  }),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const body = emailSchema.parse(await request.json());
    const context = await getServerContext(request, "write");

    const { data: issue, error } = await context.supabase
      .from("issues")
      .select("*")
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!issue) return NextResponse.json({ error: "Issue not found" }, { status: 404 });

    const outcome = await draftEmail(body.record, body.recipientRole);
    if (outcome.status === "failed") throw new Error(outcome.error);

    const { data: updated, error: updateError } = await context.supabase
      .from("issues")
      .update({ status: "awaiting_reply", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .select("*")
      .single();
    if (updateError) throw new Error(updateError.message);

    const { error: auditError } = await context.supabase.from("audit_events").insert({
      organisation_id: context.organisationId,
      actor: context.userId,
      action: "issue.email_drafted",
      entity: "issues",
      entity_id: id,
      before: issue,
      after: { ...updated, email_draft: outcome.data },
      cache_hit: outcome.cached,
    });
    if (auditError) throw new Error(auditError.message);

    return NextResponse.json({ email: outcome.data, issue: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
