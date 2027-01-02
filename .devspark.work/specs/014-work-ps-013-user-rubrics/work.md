# Rubrics by users, and their scores in Explore

**Status**: Complete

## Intended outcome

A user thinks of a score that is missing, such as "Gardens and sculpture outdoors, 0 to 5", and writes its rules in a file. Museums get scores on it, and
everyone finds museums by it. Nobody changes code for that. This is the second part of ps-013. Scores by a model stay out, see question 5.

1. **Make**: the owner sends a form, a CSV file, and the user fills in the name, what counts and what each step from 0 to 5 means
2. **Check**: a script says what is wrong with it, or shows what it changes. The owner saves it
3. **Score**: the same files and commands as for the first seven scores, one rubric at a time
4. **Explore**: the score is on the museum page from the first museum on, in a filter and a sort in "All museums", and from 100 museums on as a slider in "My ranking"
5. **Change and retire**: new rules give a new version, and older scores say so. A retired rubric disappears from the site and keeps its scores in the files

## Acceptance evidence

1. `rubric template` makes the form. `rubric load` refuses a form with a missing step, a name or ID that is taken, an unknown example museum, an email address, a
   text that is too long or one that a spreadsheet runs as a formula. It says what is wrong in which row, and saves nothing without `--save`.
2. With no new rubric, nothing changes: scores, tiers, `ranking.json`, suggestions, and the words of the prompt. With a new rubric that has 100 scores, the same is true for
   everything except the new score. No priority score is calculated again.
3. `template`, `load`, `remove`, `choose` and `apply` work for a new rubric, by its ID. Users who disagree are handled as today.
4. A new rubric with 100 scores shows in "My ranking" and "All museums", and with 1 score on that museum's page, without a change to the code. With 99 it has no slider.
5. In "All museums" someone chooses a score, sees it for each museum, sorts by it and sets a lowest value. This works for the first seven scores too, with the
   score that counts, and not only the one by AI. The choice is in the address, so that it can be shared.
6. A museum without a score says "Not scored". It is never shown or sorted as a 0, and a lowest value leaves it out.
7. Each score by a user keeps the version of the rules. After a change to the rules, the museum page says "Scored with older rules", and the score still counts.
8. Retiring takes the rubric off every page. A link or saved ranking that uses it still opens. Bringing it back restores every score.
9. The methodology page lists rubrics by users under their own heading, with "Rules by user-1". Text from a user is shown as text, never as HTML.
10. It works at 360 pixels and with a keyboard. Python tests, data validation, site tests, lint and `npm run build` pass.

## Material exclusions

- A model that scores a new rubric, by the small or the main model. See question 5
- Making or changing rubrics on the site (ps-014), and sending files through the site (ps-011)
- Any change to the priority formula, the first eight rubrics, their scores or the prompt
- A rubric that only one visitor sees, and one by a visitor without an account
- Steps in words, such as "Flagship". A new rubric goes from 0 to 5
- The other columns, filters and the download of "All museums" stay as they are

## What we found

Checked on 2027-01-02 at `861e1c7`.

- **A new file in `data/rubrics/` would change the prompt.** `phase2_scoring_impl.py` puts every rubric of that folder in the prompt for the main language model. So new rubrics
  need a place of their own, and a test that they stay out.
- **A score by a user makes a museum count as judged.** `may_score` in `phase3_priority.py` looks at `user_scores`, and `update` then calculates the priority score again. A new
  score in that field could give a museum a priority score because of its garden.
- **The list of scores is fixed in five places**: `SCORES` in the script for users, `given_scores` in the schema, `scoreSources.ts`, `ranking-signals.mjs` and the museum page.
- **"All museums" shows only the scores by AI**, for reputation and exhibitions too. It has 651 art museums, and the owner scored 226 of them.
- **No user has sent a file yet.** So the format of the saved files can still change without moving old data, and nobody has asked for a new rubric yet.
- **100 scores are a lot of work for one person.** The sliders need them, because a museum without a score counts as low. The filter and the museum page are useful with a few.
- The IDs in a shared ranking (`w.history`, `w.near`) come from the sliders. The ID of a new rubric must not meet one of those.

## Material Decisions

- **New rubrics are in `data/rubrics/users/`, in the same JSON format**, with who made them and whether they are retired. The script writes the JSON, and the user only sees the CSV form. Basis:
  the prompt reads the folder above, and users already work with CSV files.
- **An ID starts with `extra_`**, such as `extra_gardens`, and never changes. Basis: no field of a record and no slider starts like that.
- **Their scores are in a field of their own in the museum record**, apart from `user_scores`, with the rubric, its version, who, when, why and the source. Basis: the formula then
  cannot see them, and the constitution asks for a source with each value.
