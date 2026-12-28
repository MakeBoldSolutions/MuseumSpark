---
id: never-replace-known-with-null
type: engineering-pattern
title: Never Replace a Known Value With Null
source_of_truth:
  - scripts/phases/phase0_5_wikidata.py
  - scripts/phases/phase1_backbone.py
  - scripts/phases/phase1_8_csv_lookup.py
appliesTo:
  - scripts/phases/**
aliases:
  - null overwrite
  - data loss during enrichment
---

# Never Replace a Known Value With Null

Enrichment adds or improves data; it never erases it. A source that returns nothing means "not found here",
not "this has no value". One phase must not undo the work of another.

| Current value | New value | Result |
|---|---|---|
| `null`, empty or placeholder | real value | Fill it |
| real value | `null` | Keep the current value |
| real value | different real value | Replace only when the new source is better |

- A placeholder is text such as `tbd`, `unknown`, `n/a`, `pending` or `none`. `0` and `false` are real values.
- Check before writing. Existing helpers: `should_fill` (phase 0.5), `is_placeholder` (phase 1) and
  `should_fill_field` (phase 1.8). Their placeholder lists differ slightly.
- Build a patch that holds only the fields the source returned, as the `to_patch` methods do.
