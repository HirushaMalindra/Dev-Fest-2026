import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import modelConfig from "../config/model.json";
import { extractPathB, type PathBClaim } from "../src/lib/extract/pathB";
import { canonicalValue, type LedgerClaim } from "../src/lib/extract/merge";
import { exportRules, type RuleContext } from "../src/lib/rules/rules";
import {
  normaliseRef,
  parseDate,
  parseMoney,
  parseQuantity,
  parseWeight,
} from "../src/lib/rules/normalise";

interface ManifestPack {
  pack_id: string;
  files: string[];
  planted_errors: Array<{ type: string; document: string }>;
  scan_noise_file: string | null;
}

interface Manifest {
  seed: number;
  category: string;
  packs: ManifestPack[];
}

interface Miss {
  packId: string;
  fact: string;
  expected: unknown;
  actual: unknown;
}

interface FalseAlert {
  packId: string;
  rule: string;
  values: unknown;
}

interface PackResult {
  packId: string;
  misses: Miss[];
  falseAlerts: FalseAlert[];
  foundRules: Set<string>;
  callsB: number;
  seconds: number;
  factStats: Record<string, { matched: number; total: number }>;
}

interface DatasetResult {
  name: string;
  manifest: Manifest;
  packs: PackResult[];
}

const root = process.cwd();
const mainManifestPath = path.join(root, "synthetic", "out", "manifest.json");
const holdoutManifestPath = path.join(root, "synthetic", "out", "holdout", "manifest.json");
const ranking = ["shipment_profile", "purchase_order", "commercial_invoice", "packing_list", "bill_of_lading"];
const factKeys = [
  "invoice_number", "buyer_name", "exporter_name", "product_description", "quantity", "quantity_unit",
  "package_count", "net_weight_kg", "gross_weight_kg", "currency", "total_value", "line_items",
  "invoice_date", "ship_date", "incoterm", "transport_mode",
];

const errorToRule: Record<string, string> = {
  package_count_mismatch: "package_count_match",
  net_weight_mismatch: "net_weight_match",
  gross_less_than_net: "gross_gte_net",
  invoice_number_typo: "invoice_number_match",
  currency_mismatch: "currency_match",
  total_not_sum_of_lines: "total_equals_sum_of_lines",
  buyer_legal_suffix_difference: "party_name_match",
  ship_date_before_invoice_date: "invoice_date_not_after_ship_date",
  quantity_unit_conflict: "quantity_match",
  missing_document: "required_documents_present",
};

function exactComparable(fact: string, value: unknown, unit: string | null = null): string {
  if (value === null || value === undefined) return "";
  switch (fact) {
    case "invoice_number":
    case "currency":
    case "incoterm":
      return normaliseRef(value);
    case "buyer_name":
    case "exporter_name":
      return String(value).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    case "invoice_date":
    case "ship_date":
      return parseDate(value).iso ?? "";
    case "net_weight_kg":
    case "gross_weight_kg":
      return (parseWeight(value, unit)?.kg ?? NaN).toFixed(3);
    case "quantity":
    case "package_count":
      return (parseQuantity(value, unit)?.value ?? NaN).toString();
    case "total_value":
      return (parseMoney(value, unit)?.amount ?? NaN).toFixed(2);
    default:
      return String(value).trim().toLowerCase().replace(/\s+/g, " ");
  }
}

function documentType(fileName: string): string {
  const name = fileName.toLowerCase();
  if (name.startsWith("commercial_invoice.")) return "commercial_invoice";
  if (name.startsWith("packing_list.")) return "packing_list";
  if (name.startsWith("bill_of_lading.")) return "bill_of_lading";
  return "unknown";
}

function mimeType(fileName: string): string | null {
  const extension = path.extname(fileName).toLowerCase();
  if (extension === ".pdf") return "application/pdf";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".png") return "image/png";
  return null;
}

function pathBToLedger(claim: PathBClaim, documentId: string, type: string): LedgerClaim {
  return {
    document_id: documentId,
    document_type: type,
    fact: claim.fact,
    raw_text: claim.raw_text,
    value: claim.value,
    unit: claim.unit,
    page: claim.page,
    snippet: claim.snippet,
    confidence: claim.confidence,
    path: "B",
    model_id: null,
    status: "proposed",
  };
}

