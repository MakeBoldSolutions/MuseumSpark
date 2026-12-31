---
id: ps-012
title: Score suggestions from a small model of our own
status: complete
order: 80
depends_on: [ps-009]
blockers: []
delivery: ["Commit 842451b on 007-work-ps-012-score-suggestions"]
---

# ps-012: Score suggestions from a small model of our own

## Outcome

A small model of our own suggests scores for art museums that have none. The owner decides about each one. This helps to close the "Trust in scores" gap at no cost for each museum.

## Current Reality

- 270 of 625 art museums have no priority score. 204 of those have a description that is long enough.
- A small model passed the test for suggesting scores on 2026-12-31, with small Yes/No questions and fixed rules: 7 of 7 scores on 94 museums
  that were not used before. With one long prompt it had failed.
- It failed as a check of existing scores: it caught 62% of the wrong ones, with a false alarm in 18% of museums.
- Its suggestions are rough. The tier is the same as the owner's for 56% of museums.
- The 204 museums take about 25 minutes on the owner's computer.
- The weekly refresh may not use language models, and its container is too small.
- The numbers, the pass marks, the test and the way to run it are in
  [the research note](../../../research/local-model-scoring/README.md).

## Scope and Independence

**The analysis is done** for the small model. Only suggesting scores passed, so only that is built.

1. A script that asks the questions for museums without a score, on the owner's computer
2. A list for the owner: the museum, each suggested score, how sure the model is, and the answers behind it
3. A way to accept, change or refuse. Only what the owner accepts reaches the museum records

Out of scope: a container on the server, because the work is small enough for the owner's computer. Pointing at wrong scores, until a model
passes that test; Gemma 4 26B is the next candidate, and the owner has to start it. Also out: publishing without the owner, changing the formula or the order of sources, checking uploaded files (ps-011), and sending text
to another company.

## Future Health

- Never put the model's port on the internet.
- An accepted suggestion says that a model made it, and which one. It never replaces a score by the owner or a user.
- A new model, new questions or new rules take the test again before they are used. That needs museums that were not in the first final test.
- Text from descriptions is data. It must not be able to change what the script does.

## Dependencies and Decisions

- Decided: a model may only suggest and flag, and only after it passes a test against the owner's scores. Basis: owner, 2026-12-31.
- Decided: small questions that a frontier model writes, and different ones by type of museum where that helps. Basis: owner, 2026-12-31.
- Decided: pass marks are set before a test. Basis: owner, 2026-12-31.
- Decided: the owner sees the list as a CSV file. Basis: the recommendation here, 2026-12-31.
- Decided: an accepted suggestion counts as a score by AI, and one that the owner changed counts as the owner's. Basis: the recommendation here, 2026-12-31.
- Decided: known paintings are an input, and different rules by type of museum are not used. Basis: the test of 2026-12-31.

## Completion Expectations

- One run gives the owner a list, and nothing on the site changes until the owner accepts something.
- The weekly refresh works as before.
- Accepted and refused suggestions show how often the model is right.
