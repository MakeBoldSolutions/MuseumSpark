---
id: ps-009
title: Scores from users
status: complete
order: 30
depends_on: []
blockers: []
delivery: ["Commit 557d9f1 on 005-work-ps-009-scores-from"]
---

# ps-009: Scores from users

## Outcome

Users, the people with an account, update museum scores with a CSV file. They become a source of scores, as language
models are today. This starts to close the "Trust in scores" gap.

## Current Reality

Scores have two sources today, and one formula turns them into the priority score:

| Source | How it gets in | Which one counts |
|---|---|---|
| The owner's planner spreadsheet | A script matches its rows to museums. 453 museums have values from it | First |
| Language models | A script checks each value against the allowed levels, and skips museums that have a score. 390 museums | When the owner gave no value |

- 355 of 625 art museums have a priority score, and 131 of those have no value for historical art.
- Known paintings can raise an art strength, but not one the owner gave.
- A record says "assistant", "manual" or "hybrid" for who scored it, not which person.
- Accounts exist in ApiSpark, and an administrator approves each one. Nothing takes scores or files from users.

## Scope and Independence

In scope, in this order:

1. A CSV template with the same values a language model gives: art strengths, historical context, exhibitions, collection and
   reputation, with the reason and how the user knows
2. A script that loads a file which a user sent to the owner, as one does for the planner spreadsheet today. It shows which rows match
   a museum, which do not, what is wrong with a value, and what would change, before it changes anything
3. User scores as a source of their own. For each value the order is: the owner, then users, then language models. The owner can undo
   one score or everything from one user
4. The museum's page says whether a score comes from the owner, a user or a language model

Out of scope: an upload page (ps-011), a form to score one museum on its page, scores from visitors without an account, a separate role for people who may score, votes and public ratings (see the Vision), changing the formula, setting the priority score
directly, and using private notes.

It ships alone, depends on no trip work, and needs no server.

## Future Health

- Keep each source's values apart, as the planner values are today. Then taking one away brings back the next one, and a new run of
  one source never erases another.
- Keep the checks apart from the script, so an upload page can use the same ones.
- The formula stays the same for every source, so the owner's scoring rules stay authoritative.
- An empty cell means "no opinion" and never clears a value.
- Match rows by museum ID. A name alone can fit several museums, so the user confirms the match.
- A file is data from outside: limit its size and rows, show its text as text, and make sure that an export cannot run as a formula in a
  spreadsheet.
- Sending a corrected file replaces that user's values, and does not add them twice.
- Scores must reach the state files in the repository, which are the source of truth, with who, when and why.
- Private notes are never used or sent. Update the privacy page: scores are public, unlike notes.

## Dependencies and Decisions

- Decided: every user can update scores, also with a CSV file, in the way language models do. Having an account is enough. Basis:
  owner, 2026-12-31. This replaces public suggestions, and approval of each score.
- Decided: only a very small group of vetted people get an account. That approval is what protects the scores. Basis: owner, 2026-12-31.
- Decided: scores are separate from private notes. Basis: owner, 2026-12-31.
- Decided: the owner's own values come before those of users. Basis: owner, 2026-12-31.
- Decided: when two users disagree, both values are kept and neither counts until the owner chooses. Basis: owner, 2026-12-31.
- Decided: a user appears in public only as "user-1", "user-2" and so on. Basis: owner, 2026-12-31.
- Decided: users' scores can give a museum its first priority score, once every value the formula needs is there. Basis: owner,
  2026-12-31.
- Decided: users get the same instructions for each level as the language models. Basis: owner, 2026-12-31.
- Decided: the upload page is a separate item, ps-011. Basis: owner, 2026-12-31.

## Completion Expectations

- A user updates many museums with one file, and the site shows the new scores after its next build.
- A file with unknown museums, wrong values or repeated rows says so before anything changes.
- A user's score is used instead of a language model's, never instead of the owner's, and stays when the language models or the weekly refresh run again.
- Taking back a user's scores brings back the scores from before.
- It teaches how often users and language models disagree, and where.
