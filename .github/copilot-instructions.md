# GitHub Copilot Instructions for MuseumSpark

MuseumSpark helps Walker Art Reciprocal Program members choose which museums to visit. It is a static React site
over a JSON dataset, filled in and scored by a Python pipeline. Accounts and
favorites use ApiSpark, in another repository; everything else works without a server.

## Read first

Start at [.knowledge/README.md](../.knowledge/README.md). When documents disagree, the earlier one here wins:

1. [Constitution](../.knowledge/governance/constitution.md)
2. [Product requirements](../.knowledge/reference/product-requirements.md): scope, rubrics, scoring formula, outcome tiers
3. [Dataset design](../.knowledge/reference/dataset-design.md)
4. [Schema](../data/schema/museum.schema.json): exact fields and allowed values
5. [System architecture](../.knowledge/architecture/system-architecture.md)
6. [Planned API](../.knowledge/reference/planned-api.md): not built

Do not copy the formula, rubrics or allowed values into other files. Link to them.

## Data

- `data/states/*.json` is the source of truth. Never edit the JSON files in `data/index/`; rebuild them.
- Everything under `data/` is published, except what `site/scripts/sync-data.mjs` excludes.
- Never replace a known value with `null`.
- Record where data came from in `data_sources` and `address_source`.
- Only `scripts/phases/phase3_priority.py` calculates priority scores and outcome tiers.

## Code

- Python: 3.11 or later, type hints, `argparse`, UTF-8 output on Windows, exit code 0 or 1, and `[OK]`, `[ERROR]` and
  `[WARNING]` messages.
- TypeScript: strict mode, and ESLint must pass.
- Read keys from environment variables. Never commit them.

## Documents

- What is true now goes in `.knowledge/`. Update the existing document and `.knowledge/README.md`.
- Specifications, plans, analysis and session notes go in `.devspark.work/`.
- `.archive/` holds retired documents. Do not rely on them.
- `.devspark/` is the installed framework. Do not edit it.

## Before committing

```bash
python scripts/validation/validate-json.py
python -m pytest tests -q
cd site && npm run build
```
