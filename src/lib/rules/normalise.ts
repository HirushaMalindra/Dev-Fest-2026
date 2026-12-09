/**
 * Pure normalisation functions for export document values.
 * Initial stubs for Step 6 (merge & ledger); expanded in Step 7.
 */

export function normaliseRef(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/[^A-Z0-9]+/g, "");
}

export function parseQuantity(
  value: unknown,
  unit?: string | null,
): { value: number; unit: string | null } | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  if (!Number.isFinite(num)) return null;
  const normUnit = unit ? unit.trim().toLowerCase() : null;
  return { value: num, unit: normUnit };
}

export function parseWeight(
  value: unknown,
  unit?: string | null,
): { kg: number; originalUnit: string | null } | null {
  const parsed = parseQuantity(value, unit);
  if (!parsed) return null;
  const u = (parsed.unit ?? "kg").toLowerCase();
  if (u === "kg" || u === "kgs" || u === "kilogram" || u === "kilograms") {
    return { kg: parsed.value, originalUnit: parsed.unit };
  }
  if (u === "lb" || u === "lbs" || u === "pound" || u === "pounds") {
    return { kg: Math.round(parsed.value * 0.45359237 * 1000) / 1000, originalUnit: parsed.unit };
  }
  if (u === "mt" || u === "tonne" || u === "tonnes") {
    return { kg: parsed.value * 1000, originalUnit: parsed.unit };
  }
  return { kg: parsed.value, originalUnit: parsed.unit };
}

export function parseDate(input: unknown): { iso: string | null; ambiguous: boolean } {
  if (input === null || input === undefined) return { iso: null, ambiguous: false };
  const s = String(input).trim();
  if (!s) return { iso: null, ambiguous: false };
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { iso: s, ambiguous: false };
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    return { iso: null, ambiguous: false };
  }
  return { iso: d.toISOString().slice(0, 10), ambiguous: false };
}

const LEGAL_SUFFIX_RE = /\b(pvt\.?\s*ltd\.?|private\s+limited|ltd\.?|llc|inc\.?|gmbh|pty\.?\s*ltd\.?|co\.?)\b/gi;

export function normaliseName(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input)
    .toLowerCase()
    .replace(LEGAL_SUFFIX_RE, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function nameSimilarity(a: unknown, b: unknown): number {
  const na = normaliseName(a);
  const nb = normaliseName(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const tokensA = new Set(na.split(" "));
  const tokensB = new Set(nb.split(" "));
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

export function parseMoney(
  value: unknown,
  unit?: string | null,
): { currency: string | null; amount: number } | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? { currency: unit ? unit.trim().toUpperCase() : null, amount: value }
      : null;
  }
  const s = String(value).trim();
  const match = s.match(/^([A-Z]{3})?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*([A-Z]{3})?$/i);
  if (!match) return null;
  const amount = Number(match[2].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  const currency = (match[1] || match[3] || unit || "").trim().toUpperCase() || null;
  return { currency, amount };
}
