import teaChecklist from "../../config/checklists/tea.json";

export const shipmentChecklist = teaChecklist;

export function normalizeDocumentType(docType: string): string {
  const lower = docType.trim().toLowerCase();
  return lower === "commercial_invoice" ? "invoice" : lower;
}

export function getRequiredDocumentTypes(): string[] {
  return shipmentChecklist.items.map((item) => normalizeDocumentType(item.document_type));
}

export function getChecklistStatus(
  documents: Array<{ doc_type: string; superseded?: boolean }>,
) {
  const present = new Set(
    documents
      .filter((document) => !document.superseded)
      .map((document) => normalizeDocumentType(document.doc_type)),
  );
  return shipmentChecklist.items.map((item) => ({
    ...item,
    status: present.has(item.document_type) ? "present" as const : "missing" as const,
    verification: item.source_url ? null : "verify with your broker" as const,
  }));
}
