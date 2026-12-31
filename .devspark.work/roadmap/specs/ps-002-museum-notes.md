---
id: ps-002
title: Notes on museums
status: proposed
order: 20
depends_on: [ps-001, ps-008]
blockers: []
delivery: []
---

# ps-002: Notes on museums

## Outcome

A person keeps several private notes on a museum, each with a category, and the trip puts them to work. This closes the
"Museum notes" gap and makes planning interactive.

## Current Reality

No notes exist. ApiSpark's members spec has one note for each trip and none for a museum.

## Scope and Independence

Each note belongs to a museum and appears in every trip that includes it.

| Category | Use in a trip |
|---|---|
| See | What to see at that stop |
| To do | One checklist for the whole trip; items can be ticked off |
| Practical | Shown with the address and directions |
| Nearby | Shown between stops |
| Memory | Kept for after the visit and the next trip |

In scope:

- Adding, changing, recategorizing and deleting notes, on the museum page and inside a trip
- Filtering a trip by category
- A status for each stop: considering or booked. Visited museums come later (see the roadmap)
- Filtering the museum list to museums with notes, and starting a trip from them
- A warning that notes are kept in this browser only, and a file to download and restore as a backup

Out of scope: custom categories, pictures, public notes, sharing notes, and accounts.

It ships alone: notes work fully in the browser, and the backup file protects them if ps-003 never comes.

## Future Health

- Show notes as text, never as HTML.
- Set limits on length and number that ps-003 can keep.
- Changing or removing a museum must never delete its notes.
- Notes go inside the four steps of a trip, not on a new page.

## Dependencies and Decisions

- Decided: five fixed categories, notes on the museum, and never in a shared trip link.
- Open: is a ticked to-do done for good, or only for this trip? "Book tickets" comes back on the next visit. Recommended:
  ticked for each trip.

## Completion Expectations

- A museum with a note in every category shows each one in its place in a trip.
- The same notes appear in a second trip with that museum.
- A shared link contains no museum notes, and a test checks this.
- A backup restores all notes in another browser.
- A stop's status is kept after a reload and is left out of a shared link.
- It teaches whether the five categories fit how people plan.
