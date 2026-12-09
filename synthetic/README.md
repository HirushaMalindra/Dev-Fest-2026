# Synthetic Export Pack Generator

Generates 15 synthetic Ceylon Tea main packs (`PACK-001` to `PACK-015`) in `synthetic/out/` and 3 separate hold-out packs (`HOLDOUT-001` to `HOLDOUT-003`) in `synthetic/out/holdout/`.

The main set has:
- `ground_truth.json` (all 16 fact keys, `pack_id`, `planted_errors`)
- `commercial_invoice.pdf`, `packing_list.pdf`, `bill_of_lading.pdf` (omitting one document for `missing_document`)
- 3 existing randomized layouts; the generator's fourth layout is exercised across the hold-out PDFs
- 5 clean packs and 10 packs with 1–2 planted errors covering all 10 error types
- 4 packs with scan noise (slight rotation, blur, grey background) saved as image-only PDFs
- `synthetic/out/manifest.json`
- `synthetic/out/scanned-invoice.png`, a scanned image fixture used by the Path A and Path B image tests

The hold-out set has its own manifest and a seed distinct from the main set. It contains one clean pack, two error packs and one direct photographed-style JPEG invoice. Keep this data out of prompt, rule and tolerance tuning.

## Regenerate Everything

Install the generator dependencies (`reportlab`, `Faker`, and `Pillow`) and run `python synthetic/generator.py`. This regenerates both sets, their manifests, and `synthetic/out/scanned-invoice.png` without requiring external APIs.
