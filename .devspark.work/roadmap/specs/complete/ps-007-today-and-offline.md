---
id: ps-007
title: Today screen and offline use
status: complete
order: 50
depends_on: [ps-001, ps-005, ps-008]
blockers: []
delivery: ["Commit d4d0cef on 010-work-ps-007-today-screen"]
---

# ps-007: Today screen and offline use

## Outcome

During a trip, the phone opens on today's plan and works without a signal. This closes the "Using the plan on the road" gap.

## Current Reality

- A trip opens on a phone and can be printed. The site has no offline support: without a signal, it does not load.
- Trips are kept in the browser, so the plan itself is already on the device.

## Scope and Independence

In scope:

- A Today view for a trip with dates: the place, the stops in order, what comes next, and tomorrow's first stop
- Opening saved trips, with their addresses and notes, without a signal
- A visible sign when the page is offline or its museum facts are old
- Downloading the trip as a calendar file

Out of scope: maps saved for offline use, notifications, and an app in an app store.

It ships alone and needs no account. With ps-003, a trip already opened on the phone stays readable offline.

## Future Health

- A new version of the site must replace the saved one at the next visit. A phone must never mix old and new files.
- Save only files that are the same for every trip, so the web host cannot see which museums are in it.
- A calendar entry without a known time is an all-day entry. Never invent a time.

## Dependencies and Decisions

- Open: can a member change a trip while offline once it is in an account? Recommended: read only at first.

## Completion Expectations

- With the phone in airplane mode, a trip opened earlier shows today's stops, addresses and notes.
- After a release, a phone that had the old version shows the new one.
- It teaches which facts people need on the day, and which only matter while planning.
