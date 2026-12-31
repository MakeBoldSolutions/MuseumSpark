# Vision: MuseumSpark

## Product Purpose

A museum membership can open more than a thousand doors, but the list does not say which are worth the trip. MuseumSpark
helps people choose museums, plan the trip and remember the visit. Planning trips is the main goal.

## Target Users and Outcomes

The public: art lovers who travel, especially members of a museum in a reciprocal program. They can:

- decide which museums deserve their time
- turn ideas collected over months into a trip
- arrive knowing what to see, what to do first and what their card gets them

A few trusted users, chosen by the product owner, know museums well. They improve the scores that everyone uses.

## Defining Attributes

- **Interactive**: people shape the plan with their own order, notes and preferences.
- **Honest**: it shows where facts come from, what is a guess and what is not known.
- **Fast and open**: finding museums and building a trip need no account.
- **Private**: trips and notes belong to the person who wrote them.
- **Useful on the road**: a plan works on a phone.

## Essential Capabilities

1. Find museums by painter, place, membership or taste.
2. See why a museum ranks where it does.
3. Know what a membership card gets you at each museum.
4. Build a trip: museums in order, by day, with the time you want at each.
5. Keep several private notes on a museum, by category, and use them in every trip that includes it.
6. Remember visits, so the next trip starts better.
7. Trusted users update museum scores, one at a time or many at once. They are a source of scores beside the product owner and
   language models, under the same rules.

## Explicit Exclusions

- Booking and ticket sales
- Public reviews and ratings. Visitors do not vote on scores
- A live source for opening hours and prices: the site links to the museum
- Museums outside North America as a goal, and scores for history and science museums
- A collection guide like the Art Institute pages for every museum; those pages are an extra

## Success Criteria

- Someone with a card, a city and a free weekend leaves with a short plan they trust, and can open it on their phone.
- An idea noted on a museum months ago appears when that museum joins a trip.
- A trusted user who knows a museum can correct its score, and everyone can see where a score comes from.
- Nobody loses saved work without having been warned and offered a way to keep it.

The product is complete when a person can choose, plan, visit and remember without keeping a list somewhere else.

## Nonnegotiable Constraints

- The automatic data refresh uses only free public information.
- The product owner's scoring rules are authoritative. Every source of scores follows them, and none changes the formula.
- Browsing works when ApiSpark is down.
- What a person saves is private. A shared trip never contains their museum notes.
