# Roadmap: MuseumSpark

## Vision

[Vision](vision.md): help art lovers choose museums, plan the trip and remember the visit. Planning trips is the main goal.

## Current Reality

Checked in code and data on 2026-12-31, at `fff86be`.

| Capability | State | Evidence |
|---|---|---|
| Find by painter and distance, rank, browse, memberships | Verified in code | Routes in `site/src/App.tsx` |
| Save and share a ranking without an account | Verified in code | `site/src/ranking/RankingPage.tsx`, `CHANGELOG.md` |
| Accounts and favorites | Partial | Built in `site/src/members/` and ApiSpark. An administrator approves each account. The members spec still lists response time and restore from backup as unchecked |
| Trips, museum notes, visited museums | Missing | ApiSpark's members spec describes trips and visits, not museum notes. Neither is started |
| Positions | Verified | 1,493 of 1,499 museums. Half have at least 5 others within 25 miles |
| Visit length | Not usable | 1,255 of the 1,262 values are "Half day" |
| Opening hours | Partial | 737 of 1,499 museums have a link |
| Scores | Partial | 355 of 625 art museums have one. 131 of those have no value for historical art, which the formula leaves out |

## Vision Delta

| Area | Classification | Gap | Increment |
|---|---|---|---|
| Building a trip | Add | Choices cannot become a plan, though the home page says "Optimize your itinerary" | [ps-001](specs/ps-001-build-a-trip.md) |
| Museum notes | Add | People keep ideas and to-dos somewhere else | [ps-002](specs/ps-002-museum-notes.md) |
| The same plan on every device | Add | Accounts keep favorites only | [ps-003](specs/ps-003-trips-and-notes-in-account.md) |
| Choosing what belongs in a trip | Improve | Ranking and distance do not know about the trip | [ps-004](specs/ps-004-fill-the-trip.md) |
| Remembering visits | Add | Nothing records where someone has been | Medium term |
| Trust in scores | Improve | Many art museums have no score, or one with gaps | Medium term |
| Visit length | Investigate | The stored values do not tell museums apart | Medium term |
| Finding, ranking, memberships | Keep | | |

## Strategy

**Trips start in the browser and move to accounts later.** Anyone can plan at once, the first two increments need no
server work, and we see how people use trips before fixing the database design. Rankings already work this way.

- *Accounts from the start* lost: every account waits for approval, so a new visitor could not plan that day.
- *Browser only* lost: shared links leave notes out, and months of notes should not depend on one browser.

**Accounts come before suggestions**, because losing notes is worse than finding museums by hand.

**Notes belong to the museum, not the trip**, so an idea returns in every trip that includes the museum.

Risks this path must avoid:

- A browser format that cannot move to accounts. Keep the limits of ApiSpark's members spec from the start.
- Two copies that disagree. Moving to an account must leave one clear current copy.
- Private notes leaking through a shared link.

## Experiments and Uncertainties

- **Do people plan by day, or only keep an ordered list?** Days are optional in ps-001. Ask its first users.
- **Are five fixed categories enough?** Ask after ps-002, before considering custom ones.
- **Is a driving route needed?** See after ps-004 whether links to a maps app fall short. A routing service costs money or upkeep.

The site has no usage tracking, so these answers come from asking people.

## Journey

**Near term**, in order:

1. [ps-001: Build a trip](specs/ps-001-build-a-trip.md)
2. [ps-002: Notes on museums](specs/ps-002-museum-notes.md)
3. [ps-003: Trips and notes in an account](specs/ps-003-trips-and-notes-in-account.md)
4. [ps-004: Fill the trip](specs/ps-004-fill-the-trip.md)

**Medium term**

- Visited museums: mark a stop as visited, and hide visited museums when choosing.
- Scores: complete the missing values, score more art museums, and have people who know art review them. This does not
  depend on trips and can run beside them.
- Visit lengths that tell a small museum from a large one.

**Long term**

- Museums along a driving route, and suggested day plans, if people need them.
- Search by meaning, only if real questions show that painter search and the ranking sliders fall short.
- AI help with planning, and planning a trip together.

## Open Decisions

- Whether accounts should keep needing an administrator's approval. Decide before ps-003, which gives more people a reason
  to ask for one. The members spec says to add email verification before removing approval.

## Decisions

- **2026-12-31**: Trip planning is the next feature and the main goal. Basis: owner's priority.
- **2026-12-31**: Trips start in the browser, then move to accounts. Basis: Strategy above.
- **2026-12-31**: Museum notes are part of trip planning: private, several per museum, in five fixed categories. Basis:
  owner's request for an interactive planning experience.
- **2026-12-31**: The site is for the public, art-first and in North America. Scores for history and science museums, and
  museums in Europe and Asia, are no longer goals. The site's own `/roadmap` page still lists them, and puts notes under
  "Later"; ps-001 corrects that page.
