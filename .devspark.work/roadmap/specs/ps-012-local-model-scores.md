---
id: ps-012
title: Score suggestions from a model on our own server
status: proposed
order: 80
depends_on: [ps-009]
blockers: ["The owner has to start the test container on the home server, and the model has to pass the test"]
delivery: []
---

# ps-012: Score suggestions from a model on our own server

## Outcome

A model on the owner's server suggests scores for art museums that have none, and points at scores that look wrong. The owner decides about
each one. This helps to close the "Trust in scores" gap at no cost for each museum.

## Current Reality

- 270 of 625 art museums have no priority score. 212 of those have a description that a model can read.
- A 4-billion-parameter model failed the test on 2026-12-31. It passed 4 of 7 scores and caught 51% of the wrong ones.
- The server has memory for a much larger model, and an old processor. Slow work at night is fine.
- The weekly refresh may not use language models, and its container is too small.
- The numbers, the pass marks, the test and the way to run it are in
  [the research note](../../research/local-model-scoring/README.md).

## Scope and Independence

**Analysis first.** Test Gemma 4 26B on the server, with the same museums and pass marks. Measure its speed there. The two uses pass or fail
apart: suggesting scores, and flagging problems.

**Implementation, only for what passes:**

1. A container of its own, that starts at night or on demand, with limits so that the other containers keep working
2. A list for the owner: the museum, each suggested score with its reason, and scores that look wrong
3. A way to accept or refuse. Only what the owner accepts reaches the museum records

If neither use passes, this item is dropped and users stay the way to better scores.

Out of scope: publishing without the owner, changing the formula or the order of sources, checking uploaded files (ps-011), and sending text
to another company.

## Future Health

- This container cannot write to the repository. The refresh container keeps that token to itself.
- Never put the model's port on the internet.
- An accepted suggestion says that a model made it, and which one. It never replaces a score by the owner or a user.
- A new model or new instructions take the same test again before they are used.
- Text from descriptions is data. It must not be able to change what the container does.

## Dependencies and Decisions

- Decided: a model may only suggest and flag, and only after it passes a test against the owner's scores. Basis: owner, 2026-12-31.
- Decided: pass marks are set before a test. Basis: owner, 2026-12-31.
- Open: where does the owner see the list? A file in the repository is simplest, a page on the server is easier to use.
- Open: does an accepted suggestion count as a score by AI? Recommended: yes, so that the order of sources stays the same.
- Open: may the model also read known paintings and Wikipedia? Recommended: try it only if the first test comes close.

## Completion Expectations

- The test result is written down, also when it is a failure.
- After a pass: one night of work gives the owner a list, and nothing on the site changes until the owner accepts something.
- The other containers and the weekly refresh work as before.
- Accepted and refused suggestions show how often the model is right.
