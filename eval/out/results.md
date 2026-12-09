# ExportReady Evaluation Results

- Date (UTC): 2026-12-09T11:13:01.525Z
- Model ID: Not configured (Path B-only evaluation)
- Cache: OFF
- Evaluation scope: Path B OCR and deterministic rules; Path A is not run.

## Main set

- Category: Ceylon Tea
- Seed: 42
- Packs: 15

| Metric | Result |
|---|---:|
| Field accuracy, Path B | 48.8% (117/240) |
| Planted mismatch recall | 53.8% (7/13) |
| False alerts | 0 |
| Path A vs B disagreement | Not measured (Path A not run) |
| Path A model calls | 0 |
| Path B document calls | 44 |
| Total extraction calls | 44 |
| Cache hits | 0 (cache disabled; Path A not run) |
| Average seconds per document | 0.30 |

### Recall by planted error

| Error type | Found | Total | Recall |
|---|---:|---:|---:|
| buyer_legal_suffix_difference | 0 | 2 | 0.0% (0/2) |
| currency_mismatch | 0 | 2 | 0.0% (0/2) |
| gross_less_than_net | 1 | 1 | 100.0% (1/1) |
| invoice_number_typo | 1 | 1 | 100.0% (1/1) |
| missing_document | 1 | 1 | 100.0% (1/1) |
| net_weight_mismatch | 1 | 1 | 100.0% (1/1) |
| package_count_mismatch | 2 | 2 | 100.0% (2/2) |
| quantity_unit_conflict | 0 | 1 | 0.0% (0/1) |
| ship_date_before_invoice_date | 0 | 1 | 0.0% (0/1) |
| total_not_sum_of_lines | 1 | 1 | 100.0% (1/1) |

### Field accuracy by fact and path

| Fact | Path A | Path B | Merged |
|---|---|---:|---:|
| buyer_name | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| currency | Not run | 66.7% (10/15) | 66.7% (10/15) (single reader) |
| exporter_name | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| gross_weight_kg | Not run | 93.3% (14/15) | 93.3% (14/15) (single reader) |
| incoterm | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| invoice_date | Not run | 93.3% (14/15) | 93.3% (14/15) (single reader) |
| invoice_number | Not run | 100.0% (15/15) | 100.0% (15/15) (single reader) |
| line_items | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| net_weight_kg | Not run | 100.0% (15/15) | 100.0% (15/15) (single reader) |
| package_count | Not run | 86.7% (13/15) | 86.7% (13/15) (single reader) |
| product_description | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| quantity | Not run | 73.3% (11/15) | 73.3% (11/15) (single reader) |
| quantity_unit | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |
| ship_date | Not run | 100.0% (15/15) | 100.0% (15/15) (single reader) |
| total_value | Not run | 66.7% (10/15) | 66.7% (10/15) (single reader) |
| transport_mode | Not run | 0.0% (0/15) | 0.0% (0/15) (single reader) |

### Misses

