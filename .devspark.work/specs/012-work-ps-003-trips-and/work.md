# Trips and notes in an account

**Status**: Complete

## Intended outcome

A member sees and edits the same trips and notes on every device. People without an account keep everything as it is now. This branch and one in ApiSpark
deliver all of ps-003.

1. **ApiSpark keeps trips and notes**, private to each member, with their versions
2. **The site uses the account** for someone who is signed in, on the same pages as today
3. **Moving**: after sign-in the site offers to move the trips and notes of this browser into the account
4. **No silent loss**: two devices that change the same thing never overwrite each other unnoticed

## Acceptance evidence

1. A trip with its notes and ticks, made on a computer, shows on a phone after signing in there, and the other way round.
2. Moving happens only when the member agrees. Doing it twice makes no duplicates. When it stops halfway, everything is in the account or still in the
   browser, and the member can go on. What was moved is then only in the account.
3. A trip with a museum that ApiSpark does not know, or that is no longer listed, moves completely and can be changed.
4. Two devices change one trip: changes to the plan are both kept where they fit together. When both changed the same text, the member sees both texts and
   chooses.
5. A change that could not be saved says so, and the typed text is still there.
6. Tests with two members show that neither can read, change or detect the trips and notes of the other, also with the same trip ID.
7. Without a signal a member can read the trips that were loaded before, and cannot change them. After signing out, nothing of the account is left in the
   browser.
8. Someone who never signed in causes no request to ApiSpark. When ApiSpark is down, or does not have these routes yet, the trips in the browser work
   as today.
9. Deleting the account deletes its trips and notes. An import of museums changes none of them. Logs and administrators do not show them.
10. A restore from backup returns a test member's trips and notes. This is done **before** members are offered to move anything.
11. The served OpenAPI document matches the contract. The tests of both apps in ApiSpark pass, and the site's tests, lint and build.

## Material exclusions

Visited museums, sharing between members, changing trips without a signal, saved rankings and "done today" in the account, other kinds of stops such as
hotels, and any change to sign-in or approval.

## What we found

Checked on 2027-01-01, MuseumSpark at `cb2fd45` and ApiSpark at `5d04ef1`. On the live server `/favorites` answers 401 and `/trips` 404, so accounts
run and trips are not built.

- **The site has one good place for this.** Every page reads trips and notes from `TripProvider` and changes them through one `update` function. An
  account can take the place of the browser there, and the pages stay as they are.
- **`update` answers at once, and a server does not.** So the site shows a change first and takes it back when the server refuses it, as favorites do.
- **Changes are functions**, such as "move this stop up". The site can apply one again to a newer version of the trip, so most conflicts solve themselves.
- **ApiSpark's spec is older than the trips.** It has start and end dates, one list of museums, and no notes, cities, days or visit lengths.
- **Its rule "only imported museums" would lose things.** The live server knows 1,302 museums and the site has 1,499. A trip with one of the others could
  not move. For the same reason members cannot save those museums as favorites today. An administrator can fix that now with the import.
- **Only the header `Content-Type` is allowed** from the site, so the version of a trip belongs in the body or the address, not in `If-Match`.
- **Members can send 600 requests a minute, and may have 2,000 notes.** Moving notes one by one would reach the limit, so it needs a batch.
- **Logs are fine.** Request logs already leave out the address details of member routes, and a test checks it for favorites.
- **The backup is on the same server**, every night, kept for 14 days. It does not help when the whole server is lost. We found no written steps for
  restoring one database, and no record of a test.

## Material Decisions

- **One branch in each repository.** ApiSpark first, then the install on the server, then the restore test, then the site. Basis: ps-003, "ApiSpark ships
  first".
- **ApiSpark's spec, ADR 0022 and contract change before the code.** They are `.devspark.work/specs/museumspark-members/spec.md` and
  `.knowledge/system/contracts/museumspark-members.yaml`. The contract only gets additions. Basis: its constitution, principles I and V.
- **The site gives each trip and note its ID**, as now, and saves with PUT. Saving again changes nothing, so moving twice is safe. In the database the
  member is part of the key. Basis: criteria 2 and 6.
- **A trip is saved whole, with its version. An old version gets 409 and the newest trip.** Notes work the same way, each on its own. Basis: FR-011.
- **A trip may hold any museum ID.** The name always comes from the site, as plain text that only this member sees. We planned to take it from the import when
  it is there. Without that, trips also work while the museum database is off.
  This replaces FR-012 for trips and notes; favorites keep it. Basis: criterion 3, and "a failed move loses nothing".
- **Days and stops are rows in tables**, and a stop has a type. `museum` is the only type that is accepted. Times, a status and other types are added when
  they are needed, which changes no saved trip. Basis: ps-003, and ApiSpark's principles III and IX.
- **Each saved trip names its format, and an older site cannot save over a newer one.** Otherwise an old tab would drop what it does not know.
- **One request reads trips, notes and cards together**, and each trip or note is saved on its own. Deleting needs no version. Basis: built this way.
- **A change that could not be saved stays on the page, with "Save again" and "Undo my last changes".** More changes wait until then. It is lost when the page is
  closed anyway; the browser warns first.
