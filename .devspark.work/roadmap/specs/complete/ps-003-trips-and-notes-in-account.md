---
id: ps-003
title: Trips and notes in an account
status: complete
order: 60
depends_on: [ps-001, ps-002, ps-005]
blockers: []
delivery: ["Commit bd02bfb on 012-work-ps-003-trips-and"]
---

# ps-003: Trips and notes in an account

## Outcome

A member sees and edits the same trips and notes on every device. This closes the "same plan on every device" gap.

## Current Reality

- Accounts and favorites are built in ApiSpark (MakeBoldSpark.com repository) and in this site.
- ApiSpark's `museumspark-members` spec describes trips: User Story 5, slice 3d. It does not describe museum notes, days,
  or visit lengths.
- That spec lists response time and restore from backup as still to check.

## Scope and Independence

In scope:

- Keeping trips and notes in the account, private to the member
- Moving trips and notes from the browser into the account, with the member's agreement
- Refusing a change based on an old version, without losing what was typed
- Deleting trips and notes with the account
- Updating the privacy page: trip dates show when someone is away

Out of scope: visited museums, sharing between members, and working offline.

ApiSpark ships first; the site then uses it. People without an account keep what ps-001 and ps-002 give them.

## Future Health

- The browser's format has a version (2 now), and the site reads older ones. The account must take both.
- Store a trip as days with places and a list of typed items. Museum is the only type at first; hotel, flight, car and
  other must fit later without changing saved trips. Leave room for times and a status.
- One clear current copy after moving, so the browser and the account cannot disagree.
- An import that removes a museum never changes or deletes what a member saved.
- Leave room for visits, which come next.

## Dependencies and Decisions

- Update ApiSpark's spec and contract with notes, days, places, item types, status and visit lengths
  before building.
- Decided: accounts stay few, and an administrator approves each one. Everyone else keeps trips and notes in the browser, with the
  link and the backup file.
- Check restore from backup before members store notes: they cannot be recreated.

## Completion Expectations

- A trip and its notes made on a computer appear on a phone after signing in.
- Moving twice creates no duplicates, and a failed move loses nothing.
- Tests show that one member cannot read, change or detect another's trips and notes.
- A restore from backup returns a test member's trips and notes.
