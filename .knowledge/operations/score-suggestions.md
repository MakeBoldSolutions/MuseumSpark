---
id: score-suggestions
type: operations-runbook
title: Score Suggestions (Phase 1.96)
source_of_truth:
  - scripts/phases/phase1_96_score_suggestions.py
  - scripts/phases/museum_questions.py
appliesTo:
  - scripts/phases/phase1_96_score_suggestions.py
  - scripts/phases/museum_questions.py
  - scripts/sources/score-suggestions/**
---

# Score Suggestions

A small language model on the owner's computer suggests scores for art museums without a priority score. The owner accepts or refuses each
museum. Nothing on the site changes before that.

The suggestions are rough. In the test against the owner's scores, all seven scores were closer than a guess, and 56% of museums got the owner's
tier. The model is not good enough to point at wrong scores.

## Steps

```bash
# 1. Start the model. It listens on this computer only
llama-server -m Qwen3.5-4B-Q4_K_M.gguf --host 127.0.0.1 --port 8099 -c 8192 -np 2

# 2. Ask it. About 8 seconds for each museum. After a stop, run it again: it continues
python scripts/phases/phase1_96_score_suggestions.py ask

# 3. Make the list, with the best museums first
python scripts/phases/phase1_96_score_suggestions.py list --out reports/score-suggestions.csv

# 4. Decide in the list, check it, then save it
python scripts/phases/phase1_96_score_suggestions.py decide reports/score-suggestions.csv
python scripts/phases/phase1_96_score_suggestions.py decide reports/score-suggestions.csv --save
```

Then commit and push. In Excel, save the list as "CSV UTF-8".

## Deciding

Fill in `decision` for as many museums as you like: `accept` or `refuse`. Empty means that the museum waits. One error stops the whole file.

- Change a score, and it counts as the owner's. Empty a score to leave it out.
- `already_given` has scores that are not suggested, because someone or another AI gave them. Fill in such a score to overrule it.
- `less_sure` names scores that are close to the limit between two steps. In the test those were further from the owner's.
- `model_says_yes` is what the model believes about the museum. It can be wrong.

Each time, the script shows how many suggestions were kept, changed and left out. That says how good the model is.

## Taking decisions back

```bash
python scripts/phases/phase1_96_score_suggestions.py undo MUSEUM_ID --save
python scripts/phases/phase1_96_score_suggestions.py undo --everything --save
```

The scores from before count again. After changing `decisions.csv` by hand, run `apply --save`.

## Order of scores

The owner's spreadsheet, then what the owner changed in the list, then users, then the main language model, then accepted suggestions. An
accepted score is shown on the site as "Scored by AI".

## Getting the model

- [llama.cpp](https://github.com/ggml-org/llama.cpp/releases), version b13875 or later, for the processor
- [Qwen3.5-4B-Q4_K_M.gguf](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF), 2.7 GB. Keep it outside the repository

The script refuses another model. Another model, question or rule has to pass the test against the owner's scores first, with museums that were
not used in a test before. A test in `tests/test_score_suggestions.py` fails when the questions or rules change.

## Where it is kept

In `scripts/sources/score-suggestions/`, all public:

- `suggestions.json`: the answers and suggested scores
- `decisions.csv`: what the owner decided. The museum records follow from it, in `suggested_scores`
- `rules.json`: how answers become scores

## When a museum is renamed or removed

A decision about a museum ID that no longer exists makes the tests fail, and the weekly refresh waits. The message names the museum. Correct the
ID in `decisions.csv` or delete the row, then run `apply --save`.