- **The ticks of to-dos belong to the trip** and go with it.
- **The account's copy in the browser is for reading without a signal**, has its own place in the storage, and is deleted at sign-out. Basis: criterion 7.
- **The backup file stays for members too**, with the trips and notes of the account in it. Basis: the backups are on one server.

Domain invariant: a trip or note is in one place, the browser or the account, and the member decides when it moves. A saved museum ID always means the museum
that the member chose.

Architectural constraint: browsing and trips without an account do not depend on ApiSpark. A member's data never reaches another member, a log or an
administrator page.

## Starting points

ApiSpark (the MakeBoldSpark.com repository):

- `src/MakeBoldSpark.Api/Features/MuseumSpark/`: `MuseumSparkData.cs`, `MuseumSparkEndpoints.cs`, and `MuseumSparkFavorites.cs` as the pattern
- `tests/MakeBoldSpark.Api.Tests/Features/MuseumSpark/MuseumSparkMemberTests.cs`: two members, logs, deletion, import, contract

MuseumSpark:

- `site/src/trips/TripProvider.tsx`, `context.ts` (`Stored<T>`), `useStored.ts`: the place where the account comes in
- `site/src/members/MemberProvider.tsx` and `OfferFavorites.tsx`: signing in, showing a change first, and the offer to move
- `site/src/trips/trips.ts`, `notes.ts` (formats and limits), `drafts.ts` (typed text), `Backup.tsx`, `running.ts`
- `site/src/members/PrivacyPage.tsx`: trip dates show when someone is away, and the backup keeps deleted data for 14 days
- Texts that say "in this browser only", in `TripPage.tsx`, `TripsPage.tsx` and `YourNotes.tsx`

## Verification

- `verify:contract`: the contract test in ApiSpark, and the site's requests checked against the same contract
- `verify:end-to-end`: required, because cookies, two origins and two devices only meet in a real browser. Two Chrome profiles against a local ApiSpark:
  move, stop halfway, change on both, lose the signal, sign out, delete the account
- The database change is tried on a copy with favorites in it. They must be unchanged afterwards
- `stage: post-deploy`, `evidence_class: deployed`: after the install the routes answer 401 without a session, and the restore test (criterion 10) passes. The site
  is merged only after that
- Recommended, not required: a security review of the ApiSpark part before it is installed, because notes and travel dates are private

## Unresolved blockers

None for building. Before the site part goes live, the owner installs ApiSpark on the server and does the restore test. We have no access to that server.

Five questions had a default. The owner started the implementation with them on 2027-01-01:

1. Can a member change trips without a signal? Default: no, only read. Basis: recommended in ps-007. It is a step back for a member who moves trips out
   of the browser, so the offer to move says it.
2. What happens when two devices changed the same trip? Default: changes to the plan are combined, and for the same text the member chooses.
3. Do the membership cards someone chose also go to the account? Default: yes, because a trip shows what the card is good for.
4. Must the restore test pass before members can move notes? Default: yes.
5. What happens to trips that a member leaves in the browser? Default: they stay there, are not shown while signed in, and "Trips" says how many there are
   and offers to move them.

## Implementation status

Built on 2027-01-01 in both repositories. The ApiSpark part is merged (`7759c9a`) and installed (`5880c49`). On the live server `/plan` answers 401 without a
session.

| Criterion | Evidence |
|---|---|
| 1 to 5, 7 | 18 site tests in `account.test.tsx`, and two Chrome profiles against a local ApiSpark, one 360 px wide |
| 6, 9, 11 | 13 new tests in ApiSpark. All tests of its API pass (371). Its Portal tests (441) passed before the fix of the log below, which is outside the Portal |
| 8 | Site tests: no request without an account, no routes on the server, server down |
| 10 | The owner did the restore test on the live server with a test trip and reported that it passed. A test in ApiSpark does the same with a trip and a note |

Found on the way and fixed: **the log files of ApiSpark showed the whole address of member routes**, so also the IDs of favorite museums, without the member's name.
The privacy page says they do not. The earlier test looked at another logger. The installed version has the fix.

Not tested: a real phone, and the site with an account on the live server.

## Next useful action

The site part is merged (`59feb8c`) and live. Still worth doing by the owner: sign in on a computer and a phone, move the trips and see them on both.

## Spec disposition

ps: ps-003
closes_ps: yes

| Leftover | Disposition |
|---|---|
| Changing a trip without a signal once it is in an account | dropped: ps-003 leaves it out, and members can read trips. Look again if they miss it |
| Hotels, flights, cars, times and a status in a trip | dropped: nothing uses them yet. The tables and the format leave room |
| Response time of saving on the live server (SC-006) | tracked in ApiSpark's members spec |
| Keeping backups somewhere else than on the same server | dropped: it is about the server, not about MuseumSpark. Raised with the owner on 2027-01-01 |
