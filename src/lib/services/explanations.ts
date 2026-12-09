import { explainIssue } from "../ai/explain";
import { hasGeminiModel } from "./extraction";
import type { DiscrepancyRecord } from "../rules/route";

export interface IssueExplanation {
  rule: string;
  summary: string;
  why_it_matters: string;
  suggested_action: string;
  cached: boolean;
}

export type ExplanationContent = Omit<IssueExplanation, "rule" | "cached">;

export async function explainDiscrepancies(
  records: DiscrepancyRecord[],
  explainer?: (record: DiscrepancyRecord) => Promise<ExplanationContent>,
) {
  const explanations: IssueExplanation[] = [];
  const errors: Array<{ rule: string; error: string }> = [];
  if (!explainer && !hasGeminiModel()) return { explanations, errors };

  for (const record of records) {
    if (explainer) {
      explanations.push({ rule: record.rule, ...(await explainer(record)), cached: false });
      continue;
    }

    try {
      const outcome = await explainIssue(record);
      if (outcome.status === "ok") {
        explanations.push({ rule: record.rule, ...outcome.data, cached: outcome.cached });
      } else {
        errors.push({ rule: record.rule, error: outcome.error });
      }
    } catch (error) {
      errors.push({
        rule: record.rule,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { explanations, errors };
}
