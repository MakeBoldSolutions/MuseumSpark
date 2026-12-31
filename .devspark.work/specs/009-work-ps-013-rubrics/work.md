# Rubrics: one set of rules for each score

**Status**: Complete

## Intended outcome

Every score has a rubric that people can read, and users score museums on one rubric at a time. This is the first of two parts of ps-013. It
covers the scores that exist. New rubrics, and their scores in Explore, are the second part.

1. **A file for each rubric**: name, what it measures, what counts and what does not, what each step means, an example museum for each step, and a
   version
2. **One place for the rules**: the prompt for the main language model, the users' instructions and the methodology page come from these files
3. **One rubric at a time**: the owner makes a CSV file and instructions for one rubric. Loading the answers changes that rubric only
4. **Easy to find**: each score on a museum page links to its rubric

## Acceptance evidence

1. The eight scores have a file. A test fails when a step is missing, when an example does not have that score from the owner, or when an ID does
   not exist.
2. The prompt has the same words as before. A test compares it with a stored copy, and only spaces and line breaks may differ.
3. The rules on the methodology page come from the files. Another test finds no second copy of the step texts in the site's code.
4. `template --rubric hat_strength` makes a file with one score column and the instructions for that rubric only.
5. Loading that file replaces only what the same user gave on that rubric. The user's scores on other rubrics stay, with their own reasons.
6. Taking back, choosing between users, and undo work for each rubric. A file with all seven scores, as today, still works.
7. The priority scores, tiers, rankings and the 204 suggestions do not change. A comparison before and after shows it.
8. The owner's document `product-requirements.md` and the files agree on the steps and their names. A test compares them.
9. It works at 360 pixels and with a keyboard. Python tests, data validation, site tests, lint and `npm run build` pass.

## Material exclusions

New or changed rubrics by users, scores from new rubrics in Explore, a model that scores one new rubric, a version on each score, managing rubrics
on the site (ps-014), and any change to the formula, the rules or the scores.

## What we found

Checked on 2026-12-31 at `c4aba5a`. Three things differ from ps-013.

- **There are eight scores, not seven.** "Collection-based strength" also has rules and is shown for 318 museums. The priority formula does not use
  it, and users do not get it.
- **The small model's questions do not belong to one score.** Its rules use all 25 answers for every score. So its questions stay one shared set, and
  a rubric file does not hold them. A new rubric would need questions and a test of its own.
- **The rules are written three times, not four.** They are in the requirements document, in the prompt, and on the methodology page. The users'
  instructions are already cut out of the prompt. The three texts say the same in different words.

Also useful:

- The owner's scores cover every step of the seven rubrics, so each step can have a real example. The rarest is 5 for Impressionist art, with 3
  museums. "Collection-based strength" has no scores by the owner.
- No user has sent a file yet, so the way they are saved can change without moving old data.

## Material Decisions

- **Two parts, and this is the first.** Basis: ps-013 says that the first two parts must come first. Scoring one rubric at a time is added, because it
  is the heart of the owner's vision and needs no new kind of score.
- **The words of the prompt stay the same.** Another wording could give other scores, and that needs a test. Basis: vision, "A new model may suggest
  scores only after a test".
- **The files are in `data/rubrics/`, one JSON file for each.** The site, the scripts and visitors can then read the same file. Everything in
  `data/` is public, and the rules already are. Basis: the constitution, "Data-First Architecture".
- **A rubric's ID is the name of its field**, such as `hat_strength`. Basis: routine choice. Records, tests and saved files use these names.
- **Saved scores are kept by user and rubric**, each with its own reason and source. Basis: criterion 5.
- **Examples come from the owner's scores**, with a well-known museum where there is one. The owner can change them. Basis: ps-013.

Domain invariant: a rubric gives a museum one score. Scoring, correcting or removing it never changes a score on another rubric.

Architectural constraint: each rule is written in one place, and shipped code does not hold a copy. The formula stays in code and does not read which
rubrics exist.

## Starting points

- `scripts/phases/phase2_scoring_impl.py`: `SCORING_SYSTEM_PROMPT` has the definitions between the general rules and the response format. `LEVELS`
  and `STRENGTHS` list the scores
- `scripts/phases/phase1_95_user_scores.py`: `instructions()` cuts the prompt, `COLUMNS`, `check_file`, `read_saved`, `combine`, `choose`, `make_template`
- `site/src/pages/ScoringMethodologyPage.tsx`: `ScoreRubric` and the two level lists hold the copies of the rules
- `site/src/pages/MuseumDetailPage.tsx`: the labels of the scores, and the place for the links
- `.knowledge/reference/product-requirements.md`, section 4: the owner's full text
- `.knowledge/operations/user-scores.md`: the guide for the owner
- `museum_questions.py` uses `LEVELS`. Its fingerprint test must stay green, and its questions and rules must not change

## Verification

- `verify:golden`: the prompt before and after, word for word
- `verify:snapshot-neutral`: all scores, tiers, `ranking.json` and `score-suggestions.csv` before and after
- A full round on a copy of the data: two users, one rubric each and then the same rubric, disagree, choose, take back, and compare with the start
- No paid model is called. The prompt has the same words, so there is nothing new to measure

## Unresolved blockers

None. Two questions have a default, so the work can start:

1. Which text is the authority when the requirements document and a rubric file differ? Default: the requirements document, because it is the
   owner's. The files keep the shorter text that models and users already get, and the test of criterion 8 warns when the steps differ.
2. Is "collection-based strength" a rubric that users can score too? Default: it gets a file and can be read, but users do not get it, as today, because
   the priority score does not use it.

These wait for the second part: who sees a user's rubric, whether users may change the first rubrics, and whether the small model may score a new one.

## Implementation status

Complete on 2026-12-31. All nine criteria are met. Choices made while building:

- A step may have no example. The owner gave no well-known museum 0 for exhibitions, and "collection-based strength" has no scores by the owner.
- After one full comparison word for word, the test of the prompt keeps a fingerprint instead of a second copy of the text.
- Saved files are `user-1/hat_strength.csv` and so on. A file replaces each rubric that has a column in it.
- The sync script makes `data/rubrics/all.json` for the site, with the names of the example museums.
- A change in `data/rubrics/` also starts the Python tests on GitHub.

Checks: 294 Python tests, 181 site tests, lint, types, build and data validation pass. `ranking.json`, the 204 suggestions and the words of the prompt
are the same as before. A round on a copy of the data with two users ended at the start. The pages work in Chrome at 360 pixels and with a keyboard.

## Next useful action

Commit and merge, and record this part in the roadmap. ps-013 stays open for the second part.

## Spec disposition

ps: ps-013
closes_ps: no

| Leftover | Disposition |
|---|---|
| New and changed rubrics by users, checked by a script | later slice |
| Scores from new rubrics in "My ranking", "All museums" and on the museum page | later slice |
| A model that scores one new rubric, after a test | later slice |
| The rubric and its version on each score, and what happens to older scores | later slice |
| The small questions in the rubric file | dropped: every score uses all the answers, so the questions stay one shared set |