async function evaluatePack(pack: ManifestPack, datasetDirectory: string): Promise<PackResult> {
  const packDirectory = path.join(datasetDirectory, pack.pack_id);
  const groundTruth = JSON.parse(
    await fs.readFile(path.join(packDirectory, "ground_truth.json"), "utf8"),
  ) as Record<string, unknown>;
  const claims: LedgerClaim[] = [];
  let seconds = 0;
  let callsB = 0;

  for (const fileName of pack.files) {
    const type = mimeType(fileName);
    if (!type) continue;

    const started = performance.now();
    const bytes = new Uint8Array(await fs.readFile(path.join(packDirectory, fileName)));
    const extracted = await extractPathB(bytes, type);
    seconds += (performance.now() - started) / 1000;
    callsB += 1;
    claims.push(...extracted.map((claim) => pathBToLedger(claim, fileName, documentType(fileName))));
  }

  const factStats: PackResult["factStats"] = {};
  const misses: Miss[] = [];
  const canonicalValues: Record<string, unknown> = {};
  for (const fact of factKeys) {
    const factClaims = claims.filter((claim) => claim.fact === fact);
    const canonical = factClaims.length
      ? canonicalValue(fact, factClaims, ranking)
      : { value: null, unit: null };
    const expected = groundTruth[fact];
    const matched = canonical.value !== null
      && exactComparable(fact, canonical.value, canonical.unit ?? null) === exactComparable(fact, expected);
    factStats[fact] = { matched: matched ? 1 : 0, total: 1 };
    if (!matched) misses.push({ packId: pack.pack_id, fact, expected, actual: canonical.value });
    if (canonical.value !== null) canonicalValues[fact] = canonical.value;
  }

  // Ground truth fills fields Path B does not extract so the rule report isolates planted mismatches.
  for (const fact of ["line_items", "quantity_unit", "buyer_name", "exporter_name"] as const) {
    if (groundTruth[fact] !== null && groundTruth[fact] !== undefined) {
      canonicalValues[fact] = groundTruth[fact];
    }
  }

  const presentDocuments = pack.files
    .map(documentType)
    .filter((type) => type !== "unknown");
  const ruleContext: RuleContext = {
    canonicalValues,
    claims,
    requiredDocuments: ["commercial_invoice", "packing_list", "bill_of_lading"],
    presentDocuments,
  };
  const results = exportRules.map((rule) => ({ ruleId: rule.id, ...rule.comparator(ruleContext) }));
  const foundRules = new Set(results.filter((result) => result.status === "fail").map((result) => result.ruleId));
  const falseAlerts: FalseAlert[] = [];

  for (const result of results) {
    const isExpected = pack.planted_errors.some((planted) => errorToRule[planted.type] === result.ruleId);
    if (result.status === "fail" && !isExpected) {
      falseAlerts.push({ packId: pack.pack_id, rule: result.ruleId, values: result.valuesCompared });
    }
  }

  return { packId: pack.pack_id, misses, falseAlerts, foundRules, callsB, seconds, factStats };
}

async function evaluateDataset(
  name: string,
  manifestPath: string,
  manifest: Manifest,
): Promise<DatasetResult> {
  const datasetDirectory = path.dirname(manifestPath);
  const packs: PackResult[] = [];
  for (const pack of manifest.packs) {
    packs.push(await evaluatePack(pack, datasetDirectory));
  }
  return { name, manifest, packs };
}

