---
id: ps-013
title: A scoring rubric that people can read and change
status: proposed
order: 90
depends_on: [ps-012]
blockers: []
delivery: []
---

# ps-013: A scoring rubric that people can read and change

## Outcome

The rules for scoring a museum are one rubric that everyone can read. A visitor can change it for themselves, and their own ranking follows.
The scores that everyone else sees stay the same.

## Current Reality

- The rules are in several places: the instructions for the language model, the text that users get with the CSV template, the formula, and
  the methodology page.
- "Rank museums your way" already has sliders, styles and a link to share. It works without an account and keeps the rules in the browser. It
  changes how much each score counts, not how a score is made.
- ps-012 asks small questions about each museum, such as "Is modern art a main strength of its collection?". Fixed rules turn the answers
  into scores.

## Scope and Independence

1. **One rubric file** with each score, what its steps mean, the questions behind it, and which questions belong to each type of museum. The
   model's prompts, the users' instructions and the methodology page all come from it
2. **The rubric on the site**, in plain words, with an example museum for each step
3. **"My rubric"**: a visitor says how much each question counts. It adds to the sliders that exist, and it keeps their private ranking only

The first part can be delivered alone.

Out of scope: a visitor's own rubric changing public scores, questions in a visitor's own words (the model would have to read every museum
again), and changing the owner's formula.

## Future Health

- One place for the rules means that the model, the users and the site cannot drift apart.
- Changing a question or a rule means that the model takes the test of ps-012 again.
- A ranking by someone's own rubric must never look like the public one.

## Dependencies and Decisions

- Decided: a personal rubric changes only that person's ranking. Basis: owner, 2026-12-31.
- Decided: people can configure how museums are scored, and the site calls it the scoring rubric. Basis: owner, 2026-12-31.
- Open: is it for every visitor or only for users with an account? Recommended: every visitor, in the browser, like the sliders today.
- Open: may the answers of the model be public? They are guesses, so the site would have to say so.

## Completion Expectations

- The prompts, the users' instructions and the methodology page show the same rules, and a test fails when they do not.
- With no personal rubric, no score, tier or ranking changes.
- A changed rubric shows its effect at once, says that it is personal, and has a way back.
