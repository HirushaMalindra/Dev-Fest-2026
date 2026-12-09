# ExportReady ADK Agents (`agents/`)

Built with `@google/adk` (TypeScript) wrapping the deterministic ExportReady pipeline.

## Architecture

- **`extraction_agent`** (`LlmAgent`): tool-free; document bytes are processed by the shared Path A service.
- **`second_reader_step`** (`BaseAgent`): calls the shared Path B service (`src/lib/services/extraction.ts`).
- **`parallel_read_step`** (`ParallelAgent`): runs Path A and Path B readers concurrently.
- **`merge_step`** (`BaseAgent`): calls the shared merge service (`src/lib/services/merge.ts`).
- **`rules_step`** (`BaseAgent`): calls the shared checks and readiness-gates service (`src/lib/services/checks.ts`).
- **`recheck_checks_loop`** (`LoopAgent`, `maxIterations: 3`): re-runs merge and rules after a correction and stops when no new failures appear (`escalate: true`) or after 3 iterations.
- **`explainer_agent`** (`LlmAgent`): allowlisted ONLY to `draft_clarification_email` and `create_review_task`; the pipeline explanation step uses the shared explanation service.
- **`exportready_pipeline`** (`SequentialAgent`, exported as `rootAgent`): `intake_step -> parallel_read_step -> recheck_checks_loop -> explainer_step`.

## Model Configuration (Gemini API vs Vertex AI)

Set in `config/model.json` or environment variables:
- **Gemini API (default)**: set `GEMINI_API_KEY` (or `GOOGLE_GENAI_API_KEY`).
- **Vertex AI**: set `GOOGLE_GENAI_USE_VERTEXAI=true`, `GOOGLE_CLOUD_PROJECT`, and `GOOGLE_CLOUD_LOCATION`.

## Running the ADK Dev UI

```bash
npx adk web agents
```

## Evaluation Cases

3 evaluation cases are defined in `agents/eval/exportready.evalset.json`:
1. `clean_pack`
2. `one_planted_mismatch`
3. `disputed_weight`

Run the ADK pipeline verification tests:

```bash
npx vitest run tests/adk-pipeline.test.ts
```
