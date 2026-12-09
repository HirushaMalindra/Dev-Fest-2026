import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { documentProcessingQueue } from "../../../../../../../src/lib/document-queue";
import { getRequestErrorStatus, getServerContext } from "../../../../../../../src/lib/db/server";
import { processDocument } from "../../../../../../../src/lib/pipeline";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = z.object({
      id: z.string().uuid(),
      documentId: z.string().uuid(),
    }).parse(await params);
    const context = await getServerContext(request, "write");
    const { data: document, error } = await context.supabase
      .from("documents")
      .update({ processing_status: "queued", processing_error: null })
      .eq("id", documentId)
      .eq("shipment_id", id)
      .eq("organisation_id", context.organisationId)
      .eq("processing_status", "failed")
      .select("id,organisation_id,shipment_id,storage_path,mime_type,doc_type,sha256,attempt_count")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!document) return NextResponse.json({ error: "Failed document not found" }, { status: 404 });

    const pipelineDocument = { ...document, sha256: document.sha256, attempt_count: document.attempt_count };
    after(async () => {
      const processing = await documentProcessingQueue(() =>
        processDocument(context.supabase, pipelineDocument),
      );
      if (processing.status === "failed") {
        console.error(`Document processing failed (${processing.documentId}): ${processing.error}`);
      }
    });

    return NextResponse.json({ document }, { status: 202 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}
