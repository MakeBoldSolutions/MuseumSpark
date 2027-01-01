# Today screen and offline use

**Status**: Complete

## Intended outcome

During a trip, the phone opens on today's plan, and the plan works without a signal. This branch delivers all of ps-007.

1. **Today**: a trip that is running opens on the current day, with the place, the stops in order, what comes next, and tomorrow's first stop
2. **Without a signal**: trips that are in this browser open with their addresses, phone numbers and notes
3. **Honest about age**: the page says when it cannot reach the site, and how old the museum facts are
4. **Calendar file**: the visitor can put the days of a trip in their own calendar

## Acceptance evidence

1. On a day of the trip, its page opens on Today, and "Trips" shows the trip first with a link to today. Before and after those days, and for a trip
   without a start date, everything works as now.
2. Today shows the day and town, the stops in order with address, phone, directions and notes, and tomorrow's first stop. It also works for a day
   without museums, a travel day, the last day, and two trips on the same day. It follows the phone's date, also when that changes while the page is open.
3. After one visit to a trip with a signal, the browser opens `/trips` and `/trips/<id>` without one, also after it was closed and from a typed address.
   Changing the trip and its notes works too, because both are in the browser.
4. A very weak signal does not leave an empty page: the saved copy opens within a few seconds.
5. Without a signal, links that need one say so. This covers directions, museum websites and pages that are not saved.
6. After a release, the next visit with a signal shows the new version. A page never gets files from two versions, also when saving stops halfway. A test
   with two different builds shows it.
7. Saving makes the same requests for every trip, and none of them names a museum, a town or a trip.
8. Visitors who never open a trip download nothing extra.
9. The calendar file opens in Google Calendar, Apple Calendar and Outlook with the right days. It has no invented times, and no private notes.
10. It works at 360 pixels and with a keyboard. Site tests, lint and `npm run build` pass.

## Material exclusions

Saved maps, notifications, an app in an app store, museum pages and search without a signal, opening hours (ps-006), visited museums, and trips in
accounts (ps-003). No change to the trip format, the shared link or the backup file.

## What we found

Checked on 2027-01-01 at `d8a00cb`. The claims of ps-007 are right: there is no offline support, no Today view and no calendar file.

- **Little has to be saved.** A trip needs the page, one script, one style file, and three lists: museums, memberships and towns. Together that is about
  470 KB compressed. The lists are the same for everyone, so they do not show which museums are in a trip.
- **All addresses are there, and most phone numbers.** 1,499 of 1,499 museums have a street address and 1,243 have a phone number. The trip
  does not show the phone number yet.
- **A typed address is an error page first.** GitHub Pages answers `/trips` with a 404 page that sends the browser on. Without a signal that does not
  work, so the saved copy must answer these addresses itself. `/art-institute.html` and `/data/` must stay as they are.
- **The site is released often**: 30 times in the last three days. A new version must be cheap to fetch when most files are the same.
- **The fonts come from Google.** Without a signal the phone's own font is used.
- **Nothing says which stops are done.** "What comes next" needs an answer to that, see question 1.
- **The privacy page** lists what stays in the browser. The saved copy of the site has to be added there.

Two limits of iPhones, from WebKit's public posts and bug reports, not tested by us:

- Safari may delete what a site keeps after seven days of using Safari without opening that site. That covers trips and notes, so it is a risk today
  already. Opening the trip resets it. The page should advise opening the trip shortly before leaving, and keeping a backup.
- A site on the iPhone's home screen has its own storage, apart from Safari. Trips made in Safari are not there. So we do not invite people to
  install the site.

## Material Decisions

- **One branch for all four parts.** Basis: each is small, and together they close the gap "Using the plan on the road".
- **Save the whole set or nothing.** Basis: ps-007, "A phone must never mix old and new files".
- **With a signal, the newest version wins. The saved copy is only for when the site does not answer in time.** Basis: ps-007, and the number of releases.
- **The saved copy can be switched off by a release.** A mistake here could keep a phone on an old version, so there must be a way out that works
  without the visitor doing anything. Basis: routine safety.
- **No new package.** The list of files is short and is made when the site is built. Basis: the site has three packages besides its tools.
- **No times in the calendar.** One all-day entry for each day, with the town and the museums with their addresses. Importing the file again must
  update the entries where the calendar allows it. Basis: ps-007, "Never invent a time".
