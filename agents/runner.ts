import { randomUUID } from "node:crypto";
import { InMemoryRunner } from "@google/adk";
import type { LedgerClaim } from "../src/lib/extract/merge";
import type { EvaluatedIssue } from "../src/lib/services/checks";
import type { IssueExplanation } from "../src/lib/services/explanations";
import type { DiscrepancyRecord } from "../src/lib/rules/route";
import { createExportReadyWorkflow, type WorkflowDependencies } from "./agent";

const APP_NAME = "exportready_pipeline";

export interface ExportReadyWorkflowState extends Record<string, unknown> {
  path_a_claims?: LedgerClaim[];
  path_b_claims?: LedgerClaim[];
  path_a_error?: string | null;
  merged_claims?: LedgerClaim[];
  canonical_values?: Record<string, unknown>;
  checks?: Array<{
    ruleId: string;
    fact: string;
    facts: string[];
    status: string;
    severity: string;
    valuesCompared?: unknown;
  }>;
  issues?: EvaluatedIssue[];
  discrepancy_records?: DiscrepancyRecord[];
  explained_issues?: IssueExplanation[];
  explanation_errors?: Array<{ rule: string; error: string }>;
  gates?: {
    passed: boolean;
    gates: Array<{ id: string; status: string; reason: string }>;
  };
}

export async function runExportReadyWorkflow(
  state: Record<string, unknown>,
  dependencies: WorkflowDependencies = {},
): Promise<ExportReadyWorkflowState> {
  const userId = randomUUID();
  const runner = new InMemoryRunner({
    agent: createExportReadyWorkflow(dependencies),
    appName: APP_NAME,
  });
  const session = await runner.sessionService.createSession({
    appName: APP_NAME,
    userId,
    state,
  });

  let eventCount = 0;
  for await (const event of runner.runAsync({
    userId,
    sessionId: session.id,
    newMessage: { role: "user", parts: [{ text: "Run readiness pipeline" }] },
  })) {
    if (event) eventCount += 1;
  }
  if (eventCount === 0) throw new Error("ADK workflow returned no events");

  const result = await runner.sessionService.getSession({
    appName: APP_NAME,
    userId,
    sessionId: session.id,
  });
  if (!result) throw new Error("ADK workflow completed without a session result");

  return result.state as ExportReadyWorkflowState;
}
