import { getModelConfig } from "../config";
import { extractDocument, extractionToClaims } from "../ai/gemini";
import { extractPathB } from "../extract/pathB";
import type { LedgerClaim } from "../extract/merge";

export interface DocumentClaimContext {
  organisation_id: string;
  shipment_id?: string;
  document_id: string;
  document_type: string;
}

export interface PathAReadResult {
  claims: LedgerClaim[];
  cacheHit: boolean;
  error?: string;
}

export function hasGeminiModel(): boolean {
  try {
    return Boolean(getModelConfig().model.trim());
  } catch {
    return false;
  }
}

export async function readPathAClaims(
  bytes: Uint8Array,
  mimeType: string,
  context: DocumentClaimContext,
  onRetry?: (nextAttempt: number, maxAttempts: number) => Promise<void>,
): Promise<PathAReadResult> {
  if (!hasGeminiModel()) return { claims: [], cacheHit: false };

  try {
    const outcome = await extractDocument(bytes, mimeType, { onRetry });
    if (outcome.status === "failed") {
      return { claims: [], cacheHit: false, error: outcome.error };
    }

    return {
      claims: extractionToClaims(outcome.data, outcome.model_id, context).map((claim) => ({
        ...claim,
        document_type: context.document_type,
        cache_hit: outcome.cached,
      })),
      cacheHit: outcome.cached,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Gemini API request failed:")) {
      return { claims: [], cacheHit: false, error: error.message };
    }
    throw error;
  }
}

export async function readPathBClaims(
  bytes: Uint8Array,
  mimeType: string,
  context: DocumentClaimContext,
): Promise<LedgerClaim[]> {
  const claims = await extractPathB(bytes, mimeType);
  return claims.map((claim) => ({
    ...claim,
    organisation_id: context.organisation_id,
    shipment_id: context.shipment_id,
    document_id: context.document_id,
    document_type: context.document_type,
    path: "B",
    model_id: null,
    status: "proposed",
    cache_hit: false,
  }));
}
