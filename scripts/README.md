# Scripts

Python 3.11 or later. Run everything from the repository root.

```bash
python -m venv .venv
.venv\Scripts\activate            # macOS and Linux: source .venv/bin/activate
pip install -r scripts/requirements.txt
```

## Pipeline

`pipeline/run-complete-pipeline.py` runs the enrichment phases in `phases/`. The phases, their order and the options
are in [enrichment-pipeline.md](../.knowledge/operations/enrichment-pipeline.md). Some phases need
[API keys](../.knowledge/operations/api-keys.md).

`pipeline/ingest-walker-reciprocal.py` adds the Walker roster to the state files.

`pipeline/add-museums.py` adds the museums in `data/index/added-museums.csv`, which are not on the roster. To add
another museum, add a row and run it again. It never changes a museum that is already there.

`sources/` holds the product owner's spreadsheets. Phase 1.9 reads them; see
[planner-metadata-sync.md](../.knowledge/operations/planner-metadata-sync.md). `sources/user-scores/` holds scores from users, which
phase 1.95 loads; see [user-scores.md](../.knowledge/operations/user-scores.md).

`refresh/job.py` is the weekly refresh. A container runs it; see [data-refresh.md](../.knowledge/operations/data-refresh.md).

## Validation

| Script | Checks |
|---|---|
| `validation/validate-json.py` | State files against the schema. `--state CA` checks one |
| `validation/validate-json.ps1` | JSON syntax and required fields, without Python |
| `validation/validate-walker-reciprocal-csv.py` | The Walker roster |
| `validate_cache_vs_state.py` | Phase 2 cache against the state files |

## Builders

| Script | Makes |
|---|---|
| `builders/build-index.py` | `data/index/all-museums.json` |
| `builders/build-enriched-index.py` | `data/index/all-museums-enriched.json` |
| `builders/build-progress.py` | `data/index/progress.json` |
| `builders/build-missing-report.py` | `data/index/missing-report.json` |
| `builders/build-location-data.py` | `reports/locations/`; see [its guide](../reports/locations/README.md). It changes no museum |
| `builders/build-art-holdings.py` | `data/art/holdings.json`, who painted what a museum owns; see [its guide](../reports/art/README.md) |
| `builders/build-memberships.py` | `data/programs/memberships.json`, which reciprocal programs a museum is in; see [its guide](../reports/programs/README.md) |
| `builders/build-moods.py` | `data/moods/moods.json`, moods and similar museums, guessed from the descriptions. Needs `requirements-moods.txt`. Run it by hand after descriptions change |
| `builders/build-places.py` | `data/places/places.json`, the towns on the search page, from GeoNames |

`build-index.py` copies priority scores from the state files, so run `phases/phase3_priority.py` first.

## Analysis

`analyze_evidence_gaps.py`, `analyze_missing.py`, `analyze_wikipedia_quality.py`, `check_wikipedia_coverage.py` and
`phase2_validation_report.py` print reports.

## Before committing data changes

```bash
python scripts/validation/validate-json.py
python scripts/builders/build-index.py
pytest tests/ -v
```
