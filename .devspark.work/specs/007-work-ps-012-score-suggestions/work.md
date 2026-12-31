# Score suggestions from a small model

**Status**: Complete

## Intended outcome

The owner gets a list of suggested scores for the art museums that have no priority score, and decides about each museum. What the owner accepts
counts as a score by AI. Nothing else changes.

1. **Ask**: a script asks the 25 tested questions with the tested rules, on the owner's computer
2. **List**: a CSV file with, for each museum, the suggested scores, the priority score and tier they would give, how sure the model is, and
   the answers behind them
3. **Decide**: the owner marks each museum as accept or refuse, and can change a score. A script checks the file, shows what would change, and
   saves only when told to
4. **Undo**: decisions stay in a file in the repository. Without a decision, a new run brings the earlier state back

## Acceptance evidence

1. The list covers art museums without a priority score and with more than 200 characters of text: 204 today. It suggests only scores that
   nobody gave yet, and it says how many museums were left out and why.
2. The answers stored from the test give exactly the same scores as in the test, so moving the code changed nothing.
3. Making the list changes no museum record. Checking the decisions changes nothing either, until `--save`.
4. A row without a decision counts as "not decided", never as accepted.
5. An accepted score never replaces one by the owner, a user or the current AI.
6. The museum page says that an accepted score is by AI. The record says which model and rules made it, and when.
7. Taking a decision back and running again gives exactly the values and priority score from before.
8. An accepted score stays when the owner's spreadsheet, users' files or the weekly refresh run again.
9. "How sure" is shown only if it works: on the 94 museums of the final test, surer suggestions are closer to the owner's scores. If not, the
   list leaves it out.
10. The script counts accepted, changed and refused suggestions for each score.
11. A run that stops halfway continues where it was.
12. With no accepted suggestions, no score, tier or ranking changes.
13. Python tests, data validation, site tests, lint and `npm run build` pass.

## Material exclusions

A container on the server, finding wrong scores, new questions or rules, a larger model, a page on the site for the list, the rubric (ps-013),
and the 66 art museums with too little text. The owner's decisions about the 204 museums are not part of this branch either.

## Operating assumptions

- The owner runs this on their own computer with llama.cpp, for about 25 minutes. The model listens on this computer only.
- The model and llama.cpp are now in a temporary folder. The guide says where to download them and where to keep them, outside the repository.
- The repository is public, so the decisions and answers are public too.
- Suggestions are rough: in the test the tier was the same as the owner's for 56% of museums. The list says so.

## Material Decisions

- **The owner decides, and a model never changes a score by itself.** Basis: owner, 2026-12-31.
- **Only suggestions, on the owner's computer, with the tested questions and rules.** Basis: the final test in
  `.devspark.work/research/local-model-scoring/README.md`, at `2477458`.
- **An accepted suggestion counts as a score by AI.** Basis: recommended in ps-012. It keeps the order of sources, and the owner can still
  object in `/devspark-clarify`.
- **The list is a CSV file.** Basis: recommended in ps-012. The owner and users already work with one.
- **"Less sure" is marked for six of the seven scores.** For historical context it said nothing: 0.74 from the owner against 0.75. Basis: the 94
  museums of the final test.
- **An older AI level, stored as a number, counts as already given.** That is 79 reputations and 46 collection levels. The owner can fill in
  another one. Basis: criterion 5.
- **A score that the owner changes is the owner's, and the model's answers are public in the repository.** Basis: the two defaults below.
- **One decision for each museum, not for each score.** That is 204 decisions instead of 1,233. Basis: routine choice.

Domain invariant: each source keeps its own values. Adding, accepting or removing a suggestion never changes the values of another source.

Architectural constraint: shipped code does not read `.devspark.work/`. The questions and rules move to `scripts/`, unchanged. The weekly
refresh never calls a model and does not need these files to be right to run.

## Starting points

- `.devspark.work/research/local-model-scoring/`: `steps.py` (questions), `rules.py` and `rules.json` (scores), and the stored answers
- `scripts/phases/phase1_95_user_scores.py`: checking a CSV, preview, `--save`, saved files as the source, `rebuild()`
- `scripts/phases/phase3_priority.py`: `score_of`, `may_score`, `rescore`. `may_score` does not yet let a museum in on suggestions alone
- `site/src/lib/scoreSources.ts` and `site/scripts/ranking-signals.mjs`: the same order on the site
- `data/schema/`: the record needs a place for which model made a score
- `.knowledge/operations/user-scores.md`: the pattern for the guide

## Verification

- Proof needed: a real run with the model, because tests replace it with fixed answers. Start with 4 museums, then make the full list
- Accept a few museums on a copy of the data, look at the site, take them back, and compare with the start
- Known risk: a saved decision for a museum that is later renamed or removed must not stop the weekly refresh without a clear message

## Unresolved blockers

None. The owner started the work without answering these two questions, so the defaults are used:

1. When the owner changes a suggested score, whose score is it? Default: the owner's, because a person decided it. It then comes before users'
   scores, and loading the owner's spreadsheet again must not erase it.
2. May the answers of the model be public, next to the accepted scores? Default: yes, in the repository, and not on the site.

## Implementation status

Done. The model answered for all 204 museums, and the list is made. No museum record has changed, because the owner has not decided yet.

Checked on a copy of the data, with 102 museums accepted and 51 refused: the list shows the same priority score as the record gets, no other
source changes, and running phase 3 again changes nothing. With 18 accepted, reloading the owner's spreadsheet kept them all, and Chrome at 360
pixels showed the right source for each score.

Known difference: taking a decision back leaves a newer `scoring_version` label on some museums (35 of the 102). No score differs.

Not checked: the list in Excel, and a screen reader.

## Next useful action

The owner decides in `reports/score-suggestions.csv`. The guide is `.knowledge/operations/score-suggestions.md`.

## Spec disposition

ps: ps-012
closes_ps: yes

| Leftover | Disposition |
|---|---|
| Pointing at wrong scores | dropped: the model failed that test. The research note names the next candidate |
| Deciding about the 204 museums | tracked in the decisions file that this branch adds |
| Museums with too little text | dropped: the model needs a description. Better descriptions bring them into the next list |
