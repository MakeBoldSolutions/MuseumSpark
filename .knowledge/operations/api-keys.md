---
id: api-keys
type: operations-runbook
title: API Keys
source_of_truth:
  - .env.example
  - scripts/phases/phase0_identity.py
  - scripts/phases/phase2_scoring_impl.py
  - scripts/phases/phase2_5_content.py
---

# API Keys

Only the enrichment pipeline needs keys; the site needs none. Copy `.env.example` to `.env` and fill in the
keys you need. `.env` is ignored by Git.

| Variable | Used by | Get it from |
|---|---|---|
| `GOOGLE_MAPS_API_KEY` | Phase 0 | [Google Cloud console](https://console.cloud.google.com/apis/credentials): enable Places API and Geocoding API, and restrict the key to them |
| `OPENAI_API_KEY` | Phases 2 and 2.5 | [OpenAI](https://platform.openai.com/api-keys) |
| `ANTHROPIC_API_KEY` | Phases 2 and 2.5, as the alternative provider | [Anthropic](https://console.anthropic.com/settings/keys) |

`.env.example` also lists `YELP_API_KEY`, but no script reads it.

These services charge for use. Check their current prices, and try one state with `--dry-run` first.
