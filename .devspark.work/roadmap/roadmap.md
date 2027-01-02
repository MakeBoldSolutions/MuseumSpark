# Roadmap: MuseumSpark

## Vision

[Vision](vision.md): help art lovers choose museums, plan the trip and remember the visit. Planning trips is the main goal.

## Current Reality

Checked in code and data on 2026-12-31, at `b154566`. Score suggestions checked at `842451b`, rubrics at `8bc8f41`, offline use at `d4d0cef`,
trips in accounts at `bd02bfb`, visited museums at `147e388`,
and rubrics by users at `489493e`.

| Capability | State | Evidence |
|---|---|---|
| Find by painter and distance, rank, browse, memberships | Verified in code | Routes in `site/src/App.tsx` |
| Save and share a ranking without an account | Verified in code | `site/src/ranking/RankingPage.tsx`, `CHANGELOG.md` |
| Plan a trip in four steps, without an account | Verified in code and on the live site | `site/src/trips/`. Several cities with nights, museums within 60 miles, days, directions, a private link and print. The best art or the visitor's own ranking comes first, and a day can get a shorter order. A running trip opens on today, trips open without a signal, and there is a calendar file; these are tested in Chrome, not yet on a phone. No check against opening hours |
| Accounts and favorites | Partial | Built in `site/src/members/` and ApiSpark. An administrator approves each account. The owner tested a restore from backup on the live server on 2027-01-01. Response time is still unchecked |
| Private notes on museums, used in every trip | Verified in code and on the live site | `site/src/trips/notes.ts`. In the browser, or in the account of someone who is signed in |
| Favorites without an account, and one backup file for trips, notes and favorites | Verified in code | `site/src/members/browserFavorites.ts`, `site/src/trips/Backup.tsx` |
| Trips and notes in accounts | Verified in code, and installed on the live site | `site/src/trips/account.ts` and ApiSpark. Tested in Chrome with two browsers against a local ApiSpark, not yet signed in on the live site or on a phone |
| Visited museums | Verified in code and on the live site | `site/src/trips/visits.ts` and ApiSpark. In the browser, or in the account of someone who is signed in. Checked on the live site without an account. Accounts were tested in Chrome with two browsers against a local ApiSpark, not yet signed in on the live site or on a phone |
| Positions | Verified | 1,493 of 1,499 museums. Half have at least 5 others within 25 miles |
| Visit length | Not usable | 1,255 of the 1,262 values are "Half day" |
| Opening hours | Partial | 737 of 1,499 museums have a link. Google's weekly hours were removed, because its terms do not allow keeping them. OpenStreetMap has hours for 498 museums, collected but not used yet |
| Rubrics | Partial | `data/rubrics/`, and `site/src/components/Rubrics.tsx`. Each of the eight scores has one, with one source for the prompt, the users' instructions and the site. Users score one rubric at a time, and can make new ones with a form. Everyone finds museums by these scores in "All museums". No user has made one yet, and no model scores them |
| Scores | Partial | 355 of 625 art museums have one. 131 of those have no value for historical art, which the formula leaves out. Values come from the owner's spreadsheet first, then from users' CSV files (none yet), then from language models. Museum pages say which. Suggestions for 204 more art museums wait for the owner's decision |

## Vision Delta

| Area | Classification | Gap | Increment |
|---|---|---|---|
| Knowing whether a day works | Add | A trip accepts a museum on a day it is closed, and more stops than fit | [ps-006](specs/ps-006-does-this-day-work.md) |
| Trust in scores | Improve | Many art museums have no score, or one with gaps. Users can give one with a CSV file, but nobody has yet. The owner can accept suggestions for 204 museums, and has not decided yet | Medium term |
| Knowing how a score is made | Improve | Each score has a rubric that everyone can read, and users can add one with a file. AI cannot score a new one yet, and nothing happens on the site itself | [ps-013](specs/ps-013-scoring-rubric.md), then [ps-014](specs/ps-014-manage-rubrics-on-the-site.md) |
| Visit length | Investigate | The stored values do not tell museums apart | Medium term |
| Finding, ranking, memberships, planning a trip, using it on the road and on every device, museum notes, remembering visits, saving for later | Keep | | |

## Strategy

**Trips start in the browser, and accounts come last.** Almost everyone uses the site without an account, so what helps every visitor
comes before what helps the few users. We also see how people use trips before fixing the database design.

- *Accounts from the start* lost: every account waits for approval, so a new visitor could not plan that day.
- *Trips in accounts right after notes* lost once accounts became only for a few vetted people. Everyone else moves trips and notes
  with the backup file.