- **Notes stay out of the calendar file**, because calendars are often shared and kept by other companies. Basis: vision, "What a person saves is private".

Domain invariant: what a person sees on the road is the trip as they last saved it in this browser. Nothing about offline use changes or deletes a trip or
a note.

Architectural constraint: all files that a page uses come from one version of the site. What is saved does not depend on what is in someone's trips.

## Starting points

- `site/src/trips/TripPage.tsx`: `firstStep` decides where a trip opens. The steps are in the address as `?step=`
- `site/src/trips/trips.ts`: `daysOf`, `moves`, `townsOf`, `directions`. Dates are text, `YYYY-MM-DD`, counted in UTC. Today must come from the phone's
  own date
- `site/src/trips/TripStops.tsx`: a stop with its address, links, card and notes. Use it again for Today
- `site/src/trips/useMuseumFacts.ts` and `useTowns.ts`: the three lists. `museum-list.json` has `generated_at` for the age
- `site/src/trips/TripsPage.tsx`, `SharedTripPage.tsx`, `Backup.tsx` (makes a file to download), `site/src/members/PrivacyPage.tsx`
- `site/public/404.html`, the script in `site/index.html`, and `postbuild` in `site/package.json`
- `site/src/members/MemberProvider.tsx`: asks ApiSpark at the start when someone is signed in. Without a signal, that must not disturb a trip

## Verification

- `verify:end-to-end`: required, because this depends on how a real browser keeps files. In Chrome against the built site: no network, a very slow
  network, a typed address, two builds after each other, saving that stops halfway, and the switch-off
- Requests recorded for two different trips, and compared
- The calendar file checked against the standard (RFC 5545): long lines, commas and line breaks, the last day, a trip over New Year
- A phone cannot test this before the release, because browsers keep a site for offline use only over HTTPS
- `stage: post-deploy`, `evidence_class: deployed`: on a real phone, open a trip, switch on airplane mode and open it again. After the next release, the
  phone shows the new version

## Unresolved blockers

None. Four questions have a default, so the work can start:

1. How does Today know what comes next? Default: a "Done" button at each stop, kept in this browser for that day only. The next stop is the first one that
   is not done. Visited museums are a later item, and this does not decide how they are stored.
2. When does the browser save the site? Default: when someone opens a trip, or "Trips" while they have one. A short line then says that trips also open
   without a signal.
3. Should the site's start page also lead to today's plan? Default: yes, one line at the top while a trip is running. It does not jump there by itself.
4. May the calendar file have the visitor's notes? Default: no.

## Implementation status

Complete on 2027-01-01. All criteria are met, except that the calendar file was not opened in the three calendar apps (criterion 9), only checked against
the standard. The four questions were built with their defaults. Choices made while building:

- The lists are asked for with a part of their content's sum in the address, and the saved copy refuses other content. Names alone could not
  promise "never two versions".
- The saved page comes from the build. Cloudflare adds a script to every HTML page, so the page from the server differs each time.
- The page waits four seconds for the site, then the saved copy opens.
- `VITE_OFFLINE=off` at a build makes every browser delete its copy.
- The phone number of a museum now shows in every trip, also when planning and sharing.
- A shared trip that someone opens also makes the browser keep the site.

Checks in Chrome, with three real builds and a server that answers like GitHub Pages: nothing is saved without a trip; the same requests for two
trips; a typed address without a signal; changing a trip without a signal; a slow site (4.1 seconds); a release whose script is slow; saving that stops
halfway; the new version after a release, saved about 3 seconds after the visit; the switch-off. The live script and styles are the same bytes as in the build.

After the release, on 2027-01-01: the live site opens a trip without a signal in Chrome. Cloudflare kept `sw.js` for four hours, which our test server
did not do, so saved copies would update late. Fixed on `011-work-saved-copy-update`: each build asks for its own `sw.js`.

## Next useful action

Commit, merge and release. Then the check on a real phone under Verification, and opening a calendar file in the owner's calendar.

## Spec disposition

ps: ps-007
closes_ps: yes

| Leftover | Disposition |
|---|---|
| Changing a trip without a signal once it is in an account | moved to ps-003 |
| Airplane mode on a real phone, and the first release after this one | tracked in this file under Verification, `stage: post-deploy` |
| Which facts people need on the day | dropped: the site has no tracking, so the owner hears this from people who use it |
