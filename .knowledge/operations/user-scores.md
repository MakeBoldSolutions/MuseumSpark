---
id: user-scores
type: operations-runbook
title: Scores and Rubrics from Users (Phases 1.94 and 1.95)
source_of_truth:
  - scripts/phases/phase1_94_user_rubrics.py
  - scripts/phases/phase1_95_user_scores.py
  - data/rubrics/
appliesTo:
  - scripts/phases/phase1_94_user_rubrics.py
  - scripts/phases/phase1_95_user_scores.py
  - scripts/phases/rubrics.py
  - data/rubrics/**
  - scripts/sources/user-scores/**
---

# Scores and Rubrics from Users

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

## Rubrics that users make

A user can write the rules for a score of their own, such as gardens. Everyone sees it once the owner has saved it, with a label such as "Rules by
user-1". It goes from 0 to 5 and is for art museums. **Its scores never change a priority score, and its text never goes into a prompt.**

```bash
# 1. Make the form and the instructions, and send both to the user. --rubric extra_gardens fills in the rules of today, to change them
python scripts/phases/phase1_94_user_rubrics.py template --out reports/for-users

# 2. Check the form that comes back, then save it. You choose the ID. It starts with extra_ and never changes
python scripts/phases/phase1_94_user_rubrics.py load path/to/form.csv --rubric extra_gardens --user user-1
python scripts/phases/phase1_94_user_rubrics.py load path/to/form.csv --rubric extra_gardens --user user-1 --save

# 3. Score museums on it with the steps below and --rubric extra_gardens

python scripts/phases/phase1_94_user_rubrics.py list
python scripts/phases/phase1_94_user_rubrics.py retire extra_gardens --save
python scripts/phases/phase1_94_user_rubrics.py restore extra_gardens --save
```

- Only the user who made it changes or retires it, and the owner (`--user owner`). The script checks this for changes. For `retire`, the owner has to.
- Users do not change the first eight rubrics, because seven of them feed the priority score. They can suggest a change to the owner.
- **Other rules give a new version**, and another name or example does not. Scores from before still count, and the museum page says "Scored with older
  rules". A row in a later file that did not change keeps its old version, because we do not know that the user looked again. To say so, the user
  writes it in the source, such as "Visited again in May 2027".
- A retired rubric is off every page. Its scores stay in the saved files and come back with it. `remove` deletes a rubric, and only one without scores.
- The museum page shows a score from the first museum on, and "All museums" can filter and sort by it. "My ranking" has a slider from 100 museums on.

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
- `data/rubrics/users/extra_gardens.json` and so on: the rubrics by users. They are not in `data/rubrics/` itself, because every file there goes into the prompt.
- `extra_scores` in a museum's record: the scores on those, with who, when, why and the version of the rules.
- `user_scores` in a museum's record: what may count. `user_scores_given`: everything, with who, when and why. Do not edit these.
- `scored_by`, `score_notes` and `score_last_verified` in a record are only about the scores by a language model.

## Limits

- Only art museums get scores.
- A first priority score needs an art strength, a reputation level and a collection level.
- Known paintings raise a score by a language model, not one by a person. "My ranking" still uses the number of paintings when that
  gives a higher level, for every source.
- In "All museums", "Find by a score" uses the score that counts. The other columns and the download show the scores by a language model.
- No model scores a rubric by a user. It would first need a test against scores by a person.
