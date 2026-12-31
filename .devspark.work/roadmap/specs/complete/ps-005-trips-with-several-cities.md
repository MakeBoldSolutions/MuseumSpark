---
id: ps-005
title: Trips with several cities
status: complete
order: 12
depends_on: [ps-001]
blockers: []
delivery: ["PR #69, merged to main as b154566"]
---

# ps-005: Trips with several cities

## Outcome

A trip can move from city to city, and each day shows where the traveler is. This closes the "Trips with several cities" gap.

## Current Reality

- A trip has up to 30 days and one starting town. Stops can be in any city, but a day does not say where it takes place.
- The site has a list of towns with positions, used for the starting town.
- 667 of the 898 cities have one museum, so many trips must cover several.

## Scope and Independence

In scope:

- A place for each day, which carries on to the next day until the visitor changes it
- The place in each day's heading, in the print view and in the list of trips
- Days without museums, such as a travel day
- For a day that changes place: the straight-line distance and a link to directions in a maps app
- A note when a stop is far from that day's place

Out of scope: hotels, flights and rental cars, driving times, our own routing, and suggested routes.

It ships alone: a trip in one city works as it does now.

## Future Health

- Trips and links made with ps-001 must still open. Their starting town stays the place where day 1 starts.
- Settle the day format here, before ps-003 stores it in accounts.
- Places say more about the sender than museums do. Leave them out of a shared link unless the sender includes them, as
  with the starting town.

## Dependencies and Decisions

- Decided: a day's place is where the traveler sleeps, so the next day starts there and a hotel can be attached to it later.
- Decided: visitors choose cities and nights, and the days follow from them (ps-008). A field for each day made long pages.

## Completion Expectations

- A visitor plans five days in three cities, with one travel day, and reads each day's place on a phone.
- A trip saved, and a link made, before this change open with nothing lost.
- It teaches whether people plan by city first or by museum first. That shapes ps-004.
