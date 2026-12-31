# Trips with several cities

**Status**: Complete

## Intended outcome

A trip can move from city to city, and each day shows where the traveler is.

- A town for each night, from the site's own town list. A night left blank is spent where the night before was
- On the last day, the town where the trip ends: the starting town in one step, another town, or blank
- Each day's heading shows its town, or both towns when the traveler moves that day
- A day that moves: straight-line distance between the towns, and a link to directions
- A day can have no museums, such as a travel day
- The first stop of every day gets directions and a distance from where the traveler woke up. Today only day 1 has this
- A note on a stop that is far from that day's towns
- The towns appear in the list of trips, in the print view and, when the sender includes them, in a shared trip

Added on 2026-12-31, after the owner found adding museums confusing (ps-008, in the same pull request):

- A trip is planned in four steps on one page: where and when, museums, days, take it with you
- Visitors choose cities and nights instead of a town for each day. Museums stay with their city
- "Add to trip" starts a trip in the museum's city, names the only trip, or asks which of several

## Acceptance evidence

1. Five days in three cities, with one travel day, are unchanged after a reload and readable at 360 pixels wide.
2. Changing the town of one night also changes the blank nights after it, and no others.
3. A trip saved before this change opens with every stop, day, date, starting town and note. So does an old link.
4. A tab still running the old version cannot erase towns that a newer tab saved.
5. A shared link contains no towns unless the sender includes them, and no note unless the sender includes that. Each choice
   works without the other.
6. Removing a city says so and how many museums lose their day, and can be undone. No museum leaves the trip.
7. A new start date moves every date and no town.
8. A trip without towns looks and works as it does now, except for the two separate choices when sharing.
9. Trip pages still load only files that are the same for every trip.
10. It works with a keyboard and a screen reader. `npm test`, lint and `npm run build` pass in `site/`.

## Material exclusions

Hotels, flights and rental cars, street addresses, driving times, our own routing, suggested routes, automatic routes,
opening-hours checks, notes on museums, and accounts.

## Operating assumptions

- Public visitors on the static site at GitHub Pages. No server work and no data changes.
- The town list covers the US and Canada, so a night elsewhere cannot be named.
- The town list has the city names of 1,339 of the 1,499 museums. New York is listed as New York City; the search now finds it
  as "New York, NY" too. Most of the others are small villages, where the field suggests a larger town nearby.
- Trips made with the first version are already in people's browsers.

## Material Decisions

- **A day's town is where the traveler sleeps.** A day starts where the night before was spent, and day 1 starts in the
  starting town. This also gives a hotel a place later. Basis: owner, 2026-12-31.
- **The last day's town is where the trip ends, and the visitor chooses it.** Going home is offered, never assumed, because
  trips can be one-way. Left blank, the trip ends where the last night was spent. Basis: owner, 2026-12-31.
- **The starting town stays separate.** The roadmap item says it becomes the place for day 1. That does not fit: someone who
  leaves home on day 1 sleeps somewhere else that night. Basis: the decision above. The roadmap item needs this correction.
- **Towns stay out of a shared link unless the sender includes them.** One choice covers every town, also where the trip
  starts and ends. The note gets its own choice, so sharing a route does not share a private note. Both are off at first.
  This splits today's single choice. Basis: owner, 2026-12-31.
- **"Far" means more than 60 miles, in a straight line, from both of the day's towns.** It is a note, never a refusal.
  Basis: ours. Easy to change.
- **Start a trip, then add museums.** The heart only means "save for later". The site asks which trip when there are several,
  so it no longer remembers a current one. Basis: owner, 2026-12-31.
- **Towns belong to numbered days.** A trip that is only a list has a starting town and nothing else.

Domain invariant: changing cities or nights never takes a museum out of the trip. A museum moves only together with its city.

Architectural constraint: every trip and link made before this change stays readable. What an older version of the site
cannot understand, it must refuse to overwrite.

## Starting points

- `site/src/trips/trips.ts`: the trip format, reading, links, `setDays` and `daysOf`. `readSaved` refuses an unknown version,
  and `readTrip` drops unknown fields, so adding a field without a new version would fail evidence 4
- `site/src/trips/TripStops.tsx`: day headings, and where the first stop's directions start
- `site/src/trips/TripPage.tsx`: the starting town field, and what a shared link includes
- `site/src/trips/SharedTripPage.tsx`, `TripsPage.tsx`: the towns of a shared trip and in the list
- `site/src/lib/search.ts`: finding a town, and distance

## Verification

Prove in a browser, not only in tests: trips stored by the live version, two tabs with different versions, a shared link
through the 404 redirect, printing, and the 360-pixel layout. Reason: these depend on stored data and real browser behavior.
After deployment, open a trip made before the change on the live site (`stage: post-deploy`).

## Unresolved blockers

None.

## Implementation status

Built and verified locally on 2026-12-31, in tests and in Chrome with the production build. The old-tab check used the build
from before this change. Not tested with a real screen reader or a real phone.

## Next useful action

Review and merge. Then open a trip made before the change on the live site (`stage: post-deploy`), and mark
both items complete with `/devspark-roadmap`.

## Spec disposition

ps: ps-005
closes_ps: yes

| Leftover | Disposition |
|---|---|
| none | |
