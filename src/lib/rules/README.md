# src/lib/rules

Pure, model-free normalisation and readiness rule helpers.

- `normalise.ts` converts references, quantities, weights, dates, names, and money.
- `rules.ts` implements the export readiness checks and accepts canonical values plus independent claims.
- Rule configuration is in `config/tolerances.json`.

Run the rule suite with `npm test`.

