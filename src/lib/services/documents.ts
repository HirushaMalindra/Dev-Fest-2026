export type UploadDocumentType =
  | "invoice"
  | "packing_list"
  | "bill_of_lading"
  | "air_waybill"
  | "purchase_order"
  | "certificate"
  | "unknown";

export function inferDocumentType(fileName: string): UploadDocumentType {
  const name = fileName.toLowerCase();
  if (name.includes("invoice")) return "invoice";
  if (name.includes("packing") || name.includes("packlist")) return "packing_list";
  if (name.includes("bill") || name.includes("lading") || name.includes("bol")) {
    return "bill_of_lading";
  }
  if (name.includes("airway") || name.includes("awb")) return "air_waybill";
  if (name.includes("purchase")) return "purchase_order";
  if (name.includes("certificate") || name.includes("cert")) return "certificate";
  return "unknown";
}
