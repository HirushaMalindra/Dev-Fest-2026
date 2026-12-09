import { describe, expect, it } from "vitest";
import { diffLatestCheckRuns } from "../src/lib/check-diff";

describe("check run diffs", () => {
  it("classifies resolved, new and unchanged rules with compared values", () => {
    const runs = [
      { run_id: "run-1", created_at: "2026-01-01", status: "completed" as const },
      { run_id: "run-2", created_at: "2026-01-02", status: "completed" as const },
    ];
    const checks = [
      { run_id: "run-1", rule_code: "weight", result: "fail" as const, explanation: '{"invoice":100,"packing":110}' },
      { run_id: "run-2", rule_code: "weight", result: "pass" as const, explanation: '{"invoice":100,"packing":100}' },
      { run_id: "run-1", rule_code: "currency", result: "pass" as const, explanation: '{"currency":"USD"}' },
      { run_id: "run-2", rule_code: "currency", result: "fail" as const, explanation: '{"currency":"EUR"}' },
      { run_id: "run-1", rule_code: "packages", result: "pass" as const, explanation: '{"count":12}' },
      { run_id: "run-2", rule_code: "packages", result: "pass" as const, explanation: '{"count":12}' },
    ];

    const diff = diffLatestCheckRuns(runs, checks);
    expect(diff.diffs).toEqual(expect.arrayContaining([
      expect.objectContaining({ ruleCode: "weight", category: "resolved", previousValues: { invoice: 100, packing: 110 } }),
      expect.objectContaining({ ruleCode: "currency", category: "new", currentValues: { currency: "EUR" } }),
      expect.objectContaining({ ruleCode: "packages", category: "unchanged" }),
    ]));
  });

  it("does not compare unfinished runs", () => {
    const result = diffLatestCheckRuns([
      { run_id: "run-1", created_at: "2026-01-01", status: "completed" },
      { run_id: "run-2", created_at: "2026-01-02", status: "running" },
    ], []);
    expect(result.previous).toBeNull();
    expect(result.current?.run_id).toBe("run-1");
    expect(result.diffs).toEqual([]);
  });
});