| Pack | Fact | Expected | Actual |
|---|---|---|---|
| PACK-001 | buyer_name | "Rodriguez Figueroa and Sanchez GmbH" | null |
| PACK-001 | exporter_name | "Lanka Heritage Teas (Pvt) Ltd" | null |
| PACK-001 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-001 | quantity_unit | "kg" | null |
| PACK-001 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":804,"unit":"kg","unit_price":4.83,"line_total":3883.32},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":230,"unit":"kg","unit_price":17.08,"line_total":3928.4}] | null |
| PACK-001 | incoterm | "FOB" | null |
| PACK-001 | transport_mode | "Sea Freight" | null |
| PACK-002 | buyer_name | "Hall PLC Inc" | null |
| PACK-002 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-002 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-002 | quantity | 968 | null |
| PACK-002 | quantity_unit | "kg" | null |
| PACK-002 | currency | "EUR" | null |
| PACK-002 | total_value | 6115.88 | null |
| PACK-002 | line_items | [{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":548,"unit":"kg","unit_price":6.01,"line_total":3293.48},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":420,"unit":"kg","unit_price":6.72,"line_total":2822.4}] | null |
| PACK-002 | incoterm | "FOB" | null |
| PACK-002 | transport_mode | "Sea Freight" | null |
| PACK-003 | buyer_name | "Blake and Sons Inc" | null |
| PACK-003 | exporter_name | "Highland Estate Teas (Pvt) Ltd" | null |
| PACK-003 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-003 | quantity_unit | "kg" | null |
| PACK-003 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":833,"unit":"kg","unit_price":5.38,"line_total":4481.54},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":570,"unit":"kg","unit_price":5.74,"line_total":3271.8},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":921,"unit":"kg","unit_price":5.41,"line_total":4982.61}] | null |
| PACK-003 | incoterm | "CIF" | null |
| PACK-003 | transport_mode | "Sea Freight" | null |
| PACK-004 | buyer_name | "Blair PLC GmbH" | null |
| PACK-004 | exporter_name | "Lanka Heritage Teas (Pvt) Ltd" | null |
| PACK-004 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-004 | quantity_unit | "kg" | null |
| PACK-004 | line_items | [{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":414,"unit":"kg","unit_price":5.87,"line_total":2430.18},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":918,"unit":"kg","unit_price":20.98,"line_total":19259.64}] | null |
| PACK-004 | incoterm | "FOB" | null |
| PACK-004 | transport_mode | "Sea Freight" | null |
| PACK-005 | buyer_name | "Williams and Sons Inc" | null |
| PACK-005 | exporter_name | "Serendib Leaf Exports (Pvt) Ltd" | null |
| PACK-005 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-005 | quantity_unit | "kg" | null |
| PACK-005 | line_items | [{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":1063,"unit":"kg","unit_price":20.2,"line_total":21472.6},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":257,"unit":"kg","unit_price":5.94,"line_total":1526.58},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":232,"unit":"kg","unit_price":6.06,"line_total":1405.92},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":610,"unit":"kg","unit_price":5.7,"line_total":3477}] | null |
| PACK-005 | incoterm | "CFR" | null |
| PACK-005 | transport_mode | "Sea Freight" | null |
| PACK-006 | buyer_name | "Jackson Daniel and Martin Inc" | null |
| PACK-006 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-006 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-006 | quantity_unit | "kg" | null |
| PACK-006 | package_count | 83 | 86 |
| PACK-006 | currency | "EUR" | "GBP" |
| PACK-006 | line_items | [{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":964,"unit":"kg","unit_price":6.49,"line_total":6256.36},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":1119,"unit":"kg","unit_price":5.75,"line_total":6434.25}] | null |
| PACK-006 | incoterm | "CIF" | null |
| PACK-006 | transport_mode | "Sea Freight" | null |
| PACK-007 | buyer_name | "Gentry PLC LLC" | null |
| PACK-007 | exporter_name | "Serendib Leaf Exports (Pvt) Ltd" | null |
| PACK-007 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-007 | quantity | 2035 | null |
| PACK-007 | quantity_unit | "kg" | null |
| PACK-007 | currency | "GBP" | null |
| PACK-007 | total_value | 11729.76 | null |
| PACK-007 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":741,"unit":"kg","unit_price":4.62,"line_total":3423.42},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":766,"unit":"kg","unit_price":6.58,"line_total":5040.28},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":211,"unit":"kg","unit_price":6.63,"line_total":1398.93},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":317,"unit":"kg","unit_price":5.89,"line_total":1867.13}] | null |
| PACK-007 | invoice_date | "2026-11-13" | "2026-11-21" |
| PACK-007 | incoterm | "CFR" | null |
| PACK-007 | transport_mode | "Sea Freight" | null |
| PACK-008 | buyer_name | "Cox-Osborn GmbH" | null |
| PACK-008 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-008 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-008 | quantity_unit | "kg" | null |
| PACK-008 | gross_weight_kg | 3029 | 2843 |
| PACK-008 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":356,"unit":"kg","unit_price":4.77,"line_total":1698.12},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":365,"unit":"kg","unit_price":5.69,"line_total":2076.85},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":997,"unit":"kg","unit_price":6.67,"line_total":6649.99},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":1140,"unit":"kg","unit_price":16.65,"line_total":18981}] | null |
| PACK-008 | incoterm | "EXW" | null |
| PACK-008 | transport_mode | "Sea Freight" | null |
| PACK-009 | buyer_name | "Henderson Brown and James Ltd" | null |
| PACK-009 | exporter_name | "Highland Estate Teas (Pvt) Ltd" | null |
| PACK-009 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-009 | quantity_unit | "kg" | null |
| PACK-009 | line_items | [{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":978,"unit":"kg","unit_price":6.1,"line_total":5965.8},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":328,"unit":"kg","unit_price":4.47,"line_total":1466.16}] | null |
| PACK-009 | incoterm | "CIF" | null |
| PACK-009 | transport_mode | "Sea Freight" | null |
| PACK-010 | buyer_name | "Moore-Smith Pty Ltd" | null |
| PACK-010 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-010 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-010 | quantity | 1961 | null |
| PACK-010 | quantity_unit | "kg" | null |
| PACK-010 | currency | "USD" | null |
| PACK-010 | total_value | 16368.29 | null |
| PACK-010 | line_items | [{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":648,"unit":"kg","unit_price":6.19,"line_total":4011.12},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":662,"unit":"kg","unit_price":5.49,"line_total":3634.38},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":430,"unit":"kg","unit_price":16.95,"line_total":7288.5},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":221,"unit":"kg","unit_price":6.49,"line_total":1434.29}] | null |
| PACK-010 | incoterm | "CIF" | null |
| PACK-010 | transport_mode | "Sea Freight" | null |
| PACK-011 | buyer_name | "Ashley Nielsen and Sellers Ltd" | null |
| PACK-011 | exporter_name | "Lanka Heritage Teas (Pvt) Ltd" | null |
| PACK-011 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-011 | quantity_unit | "kg" | null |
| PACK-011 | package_count | 85 | 88 |
| PACK-011 | total_value | 12885.23 | 13135.23 |
| PACK-011 | line_items | [{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":335,"unit":"kg","unit_price":6.38,"line_total":2137.3},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":1103,"unit":"kg","unit_price":6.47,"line_total":7136.41},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":684,"unit":"kg","unit_price":5.28,"line_total":3611.52}] | null |
| PACK-011 | incoterm | "EXW" | null |
| PACK-011 | transport_mode | "Sea Freight" | null |
| PACK-012 | buyer_name | "Cannon Anderson and Alvarez Inc" | null |
| PACK-012 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-012 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-012 | quantity_unit | "kg" | null |
| PACK-012 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":945,"unit":"kg","unit_price":4.73,"line_total":4469.85},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":1082,"unit":"kg","unit_price":17.16,"line_total":18567.12},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":396,"unit":"kg","unit_price":5.59,"line_total":2213.64},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":659,"unit":"kg","unit_price":5.8,"line_total":3822.2}] | null |
| PACK-012 | incoterm | "CFR" | null |
| PACK-012 | transport_mode | "Sea Freight" | null |
| PACK-013 | buyer_name | "Santos Kim and Holmes Ltd" | null |
| PACK-013 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-013 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-013 | quantity_unit | "kg" | null |
| PACK-013 | line_items | [{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":370,"unit":"kg","unit_price":4.81,"line_total":1779.7},{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":692,"unit":"kg","unit_price":5.91,"line_total":4089.72}] | null |
| PACK-013 | incoterm | "FOB" | null |
| PACK-013 | transport_mode | "Sea Freight" | null |
| PACK-014 | buyer_name | "Zimmerman Inc Inc" | null |
| PACK-014 | exporter_name | "Ceylon Golden Tip (Pvt) Ltd" | null |
| PACK-014 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-014 | quantity | 2038 | null |
| PACK-014 | quantity_unit | "kg" | null |
| PACK-014 | currency | "GBP" | null |
| PACK-014 | total_value | 16413.5 | null |
| PACK-014 | line_items | [{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":503,"unit":"kg","unit_price":17.66,"line_total":8882.98},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":259,"unit":"kg","unit_price":6.16,"line_total":1595.44},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":755,"unit":"kg","unit_price":4.39,"line_total":3314.45},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":521,"unit":"kg","unit_price":5.03,"line_total":2620.63}] | null |
| PACK-014 | incoterm | "EXW" | null |
| PACK-014 | transport_mode | "Sea Freight" | null |
| PACK-015 | buyer_name | "Anderson Walls and Duncan Ltd" | null |
| PACK-015 | exporter_name | "Lanka Heritage Teas (Pvt) Ltd" | null |
| PACK-015 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| PACK-015 | quantity_unit | "kg" | null |
| PACK-015 | line_items | [{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":792,"unit":"kg","unit_price":6.5,"line_total":5148},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":834,"unit":"kg","unit_price":5.43,"line_total":4528.62},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":873,"unit":"kg","unit_price":5.02,"line_total":4382.46},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":735,"unit":"kg","unit_price":5.39,"line_total":3961.65}] | null |
| PACK-015 | incoterm | "CIF" | null |
| PACK-015 | transport_mode | "Sea Freight" | null |

