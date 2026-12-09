import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerContext } from "../../../../../src/lib/db/server";
import { approveShipment } from "../../../../../src/lib/report/approve";

const approveBodySchema = z.object({
  comments: z.string().max(1000).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const rawBody = await request.json().catch(() => ({}));
    const body = approveBodySchema.parse(rawBody);

    const context = await getServerContext(request);
    if (!context.userId) {
      return NextResponse.json({ error: "Authenticated user is required to approve" }, { status: 403 });
    }

    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();

    if (profileError) throw new Error(profileError.message);
    if (!profile) {
      return NextResponse.json({ error: "User profile not found in organisation" }, { status: 403 });
    }

    const result = await approveShipment({
      supabase: context.supabase,
      organisationId: context.organisationId,
      shipmentId: id,
      userId: context.userId,
      role: profile.role,
      comments: body.comments,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, evaluation: result.evaluation },
        { status: result.status },
      );
    }

    return NextResponse.json({
      approval: result.approval,
      evaluation: result.evaluation,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
