import { NextRequest, NextResponse } from "next/server";
import { getRequestErrorStatus, getServerContext } from "../../../../src/lib/db/server";

export async function GET(request: NextRequest) {
  try {
    const context = await getServerContext(request);
    return NextResponse.json({
      user_id: context.userId,
      organisation_id: context.organisationId,
      role: context.role,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: getRequestErrorStatus(error) },
    );
  }
}
