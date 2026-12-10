# ExportReady

An evidence-led **internal document-readiness check** for Ceylon tea export paperwork. ExportReady reads uploaded documents, compares extracted facts, runs deterministic checks, and records what a reviewer should verify.

## What problem it addresses

Exporters often check the same shipment facts across invoices, packing lists and transport documents by hand. Differences can be missed, while extraction mistakes can create misleading alerts. ExportReady is a prototype to help reviewers find and inspect those differences; people remain responsible for confirming the documents and deciding what to do.

## How it works

1. A user signs in and opens a shipment. The starter seed provides three shipments with buyer, product, quantity and destination only; no documents or analysis are preloaded.
2. The user uploads a PDF, JPG or PNG. Documents receive queued, reading, ready or failed status, with error and attempt details.
3. Documents are processed sequentially. The ADK workflow orchestrates the configured Gemini Path A reader and Tesseract.js Path B OCR reader, then calls shared merge, checks, gates and explanation services.
4. Claims retain their source path and review status. A reviewer can add a missing fact manually; manual claims are audited and included in normal checks.
5. Deterministic rules create a check run and issues. A corrected upload is stored as a new document version; the previous version remains viewable, and check history is compared as resolved, new or unchanged.
6. Users can inspect the checklist and append-only audit history, draft (but not send) an email, and export a report. Only an owner can approve, and only when the readiness gates pass.

## Google AI products and code

- **Gemini API** is the runtime model API, called through `@google/genai` in `src/lib/ai/gemini.ts` and `src/lib/ai/explain.ts`. Set `GEMINI_API_KEY` and a model ID in `config/model.json` to enable Path A and AI explanations. The model ID is blank by default, so Path A is not configured in a fresh checkout. The Gemini model and quota are selected by the operator; free-tier availability and limits can change.
- **Google Agent Development Kit (ADK) for TypeScript** orchestrates live processing in `agents/agent.ts` and `agents/runner.ts`. The API route and ADK steps use shared services under `src/lib/services/`.
- **Google AI Studio** is not called by the application. It can be used to create/manage a Gemini API key and check available model IDs.
- Gemma, Gemini Embeddings and Vertex AI are not used by the current document-processing path.

Path B OCR and deterministic checks can run without a Gemini key. With no model configured, claims are single-reader results; do not treat that as equivalent to two independent readers.

## Setup

Requirements: Node.js (current LTS), npm, and a Supabase project.

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` (PowerShell: `Copy-Item .env.example .env.local`; macOS/Linux: `cp .env.example .env.local`). Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Keep the service-role key private and server-side.
3. In a Supabase **development/test project**, run `supabase/schema.sql`, then `supabase/seed.sql`. Do not run the local seed in production. The schema grants table privileges to `authenticated` and relies on row-level security policies to restrict access; the seed creates an email-login owner (`local-owner@exportready.local` / `exportready-local-only`) and three empty shipments. Change the local password before exposing any environment beyond local evaluation. If the schema already exists and the app reports `permission denied for table profiles`, run only the table-grant block near the RLS policies in `supabase/schema.sql`; do not rerun the seed.
4. In Supabase Authentication, enable email/password sign-in and add `http://localhost:3000/onboarding` and `http://localhost:3000/reset-password` to the allowed redirect URLs. The first signed-up user can create an organisation as its owner; other users search by organisation name and wait for an owner to approve the request. Owners assign new members either the documentation or viewer role.
5. To enable the public **Open read-only workspace** button, create a dedicated sandbox organisation and a real Supabase user whose profile has the `viewer` role. Mark only that sandbox organisation with `is_public_sandbox = true`, ensure it contains no live organisation data, and set `SUPABASE_SANDBOX_EMAIL` and `SUPABASE_SANDBOX_PASSWORD` in server-only environment variables. The endpoint refuses to issue a session unless the account is a viewer in the marked sandbox organisation. The password is never sent as browser code. Do not point the sandbox user at a customer's organisation.
6. To enable Gemini Path A, set `GEMINI_API_KEY` in `.env.local` and set `model` in `config/model.json` to a Gemini model ID available to your key. Keep `useCache` set to `false` for evaluation and recording.
7. Start the app:

   ```bash
   npm run dev
   ```

Open `http://localhost:3000`. Sign in with the seeded local account or create an account. Upload a document to a shipment; starter records contain no documents or precomputed analysis.

## Tests and evaluation

```bash
npm test
npm run verify
```

`npm run verify` confirms `config/model.json` has `useCache: false`, runs the test suite, then runs the main and hold-out evaluations separately. It exits non-zero if cache is enabled, tests fail or evaluation fails. The evaluator itself is Path B OCR plus deterministic rules; it does not call Path A or the Gemini API. It writes `eval/out/results.md`, `eval/out/results.csv` and `eval/out/metrics.csv`.

Run evaluation alone with `npm run eval`. If developing with caching enabled, the UI labels cached results as **Cached results (development mode)**. Do not tune prompts, rules or tolerances using hold-out results. `npm run cache:clear` clears persisted cache entries and requires the Supabase URL and service-role key.

The row-level security check can be run with `npm run rls:check` after setting Supabase environment variables. `npx vitest run tests/adk-pipeline.test.ts` runs the focused direct-services/ADK parity check.

## Recorded evaluation

Generated by `npm run eval` with cache off on 2026-12-09. These are small synthetic sets, not evidence of production accuracy.

| Dataset | Packs | Field accuracy (Path B) | Planted-error recall | False alerts | Document calls | Avg. seconds/document |
|---|---:|---:|---:|---:|---:|---:|
| Main | 15 | 48.8% (117/240) | 53.8% (7/13) | 0 | 44 | 0.30 |
| Hold-out | 3 | 45.8% (22/48) | 100.0% (2/2) | 0 | 9 | 0.23 |

Path A was not run, so reader disagreement and Gemini calls were not measured. The hold-out result is only two planted errors; it is too small to support a broad accuracy claim. See [the full evaluation report](eval/out/results.md) for per-fact results, misses and false alerts.

## Architecture

```mermaid
flowchart LR
    U["Reviewer"] --> UI["Next.js Review UI"]
    UI --> API["Authenticated API routes"]
    API --> ADK["Google ADK workflow"]
    ADK --> A["Gemini Path A (when configured)"]
    ADK --> B["Tesseract.js Path B"]
    ADK --> S["Shared merge, checks, gates and explanation services"]
    S --> DB["Supabase Postgres with RLS"]
    API --> STORE["Private Supabase document storage"]
    S --> AUDIT["Audit events and check-run history"]
```

## Safeguards and limitations

- The supported category is Ceylon tea export paperwork. Test and evaluation documents are synthetic; use synthetic documents for evaluation.
- This is a prototype, not customs or legal advice. It is an internal document-readiness check, not a substitute for a broker or qualified reviewer.
- Extraction may omit or misread fields. Review source documents and values; rule results are not a decision about a shipment.
- Path A requires a configured model and API key. Model availability, cost and free-tier rate limits are controlled by Google; processing retries are bounded, but a provider outage can still leave a document failed.
- The document queue is in-process, so it is not a durable distributed job queue. Restarting or deploying multiple app instances can affect queued work.
- The evaluation results show substantial field-extraction misses. Zero observed false alerts on these small datasets does not establish that alerts are always correct or complete.
- Supabase Auth and row-level security enforce organization access. The service-role key is server-only; generated email text is a draft and is never sent by the application.
- Study timing and action counts exist only in the Review page's browser state. They are not written to the database.
