import { describe, expect, it } from "vitest";
import { parseManualClaimValue } from "../src/lib/manual-claims";

describe("manual claim values", () => {
  it("parses numeric facts without losing formatted digits", () => {
    expect(parseManualClaimValue("net_weight_kg", "1,250.5")).toBe(1250.5);
  });

  it("rejects non-finite numeric values", () => {
    expect(() => parseManualClaimValue("quantity", "not a number")).toThrow(
      "quantity must be a finite number",
    );
  });

  it("keeps non-numeric facts as text", () => {
    expect(parseManualClaimValue("invoice_number", "SL-EXP-2026-1001")).toBe(
      "SL-EXP-2026-1001",
    );
  });
});
