---
id: ps-008
title: Plan a trip in four steps
status: complete
order: 14
depends_on: [ps-001, ps-005]
blockers: []
delivery: ["PR #69, merged to main as b154566"]
---

# ps-008: Plan a trip in four steps

## Outcome

Someone who sees the site for the first time can plan a trip without help: pick a city, pick museums, arrange the days, take
the plan along. This closes the "An easy path to a plan" gap.

## Current Reality

Checked before this work, at `53c61fa`.

- "Plan a Trip" opens an empty page that sends visitors to other pages to look for a "+ Trip" button.
- The first "+ Trip" makes a trip called "My trip". Later ones go to the trip that was opened last.
- A heart for favorites stands beside "+ Trip", and nothing says how they differ.

## Scope and Independence

In scope:

- One path of four steps, on the trip's own page: where and when, museums, days, take it with you
- Cities with a number of nights, and a name for the trip made from them
- Museums near each city, to add without leaving the trip, with saved ones first
- "Add to trip" elsewhere: it starts a trip in the museum's city, names the only trip, or asks which of several
- "Plan a trip" as the main button of the home page, and "Save for later" as the meaning of the heart

Out of scope: ranking suggestions, automatic routes, opening hours, and saving museums without an account.

It ships with ps-005, so visitors see one change.

## Future Health

- Every step can be opened at any time. None is locked.
- The site never picks one of several trips by itself.
- Notes (ps-002) and day checks (ps-006) go inside these steps, not on new pages.

## Dependencies and Decisions

- Decided: start with a trip, then add museums. Basis: owner, 2026-12-31.
- Decided: a museum goes to the day with the fewest museums in its city, and the visitor can change it.

## Completion Expectations

- From the home page, a new visitor reaches a plan with museums on days without reading instructions.
- It teaches where people still hesitate. Watch someone use it.
