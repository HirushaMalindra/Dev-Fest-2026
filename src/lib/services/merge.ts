import {
  canonicalValue,
  mergeClaims,
  type LedgerClaim,
} from "../extract/merge";

export const DOCUMENT_RANKING = [
  "shipment_profile",
  "purchase_order",
  "commercial_invoice",
  "invoice",
  "packing_list",
  "bill_of_lading",
];

export const FACT_KEYS = [
  "invoice_number",
  "buyer_name",
  "exporter_name",
  "product_description",
  "quantity",
  "quantity_unit",
  "package_count",
  "net_weight_kg",
  "gross_weight_kg",
  "currency",
  "total_value",
  "line_items",
  "invoice_date",
  "ship_date",
  "incoterm",
  "transport_mode",
];

export function mergeReaderClaims(
  claimsA: LedgerClaim[],
  claimsB: LedgerClaim[],
  retainedClaims: LedgerClaim[] = [],
) {
  const mergedClaims = [...mergeClaims(claimsA, claimsB), ...retainedClaims];
  const facts = new Set([...FACT_KEYS, ...mergedClaims.map((claim) => claim.fact)]);
  const canonicalValues: Record<string, unknown> = {};

  for (const fact of facts) {
    canonicalValues[fact] = canonicalValue(fact, mergedClaims, DOCUMENT_RANKING).value;
  }

  return { mergedClaims, canonicalValues };
}
