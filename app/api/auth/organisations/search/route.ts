import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServiceClient, getRequestActor, getRequestErrorStatus } from "../../../../../src/lib/db/server";

const searchSchema = z.string().trim().min(2).max(80);

export async function GET(request: NextRequest) {
  try {
    await getRequestActor(request);
    const query = searchSchema.parse(request.nextUrl.searchParams.get("q"));
    const escapedQuery = query.replace(/[\\%_]/g, "\\$&");
    const { data, error } = await createServiceClient()
      .from("organisations")
      .select("id,name")
      .eq("is_public_sandbox", false)
      .ilike("name", `${escapedQuery}%`)
      .order("name")
      .limit(12);
    if (error) throw new Error(error.message);
    return NextResponse.json({ organisations: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
