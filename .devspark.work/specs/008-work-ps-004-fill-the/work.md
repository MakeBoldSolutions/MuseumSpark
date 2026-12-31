# Fill the trip

**Status**: Complete

## Intended outcome

A trip helps to decide which museums to visit, and in which order. Today step 2 lists every museum within 60 miles, nearest first. Near New
York that is 85 museums, starting with the Museum of American Finance.

1. **Best first**: step 2 starts with the museums that are worth the visit, and each says why. "Nearest first" stays one click away
2. **For you**: someone who saved a ranking on "Rank museums your way" gets that order
3. **Near a museum**: from any museum in the trip, see what else is close to it
4. **A shorter order**: on request, the site suggests an order for one day. The visitor accepts or refuses it

## Acceptance evidence

1. For New York, Kansas City, Minneapolis, Pittsburgh, Toronto and Boston, the first museum listed is the Metropolitan, Nelson-Atkins,
   Minneapolis Institute of Arts, Carnegie, Art Gallery of Ontario and Museum of Fine Arts. A check with the real data shows it.
2. Each ranked museum gives one or two reasons, such as "Collection: 443 paintings". A museum without a priority score says so.
3. Museums that cannot be ranked are not hidden. They follow under a heading of their own, nearest first.
4. Saved museums and those with a note still come first, as today.
5. With a saved ranking, "For you" is the first choice and uses its sliders and painters. Its limits on distance and program are not used, and
   the page says so. Without a saved ranking, a link leads to the ranking page.
6. If the ranking data does not load, the list is nearest first, as today, and adding museums works.
7. "Museums nearby" at a stop lists museums around that stop, without the stop itself. A museum added from there goes to the same day.
8. "Suggest an order" shows the new order and both distances, and changes nothing until accepted. Undo brings the old order back. If the
   order is already the shortest, it says so.
9. The suggested order starts and ends in the towns of that day, if they are known. A stop without a position stays in the day, at the end, and
   is named.
10. Every distance says that it is a straight line.
11. Nothing new is stored, and nothing about the trip is sent. Old trips, links and backups work unchanged.
12. It works with a keyboard and at 360 pixels. Site tests, lint and `npm run build` pass.

## Material exclusions

Driving times, museums along a route, moving museums between days, filling a day automatically, checking opening hours (ps-006), AI, changing
scores or the priority formula, new sliders, and rubrics (ps-013).

## What the data shows

Checked on 2026-12-31 at `b80ad4c`, for museums within 60 miles of the city.

| City | Museums | With a priority score | First by priority score | First by art |
|---|---|---|---|---|
| New York | 85 | 15 | Whitney | Metropolitan (no score) |
| Toronto | 22 | 2, both near Buffalo | Buffalo AKG, 56 miles away | Buffalo AKG, then Art Gallery of Ontario (no score) |
| Kansas City | 7 | 2 | Spencer, 37 miles away | Nelson-Atkins (no score) |
| Pittsburgh | 8 | 4 | Mattress Factory | Carnegie (no score) |
| Erie | 5 | 0 | none | Erie Art Museum |

"First by art" is the existing ranking code with size of the collection at 2, and Impressionist, modern and older art at 1 each. It works for
museums without a priority score, because it also counts known paintings. It takes at most 20 milliseconds.

## Material Decisions

- **"Best first" uses the existing ranking code with fixed weights, not the priority score.** Basis: the table above. By priority score, the
  best-known museums of these cities would be missing or last. The owner can still object, see question 1.
- **Being near the city counts too.** Without it, Buffalo comes before Toronto's own museum. By calculation, "near" at 2 puts Toronto's
  first. Checked with the real data: all six cities start with the expected museum, and a weight of 0 or 1 puts Buffalo first. Basis: the table above.
- **A saved ranking is read from the browser, where the ranking page keeps it.** There is no second place to set preferences. Basis: ps-004.
- **Rubrics come later, and this must fit them.** The owner's vision: a rubric is the set of rules for one score, a museum is scored on one rubric
  at a time, and users manage the rubrics. That is work for ps-013. Here it means that the list only uses the signals in
  `data/index/ranking.json`, so a score from a new rubric can join without changing the trip pages. Basis: owner, 2026-12-31.
- **The order is suggested for one day at a time.** Days are often in different cities. Basis: routine choice.

Domain invariant: nothing is added, moved or removed in a trip unless the visitor does it.

Architectural constraint: one ranking function and one distance function for the whole site. The visitor's own position is not used here.

## Starting points

- `site/src/trips/StepMuseums.tsx`: the list, its order, and `toggle`, which picks the day
- `site/src/lib/ranking.ts`: `rank`, `readRules`, `Reason`; it leaves out museums about which nothing is known
- `site/src/ranking/RankingPage.tsx`: the saved ranking is under `museumspark.ranking`. `readSaved` must move to a shared file
- `site/src/trips/trips.ts`: `daysOf` gives the start and end town of each day; `restorePlan` and `move` show how changes and Undo work
- `site/src/trips/TripStops.tsx`: a day and its stops
- Tests that fix today's behavior: "nearest first" in `trip-pages.test.tsx`

## Verification

- Proof needed: real data, because tests use invented museums. Check the six cities, and look at the pages in a browser at 360 pixels
- The suggested order must never be longer than the visitor's own. Compare it with every possible order for small days
- No other shape that needs special proof: no server, no stored format and no outside contract changes

## Unresolved blockers

None. The owner started the work without answering the two questions, so the defaults are used:

1. "Best art first" may differ from "Our pick" on the ranking page.
2. Museums without a strong reason to go follow under "Other museums, nearest first". History museums are first for someone who saved such a ranking.

## Implementation status

Done. Choices made while building:

- A museum is in the first group only when something about it stands out, such as a level of 3 or more for modern art.
- Near a museum in the trip the limit is 25 miles, and the nearest come first.
- An order is suggested only when it saves at least 1 mile, for 2 to 12 museums in a day. Up to 6 museums, a test compares it with every possible order.

Checked in Chrome at 360 pixels with the real data: the six cities and Erie, the keyboard for the suggested order, "Museums nearby", and a saved
ranking. No page was too wide and no error appeared. Not checked: a screen reader, and people who plan a real trip with it.

## Next useful action

Commit, close ps-004 in the roadmap and merge.

## Spec disposition

ps: ps-004
closes_ps: yes

| Leftover | Disposition |
|---|---|
| Learning whether straight lines are enough, or a routing service is worth its cost | tracked in the roadmap, under "Experiments and Uncertainties" |
