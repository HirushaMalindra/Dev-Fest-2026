import { describe, expect, it } from "vitest";
import { getChecklistStatus, getRequiredDocumentTypes, shipmentChecklist } from "../src/lib/checklist";

describe("shipment checklist", () => {
  it("uses configured document types for the required-document gate", () => {
    expect(getRequiredDocumentTypes()).toEqual(["invoice", "packing_list", "bill_of_lading"]);
  });

  it("reports active documents and broker verification without treating superseded versions as present", () => {
    const status = getChecklistStatus([
      { doc_type: "invoice", superseded: true },
      { doc_type: "packing_list", superseded: false },
    ]);

    expect(status.map(({ status: itemStatus, verification }) => [itemStatus, verification])).toEqual([
      ["missing", "verify with your broker"],
      ["present", "verify with your broker"],
      ["missing", "verify with your broker"],
    ]);
    expect(shipmentChecklist.destination_field).toBe("destination");
  });
});
