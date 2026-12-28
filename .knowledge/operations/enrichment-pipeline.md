---
id: enrichment-pipeline
type: operations-runbook
title: Enrichment Pipeline
source_of_truth:
  - scripts/pipeline/run-complete-pipeline.py
appliesTo:
  - scripts/phases/**
  - scripts/pipeline/**
links:
  references:
    - never-replace-known-with-null
    - planner-metadata-sync
    - api-keys
---

# Enrichment Pipeline

`scripts/pipeline/run-complete-pipeline.py` runs these phases in this order. Free sources come before the
paid language models.

| Order | Phase | Script in `scripts/phases/` | Provides | Skip flag |
|---|---|---|---|---|
| 1 | 0 | `phase0_identity.py` | Address, coordinates, place ID (Google Places) | `--skip-google-places` |
| 2 | 0.5 | `phase0_5_wikidata.py` | Website, postal code, address, coordinates | `--skip-wikidata` |
| 3 | 0.7 | `phase0_7_website.py` | Hours, admission, accessibility, collections | `--skip-website` |
| 4 | 1 | `phase1_backbone.py` | City tier, time needed, nearby museum count | |
| 5 | 1.5 | `phase1_5_wikipedia.py` | Wikipedia content, art museums only | `--skip-wikipedia` |
| 6 | 1.8 | `phase1_8_csv_lookup.py` | Phone, type, coordinates from `data/museums.csv` | `--skip-csv` |
| 7 | 2 | `phase2_scoring.py` | Language model scores | `--skip-llm` |
| 8 | 2.5 | `phase2_5_content.py` | Summaries and descriptions | |
| 9 | 1.75 | `phase1_75_heuristic_fallback.py` | Fallback scores where phase 2 gave none | |
| 10 | 3 | `phase3_priority.py` | Priority score and outcome tier | |

Phase 1.9, the [planner spreadsheet sync](planner-metadata-sync.md), is run separately.

```bash
python scripts/pipeline/run-complete-pipeline.py --state CO --dry-run
python scripts/pipeline/run-complete-pipeline.py --state CO --skip-llm
python scripts/validation/validate-json.py
python scripts/builders/build-index.py
```
