---
id: ps-013
title: Rubrics, one set of rules for each score
status: active
order: 90
depends_on: [ps-012]
blockers: []
delivery: ["First part: commit 8bc8f41 on 009-work-ps-013-rubrics", "Second part: commit 489493e on 014-work-ps-013-user-rubrics"]
---

# ps-013: Rubrics, one set of rules for each score

## Outcome

A rubric is the set of rules for one score, such as "Impressionist art, 0 to 5". A museum is scored on one rubric at a time. Users make,
change and retire rubrics, and everyone can read the rules behind each score.

## Current Reality

- Parts 1 and 2 are built, and so is part 3 for users' CSV files (commit 8bc8f41). Eight scores have a rubric in `data/rubrics/`. The eighth, "strength of the
  whole collection", is not in the priority formula, and users do not score it.
- The prompt for the main language model, the users' instructions and the methodology page come from these files. Museum pages link to them.
- Parts 4 and 5 are built too (commit 489493e). A user writes a rubric in a form, and a script checks it. Its scores are on museum pages, in "All museums",
  and in "My ranking" from 100 museums on. Each score by a user keeps the version of its rules. No user has made a rubric yet.
- Still open: a model that scores one new rubric, and the rubric version on scores by the main language model.
- The main language model still scores a museum on all scores at once.
- The small model uses all 25 of its answers for every score, so its questions stay one shared set and are not in the rubric files. A new rubric
  needs questions and a test of its own.
- "Rank museums your way" makes a slider from every score in `site/scripts/ranking-signals.mjs`. A score known for fewer than 100 museums stays
  hidden.
- "All museums" can sort and filter by each of the first seven scores, and by those of users.

## Scope and Independence

1. **A file for each rubric**: its name, what it measures, what each step means with an example museum, and its
   version. Today's scores become the first rubrics, with the same rules and the same results
2. **One place for the rules**: the prompts, the users' instructions and the methodology page all come from these files
3. **Scoring on one rubric at a time**: a CSV file or a run of the model covers one rubric, for as many museums as wanted
4. **New rubrics without a developer**: a script checks a new or changed rubric and shows what it affects
5. **Scores in Explore**: once museums are scored on a rubric, visitors use that score as they use today's: a slider in "My ranking", a way to sort
   and filter "All museums", and a line on the museum page that says who gave it

Parts 1 and 2 can be delivered alone, and must come first.

Out of scope: managing rubrics on the site (ps-014), changing the owner's priority formula, a rubric that only one visitor sees, and one that
visitors without an account make.

## Future Health

- One place for the rules means that the models, the users and the site cannot drift apart.
- A score says which rubric and which version it was made with. After a change to the rules, older scores count until they are made again, and
  the site can say that they are older.
- A rubric that is taken away keeps its scores in the files, so that it can come back.
- The text of a rubric comes from a person and goes into a prompt. It is data: it must not be able to change what a script does.
- Many similar rubrics make the ranking page hard to use. Show a few, and the rest on request.

## Dependencies and Decisions

- Decided: each rubric is a single score, a museum is scored on one rubric at a time, and users manage the rubrics. Basis: owner, 2026-12-31. This
  replaces the plan for one rubric with all the rules, which visitors change for their own ranking.
- Decided: users are the people with an account. Visitors without one read the rubrics and move the sliders. Basis: the vision.
- Decided: scores from a rubric are used in Explore, as today's scores are. Basis: owner, 2026-12-31.
- Decided: the priority formula stays the owner's and uses the same seven scores. Basis: the vision.
- Decided: everyone sees the scores of a rubric that a user made, once the owner has saved it, with a label that says who made the rules. Basis:
  default of the second part, 2027-01-02.
- Decided: users do not change the first seven rubrics, because those feed the priority score. They suggest, and the owner decides. A user's own
  rubric is changed by that user or the owner. Basis: default of the second part, 2027-01-02.
- Decided: new rubrics are for art museums. Basis: the vision.
- Open: may the small model score a new rubric? It must first pass a test against scores by a person, and a new rubric has none. Recommended:
  the person who makes the rubric scores about 40 museums, and the model takes the test on those.

## Completion Expectations

- With only the first seven rubrics, no score, tier or ranking changes.
- The prompts, the users' instructions and the methodology page show the same rules, and a test fails when they do not.
- A new rubric with scores for 100 museums shows in "My ranking" and "All museums" without a change to the code. The museum page shows a score from
  the first museum on.
- A museum without a score on a rubric says so, and is not treated as a 0.
- One rubric can be scored, corrected or taken away without touching the others.
