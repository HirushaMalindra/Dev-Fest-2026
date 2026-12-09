export interface CheckRunSnapshot {
  run_id: string;
  created_at: string;
  status: "running" | "completed" | "failed";
}

export interface CheckSnapshot {
  run_id: string;
  rule_code: string;
  result: "pass" | "fail" | "na" | "waived";
  explanation?: unknown;
}

export interface CheckDiff {
  ruleCode: string;
  category: "resolved" | "new" | "unchanged";
  previousResult: CheckSnapshot["result"] | null;
  currentResult: CheckSnapshot["result"] | null;
  previousValues: unknown;
  currentValues: unknown;
}

function parseValues(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export function diffLatestCheckRuns(runs: CheckRunSnapshot[], checks: CheckSnapshot[]) {
  const completed = runs
    .filter((run) => run.status === "completed")
    .toSorted((left, right) => left.created_at.localeCompare(right.created_at));
  const previous = completed.at(-2) ?? null;
  const current = completed.at(-1) ?? null;
  if (!previous || !current) return { previous, current, diffs: [] as CheckDiff[] };

  const previousChecks = new Map(
    checks.filter((check) => check.run_id === previous.run_id).map((check) => [check.rule_code, check]),
  );
  const currentChecks = new Map(
    checks.filter((check) => check.run_id === current.run_id).map((check) => [check.rule_code, check]),
  );
  const rules = new Set([...previousChecks.keys(), ...currentChecks.keys()]);
  const diffs = [...rules].map((ruleCode) => {
    const before = previousChecks.get(ruleCode);
    const after = currentChecks.get(ruleCode);
    const category = before?.result === "fail" && after?.result !== "fail"
      ? "resolved"
      : before?.result !== "fail" && after?.result === "fail"
        ? "new"
        : "unchanged";
    return {
      ruleCode,
      category,
      previousResult: before?.result ?? null,
      currentResult: after?.result ?? null,
      previousValues: parseValues(before?.explanation),
      currentValues: parseValues(after?.explanation),
    };
  });

  return { previous, current, diffs };
}
