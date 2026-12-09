import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRequestErrorStatus, getServerContext } from "../../../../../../../src/lib/db/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = z.object({
      id: z.string().uuid(),
      documentId: z.string().uuid(),
    }).parse(await params);
    const context = await getServerContext(request);
    const { data: document, error } = await context.supabase
      .from("documents")
      .select("storage_path")
      .eq("id", documentId)
      .eq("shipment_id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!document) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const { data, error: signedUrlError } = await context.supabase.storage
      .from("documents")
      .createSignedUrl(document.storage_path, 60);
    if (signedUrlError) throw new Error(signedUrlError.message);
    return NextResponse.json({ url: data.signedUrl }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