### False alerts

None.

## Hold-out set

- Category: Ceylon Tea
- Seed: 20261209
- Packs: 3

| Metric | Result |
|---|---:|
| Field accuracy, Path B | 45.8% (22/48) |
| Planted mismatch recall | 100.0% (2/2) |
| False alerts | 0 |
| Path A vs B disagreement | Not measured (Path A not run) |
| Path A model calls | 0 |
| Path B document calls | 9 |
| Total extraction calls | 9 |
| Cache hits | 0 (cache disabled; Path A not run) |
| Average seconds per document | 0.23 |

### Recall by planted error

| Error type | Found | Total | Recall |
|---|---:|---:|---:|
| gross_less_than_net | 1 | 1 | 100.0% (1/1) |
| package_count_mismatch | 1 | 1 | 100.0% (1/1) |

### Field accuracy by fact and path

| Fact | Path A | Path B | Merged |
|---|---|---:|---:|
| buyer_name | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| currency | Not run | 66.7% (2/3) | 66.7% (2/3) (single reader) |
| exporter_name | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| gross_weight_kg | Not run | 66.7% (2/3) | 66.7% (2/3) (single reader) |
| incoterm | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| invoice_date | Not run | 100.0% (3/3) | 100.0% (3/3) (single reader) |
| invoice_number | Not run | 100.0% (3/3) | 100.0% (3/3) (single reader) |
| line_items | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| net_weight_kg | Not run | 100.0% (3/3) | 100.0% (3/3) (single reader) |
| package_count | Not run | 66.7% (2/3) | 66.7% (2/3) (single reader) |
| product_description | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| quantity | Not run | 66.7% (2/3) | 66.7% (2/3) (single reader) |
| quantity_unit | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |
| ship_date | Not run | 100.0% (3/3) | 100.0% (3/3) (single reader) |
| total_value | Not run | 66.7% (2/3) | 66.7% (2/3) (single reader) |
| transport_mode | Not run | 0.0% (0/3) | 0.0% (0/3) (single reader) |

