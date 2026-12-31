# Museum Data

The MuseumSpark dataset. **Everything in this folder is published with the site**, except `cache/`, `archive/`,
folders starting with `m_`, backups, and the raw lists of the membership programs.

| Path | What it holds | Edit by hand? |
|---|---|---|
| `states/{XX}.json` | Museum records, one file per state or region. The source of truth | Yes |
| `schema/museum.schema.json` | What a valid record is: fields, types and allowed values | Only with a schema change |
| `rubrics/*.json` | The rules for each score, one file for each. See [scores from users](../.knowledge/operations/user-scores.md) | Yes, with a test of the prompt |
| `index/walker-reciprocal.csv` | The Walker Art Reciprocal roster that seeds the dataset | Yes |
| `index/*.json` | Lists and reports built from the state files | No, rebuild them |
| `index/added-museums.csv` | Museums that are not on the Walker roster | Yes |
| `programs/memberships.json` | Which reciprocal programs a museum is in, with limits. See [its guide](../reports/programs/README.md) | No, rebuild it |
| `moods/moods.json` | How a description sounds (calm or lively, and so on) and which museums are alike. Guesses, not facts | No, run `build-moods.py` |
| `programs/fixed-rosters.csv` | The Mod/Co and AMRN lists | Yes |
| `museums.csv` | IRS 990 museum list that phase 1.8 reads | No |
| `cache/`, `runs/` | Working files the pipeline makes. Not in Git | No |

## Changing a museum

1. Edit the record in `states/{XX}.json`. Field meanings are in
   [dataset-design.md](../.knowledge/reference/dataset-design.md); the schema has the exact allowed values.
2. Never replace a known value with `null`.
3. Do not type in `priority_score` or `outcome_tier`. Phase 3 calculates them. `user_scores` comes from
   [users' files](../.knowledge/operations/user-scores.md), and `suggested_scores` from
   [the owner's decisions](../.knowledge/operations/score-suggestions.md).
4. Validate, rescore and rebuild from the repository root:

```bash
python scripts/validation/validate-json.py --state CA
python scripts/phases/phase3_priority.py --state CA
python scripts/builders/build-index.py
```

Priority scores follow the formula in the
[product requirements](../.knowledge/reference/product-requirements.md), Section 5. A lower score means a higher
priority, and the lowest possible score is 1.
