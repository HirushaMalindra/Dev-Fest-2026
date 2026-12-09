import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import { getRequestErrorStatus, getServerContext } from "../../../../../src/lib/db/server";
import { processDocument } from "../../../../../src/lib/pipeline";
import { documentProcessingQueue } from "../../../../../src/lib/document-queue";

const docTypeSchema = z.enum(["invoice", "packing_list", "bill_of_lading", "air_waybill", "purchase_order", "certificate", "unknown"]);

function inferDocType(fileName: string): z.infer<typeof docTypeSchema> {
  const name = fileName.toLowerCase();
  if (name.includes("invoice")) return "invoice";
  if (name.includes("packing") || name.includes("packlist")) return "packing_list";
  if (name.includes("bill") || name.includes("lading") || name.includes("bol")) return "bill_of_lading";
  if (name.includes("airway") || name.includes("awb")) return "air_waybill";
  if (name.includes("purchase")) return "purchase_order";
  if (name.includes("certificate") || name.includes("cert")) return "certificate";
  return "unknown";
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const context = await getServerContext(request);
    const { data: documents, error } = await context.supabase
      .from("documents")
      .select("id,doc_type,mime_type,version,superseded,processing_status,processing_error,attempt_count,created_at")
      .eq("shipment_id", id)
      .eq("organisation_id", context.organisationId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return NextResponse.json({ documents: documents ?? [] }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: getRequestErrorStatus(error) });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await params);
    const context = await getServerContext(request, "write");

    const { data: shipment, error: shipmentError } = await context.supabase
      .from("shipments")
      .select("id")
      .eq("id", id)
      .eq("organisation_id", context.organisationId)
      .maybeSingle();
    if (shipmentError) throw new Error(shipmentError.message);
    if (!shipment) return NextResponse.json({ error: "Shipment not found" }, { status: 404 });

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("A file field named 'file' is required");

    const previousDocumentId = form.get("previous_document_id")?.toString();
    const requestedType = form.get("doc_type")?.toString();
    let docType = requestedType ? docTypeSchema.parse(requestedType) : inferDocType(file.name);
    if (previousDocumentId) {
      const { data: previous, error: previousError } = await context.supabase
        .from("documents")
        .select("id,doc_type,superseded")
        .eq("id", z.string().uuid().parse(previousDocumentId))
        .eq("shipment_id", id)
        .eq("organisation_id", context.organisationId)
        .maybeSingle();
      if (previousError) throw new Error(previousError.message);
      if (!previous || previous.superseded) {
        return NextResponse.json({ error: "Current document version not found" }, { status: 404 });
      }
      docType = docTypeSchema.parse(previous.doc_type);
    }

    const extension = file.name.toLowerCase().split(".").pop();
    const extensionMimeType = extension === "pdf"
      ? "application/pdf"
      : extension === "png"
        ? "image/png"
        : extension === "jpg" || extension === "jpeg"
          ? "image/jpeg"
          : null;
    const mimeType = file.type || extensionMimeType;
    if (!extensionMimeType || mimeType !== extensionMimeType) {
      throw new Error("Upload a PDF, JPG, JPEG, or PNG with a matching file type");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength === 0) throw new Error("Uploaded file is empty");
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    const existing = await context.supabase
      .from("documents")
      .select("id")
      .eq("organisation_id", context.organisationId)
      .eq("shipment_id", id)
      .eq("sha256", sha256)
      .eq("doc_type", docType)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) {
      if (previousDocumentId) {
        return NextResponse.json(
          { error: "This file matches an existing document version; upload a changed file." },
          { status: 409 },
        );
      }
      return NextResponse.json({ document: existing.data, duplicate: true });
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${context.organisationId}/${id}/${sha256}-${safeName}`;
    const upload = await context.supabase.storage.from("documents").upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: false,
    });
    if (upload.error) throw new Error(upload.error.message);

    const inserted = previousDocumentId
      ? await context.supabase.rpc("create_document_version", {
        p_organisation_id: context.organisationId,
        p_shipment_id: id,
        p_previous_document_id: previousDocumentId,
        p_storage_path: storagePath,
        p_sha256: sha256,
        p_mime_type: mimeType,
        p_created_by: context.userId,
      })
      : await context.supabase
        .from("documents")
        .insert({
        organisation_id: context.organisationId,
        shipment_id: id,
        storage_path: storagePath,
        mime_type: mimeType,
        doc_type: docType,
        version: 1,
        superseded: false,
        page_count: null,
        sha256,
        processing_status: "queued",
        attempt_count: 0,
        created_by: context.userId,
      })
        .select("*")
        .single();
    const { data: document, error } = inserted;
    if (error) {
      const { error: cleanupError } = await context.supabase.storage.from("documents").remove([storagePath]);
      if (cleanupError) {
        throw new Error(`${error.message}; uploaded file cleanup failed: ${cleanupError.message}`);
      }
    }
    if (error) throw new Error(error.message);

    const { error: auditError } = await context.supabase.from("audit_events").insert({
      organisation_id: context.organisationId,
      actor: context.userId,
      action: previousDocumentId ? "document.version_uploaded" : "document.uploaded",
      entity: "documents",
      entity_id: document.id,
      before: null,
      after: { storage_path: storagePath, doc_type: docType, sha256, version: document.version },
    });
    if (auditError) throw new Error(auditError.message);

    after(async () => {
      const processing = await documentProcessingQueue(() => processDocument(context.supabase, {
        id: document.id,
        organisation_id: context.organisationId,
        shipment_id: id,
        storage_path: storagePath,
        mime_type: mimeType,
        doc_type: docType,
        sha256,
        attempt_count: document.attempt_count,
      }));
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