- **The scripts and the site read which rubrics exist.** The schema checks the shape, and the script checks that each ID exists and is not misspelled. Basis: criterion 4.
- **The version is the date of the last change to the rules.** A change to the name or an example keeps it. Basis: only other rules make a score older.
- **Scores for the first seven keep the version too**, for users. Basis: one format for all saved files, and there are none to move.
- **Under 100 scores there is no slider, as for every signal today.** Basis: ps-013 and `fewestMuseums`.
- **"My ranking" gets a group "Scores by users", closed at first.** More than five show on request. Basis: ps-013, "Show a few, and the rest on request".
- **Users who disagree: none counts until the owner chooses**, also when one of them wrote the rubric. Basis: the rule of today.

Domain invariant: a rubric gives a museum one score. Making, scoring, changing or retiring it never changes another rubric, its scores, or a priority score.

Domain invariant: "not scored" and 0 are different everywhere.

Architectural constraint: text from a user is data. It never reaches a prompt, a command, a file name or HTML. The ID has only small letters, digits and underscores.

## Starting points

- `scripts/phases/rubrics.py`: `load_rubrics`, `as_text`
- `scripts/phases/phase1_95_user_scores.py`: `SCORES`, `check_file`, `read_saved`, `combine`, `update`, `make_template`
- `data/schema/museum.schema.json`: `given_scores`, `user_scores_given`
- `site/scripts/sync-data.mjs`: `writeRubrics`, `writeRanking`, `writeMuseumList`; `site/scripts/ranking-signals.mjs`: `signals`, `fewestMuseums`
- `site/src/lib/`: `scoreSources.ts`, `ranking.ts` (`Signal` and its groups), `types.ts`
- `site/src/pages/`: `BrowsePageNew.tsx`, `MuseumDetailPage.tsx`, `RoadmapPage.tsx`; `site/src/components/Rubrics.tsx`; `site/src/ranking/RankingPage.tsx`
- `tests/test_rubrics.py`, `tests/test_user_scores.py`, `.knowledge/operations/user-scores.md`

## Verification

- `verify:snapshot-neutral`: required, because the records and the lists for the site get a new part. Scores, tiers, `ranking.json`, `museum-list.json` and the 204
  suggestions before and after, without a new rubric
- `verify:golden`: required, because the prompt is built from rubric files. Its fingerprint stays the same with a new rubric in place
- `verify:end-to-end`: a round on a copy of the data: make a rubric, score 1, 99 and 100 museums, disagree, change the rules, retire, bring back, and take everything back. The copy
  then equals the start. The site is built from it and checked in Chrome, at 360 pixels too
- The weekly refresh runs on that copy and keeps the new field
- No test rubric or test score goes into the real data. The site shows nothing new in "My ranking" until a user has made a rubric
- No paid model is called, and ApiSpark does not change

## Unresolved blockers

None. Five questions have a default, and work can start with them:

1. **Does everyone see a rubric that a user made?** Default: yes, with "Rules by user-1", after the owner saved it. The other choice shows it only after the owner also marks it as good.
2. **May a user change one of the first seven?** Default: no. They feed the priority score, so a user suggests it and the owner changes the file.
3. **Who may change or retire a user's rubric?** Default: the user who made it, and the owner. Another user makes a rubric of their own.
4. **Only art museums?** Default: yes, because the vision leaves out scores for history and science museums. A rubric such as "Gardens" could be useful for the other 848 too, but
   that changes the vision.
5. **May a model score a new rubric now?** Default: no, later. A model needs about 40 scores by a person for a test first, and no user has made a rubric yet.

## Implementation status

Built on 2027-01-02, with the five defaults. Not committed and not merged.

- `phase1_94_user_rubrics.py` makes, checks, changes, retires and deletes rubrics. `phase1_95_user_scores.py` takes scores on them. `site/scripts/scores.mjs` tells the site what exists.
- Checks: 329 Python tests, 243 site tests, lint, types, build and data validation pass.
- The real data is the same as before. The site gets one new file, `index/scores.json`, and the schema is longer. The words of the prompt are the same.
- A round on a copy of the data: 1, 99 and 100 scores, users who disagree, other rules, retire, restore and take everything back. The end was the same as the start.
  The Python tests pass on the copy with two rubrics by users in it.
- Chrome at 360 and 1280 pixels, with the keyboard, on that copy.
- Found and fixed there: a very long word made the page with the rubrics wider than a phone, and an older test would have failed with the first score on a user's rubric.
- The weekly refresh does not write museum records, so it cannot lose the new field. The script for the priority score keeps it.
- The headers in "All museums" are buttons now, so that the sort works with a keyboard.
- The public page with plans says under "Next" that AI may help with new rubrics after a test.

## Next useful action

Commit and merge, and record this part in the roadmap. ps-013 stays open for a model that scores a new rubric.

## Spec disposition

ps: ps-013
closes_ps: no

| Leftover | Disposition |
|---|---|
| A model that scores one new rubric, after a test with about 40 scores by a person | later slice |
| The rubric version on scores by the main language model | later slice |
| New and changed rubrics by users, checked by a script (left by the first part) | done |
| Scores from new rubrics in "My ranking", "All museums" and on the museum page (left by the first part) | done |
| What happens to older scores by users (left by the first part) | done |