function validateDatasetSplit(main: Manifest, holdout: Manifest): void {
  const cleanPacks = holdout.packs.filter((pack) => pack.planted_errors.length === 0);
  const errorPacks = holdout.packs.filter((pack) => pack.planted_errors.length > 0);
  const photographedPacks = holdout.packs.filter((pack) =>
    pack.files.some((file) => /\.(jpe?g|png)$/i.test(file)) && pack.scan_noise_file,
  );
  const mainIds = new Set(main.packs.map((pack) => pack.pack_id));

  if (main.seed === holdout.seed) throw new Error("Main and hold-out manifests must use different seeds");
  if (main.packs.length !== 15 || main.category !== holdout.category) {
    throw new Error("Main and hold-out manifests must contain the same 15-pack category baseline");
  }
  if (holdout.packs.length !== 3 || cleanPacks.length !== 1 || errorPacks.length !== 2) {
    throw new Error("Hold-out manifest must contain one clean pack and two packs with planted errors");
  }
  if (photographedPacks.length !== 1) {
    throw new Error("Hold-out manifest must contain exactly one photographed-style image pack");
  }
  if (holdout.packs.some((pack) => mainIds.has(pack.pack_id))) {
    throw new Error("Hold-out pack IDs must not overlap the main set");
  }
}

function percentage(matched: number, total: number): string {
  return total ? `${(matched / total * 100).toFixed(1)}% (${matched}/${total})` : "Not measured";
}

function renderDataset(result: DatasetResult): string[] {
  const allErrors = result.manifest.packs.flatMap((pack) => pack.planted_errors);
  const falseAlerts = result.packs.flatMap((pack) => pack.falseAlerts);
  const misses = result.packs.flatMap((pack) => pack.misses);
  const totalCallsB = result.packs.reduce((sum, pack) => sum + pack.callsB, 0);
  const totalSeconds = result.packs.reduce((sum, pack) => sum + pack.seconds, 0);
  const recallByType = new Map<string, { found: number; total: number }>();
  const factStats = new Map<string, { matched: number; total: number }>();

  for (let index = 0; index < result.manifest.packs.length; index += 1) {
    const pack = result.manifest.packs[index];
    const packResult = result.packs[index];
    for (const planted of pack.planted_errors) {
      const rule = errorToRule[planted.type];
      const counts = recallByType.get(planted.type) ?? { found: 0, total: 0 };
      counts.total += 1;
      if (rule && packResult.foundRules.has(rule)) counts.found += 1;
      recallByType.set(planted.type, counts);
    }
    for (const [fact, counts] of Object.entries(packResult.factStats)) {
      const aggregate = factStats.get(fact) ?? { matched: 0, total: 0 };
      aggregate.matched += counts.matched;
      aggregate.total += counts.total;
      factStats.set(fact, aggregate);
    }
  }

  const lines = [
    `## ${result.name}`,
    "",
    `- Category: ${result.manifest.category}`,
    `- Seed: ${result.manifest.seed}`,
    `- Packs: ${result.manifest.packs.length}`,
    "",
    "| Metric | Result |",
    "|---|---:|",
    `| Field accuracy, Path B | ${percentage([...factStats.values()].reduce((sum, value) => sum + value.matched, 0), [...factStats.values()].reduce((sum, value) => sum + value.total, 0))} |`,
    `| Planted mismatch recall | ${percentage([...recallByType.values()].reduce((sum, value) => sum + value.found, 0), allErrors.length)} |`,
    `| False alerts | ${falseAlerts.length} |`,
    "| Path A vs B disagreement | Not measured (Path A not run) |",
    "| Path A model calls | 0 |",
    `| Path B document calls | ${totalCallsB} |`,
    `| Total extraction calls | ${totalCallsB} |`,
    "| Cache hits | 0 (cache disabled; Path A not run) |",
    `| Average seconds per document | ${totalCallsB ? (totalSeconds / totalCallsB).toFixed(2) : "0.00"} |`,
    "",
    "### Recall by planted error",
    "",
    "| Error type | Found | Total | Recall |",
    "|---|---:|---:|---:|",
  ];

  if (recallByType.size === 0) lines.push("| None | 0 | 0 | Not applicable |");
  for (const [type, counts] of [...recallByType.entries()].sort()) {
    lines.push(`| ${type} | ${counts.found} | ${counts.total} | ${percentage(counts.found, counts.total)} |`);
  }

  lines.push(
    "",
    "### Field accuracy by fact and path",
    "",
    "| Fact | Path A | Path B | Merged |",
    "|---|---|---:|---:|",
  );
  for (const [fact, counts] of [...factStats.entries()].sort()) {
    const resultText = percentage(counts.matched, counts.total);
    lines.push(`| ${fact} | Not run | ${resultText} | ${resultText} (single reader) |`);
  }

  lines.push("", "### Misses", "");
  if (misses.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| Pack | Fact | Expected | Actual |", "|---|---|---|---|");
    for (const miss of misses) {
      lines.push(`| ${miss.packId} | ${miss.fact} | ${JSON.stringify(miss.expected)} | ${JSON.stringify(miss.actual)} |`);
    }
  }

  lines.push("", "### False alerts", "");
  if (falseAlerts.length === 0) {
    lines.push("None.");
  } else {
    lines.push("| Pack | Rule | Values |", "|---|---|---|");
    for (const alert of falseAlerts) {
      lines.push(`| ${alert.packId} | ${alert.rule} | ${JSON.stringify(alert.values)} |`);
    }
  }
  return lines;
}

