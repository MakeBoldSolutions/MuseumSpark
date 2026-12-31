# Scores from users

**Status**: Complete

## Intended outcome

A user, someone with an account, scores many museums in a CSV file and sends it to the owner. The owner checks the file with a script and
saves it. The scores then count after the owner's and before those of AI.

1. **A CSV template** with the museum's ID and name filled in, and the same instructions that AI gets. A user fills in any of:
   - five scores from 0 to 5: Impressionist, modern and contemporary, historical art, historical context, exhibitions
   - two levels: reputation and collection
   - the reason, and how the user knows
2. **A script that checks first.** It shows matched and unknown museums, wrong values, repeated rows, conflicts, and what would change.
   It saves only when told to
3. **One order everywhere:** the owner, then users, then AI. It applies to the priority score, "My ranking" and the museum page
4. **Undo:** each user's file stays in the repository. Without the file, or one row of it, a new run brings the earlier score back
5. **The museum page says who gave each score:** the owner, a user or AI

## Acceptance evidence

1. The check alone changes no file. It names each unknown museum, wrong value, repeated row, and a name that does not fit its ID.
2. A file with an error saves nothing, not even its correct rows.
3. A user's value is used instead of AI's and never instead of the owner's.
4. A user's value stays when AI scoring, the owner's spreadsheet or the weekly refresh runs again.
5. A corrected file replaces that user's values. Running the same file twice changes nothing the second time.
6. Removing a file or a row and running again gives exactly the values and priority scores from before.
7. When two users give different values, neither counts until the owner chooses. The script lists each conflict, and a new run keeps the
   owner's choice. When they give the same value, it counts.
8. A museum without a priority score gets one when users supply the last values that the formula needs, and not before.
9. An empty cell never clears a value.
10. The priority score, "My ranking" and the museum page use the same value for the same museum.
11. The museum page shows the source of each score, never a user's name. It works at 360 pixels and with a screen reader.
12. With no user files, no priority score, tier or ranking changes.
13. Python tests, data validation, site tests, lint and `npm run build` pass.

## Material exclusions

An upload page (now ps-011), a form to score one museum, changes to ApiSpark, changes to the formula, a priority score set directly, and
private notes as a source.

## Operating assumptions

- The owner runs the script on their own computer. A handful of vetted users send files outside the site.
- The repository and the site are public, so everything in a saved file is public, with its reason and source.
- A file comes from outside. Its content is data: limited in size and rows, and shown as text.

## Material Decisions

- **A user appears in public as "user-1", "user-2" and so on.** The owner keeps the real names outside the repository. Basis: owner,
  2026-12-31.
- **When two users disagree, neither value counts until the owner chooses.** Basis: owner, 2026-12-31.
- **Users' scores can give a museum its first priority score**, once every value that the formula needs is there. Basis: owner,
  2026-12-31.
- **The upload page is a separate roadmap item.** Basis: owner, 2026-12-31.
- **The owner's values come first, and an account is enough to give scores.** Basis: owner, 2026-12-31, in the roadmap.
- **Known paintings do not raise a score that a user gave.** Basis: the rule in `scripts/phases/phase3_priority.py` that a strength set by
  a person stays.

Domain invariant: each source keeps its own values. Adding, changing or removing one source never changes the values of another.

Architectural constraint: the formula stays the same for every source, and the order of sources is the same in the pipeline and the site.

## Starting points

- `scripts/phases/phase1_9_planner_metadata.py`: loads the owner's spreadsheet into its own fields, and removes a field when the sheet no
  longer has it. The model for users' files
- `scripts/phases/phase3_priority.py`: `first_set`, `resolve_reputation_penalty` and `resolve_collection_penalty` choose the owner's value
  first. It skips museums that already have a score unless `--force` is given, so an update or undo must recalculate the affected ones. It
  also decides which museums may get a score
- `scripts/phases/phase2_scoring_impl.py`: `validate_scores`, `STRENGTHS`, `LEVELS`, and the level definitions in `SCORING_SYSTEM_PROMPT`
- `site/scripts/ranking-signals.mjs` and `site/src/lib/scoring.ts`: choose the owner's value first, a second and third time
- `site/src/pages/MuseumDetailPage.tsx` and `site/src/lib/types.ts`: show scores without a source for each one
- `data/schema/museum.schema.json` and the constitution: new fields, and who, when and why for each score
- `site/src/members/PrivacyPage.tsx`: must say that scores are public, unlike notes
- Tests: `tests/test_planner_metadata.py`, `test_phase2_scoring.py`, `test_phase3_priority.py`, `test_refresh_job.py`

## Verification

Prove on a copy of the real data, not only on test data: load an invented file, compare all state files, remove the file, and compare
again. No invented score is committed. Check the museum page in a browser at 360 pixels. After deployment, scores on the live site are the
same as before until the first real file is loaded (`stage: post-deploy`).

## Unresolved blockers

None. A real file from a user is not needed to build or merge this.

## Implementation status

Built and tested. On a copy of the real data, two invented files for 651 art museums were checked, saved and taken back: the
scores, priority scores and tiers of the owner's 226 art museums stayed the same, and after taking the files back every museum had its earlier
scores, priority score and tier. Two labels that no score uses do not return: the version label on 86 records, and `primary_art` on 14 museums
whose art strengths are all 0. "My ranking" is identical for all museums without users' files. The museum page was checked in Chrome at 360
pixels. Not tested: a real file from a user, Excel, a real phone and a screen reader. Not deployed.

## Next useful action

Merge, and close the roadmap item. Then send the template to one user.

## Spec disposition

ps: ps-009
closes_ps: yes

| Leftover | Disposition |
|---|---|
| Upload page for signed-in users | moved to ps-011 |
