import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

type CheckStatus = "PASS" | "FAIL" | "SKIP";

interface CheckResult {
  label: string;
  status: CheckStatus;
  detail: string;
}

const results: CheckResult[] = [];

function record(label: string, status: CheckStatus, detail: string) {
  results.push({ label, status, detail });
  console.log(`${status}: ${label} — ${detail}`);
}

function runNpmScript(label: string, script: string): boolean {
  console.log(`\n> npm run ${script}`);
  const npmCli = process.env.npm_execpath;
  if (!npmCli) {
    record(label, "FAIL", "run this verifier through npm run verify");
    return false;
  }
  const result = spawnSync(process.execPath, [npmCli, "run", script], {
    stdio: "inherit",
    windowsHide: true,
  });
  const passed = !result.error && result.status === 0;
  record(
    label,
    passed ? "PASS" : "FAIL",
    result.error ? result.error.message : `exit code ${result.status ?? "unknown"}`,
  );
  return passed;
}

async function main() {
  const configPath = path.resolve("config/model.json");
  let cacheOff = false;
  try {
    const config: unknown = JSON.parse(await readFile(configPath, "utf8"));
    cacheOff = typeof config === "object" && config !== null && "useCache" in config && config.useCache === false;
    record(
      "Cache-off confirmation",
      cacheOff ? "PASS" : "FAIL",
      cacheOff ? "config/model.json sets useCache=false" : "set useCache=false in config/model.json",
    );
  } catch (error) {
    record(
      "Cache-off confirmation",
      "FAIL",
      error instanceof Error ? error.message : String(error),
    );
  }

  runNpmScript("Unit and integration tests", "test");
  if (cacheOff) {
    runNpmScript("Main and hold-out evaluation", "eval");
  } else {
    record("Main and hold-out evaluation", "SKIP", "evaluation requires cache off");
  }

  console.log("\nVerification summary");
  for (const result of results) {
    console.log(`${result.status}: ${result.label} — ${result.detail}`);
  }
  process.exitCode = results.some((result) => result.status !== "PASS") ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
