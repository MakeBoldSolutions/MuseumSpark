---
id: ps-004
title: Fill the trip
status: complete
order: 40
depends_on: [ps-001, ps-008]
blockers: []
delivery: ["Commit 4c72b7f on 008-work-ps-004-fill-the"]
---

# ps-004: Fill the trip

## Outcome

The site helps decide what belongs in a trip, instead of only recording it. This closes the "choosing what belongs in a
trip" gap.

## Current Reality

- Step 2 of a trip lists every museum within 60 miles of each city, nearest first, and finds others by name. It does not say
  which are worth the visit.
- Distances are calculated in the browser (`site/src/lib/search.ts`), and so are personal rankings (`site/src/lib/ranking.ts`).
- 1,493 of 1,499 museums have a position. Half have at least 5 others within 25 miles; 209 have none.
- Many art museums have no score, so a suggestion can miss a good one.

## Scope and Independence

In scope:

- Suggesting museums close to a stop
- Choosing the best museums near a city first, not only the nearest (ps-008 lists the nearest)
- Using the visitor's own ranking when there is one, and saying why each museum is suggested
- Suggesting an order by straight-line distance, which the visitor can refuse or undo

Out of scope: driving times, museums along a route, automatic day plans, and AI.

It ships alone, on top of ps-008, and does not need ps-002 or ps-003.

## Future Health

- Reuse the existing ranking and distance code instead of a second way to rank.
- The visitor's own position stays in memory, as it does in Find art.

## Dependencies and Decisions

- Say that distances are straight lines, not driving distances.
- Say when a museum has no score, rather than hiding it.

## Completion Expectations

- For a city with many museums, the first ones listed are worth the visit, and each says why.
- Nothing is added or reordered unless the visitor accepts it.
- It teaches whether straight-line distance is enough or a routing service is worth its cost.
