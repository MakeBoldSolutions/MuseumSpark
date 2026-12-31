# Notes on museums

**Status**: Complete

## Intended outcome

A person writes private notes on a museum once, each with a category, and every trip with that museum puts them to work.

- Several notes on a museum, in five fixed categories. They can be added, changed, moved to another category and deleted, on the
  museum's page and in a trip
- Each category has its place in a trip:

| Category | Place |
|---|---|
| See | Under the museum, in step 3 (Days) |
| To do | Under the museum, and in one checklist for the whole trip in step 4 (Take it) |
| Practical | With the address and directions |
| Nearby | After the museum, before the next stop |
| Memory | On the museum's page, and in step 2 (Museums) when planning again |

- Step 2 lists museums with notes first, together with the ones saved for later, and says that they have notes
- In a trip, notes can be shown for one category only
- The page says that notes are kept in this browser only. A file can be downloaded as a backup and restored
- Notes are printed with a trip, unless the visitor leaves them out

## Acceptance evidence

1. A museum with a note in every category shows each one in its place, in two different trips.
2. Notes are unchanged after a reload, after a trip is deleted, and after a museum is taken out of a trip.
3. Notes on a museum that the site no longer has can still be read, changed and deleted.
4. A shared link contains no notes and no ticks, and opening one shows none of the sender's.
5. Nothing about notes reaches a server: not their text, and not which museums have them.
6. A backup restores all notes in another browser. Restoring over existing notes loses none of them, and doing it twice adds none
   twice. A damaged file is refused and changes nothing.
7. A note with HTML in it is shown as text.
8. A change in another tab is kept. Notes that cannot be read, or a browser that keeps nothing, give a clear message, and
   nothing is overwritten.
9. A deleted note can be brought back.
10. A ticked to-do is open in another trip with the same museum, and deleting a trip leaves the to-do itself.
11. A printed trip has the notes, and has none when the box is not ticked.
12. Trips and links from before this change still open, and look the same when there are no notes.
13. It works with a keyboard, a screen reader and a 360-pixel screen. `npm test`, lint and `npm run build` pass in `site/`.

## Material exclusions

Custom categories, pictures, sharing notes, notes in accounts, a booking status for stops, a separate filter for museums with
notes, and marking museums as visited.

## Operating assumptions

- Public visitors on the static site at GitHub Pages. No server work and no data changes.
- Notes belong to one browser. The same person can have the site open in two tabs.

## Material Decisions

- **Notes belong to the museum, in five fixed categories, and are never in a shared link.** Basis: owner, recorded in the
  roadmap on 2026-12-31.
- **A ticked to-do is done for that trip only**, so "Book tickets" comes back on the next visit. A to-do for one time only is
  deleted by the visitor. Basis: owner, 2026-12-31.
- **Write first, then the category.** One "Add a note" button opens a text field with the five categories under it. "See" is
  chosen at first, and each category says what it is for. Basis: owner, 2026-12-31.
- **Notes are printed by default.** A box in step 4, ticked at first, leaves them out of a copy for someone else. The page says
  that the link never has them. Basis: owner, 2026-12-31.
- **No separate filter for museums with notes.** They come first in step 2 instead, where people choose museums. Basis: owner
  agreed on 2026-12-31, to keep planning on one path.
- **No "considering" or "booked" on a stop.** A to-do covers booking tickets, and times matter more in the check of a day.
  Basis: owner agreed on 2026-12-31.
- **Notes go inside the four steps of a trip**, not on a new page. Basis: roadmap.

Domain invariant: only the person deletes a note. Removing a trip, a stop or a museum never does.

Architectural constraint: trip pages load only files that are the same for every trip, and notes add no request.

## Starting points

- `site/src/trips/TripProvider.tsx` and `trips.ts`: keeping things in the browser with several tabs, refusing what cannot be read,
  versions of the stored format, and Undo
- `site/src/trips/TripStops.tsx`: one stop. Shared trips use it too, so notes must be left out there
- `site/src/trips/StepMuseums.tsx`: saved museums first
- `site/src/trips/TripPage.tsx`: the steps, and what is printed
- `site/src/pages/MuseumDetailPage.tsx`: the museum's page
- `site/src/members/PrivacyPage.tsx`: must say that notes stay in the browser

## Verification

Prove in a browser, not only in tests: storage with two tabs, the backup file in another browser, printing, a shared link, and
the 360-pixel layout. Reason: these depend on real browser behavior. After deployment, write a note on the live site and find it
in a trip (`stage: post-deploy`).

## Unresolved blockers

None.

## Implementation status

Built and tested in `site/`, and in Chrome at 360 pixels: two tabs, reload, backup in another browser, printing with and without
notes, a shared link. Not tested: a real phone and a screen reader. Not deployed.

## Next useful action

Open a pull request. After deployment, write a note on the live site and find it in a trip.

## Spec disposition

ps: ps-002
closes_ps: yes

| Leftover | Disposition |
|---|---|
| A status for each stop: considering or booked | moved to ps-006 |
| Filtering the museum list to museums with notes, and starting a trip from them | dropped: museums with notes come first in step 2 of a trip |
