# Visited museums

**Status**: Complete

## Intended outcome

People mark the museums they have been to, and the next trip starts better for it: the site shows where they have been, and can leave those museums out.

It works without an account, in the browser. A member has the same visits on every device. This needs a branch here and one in ApiSpark.

1. **Mark**: on a museum page, in the lists and in a trip, with a date if they want
2. **From a trip**: a stop that is done today counts as visited, and a trip that is over asks about the other stops
3. **Choose**: museums in lists say "Visited", and "Hide visited" leaves them out
4. **Look back**: a page with all visits, the newest first
5. **Account**: visits follow the member, with the same offer to move as trips and notes

## Acceptance evidence

1. Without an account, someone marks a museum as visited with or without a date, changes the date, and removes the mark. It is still right after a reload, and
   no request goes to ApiSpark.
2. A date in the future is refused with a reason. "Today" is the date where the person is.
3. Favorite and visited are separate: removing one leaves the other. Removing a visit leaves the notes on the museum.
4. Ticking a stop as done on the Today screen records a visit on that date. Taking the tick back removes only a visit that the tick made.
5. A trip that is over, or a day that is over in a running trip, shows its stops that are not marked and lets someone mark each one, with the date of that day.
   Nothing is marked without a tap.
6. When choosing museums for a trip, visited ones say so. "Hide visited" leaves them out, says how many are hidden, and never removes a stop from a trip. The
   choice is remembered in the browser.
7. The same "Hide visited" works in Explore, in "My ranking" and in "Find art".
8. A museum that is no longer listed keeps its visit, with the saved name and without a link.
9. A member sees a visit on a second device after loading the page there. Two members cannot read, change or detect each other's visits.
10. Moving visits to the account happens only when the member agrees. Doing it twice changes nothing, and a visit that is in the account with another date stays
    as it is there. What failed stays in the browser.
11. Without a signal a member can read visits. "Done" on the Today screen still works, and the trip offers that stop again once there is a signal.
12. The backup file has the visits. Older backup files still work.
13. A shared link and a calendar file never contain visits. Signing out removes them from the browser. Deleting the account deletes them. Logs and
    administrators do not show them.
14. All of it works with a keyboard and a screen reader, and on a screen 360 px wide.
15. The served OpenAPI document matches the contract. Tests, lint and build pass in both repositories.

## Material exclusions

Several visits to one museum, star ratings or reviews, photos, a map or statistics of visits, sharing visits, recommendations based on visits, and any effect on
museum scores.

## What we found

Checked on 2027-01-01, MuseumSpark at `ad2aa4b` and ApiSpark at `5880c49`.

- **ApiSpark's members spec already describes visits** (User Story 4): one per museum, with an optional date. `/visited` and `/visited/{museumId}` are in its
  route table but not in the contract or the code.
- **That spec allows only imported museums to be visited** (FR-012). The live server knows 1,302 museums and the site has 1,499, so 197 could not be marked.
  Trips and notes had the same problem and now take any museum ID.
- **"Done" on the Today screen is for one date only** and is forgotten the next day (`running.ts`). The architecture document says that it is not a record of
  visits. It works without a signal, and changes to an account do not.
- **The account store of trips and notes does most of the work**: the copy for reading without a signal, the signs for changes that were not saved, the offer
  to move, and cleaning up at sign-out (`account.ts`, `move.ts`, `PlanSign.tsx`).
- **Choosing museums for a trip has one place for the lists** (`choices.ts`). Saved museums and those with notes come first there. A note of the kind "memory"
  is a sign of a visit, but not proof, so it does not count as one.
- **Extra parts in a backup file and in the server's answer are ignored** by the current site, so adding visits does not break an older page.
- **The privacy page** lists what is kept and must name visits. It also says that "done" is kept for today only.

## Material Decisions

- **Visits work without an account and come first in the browser**, as hearts and notes do. Basis: the vision, "fast and open", and the owner's decision on hearts.
- **One visit for each museum, with an optional date.** Marking again changes the date. Basis: ApiSpark's spec. See question 1.
- **Visits belong to the museum, not to the trip.** Deleting a trip leaves them. Basis: the same rule for notes.
- **In the account, visits are part of `/plan`**, and are saved one at a time under it. This replaces the two `/visited` routes, which were never built. One request
  then reads everything, and the copy for reading without a signal includes visits.
- **Any museum ID is accepted, with the name that the site sends.** This changes FR-012 for visits. Basis: 197 museums could not be marked.
- **No versions for visits.** A visit is one date, so the last change wins. Trips and notes keep their versions.
- **ApiSpark's spec and contract change before its code**, and the contract only gets additions. Basis: its constitution, as for trips and notes.
- **The order is ApiSpark, then its install on the server, then the site.** The site also works with a server that does not have visits yet: it says that they
  are not available for the account, and trips and notes go on as before.
