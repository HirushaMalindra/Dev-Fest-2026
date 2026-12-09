import { z } from "zod";

export const manualClaimFactSchema = z.enum([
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
]);

export const manualClaimInputSchema = z.object({
  document_id: z.string().uuid(),
  fact: manualClaimFactSchema,
  value: z.string().trim().min(1),
  unit: z.string().trim().optional(),
});

const numericFacts = new Set(["quantity", "package_count", "net_weight_kg", "gross_weight_kg", "total_value"]);

export function parseManualClaimValue(fact: string, value: string): string | number {
  if (!numericFacts.has(fact)) return value;
  const parsed = Number(value.replaceAll(",", ""));
  if (!Number.isFinite(parsed)) {
    throw new Error(`${fact} must be a finite number`);
  }
  return parsed;
}
