# Evaluation

Run `npm run eval` after generating both synthetic datasets. It evaluates documents sequentially with Path B OCR and deterministic rules; Path A/Gemini is deliberately not called by this offline evaluation.

The report writes separate main-set and hold-out-set sections to `eval/out/results.md`, plus combined CSV detail and metrics. It includes the configured model ID, UTC run date, cache state, recall by planted error, false-alert details, field accuracy by fact and path, extraction call counts, cache hits, and seconds per document. The evaluator refuses to run when `config/model.json` has `useCache: true`.

Do not tune prompts, rules, or tolerances after reading hold-out results. Record any defects found as limitations instead.

Place eval files for ExportReady AI here.