- **A new restore test on the server is not needed.** Visits are in the same database, which was restored on 2027-01-01. A test checks that a restored copy has
  them.

Domain invariant: a visit means that the person said they were there. The site never adds one by itself, apart from "Done", which says so on the screen. A saved
museum ID always means the museum that the person chose.

Architectural constraint: browsing, trips and visits without an account do not depend on ApiSpark. Visits never reach another member, a log, a shared link or an
administrator page.

## Starting points

MuseumSpark, in `site/src/`:

- `members/browserFavorites.ts` and `trips/useStored.ts`: the pattern for keeping something in the browser
- `trips/account.ts`, `move.ts`, `TripProvider.tsx`, `PlanSign.tsx`: the account, its copy, and the offer to move
- `trips/Today.tsx`, `running.ts`, `TripStops.tsx`, `TripPage.tsx`: "Done", and days that are over
- `trips/choices.ts`, `StepMuseums.tsx`: choosing for a trip
- `members/FavoriteButton.tsx` shows every place with a heart: `pages/BrowsePageNew.tsx` (Explore), `pages/MuseumDetailPage.tsx`, `ranking/RankingPage.tsx`,
  `search/SearchPage.tsx`
- `trips/Backup.tsx`, `trips/notes.ts` (backup file), `members/PrivacyPage.tsx`, `pages/RoadmapPage.tsx`

ApiSpark (the MakeBoldSpark.com repository):

- `.devspark.work/specs/museumspark-members/spec.md` and `.knowledge/system/contracts/museumspark-members.yaml`
- `src/MakeBoldSpark.Api/Features/MuseumSpark/`: `MuseumSparkData.cs`, `MuseumSparkPlans.cs`, `PlanModels.cs`, `PlanEndpoints.cs`, and a migration
- `tests/MakeBoldSpark.Api.Tests/Features/MuseumSpark/MuseumSparkPlanTests.cs`

## Verification

- `verify:contract`: the contract test in ApiSpark, and the site's requests checked against the same contract
- `verify:end-to-end`: required, because visits cross two devices, a lost signal and a day that ends. Two Chrome profiles against a local ApiSpark, one 360 px wide
- The database change is tried on a copy with trips, notes and favorites in it. They must be unchanged afterwards
- `stage: post-deploy`, `evidence_class: deployed`: after the install the new routes answer 401 without a session. The site is merged only after that

## Unresolved blockers

None. Four questions have a default, and work can start with them:

1. **Is one visit for each museum enough?** Default: yes, and marking again changes the date. The other choice keeps every visit, for someone who returns to the same museum
   each year. It is harder to add later than now.
2. **Does "Done" on the Today screen also mark the museum as visited?** Default: yes, and the screen says so. The other choice is a separate button.
3. **How exact is a date?** Default: a full date or none. The other choice also allows only a year, for visits from long ago.
4. **Are visited museums shown or hidden at first when choosing?** Default: shown, with "Visited" on them, because people return to museums they like.

## Implementation status

Built in both repositories on 2027-01-01, with the four defaults. Live since 2027-01-02: ApiSpark `049fdac`, MuseumSpark `147e388`.

- ApiSpark: 375 API tests and 441 Portal tests pass. The site has tests for each criterion that a browser test can show.
- Two Chrome profiles against a local ApiSpark, one 360 px wide: marking with the keyboard, a future date, moving, "Done" and taking it back, a day that is over,
  hiding on all four pages, no signal, another member, signing out, a server without visits, and deleting the account.
- Found and fixed: the table of all museums made its page wider than a phone. It did so before this work too.
- Found and fixed: "Done" in the moment before the account has loaded, or without a signal, marked no visit and said nothing until the day was over. The trip
  now asks about that stop as soon as the account can be changed.
- An existing database with a member, trip, note and favorite was upgraded. Every row was unchanged.
- On a page that was loaded with a signal and then loses it, "Done" keeps the visit on the page as "not saved", with a button to save it again.
- Live server, 2027-01-02: the new routes answer 401 without a session, and an unknown route answers 404.
- Live site, 2027-01-02, in Chrome at 360 px without an account: marking, a date after a reload, a future date, hiding in Explore and Find art, and removing the
  mark. No request went to ApiSpark. Not tested: signed in on the live site, and a real phone.

## Next useful action

None for this work. Still worth doing by the owner: sign in on a computer and a phone, mark a visit and see it on both.

## Spec disposition

ps: none
closes_ps: no

| Leftover | Disposition |
|---|---|
| Signed-in test on the live site, and on a real phone | tracked in this file under Next useful action, `stage: post-deploy` |
| A change to a trip is refused while the account is still loading | dropped: it says so, and it was like that before this work. Look again if people run into it |
