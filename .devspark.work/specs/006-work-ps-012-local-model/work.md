# Small questions for a small model

**Status**: Complete

## Intended outcome

We know whether a small model can suggest or check museum scores when it gets a series of small questions instead of one long prompt. The
roadmap and vision describe this approach and the scoring rubric.

## Acceptance evidence

1. Each question asks one thing and has one short answer. The model's certainty is kept.
2. The rules are set with the 120 tuning museums only. The other museums are used once, after the rules are fixed.
3. The pass marks are those of the first test, unchanged. The result is written in the research note, also when it is a failure.
4. The vision, ps-012 and ps-013 say what was decided and what is still open.
5. The roadmap check passes, and nothing in the site, the data or the pipeline changes.

## Material exclusions

A container, suggestions for the owner, any change to museum scores, the rubric itself (ps-013), and a test of a larger model.

## Operating assumptions

- The test runs on the owner's computer with llama.cpp. The server is not needed.
- Descriptions can be wrong or praise too much, so the model can be too.

## Material Decisions

- **A series of small questions, written by a frontier model.** Basis: owner, 2026-12-31.
- **Yes or No, not a scale of letters.** Basis: a try with 4 museums, where letters leaned high even for a place without a collection.
- **One scale for all types of museum.** The type is a set of questions, and the rules use the answers. Basis: scores must stay comparable.
- **A personal rubric never changes public scores.** Basis: owner, 2026-12-31.

Domain invariant: a model never changes a score by itself.

Architectural constraint: this is research. Nothing here is imported by the site or the pipeline.

## Starting points

`.devspark.work/research/local-model-scoring/`: `steps.py` asks, `rules.py` makes scores, `mark.py` marks them.

## Verification

- `rules.py check` on the tuning museums, then `mark.py`
- `steps.py final` once, `rules.py score`, then `mark.py`
- The DevSpark roadmap check

## Unresolved blockers

None.

## Implementation status

Done. The final test ran once, on 94 museums, after the rules were fixed. Suggesting scores passed with 7 of 7. Finding wrong scores failed: 62%
caught of the 70% needed, and false alarms in 18% of museums instead of at most 10%.

Not done: a larger model was not tested, and no suggestions were made for museums without a score.

## Next useful action

The owner decides whether ps-012 starts: a list of suggestions for the 204 museums.

## Spec disposition

- ps: ps-012
- closes_ps: none. ps-012 stays open for its next step.
