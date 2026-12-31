---
id: ps-001
title: Build a trip
status: complete
order: 10
depends_on: []
blockers: []
delivery: ["PR #68, merged to main as f610ba7"]
---

# ps-001: Build a trip

## Outcome

Anyone can turn museums into a trip, without an account, and open it on a phone. This closes the "Building a trip" gap.

## Current Reality

- Museums can be found, ranked and saved as favorites, but not collected into a plan.
- Addresses, positions and membership details are published for the site. 737 of 1,499 museums have a link to opening hours.
- A ranking can already be saved in the browser or shared as a link.

## Scope and Independence

In scope:

- Several trips, each with a name, optional dates and a note
- Adding a museum from Find art, My ranking, All museums, Favorites or its own page
- Ordering stops, and optionally grouping them by day
- The visitor's own visit length for each stop, added up by day
- At each stop: address, link to opening hours where known, and what a membership gets there
- Directions between stops in a maps app
- A link that opens a copy of the trip, and a print view
- A plain statement that the trip is kept in this browser only
- The home page and `/roadmap` page say what is true and planned

Out of scope: museum notes, accounts, suggestions, our own routing, and working on a trip together.

It ships alone: it needs no server and is useful if nothing follows.

## Future Health

- Use the trip limits in ApiSpark's members spec (100 trips, 100 museums each, name up to 100 characters, note up to 2,000),
  so every trip can move to an account.
- Keep each stop's museum name, so the trip survives when a museum is merged or removed.
- Trip details in a link must not reach a server or its logs.

## Dependencies and Decisions

- Decided: no account needed. A shared link is a copy, so later changes do not follow it.
- Decided: the sender chooses whether the link includes the trip's own note. It is off by default.
- Decided: directions go from one stop to the next, because a maps link takes few stops on a phone.

## Completion Expectations

- A visitor builds a trip of five museums over two days, reloads, and finds it unchanged.
- The link opens the same stops, days and order on a phone.
- It works with a keyboard, a screen reader and a 360-pixel screen.
- It teaches whether people use days or only a list. Settle that before ps-003 fixes the stored format.
