# Build a trip

**Status**: Complete

## Intended outcome

Anyone can turn museums into a trip, without an account, and open it on a phone.

- Several trips, each with a name, optional dates, an optional starting town and a note
- "Add to trip" in Find art, My ranking, All museums, Favorites and on museum pages
- Stops in order, optionally grouped into Day 1, Day 2 and so on, with the visitor's own visit length added up by day
- The visitor picks the programs their card is in, once
- At each stop: address, hours link where known, and whether their card works there, with its limits
- Directions, a link that opens a copy, and a print view
- The page says the trip is kept in this browser only. The home page and `/roadmap` page are corrected: trips and notes
  move up; history and science scores, and Europe and Asia, go

## Acceptance evidence

1. A trip of five museums over two days is unchanged after a reload.
2. The link opens the same stops, days and order in another browser, at phone size.
3. A damaged link or blocked storage gives a clear message and never overwrites an existing trip.
4. A test shows that opening or sharing a trip sends none of its details to a server.
5. It works with a keyboard, a screen reader and a 360-pixel screen.
6. "Add to trip" adds to the trip last worked on, names it, and can be undone or sent to another trip.
7. A new start date moves every day's date and no stop.
8. A shared link contains no membership cards, and the note and starting town only when the sender includes them.
9. `npm test` and `npm run build` pass in `site/`; the Python tests pass if data scripts change.

## Material exclusions

Museum notes, accounts, suggestions, custom stops such as hotels and restaurants, our own routing, and working on a trip together.

## Operating assumptions

- Public visitors on the static site at GitHub Pages. No server work.
- A trip belongs to one browser. The same person can have it open in two tabs.

## Material Decisions

- **Directions go from one stop to the next.** Google Maps links need no key, but allow three waypoints in mobile browsers,
  nine elsewhere, and 2,048 characters. Basis: developers.google.com/maps/documentation/urls/get-started, read 2026-12-31.
- **A shared trip is in the part of the link after `#`**, which browsers do not send. `site/public/404.html` and
  `site/index.html` keep it; `site/scripts/deep-links.test.mjs` tests that.
- **The trip's note and starting town stay out of the link** unless the sender includes them. The town can be where
  someone lives. Basis: recommended to the owner, not yet confirmed. Easy to change.
- **A starting town, not custom stops.** One for each trip, from the site's own town list; no street address. Every other stop
  is a museum. Basis: owner, 2026-12-31.
- **Visitors pick their cards** (NARM, ROAM, Mod/Co, MARP, AMRN). The choice stays in the browser and applies to every trip.
  Until they pick, a stop shows every program the museum is in. Basis: owner, 2026-12-31; the fallback is ours.
- **Days are numbered and optional.** A start date adds dates to them. Basis: owner, 2026-12-31.
- **"Add to trip" uses the trip last worked on**, says which, and offers Undo or another trip. Without a trip, it starts one.
  Basis: owner, 2026-12-31; starting one is ours.
- **Limits come from ApiSpark's members spec**, so trips can move to accounts: 100 trips, 100 museums in each, no museum
  twice in a trip, names up to 100 characters, notes up to 2,000.

- **Trip pages load only files that are the same for every trip**, so the web host cannot see which museums are in one. The
  hours link moved into `museum-list.json` for this. `site/src/trips/trip-pages.test.tsx` checks it.
- **Trips is a section of the top bar**, because trips are the site's main goal.

Domain invariant: a stop always means the museum the visitor chose. If the museum is merged or removed, the stop stays,
with its saved name, marked as no longer listed.

## Starting points

- `site/src/ranking/RankingPage.tsx`: saving in the browser when storage may be blocked, and copying a link
- `site/src/members/FavoriteButton.tsx`: a button used in every museum list
- `site/src/components/MuseumPrograms.tsx`: what a membership gets
- `site/src/trips/`: everything about trips

## Verification

Prove in a browser, not only in tests: storage, the shared link through the 404 redirect, printing, and the 360-pixel
layout. Reason: these depend on real browser behavior. After deployment, open a shared link on a phone from the live
site (`stage: post-deploy`).

## Unresolved blockers

None.

## Implementation status

Built and verified locally on 2026-12-31, in tests and in Chrome with the production build.

## Next useful action

Review and merge. Then open a shared link from the live site on a real phone (`stage: post-deploy`).

## Spec disposition

ps: ps-001
closes_ps: yes

| Leftover | Disposition |
|---|---|
| none | |