**Scores from users come before suggestions**, because suggestions are only as good as the scores.

**Notes belong to the museum, not the trip**, so an idea returns in every trip that includes the museum.

**A trip answers questions, it does not only record choices.** Where am I that day, is it open, does it fit? These come
before notes because they make every trip better, with or without notes. The pattern comes from a private trip site the
owner built, which already does this for one journey.

**The trip format is general, the product is not.** Days, places, times, a status, and stops that may later be a hotel, a
flight or a car belong in the format that accounts store. MuseumSpark itself still plans museum trips.

- *A shared trip service in ApiSpark now* lost: only MuseumSpark needs one there today, and its format is still changing.
  Look again when a second site needs trips on the server.

**Scores have several sources and one formula.** Users join the owner and the language models as a source. Each source keeps its own
values, so one never erases another. The owner's come first, then those of users, then those of language models.

- *Public suggestions* lost: they need the owner to judge each one, and an approved account already shows who someone is.
- *A separate role for trusted users* lost: an approved account is enough.
- *Users writing over the language models' values* lost: a mistake could not be taken back.
- *A small model that fills in scores by itself* lost: its suggestions are good enough to help the owner, not to publish.

**A small model gets small questions.** A frontier model writes the questions once. The small model answers them for each museum, and fixed
rules turn the answers into scores. Museums of all types share one scale, so that they can be compared.

- *One long prompt for all seven scores* lost: the small model failed with it.
- *A separate scale for each type of museum* lost: a 3 would no longer mean the same everywhere.

**One rubric, one score.** A rubric has the rules for a single score, and a museum is scored on one rubric at a time. A score can then be added,
corrected or taken away without touching the others. Rubrics start as files, like the scores from users, and move to the site if that proves useful.

- *One rubric with all the rules, changed by each visitor for their own ranking* lost: users could not add a score, and the sliders already
  let everyone choose what counts.

Risks this path must avoid:

- A browser format that cannot move to accounts. Keep the limits of ApiSpark's members spec from the start.
- Two copies that disagree. Moving to an account must leave one clear current copy.
- Warnings that sound certain. Hours are a usual pattern, and unknown hours must look unknown.
- Private notes leaking through a shared link.

## Experiments and Uncertainties

- **Can someone new plan a trip without help?** Watch a few people use the four steps before adding more to them.
- **Do people start with a city or with a museum?** Both start a trip, and both lead to museums nearby.
- **Are five fixed categories enough?** Ask after ps-002, before considering custom ones.
- **Are free opening hours good enough?** OpenStreetMap has them for a third of the museums, and most do not say when they were checked. ps-006 shows whether that helps.
- **Do users have scores worth using?** A file from one or two users answers this, before anything is built on the server.
- **Can a small model of our own help with scores?** Yes, it can suggest them: with small questions it passed 7 of 7 scores on museums it had not
  seen. No, it cannot find wrong ones: it caught 62% and needed 70%, with too many false alarms. See [what we learned](../research/local-model-scoring/README.md).
- **Is a driving route needed?** A day can now get a shorter order in straight lines. See after ps-006 whether that and links to a maps app fall short. A routing
  service costs money or upkeep.

The site has no usage tracking, so these answers come from asking people.

## Journey

**Near term**:

1. [ps-006: Does this day work?](specs/ps-006-does-this-day-work.md). Ready to start, with hours from OpenStreetMap;
   the medium-term items do not wait for it.

**Complete**

- [ps-001: Build a trip](specs/complete/ps-001-build-a-trip.md)
- [ps-005: Trips with several cities](specs/complete/ps-005-trips-with-several-cities.md)
- [ps-008: Plan a trip in four steps](specs/complete/ps-008-plan-a-trip-in-four-steps.md)
- [ps-002: Notes on museums](specs/complete/ps-002-museum-notes.md)
- [ps-010: Hearts without an account](specs/complete/ps-010-hearts-without-an-account.md)
- [ps-009: Scores from users](specs/complete/ps-009-scores-from-users.md)
- [ps-012: Score suggestions from a small model of our own](specs/complete/ps-012-local-model-scores.md)
- [ps-004: Fill the trip](specs/complete/ps-004-fill-the-trip.md)
- [ps-007: Today screen and offline use](specs/complete/ps-007-today-and-offline.md)
- [ps-003: Trips and notes in an account](specs/complete/ps-003-trips-and-notes-in-account.md)
- [Visited museums](../specs/013-work-visited-museums/work.md). It went straight to a work file, so it has no ps number

**Medium term**