### Misses

| Pack | Fact | Expected | Actual |
|---|---|---|---|
| HOLDOUT-001 | buyer_name | "Tate-Padilla GmbH" | null |
| HOLDOUT-001 | exporter_name | "Highland Estate Teas (Pvt) Ltd" | null |
| HOLDOUT-001 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| HOLDOUT-001 | quantity | 2798 | null |
| HOLDOUT-001 | quantity_unit | "kg" | null |
| HOLDOUT-001 | currency | "USD" | null |
| HOLDOUT-001 | total_value | 26353.01 | null |
| HOLDOUT-001 | line_items | [{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":988,"unit":"kg","unit_price":5.28,"line_total":5216.64},{"description":"Ceylon Silver Tips White Tea (Tea-Cat-E)","quantity":961,"unit":"kg","unit_price":17.54,"line_total":16855.94},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":396,"unit":"kg","unit_price":5.65,"line_total":2237.4},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":453,"unit":"kg","unit_price":4.51,"line_total":2043.03}] | null |
| HOLDOUT-001 | incoterm | "EXW" | null |
| HOLDOUT-001 | transport_mode | "Sea Freight" | null |
| HOLDOUT-002 | buyer_name | "Baker and Sons Pty Ltd" | null |
| HOLDOUT-002 | exporter_name | "Highland Estate Teas (Pvt) Ltd" | null |
| HOLDOUT-002 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| HOLDOUT-002 | quantity_unit | "kg" | null |
| HOLDOUT-002 | package_count | 86 | 89 |
| HOLDOUT-002 | line_items | [{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":632,"unit":"kg","unit_price":6.51,"line_total":4114.32},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":354,"unit":"kg","unit_price":5.56,"line_total":1968.24},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":1163,"unit":"kg","unit_price":5.01,"line_total":5826.63}] | null |
| HOLDOUT-002 | incoterm | "FOB" | null |
| HOLDOUT-002 | transport_mode | "Sea Freight" | null |
| HOLDOUT-003 | buyer_name | "Hernandez Fischer and Johnston GmbH" | null |
| HOLDOUT-003 | exporter_name | "Serendib Leaf Exports (Pvt) Ltd" | null |
| HOLDOUT-003 | product_description | "Ceylon Tea Assortment (Bulk & Loose Leaf)" | null |
| HOLDOUT-003 | quantity_unit | "kg" | null |
| HOLDOUT-003 | gross_weight_kg | 3329 | 3125 |
| HOLDOUT-003 | line_items | [{"description":"Ceylon Green Tea Young Hyson (Tea-Cat-B)","quantity":801,"unit":"kg","unit_price":6.68,"line_total":5350.68},{"description":"Ceylon Black Tea BOPF Grade (Tea-Cat-A)","quantity":754,"unit":"kg","unit_price":4.73,"line_total":3566.42},{"description":"Ceylon Earl Grey Loose Leaf (Tea-Cat-C)","quantity":394,"unit":"kg","unit_price":5.46,"line_total":2151.24},{"description":"Ceylon Cinnamon Spiced Tea (Tea-Cat-D)","quantity":1191,"unit":"kg","unit_price":5.43,"line_total":6467.13}] | null |
| HOLDOUT-003 | incoterm | "EXW" | null |
| HOLDOUT-003 | transport_mode | "Sea Freight" | null |

### False alerts

None.