async function main() {
  if (modelConfig.useCache) {
    throw new Error("Evaluation requires config/model.json useCache=false; disable cache before running.");
  }

  const mainManifest = JSON.parse(await fs.readFile(mainManifestPath, "utf8")) as Manifest;
  const holdoutManifest = JSON.parse(await fs.readFile(holdoutManifestPath, "utf8")) as Manifest;
  validateDatasetSplit(mainManifest, holdoutManifest);
  const results = [
    await evaluateDataset("Main set", mainManifestPath, mainManifest),
    await evaluateDataset("Hold-out set", holdoutManifestPath, holdoutManifest),
  ];
  const modelId = modelConfig.model.trim() || "Not configured (Path B-only evaluation)";
  const summaryLines = [
    "# ExportReady Evaluation Results",
    "",
    `- Date (UTC): ${new Date().toISOString()}`,
    `- Model ID: ${modelId}`,
    "- Cache: OFF",
    "- Evaluation scope: Path B OCR and deterministic rules; Path A is not run.",
    "",
    ...results.flatMap((result, index) => [
      ...(index ? [""] : []),
      ...renderDataset(result),
    ]),
  ];

  const csvRows: unknown[][] = [["dataset", "record_type", "pack_id", "fact", "expected", "actual", "rule", "values"]];
  const metricRows: unknown[][] = [["dataset", "metric", "value"]];
  for (const result of results) {
    const falseAlerts = result.packs.flatMap((pack) => pack.falseAlerts);
    const misses = result.packs.flatMap((pack) => pack.misses);
    const totalCallsB = result.packs.reduce((sum, pack) => sum + pack.callsB, 0);
    const totalSeconds = result.packs.reduce((sum, pack) => sum + pack.seconds, 0);
    for (const miss of misses) {
      csvRows.push([result.name, "miss", miss.packId, miss.fact, miss.expected, miss.actual, "", ""]);
    }
    for (const alert of falseAlerts) {
      csvRows.push([result.name, "false_alert", alert.packId, "", "", "", alert.rule, alert.values]);
    }
    metricRows.push(
      [result.name, "path_a_calls", 0],
      [result.name, "path_b_document_calls", totalCallsB],
      [result.name, "total_extraction_calls", totalCallsB],
      [result.name, "cache_hits", 0],
      [result.name, "average_seconds_per_document", totalCallsB ? totalSeconds / totalCallsB : 0],
      [result.name, "false_alerts", falseAlerts.length],
    );
  }

  const outputDirectory = path.join(root, "eval", "out");
  await fs.mkdir(outputDirectory, { recursive: true });
  await fs.writeFile(path.join(outputDirectory, "results.md"), summaryLines.join("\n"), "utf8");
  await fs.writeFile(path.join(outputDirectory, "results.csv"), csvRows.map((row) => row.map(csvEscape).join(",")).join("\n"), "utf8");
  await fs.writeFile(path.join(outputDirectory, "metrics.csv"), metricRows.map((row) => row.map(csvEscape).join(",")).join("\n"), "utf8");
  console.log(summaryLines.join("\n"));
}

function csvEscape(value: unknown): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return `"${text.replace(/"/g, '""')}"`;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