- Scores: complete the values that are still missing after ps-009, and score more art museums. This does not depend on trips and
  can run beside them.
- [ps-011: Upload scores on the site](specs/ps-011-upload-scores.md), if the first files from users prove useful. It needs ApiSpark.
- [ps-013: Rubrics, one set of rules for each score](specs/ps-013-scoring-rubric.md). Two parts are done: every
  score has a rubric, and users make new ones that everyone can use in Explore. Left: a model that scores a new rubric. It waits for the first
  rubric by a user, with about 40 scores by a person for the test.
- [ps-014: Manage rubrics on the site](specs/ps-014-manage-rubrics-on-the-site.md), if users make rubrics with files first. It needs ApiSpark.
- A form to score one museum on its page, if users ask for it after ps-009.
- Visit lengths that tell a small museum from a large one.

**Long term**

- Hotels, flights and rental cars as items in a trip, typed in by the visitor. Searching and booking stay out.
- Museums along a driving route, and suggested day plans, if people need them.
- Search by meaning, only if real questions show that painter search and the ranking sliders fall short.
- AI help with planning, and planning a trip together.

## Open Decisions

None.

## Decisions

- **2026-12-31**: Trip planning is the next feature and the main goal. Basis: owner's priority.
- **2026-12-31**: Trips start in the browser, then move to accounts. Basis: Strategy above.
- **2026-12-31**: Museum notes are part of trip planning: private, several per museum, in five fixed categories. Basis:
  owner's request for an interactive planning experience.
- **2026-12-31**: The site is for the public, art-first and in North America. Scores for history and science museums, and
  museums in Europe and Asia, are no longer goals. The site's own `/roadmap` page follows this.
- **2026-12-31**: Trips with several cities, a check that each day works, and a Today screen with offline use join the
  roadmap, the first two before notes. A shared trip service waits for a second site that needs one. Basis: owner's
  approval after reviewing a trip site they built earlier.
- **2026-12-31**: A visitor starts a trip and then adds museums to it. The heart only means "save for later". Basis: owner,
  who found adding museums confusing and hard to show to people.
- **2026-12-31**: Users can update museum scores, also with a CSV file, as a source beside the owner and the language models. Having an
  account is enough; there is no separate role. The owner's scores always come first, and scores are apart from private notes. Basis: owner.
- **2026-12-31**: Notes come without a filter for the museum list, because museums with notes are listed first when choosing. A
  "considering" or "booked" status for a stop moves from ps-002 to ps-006. Basis: owner.
- **2026-12-31**: The number of users stays very small. Only people the owner has vetted get an account, and an administrator keeps
  approving each one. That approval also protects the scores. Basis: owner.
- **2026-12-31**: Trips and notes in accounts move to the end of the near term, and scores from users start with a CSV file. Basis:
  owner, because few people will have an account.
- **2026-12-31**: Hearts work without an account and are then kept in the browser. Basis: owner, because most visitors cannot get an account.
- **2026-12-31**: Uploading scores on the site becomes its own item, ps-011, so ps-009 needs no server. Users appear in public only as
  "user-1" and so on, and when two users disagree the owner chooses. Basis: owner.
- **2026-12-31**: A model on our own server may only suggest and flag scores, and only after it passes a test against the owner's scores.
  The first model failed, so no container is built. The next test waits for the owner's time. Basis: owner.
- **2026-12-31**: A frontier model writes the prompts for the model on our server: a series of small questions, which may differ by type of
  museum. Basis: owner.
- **2026-12-31**: The small model may suggest scores and not flag them, and it needs no container on the server. Basis: the final test, with the
  pass marks set before the first one.
- **2026-12-31**: People can configure how museums are scored, in a scoring rubric. A personal rubric changes only that person's ranking.
  Basis: owner. The next decision replaces this one.
- **2026-12-31**: Each rubric is the set of rules for a single score. A museum is scored on one rubric at a time, and users manage the rubrics.
  Visitors use the scores in Explore, as they do today. Basis: owner.
- **2027-01-02**: Google's opening hours, ratings and business status are removed, and opening hours come from OpenStreetMap. Google's addresses,
  positions and phone numbers are still used and need a free replacement. Basis: Google's terms, and the owner's approval.

## Evidence Reviewed

- `b154566cf1` (2026-12-31)
- `842451b` (2026-12-31), for score suggestions only
- `4c72b7f` (2026-12-31), for choosing and ordering museums in a trip only
- `bd02bfb` (2027-01-01), for trips and notes in accounts only
- `147e388` (2027-01-02), for visited museums only
- `489493e` (2027-01-02), for rubrics by users only
