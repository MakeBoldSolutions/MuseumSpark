---
id: ps-006
title: Does this day work?
status: proposed
order: 10
depends_on: [ps-001, ps-005, ps-008]
blockers:
  - "The source of the stored opening hours must be checked: how old they are, and whether its terms let us keep and show them"
delivery: []
---

# ps-006: Does this day work?

## Outcome

The trip warns when a museum is closed that day, and says whether the day's stops fit in the time available. This closes
the "Knowing whether a day works" gap.

## Current Reality

- A trip can have a start date, so the weekday of each day is known. Nothing uses it yet.
- 1,091 of 1,499 museums have weekly hours in the data. 802 of those are closed on Mondays. The hours carry no date of
  their own, and those museums' addresses came from Google Places, so the hours probably did too.
- 737 museums have a link to their opening hours.
- Stored visit lengths do not tell museums apart, so only the visitor's own lengths can be used.

## Scope and Independence

In scope, in this order:

1. A warning on each stop that is usually closed on that weekday
2. A start and end time for a day, and a timeline: getting there, waiting for opening, the visit, and getting back
3. A plain result for the day: it fits, it is tight, it does not fit, or it cannot be known
4. The source and date of the hours, and a link to check them with the museum
5. A status for each stop: considering or booked

Out of scope: live hours, holidays and special closures, prices, and reordering the day automatically.

It ships alone. The closed-day warning is useful before the timeline exists.

## Future Health

- Hours are the usual weekly pattern, never a promise. The Vision excludes a live source for hours, and this keeps to that.
- Warnings go inside step 3 of a trip, on the day they are about.
- Unknown hours are shown as unknown, never as open.
- Hours need a source and a date for each museum, and a free way to refresh them.
- A museum that is added goes to the day with the fewest museums, also when it is closed that day. Consider hours there too.
- Travel time is an estimate from straight-line distance, and says so.

## Dependencies and Decisions

- Decide the source of hours first. If the stored ones cannot be used, museum websites and OpenStreetMap are the
  candidates, and coverage must be measured again.

## Completion Expectations

- A stop placed on a Monday at a museum that is usually closed on Mondays shows a warning. Moving it to an open day removes it.
- A day with too many stops says so, and by how much.
- A museum without hours never makes a day look confirmed.
- A stop's status is kept after a reload and is left out of a shared link.
- It teaches whether estimated travel times are good enough, or driving times are worth their cost.
