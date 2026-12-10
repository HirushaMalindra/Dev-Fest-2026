import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestActor, getRequestErrorStatus } from "../../../../src/lib/db/server";

const createOrganisationSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export async function POST(request: NextRequest) {
  try {
    const body = createOrganisationSchema.parse(await request.json());
    const actor = await getRequestActor(request);
    const { data, error } = await actor.supabase.rpc("create_organisation_for_current_user", {
      organisation_name: body.name,
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ organisation_id: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
