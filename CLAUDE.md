# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MuseumSpark is a Museum Trip Planning Application designed to help **Walker Art Reciprocal Program members** rank, document, and plan visits to **every museum in the reciprocal program**. The application enables filtering, sorting, and evaluating reciprocal museums based on collection relevance, cultural significance, and visit practicality.

The authoritative seed roster is stored in `data/index/walker-reciprocal.csv` (extracted from Walker’s reciprocal membership page). MuseumSpark enriches these rows into complete museum records matching the schema and API.

## Dataset Workflow

1. Edit or enrich records in `data/states/{state}.json`, the source of truth
2. Validate with `python scripts/validation/validate-json.py`
3. Score with `python scripts/phases/phase3_priority.py`
4. Rebuild `data/index/` with `scripts/builders/`; never edit those JSON files by hand

## Current Project Status

The static site is live at <https://museum.makeboldspark.com/>, and the enrichment pipeline and tests are in place. Accounts are by invitation and use ApiSpark, in the MakeBoldSpark.com repository. Trips, notes on museums, and favorites of visitors without an account are kept in the visitor's browser (`site/src/trips/`). Members have them in their account (`site/src/trips/account.ts`). Visited museums are planned but not built.

## Development Workflow

This project uses **DevSpark** for specification-driven development. DevSpark commands are available as skills:

- `DevSpark.specify` - Create or update feature specifications
- `DevSpark.clarify` - Identify underspecified areas and ask clarification questions
- `DevSpark.plan` - Execute implementation planning workflow
- `DevSpark.tasks` - Generate actionable, dependency-ordered tasks
- `DevSpark.implement` - Execute implementation based on tasks
- `DevSpark.analyze` - Cross-artifact consistency and quality analysis
- `DevSpark.checklist` - Generate custom checklists for features
- `DevSpark.taskstoissues` - Convert tasks to GitHub issues

The typical workflow is: Specify → Clarify → Plan → Tasks → Implement → Analyze

Templates for specifications, plans, tasks, and checklists are located in `.devspark/templates/`.

## Architecture Design

### Data Model

The core entity is a **Museum** record with the following key components:

**Core Identity**: Country, State/Province, City, Museum Name, Museum Type

**Travel Planning**: Time Needed (Quick stop / Half day / Most of the Day / All Day), Nearby Museum Count

**Reputation & Scope**: Reputation Level (Local / Supra-Local / Regional / National / International), Collection Level (Small / Moderate / Strong / Flagship)

**Collection Focus**: Impressionist Strength, Modern/Contemporary Strength, Historical Art Traditions (HAT) Strength, Historical Context Score (0-5), ECA (0-5), Collection-Based Strength (0-5)

**Computed Metrics**: Collection-Based PAS, Effective PAS, Priority Score (lower = higher priority), Outcome Tier (Must-See → Background)

Full data model specification is in `.knowledge/reference/dataset-design.md`.

### Prioritization Algorithm (MRD v3.1.T)

The priority score formula uses a PAS (Primary Art Strength) model:

```
Collection-Based PAS = MAX(impressionist_strength, modern_contemporary_strength, hat_strength)
Effective PAS        = MAX(Collection-Based PAS, eca_score)
Dual-Strength Bonus  = -2 if impressionist >= 3 AND modern_contemporary >= 3

Reputation Penalty: International/National=0, Regional=+2, Supra-Local=+3, Local=+4
Collection Penalty: Flagship/Strong=0, Moderate=+2, Small=+4

Priority Score = MAX(1,
    (6 - Effective PAS) × 2
  + (6 - Historical Context Score)
  + Reputation Penalty
  + Collection Penalty
  + Dual-Strength Bonus
)
```

Outcome Tier is assigned deterministically (Must-See / High Priority / Regionally Important / Detour / Consider / Background).

Full specification: `.knowledge/reference/product-requirements.md` (authoritative), `.knowledge/reference/dataset-design.md`.

### API Design

No API exists. The intended contract is in `.knowledge/reference/planned-api.md`.

## Key Design Decisions

1. **Dataset Scope**: All museums in the Walker Art Reciprocal Program (seeded from `data/index/walker-reciprocal.csv`)
2. **Geographic Focus**: Wherever the reciprocal program includes members (US + international)
3. **Modular Structure**: Enrich records progressively; keep source roster and derived data rebuildable
4. **Data Validation**: Manual verification and cross-validation for consistency
5. **Travel Integration**: Time estimates, cluster analysis, and practical visit planning metadata

## Documentation

Start at `.knowledge/README.md`, which lists every current document.

- `.knowledge/governance/constitution.md` - Project rules, and which document wins
- `.knowledge/reference/product-requirements.md` - Requirements and scoring (authoritative)
- `.knowledge/reference/dataset-design.md` - Dataset structure and field definitions
- `.knowledge/architecture/system-architecture.md` - The system as built
- `.knowledge/reference/planned-api.md` - Intended REST API, not built
- `.devspark.work/` - Temporary specs, plans and notes
- `.archive/` - Retired documents; do not rely on them

## Technology Stack

- **Site** (`site/`): React, TypeScript, Vite, Tailwind CSS, React Router; published by GitHub Pages on every push to `main`
- **Pipeline** (`scripts/`): Python 3.11+
- **Tests** (`tests/`): pytest

## Before Committing

```bash
python scripts/validation/validate-json.py
python -m pytest tests -q
cd site && npm run build
```

Everything under `data/` is published with the site, except what `site/scripts/sync-data.mjs` excludes.
