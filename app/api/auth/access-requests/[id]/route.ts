import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../../src/lib/db/server";

const idSchema = z.string().uuid();
const reviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  role: z.enum(["documentation", "viewer"]).default("documentation"),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await params).id);
    const body = reviewSchema.parse(await request.json());
    const context = await getServerContext(request, "owner");
    const { error } = await context.supabase.rpc("review_organisation_access_request", {
      request_id: id,
      decision: body.decision,
      member_role: body.role,
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
