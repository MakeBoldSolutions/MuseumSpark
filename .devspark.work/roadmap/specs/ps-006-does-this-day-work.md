---
id: ps-006
title: Does this day work?
status: proposed
order: 10
depends_on: [ps-001, ps-005, ps-008]
blockers: []
delivery: []
---

# ps-006: Does this day work?

## Outcome

The trip warns when a museum is closed that day, and says whether the day's stops fit in the time available. This closes
the "Knowing whether a day works" gap.

## Current Reality

- A trip can have a start date, so the weekday of each day is known. Nothing uses it yet.
- The stored weekly hours of 1,091 museums came from Google Places. Google's terms do not allow keeping or showing them,
  so they were removed on 2027-01-02. No museum record has structured hours now.
- OpenStreetMap has hours for 498 of 1,499 museums: 235 of 625 art museums, and 58 of the first 100 by priority. They were
  collected on 2026-12-28 in `reports/locations/replacement.json`, and nothing uses them yet. 408 are plain weekly patterns.
- Only 97 of the 498 say when they were last checked, mostly in 2023 and 2024.
- 420 museums have no accepted OpenStreetMap match. Many were added after that run, so a new run may find more.
- 737 museums have a link to their opening hours. 899 have hours from OpenStreetMap, a link, or both.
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

- The hours come from OpenStreetMap. Its license (ODbL) allows keeping and showing them with a visible credit and a link.
- Keep them in a file of their own, with hours from OpenStreetMap only. Read its Collective Database Guideline in full
  before building: only a summary was read so far.
- Museum websites can add hours later, in a separate file.
- Sources read on 2027-01-02: Google's [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies)
  and [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), and OpenStreetMap's
  [copyright page](https://www.openstreetmap.org/copyright). This is our reading, not legal advice.

## Completion Expectations

- A stop placed on a Monday at a museum that is usually closed on Mondays shows a warning. Moving it to an open day removes it.
- A day with too many stops says so, and by how much.
- A museum without hours never makes a day look confirmed.
- A stop's status is kept after a reload and is left out of a shared link.
- It teaches whether estimated travel times are good enough, or driving times are worth their cost.
