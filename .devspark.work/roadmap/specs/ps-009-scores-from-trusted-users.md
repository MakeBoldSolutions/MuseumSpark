---
id: ps-009
title: Scores from trusted users
status: proposed
order: 60
depends_on: []
blockers: []
delivery: []
---

# ps-009: Scores from trusted users

## Outcome

People the owner trusts update museum scores, one museum at a time or with a CSV file. They become a source of scores, as language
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
- Accounts exist in ApiSpark, and an administrator approves each one. Nothing marks a user as trusted, and nothing takes scores or
  files from users.

## Scope and Independence

In scope, in this order:

1. The owner marks a user as trusted, and can take that back. Only trusted users can send scores
2. A form on a museum's page for the same values a language model gives: art strengths, historical context, exhibitions, collection
   and reputation, with the reason and how they know
3. A CSV file with scores for many museums: a template to download, and a preview before sending. The preview shows which rows match a
   museum, which do not, what is wrong with a value, and what would change
4. Trusted scores as a source of their own. For each value the order is: the owner, then trusted users, then language models
5. The update itself: automatic checks, then the formula, without the owner approving each museum. The owner sees what changed, and
   can undo one score or everything from one user
6. The museum's page says whether a score comes from the owner, a trusted user or a language model

Out of scope: scores from the public, votes and public ratings (see the Vision), changing the formula, setting the priority score
directly, and using private notes.

It ships alone and depends on no trip work. If it proves too large, the CSV file with points 4 to 6 is complete without the form.

## Future Health

- Keep each source's values apart, as the planner values are today. Then taking one away brings back the next one, and a new run of
  one source never erases another.
- The formula stays the same for every source, so the owner's scoring rules stay authoritative.
- An empty cell means "no opinion" and never clears a value.
- Match rows by museum ID. A name alone can fit several museums, so the user confirms the match.
- An update that changes unusually many museums waits for the owner, as in the weekly refresh.
- A file is data from outside: limit its size and rows, show its text as text, and make sure that an export cannot run as a formula in a
  spreadsheet.
- Sending a corrected file replaces that user's values, and does not add them twice.
- Scores must reach the state files in the repository, which are the source of truth, with who, when and why.
- Private notes are never used or sent. Update the privacy page: scores are public, unlike notes.

## Dependencies and Decisions

- Decided: trusted users can update scores, also with a CSV file, in the way language models do. Basis: owner, 2026-12-31. This
  replaces public suggestions, and approval of each score.
- Decided: scores are separate from private notes. Basis: owner, 2026-12-31.
- To confirm: the owner's own values come before those of trusted users. Recommended, because the Vision makes the owner's scoring
  rules authoritative and planner values already come first.
- Open: what makes a user trusted? Recommended: the owner marks them by hand, because there are few.
- Open: what if two trusted users disagree? Recommended: keep both, use neither until the owner chooses, and say so to the owner.
- Open: is a trusted user named in public, or only as "a trusted user"? The museum data is public. Decide before the first update.
- Open: do trusted users need instructions for each level? Recommended: yes, the same ones the language models get.

## Completion Expectations

- A trusted user updates one museum with the form and many with a file, and the site shows the new scores after its next build.
  Another user cannot.
- A file with unknown museums, wrong values or repeated rows says so before anything is sent.
- A trusted score is used instead of a language model's, and stays when the language models or the weekly refresh run again.
- Taking back a user's scores brings back the scores from before.
- It teaches how often trusted users and language models disagree, and where.
