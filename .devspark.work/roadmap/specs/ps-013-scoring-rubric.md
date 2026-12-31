---
id: ps-013
title: Rubrics, one set of rules for each score
status: proposed
order: 90
depends_on: [ps-012]
blockers: []
delivery: []
---

# ps-013: Rubrics, one set of rules for each score

## Outcome

A rubric is the set of rules for one score, such as "Impressionist art, 0 to 5". A museum is scored on one rubric at a time. Users make,
change and retire rubrics, and everyone can read the rules behind each score.

## Current Reality

- There are seven scores: Impressionist art, modern art, historical art, historical context, exhibitions, reputation and collection size. Their rules
  are in several places: the instructions for the language model, the text that users get with the CSV template, the questions for the small
  model, and the methodology page.
- The list of seven is written into the scripts, so a new score needs a developer.
- Models and users score a museum on all seven at once.
- The small model failed with one long prompt for all seven scores. It passed with small questions about each museum.
- "Rank museums your way" makes a slider from every score in `site/scripts/ranking-signals.mjs`. A score known for fewer than 100 museums stays
  hidden.
- "All museums" sorts by priority score, name, reputation and collection size only.

## Scope and Independence

1. **A file for each rubric**: its name, what it measures, what each step means with an example museum, the small questions behind it, and its
   version. Today's seven scores become the first seven rubrics, with the same rules and the same results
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
- Open: does everyone see the scores of a rubric that a user made? Recommended: yes, as a score and slider of its own, with a label that says who
  made the rules: the owner or "user-1".
- Open: may a user change one of the first seven rubrics? They feed the priority score. Recommended: users suggest, and the owner decides.
- Open: may the small model score a new rubric? It must first pass a test against scores by a person, and a new rubric has none. Recommended:
  the person who makes the rubric scores about 40 museums, and the model takes the test on those.

## Completion Expectations

- With only the first seven rubrics, no score, tier or ranking changes.
- The prompts, the users' instructions and the methodology page show the same rules, and a test fails when they do not.
- A new rubric with scores for 100 museums shows in "My ranking" and "All museums" without a change to the code. The museum page shows a score from
  the first museum on.
- A museum without a score on a rubric says so, and is not treated as a 0.
- One rubric can be scored, corrected or taken away without touching the others.
