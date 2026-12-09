# ExportReady Current Status

**Status date:** 2026-12-09  
**Overall:** Prototype implementation is in place; Supabase database setup and live end-to-end verification are not yet confirmed.

## What is implemented

- The prototype has been built through Step 14 and prototype-readiness Phase 9.
- Document upload and processing support PDFs, JPGs, and PNGs. Processing uses a sequential queue, reports status and errors, and supports retry.
- The app includes Path B OCR, optional Gemini Path A, claim review and manual entry, deterministic checks, issue explanations, version history, check-run diffs, checklist, audit history, and PDF/CSV reports.
- Google ADK is used to orchestrate processing through shared services.
- The workplace UI includes Overview, Documents, Review, Issues, Checklist, Report, and Audit screens, role-aware controls, loading/empty/error states, and a shared footer.
- Caching is off by default. The model ID in `config/model.json` is blank, so Gemini Path A is not configured by default.
- Automated verification previously passed: **119 tests**, production build, and lint with no errors. Lint reported three existing warnings in untouched `unslop` files.
- The recorded synthetic evaluation is in the README and `eval/out/results.md`; the hold-out dataset is very small and should not be treated as evidence of broad accuracy.

## Current blocker: Supabase setup

The Supabase SQL Editor screenshots show setup errors. The project shown is `dev-fest`, branch `main`, and is marked **PRODUCTION**. Do not run local schema or seed scripts against that project.

Local fixes have been made in:

- `supabase/schema.sql`: define the organisation/profile tables before functions reference them, and explicitly name the output column when policies query the organisation-ID function.
- `supabase/seed.sql`: close the conditional block with `END IF`.

These are local file changes only. They have **not** been run against a Supabase project. The schema has not been verified against a live database; the reported SQL Editor errors are not confirmed resolved yet.

## Current working tree

- `supabase/schema.sql` is modified and uncommitted.
- The latest Git status showed the rest of the working tree clean.
- No commit or push was made for this schema fix.

## Next steps

1. Use a separate Supabase development/test project. Verify the project and branch are not production before running SQL.
2. Replace the SQL Editor contents with the full current `supabase/schema.sql` and run it.
3. If it succeeds, verify the `public.organisations` and `public.profiles` tables exist.
4. Run the full `supabase/seed.sql` only in that same development/test project. It creates a local test owner with a known local password and three empty shipments.
5. Start the app with `npm run dev`, sign in to the test account, and verify upload, review, correction/version diff, and report download.
6. Run `npm run verify` after the database-backed app flow is working.

If the schema script returns another error, stop before running the seed and record the full error and line number. Keep `.env.local` private; never paste its contents into a report, chat, or issue.

## Known limitations

- Authenticated UI flows have not been verified against the Supabase project shown in the screenshots.
- Gemini Path A is unavailable until an operator selects a model and configures a valid API key.
- The email area in Issues is an editable, copyable draft; it does not send mail.
- Document processing uses an in-process queue, not a durable distributed queue.
- Evaluation uses small synthetic datasets and shows material extraction misses.
- The app is a prototype for an internal document-readiness check; values and results require human review.
