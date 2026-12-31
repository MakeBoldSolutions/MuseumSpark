---
id: user-scores
type: operations-runbook
title: Scores from Users (Phase 1.95)
source_of_truth:
  - scripts/phases/phase1_95_user_scores.py
  - data/rubrics/
appliesTo:
  - scripts/phases/phase1_95_user_scores.py
  - scripts/phases/rubrics.py
  - data/rubrics/**
  - scripts/sources/user-scores/**
---

# Scores from Users

A user, someone with an account, scores museums in a CSV file and sends it to the owner. The owner checks and saves it with
`phase1_95_user_scores.py`. Users do not send files through the site.

For each score the order is: the owner's spreadsheet, then users, then a language model. A [suggestion](score-suggestions.md) that the owner
accepted comes last, and one that the owner changed counts as the owner's. The formula is the same for all.

## Rubrics

A rubric is the set of rules for one score. Each of the eight has a file in `data/rubrics/`, named after its field. The prompt for the language
model, the instructions for users and `/roadmap/scoring` come from these files, so **change a rule there and nowhere else**.

- The [requirements](../reference/product-requirements.md), section 4, are the owner's full text and come first. A test compares the steps.
- Other words in a rubric change the prompt, and can change the scores that a model gives. A test then fails until someone has checked that.
- An example must have that score from the owner. A test fails when the owner's score changes: choose another example.
- The priority formula does not read these files. `collection_based_strength` has a rubric, but it is not in the formula and users do not get it.
- The questions for the small model are apart, because its rules use all answers for every score. See [score suggestions](score-suggestions.md).

## Steps

```bash
# 1. Make the file and the instructions for one rubric, and send both to the user. Without --rubric the file has all seven scores.
#    --state CA for one state, --all also for museums the owner scored
python scripts/phases/phase1_95_user_scores.py template --rubric hat_strength --out reports/for-users

# 2. Check the file that comes back. This changes nothing
python scripts/phases/phase1_95_user_scores.py load path/to/file.csv --user user-1

# 3. Save it. This also validates the records and rebuilds the lists for the site
python scripts/phases/phase1_95_user_scores.py load path/to/file.csv --user user-1 --save
```

Then commit and push. `--user` is a label. Keep the list of who is who outside the repository, because the repository is public.

One error stops the whole file. A new file replaces what the same user gave before on the rubrics that have a column in
it, so it has to be complete for those. Scores on other rubrics stay. A file with all seven columns replaces everything, also where a column is empty.

## When users disagree

None of their scores counts, and the script shows the command to choose one. The choice is about the user, not the number: if that
user later sends another score, that one counts. Choices are in `choices.csv`.

```bash
python scripts/phases/phase1_95_user_scores.py choose MUSEUM_ID hat_strength user-2 --save
```

## Taking scores back

```bash
python scripts/phases/phase1_95_user_scores.py remove user-1 --save
python scripts/phases/phase1_95_user_scores.py remove user-1 --rubric hat_strength --save
python scripts/phases/phase1_95_user_scores.py remove user-1 --museum MUSEUM_ID --save
```

The scores from before count again. After changing a saved file by hand, run `apply --save`.

## Where it is kept

- `scripts/sources/user-scores/user-1/hat_strength.csv` and so on: the source. Public, with each reason and how the user knows.
- `user_scores` in a museum's record: what may count. `user_scores_given`: everything, with who, when and why. Do not edit these.
- `scored_by`, `score_notes` and `score_last_verified` in a record are only about the scores by a language model.

## Limits

- Only art museums get scores.
- A first priority score needs an art strength, a reputation level and a collection level.
- Known paintings raise a score by a language model, not one by a person. "My ranking" still uses the number of paintings when that
  gives a higher level, for every source.
- The filters and the download on the Browse page show the scores by a language model.
