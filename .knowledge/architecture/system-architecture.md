---
id: system-architecture
type: architecture
title: MuseumSpark System Architecture
source_of_truth:
  - scripts/pipeline/run-complete-pipeline.py
  - scripts/builders/build-index.py
  - site/scripts/sync-data.mjs
  - site/src/App.tsx
  - site/src/trips/trip-pages.test.tsx
  - site/src/trips/note-pages.test.tsx
  - site/src/members/members.test.tsx
  - site/scripts/service-worker.js
  - .github/workflows/pages.yml
appliesTo:
  - site/**
  - scripts/builders/**
links:
  references:
    - dataset-design
    - enrichment-pipeline
    - site-deployment
    - data-refresh
    - planned-api
---

# MuseumSpark System Architecture

MuseumSpark is a static site over a JSON dataset. Browsing and search need no server.
A container on the owner's home server refreshes the free data once a week. See [Data Refresh](../operations/data-refresh.md).
Accounts and their favorites use ApiSpark, in the MakeBoldSpark.com repository. They are on because `pages.yml` sets
`VITE_ACCOUNTS`. The site sends ApiSpark nothing until a visitor signs in or asks for an account.

```mermaid
flowchart LR
  R[Walker roster CSV] --> S[data/states/*.json]
  P[Python pipeline] --> S
  S --> I[data/index/*.json]
  S --> Y[site/scripts/sync-data.mjs]
  I --> Y
  Y --> D[site/public/data]
  D --> V[Vite build] --> G[GitHub Pages]
```

## Dataset

- `data/states/{state}.json` holds the canonical museum records.
- `data/schema/museum.schema.json` defines a valid record.
- `data/index/` is derived. Rebuild it with the scripts in `scripts/builders/`; never edit it by hand.
  The exceptions are `walker-reciprocal.csv`, the seed roster, and `added-museums.csv`.
- `data/art/holdings.json` and `data/programs/memberships.json` hold facts by museum ID, apart from the records. The weekly
  refresh writes them. `sync-data.mjs` adds them to each museum's file.

## Pipeline

Python scripts in `scripts/phases/` fill in and score the state files, one phase at a time. See
[enrichment-pipeline.md](../operations/enrichment-pipeline.md).

## Site

- React, TypeScript, Vite, Tailwind CSS and React Router, in `site/`.
- All searching, filtering and sorting happens in the browser.
- `/search` finds museums by artist and distance. It downloads a list of artists, one file for the chosen artist and,
  when needed, the towns in `data/places/places.json`: at most 150 KB compressed together. The visitor's own position stays in
  memory and must never reach an address, a request or storage; a test checks this.
- `site/src/components/Navigation.tsx` lists the sections of the top bar and their pages. Add a new page there.
- `/rank` lets visitors weigh what matters to them. `site/scripts/ranking-signals.mjs` turns records and paintings into levels from 0 to 5
  (`data/index/ranking.json`, made on every build), and `site/src/lib/ranking.ts` ranks in the browser. **To add a slider, add a signal
  to `ranking-signals.mjs`**; the page reads the list. A signal known for fewer than 100 museums stays hidden until the data is there.
- `TripProvider` gives every page the trips and notes: those of the account for a member who is signed in, otherwise those in the browser. Pages use
  `useTrips` and `useNotes` and do not know which. The two are only mixed when the member agrees (`move.ts`), and each part leaves the browser only after the
  account has it.
- `account.ts` holds the account's trips, notes and visits. **A change is a function.** It shows at once, is sent, and is made again when the server answers 409 with a
  newer version. When both changed the same text, the member chooses. What could not be saved stays on the page.
  - A copy for reading without a signal has its own place in the browser, and nothing can be changed in it. Signing out deletes it, with drafts and what was
    done today. Something new that holds data of an account must be deleted there too (`Account.close`).
  - The server checks the same limits as `trips.ts` and `notes.ts`. Change both. A trip also names its format: a site that does not know it shows a message
    and leaves the trip alone. **Raise `FORMAT` on both sides when an older site would lose something.**
  - Without these routes on the server, or when it is down and there is no copy, the trips in the browser work as they do without an account.
- `/trips` keeps trips in the browser's storage (`site/src/trips/`) for someone without an account. Every change starts from what is stored at that
  moment, because another tab may have changed it. Stored trips that cannot be read are never overwritten.
- A trip has a town for the night after each day, and the next day starts there. A blank night is spent where the night before was; the
  last one is where the trip ends. Visitors choose cities and nights; `trips.ts` makes the days from them and moves museums with their city. **When the stored format of trips changes, raise its version in `trips.ts` and keep reading the older
  ones.** A tab that still runs the old site then refuses the new format instead of erasing what it does not know.
- A trip is planned in four steps on `/trips/:id` (`?step=where`, `museums`, `days`, `take`). `/trips/new` asks for the first city and saves nothing before
  it is chosen. A museum's "Add to trip" starts a trip or names the trip it goes to; the site never picks one of several by itself.
- While a trip runs, it opens on that day (`?step=today`, `Today.tsx`), by the date of the device. The first page and `/trips` link to it. The stops
  marked as done are kept for one date only (`running.ts`). "Done" also marks the visit,
  which stays, and taking it back removes only the visit that it marked.
- Once someone opens a trip, the browser keeps a copy of the site, and trips open without a signal. `site/scripts/offline.mjs` makes `sw.js` from
  `service-worker.js` after each build, with five files: the script, the styles, and the lists of museums, programs and towns.
  - **A page never gets files from two versions.** The lists are asked for with a part of their SHA-256 in the address (`?v=`), and the worker refuses other
    content. A version is used only when it is complete. A new list that trips need belongs in `LISTS` in `offline.mjs` and in `fetchList` in `api.ts`.
  - With a signal the newest page opens. The saved one opens when the site does not answer within four seconds, and says so.
  - The saved page comes from the build, not from the server, because Cloudflare adds a script to every page.
  - The saved files are the same for every visitor. Saving a file because of what is in a trip would show the web server what is in it.
  - The site does not invite people to put it on a home screen: on an iPhone that copy has a storage of its own, without the trips made in Safari.
- The calendar file (`calendar.ts`) has one all-day entry for each day. It has no times, because trips have none, and no notes, because calendars are shared.
- `/trips/shared#…` opens a copy of a trip. The trip is after the `#`, which browsers do not send. The link leaves out membership
  cards, and has the towns and the note only when the sender includes them, each with its own choice.
- **Trip pages must load only files that are the same for every trip.** A saved ranking with painters also loads their files, as `/rank` does. A file for each museum would tell the web server which
  museums are in it. That is why `museum-list.json` has the link to opening hours. A test checks this.
- Step 2 puts museums in order with `rank()` in `site/src/lib/ranking.ts`: with the visitor's saved ranking (`site/src/ranking/savedRanking.ts`), or
  with the fixed weights `BEST_ART`. **The priority score does not decide this order**, because most museums do not have one; near New York the
  Metropolitan would be missing. The weights use only signals from `ranking.json`, so a new signal needs no change in the trip pages.
  A museum without a strong reason to go is listed after the others and is never hidden (`site/src/trips/choices.ts`).
- "Museums nearby" at a stop opens step 2 around that museum (`?step=museums&near=<museum ID>`).
- `site/src/trips/order.ts` finds the shortest order for the museums of a day, in straight lines, for at most 12. **The site only suggests**: a trip
  changes when the visitor accepts.
- A stop keeps the museum's ID and its name when it was added. When the site no longer has the museum, the stop stays and says so.
- Notes belong to a museum, in five fixed categories (`site/src/trips/notes.ts`), and every trip with the museum shows them. They have
  their own place in the browser's storage, with the to-dos that are done for each trip. Trips do not hold them, so a link cannot
  either. **Only the visitor deletes a note**: removing a trip, a stop or a museum never does. `/trips` lists all notes, also those on museums that
  are gone. A note that is not saved yet is a draft in the tab's session storage (`drafts.ts`).
- Visits belong to a museum, one for each, with a date or none (`visits.ts`). They are in the browser or the account like notes, and deleting a trip leaves
  them. **The site never adds a visit by itself**: "Done" says that it does, and a day that is over only asks (`VisitParts.tsx`).
  - "Hide visited" is one choice for all lists, kept in the browser (`hideVisited.ts`). It never takes a stop out of a trip.
  - Visits have no versions on the server: the last date counts. A move or a backup adds what is missing and changes no date.
  - With a server that has no visits, the account says so and everything else works.
- Favorites of someone who is not signed in stay in the browser (`site/src/members/browserFavorites.ts`). `MemberProvider` gives pages
  one list: the account's when signed in, otherwise the browser's. **The two are only mixed when the member agrees**, because several
  people can use one browser. After sign-in the member is asked once.
- The backup file (`site/src/trips/Backup.tsx`) has the trips, the visits and the notes with what is done, of the account or of the browser, and the browser's
  favorites. Files from before it had all of them still work. Restoring never replaces anything.
- `useStored.ts` keeps trips, notes, visits and these favorites: use it for anything else that stays in the browser.
- The mood sliders and "More like this" come from `data/moods/moods.json`. A person runs `scripts/builders/build-moods.py` after descriptions
  change; the weekly refresh does not. `site/scripts/moods.mjs` leaves out a museum whose text has changed since.
- `/roadmap` shows the plan and how complete the data is. Its numbers come from `data/index/coverage.json`, made on every build.
- `/roadmap/scoring` has the rubric of each score, from `data/rubrics/`. The sync script puts them in `data/rubrics/all.json` with the names of the
  example museums. `/roadmap/scoring#hat_strength` opens one, and museum pages link there. Rubrics by users are in `data/rubrics/users/`.
- `site/scripts/scores.mjs` reads which rubrics exist and makes `data/index/scores.json` for "Find by a score" on `/browse`, the sliders for rubrics by
  users, and what a museum page says about them. **A new rubric needs no change to the site's code.** Not scored is never a 0.
- `/memberships` explains the reciprocal programs, `/memberships/directory` lists every place in them, and
  `/memberships/how-the-list-is-made` has the sources and who joined or left. They read `data/programs/programs.json` and `directory.json`, which the sync script makes.
- `site/scripts/sync-data.mjs` runs before every dev start and build. It copies `data/` into
  `site/public/data`, writes a small `museum-list.json` for browsing, and writes one file per museum.

**Anything placed under `data/` is published** unless `sync-data.mjs` excludes it. It skips names equal to
`cache` or `archive`, names starting with `m_`, names containing `.backup`, and the raw
program lists (`rosters.json`, `fixed-rosters.csv`). It also removes
maintainers' notes and any Google hours, ratings or reviews, and stops the build if any remain. Keep unpublished inputs out of
`data/`; the product owner's spreadsheets live in `scripts/sources/` for this reason.
