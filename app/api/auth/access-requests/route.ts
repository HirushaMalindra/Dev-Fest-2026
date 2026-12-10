import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServiceClient, getRequestActor, getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";

const requestSchema = z.object({ organisation_id: z.string().uuid() });

export async function POST(request: NextRequest) {
  try {
    const body = requestSchema.parse(await request.json());
    const actor = await getRequestActor(request);
    const { data, error } = await actor.supabase.rpc("request_organisation_access", {
      target_organisation_id: body.organisation_id,
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ request_id: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}

export async function GET(request: NextRequest) {
  try {
    const context = await getServerContext(request, "owner");
    const service = createServiceClient();
    const { data, error } = await context.supabase
      .from("organisation_access_requests")
      .select("id,user_id,requested_at")
      .eq("organisation_id", context.organisationId)
      .eq("status", "pending")
      .order("requested_at", { ascending: true });
    if (error) throw new Error(error.message);

    const requests = await Promise.all((data ?? []).map(async (item) => {
      const { data: userData, error: userError } = await service.auth.admin.getUserById(item.user_id);
      if (userError) throw new Error(userError.message);
      return { id: item.id, user_id: item.user_id, email: userData.user.email ?? "Unknown email", requested_at: item.requested_at };
    }));
    return NextResponse.json({ requests });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
