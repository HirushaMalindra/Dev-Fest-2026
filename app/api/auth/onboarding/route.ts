import { NextRequest, NextResponse } from "next/server";
import { createServiceClient, getRequestActor, getRequestErrorStatus } from "../../../../src/lib/db/server";

export async function GET(request: NextRequest) {
  try {
    const actor = await getRequestActor(request);
    const service = createServiceClient();
    const { data: profile, error: profileError } = await service
      .from("profiles")
      .select("organisation_id,role")
      .eq("user_id", actor.userId)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (profile) return NextResponse.json({ status: "member", ...profile });

    const { data: accessRequest, error: requestError } = await service
      .from("organisation_access_requests")
      .select("id,organisation_id,status,requested_at")
      .eq("user_id", actor.userId)
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (requestError) throw new Error(requestError.message);
    if (!accessRequest) return NextResponse.json({ status: "unassigned" });

    const { data: organisation, error: organisationError } = await service
      .from("organisations")
      .select("name")
      .eq("id", accessRequest.organisation_id)
      .maybeSingle();
    if (organisationError) throw new Error(organisationError.message);
    return NextResponse.json({
      status: accessRequest.status === "pending" ? "pending" : "unassigned",
      request_id: accessRequest.id,
      organisation_id: accessRequest.organisation_id,
      organisation_name: organisation?.name ?? null,
      requested_at: accessRequest.requested_at,
      previous_request_status: accessRequest.status,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
