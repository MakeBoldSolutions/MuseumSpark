---
id: ps-010
title: Hearts without an account
status: complete
order: 15
depends_on: [ps-002]
blockers: []
delivery: ["Commit 4d53ee2 on 004-work-ps-010-hearts-without"]
---

# ps-010: Hearts without an account

## Outcome

Every visitor can save a museum or an artwork for later, and find it again. Without an account it is kept in the browser. This closes
the "Saving for later" gap.

## Current Reality

- Every museum, and every artwork of the Art Institute, has a heart. A visitor who is not signed in is sent to the sign-in page.
- Accounts are by invitation, so most visitors cannot use a heart at all.
- The Favorites page and its link in the top bar are only for signed-in users.
- Step 2 of a trip lists saved museums first. Without an account there are none.
- Trips and notes are already kept in the browser, with shared code for several tabs, storage that is blocked, and data that cannot be read.

## Scope and Independence

In scope:

- Hearts for museums and artworks that work without signing in, kept in the browser
- The Favorites page and its link for everyone, which says where the favorites are kept
- Saved museums first in step 2 of a trip, also without an account
- Favorites in the backup file, next to the notes. Older backup files still work
- For someone who signs in: the account's favorites, and an offer to add the ones from this browser

Out of scope: trips and notes in an account (ps-003), asking AI about an artwork without an account, and sharing favorites.

It ships alone and needs no server work.

## Future Health

- One heart, with one meaning: "save for later". Only the place where it is kept differs.
- A signed-in user's hearts go to the account, as today. When the server cannot be reached, nothing is quietly kept in the browser instead.
- Signing out never shows the account's favorites to the next person at that browser.
- Without an account, a heart sends nothing to ApiSpark.
- Use the shared code for things that are kept in the browser.
- A museum that is gone stays in the list with its name, as in an account.
- Update the privacy page: favorites without an account stay in the browser.

## Dependencies and Decisions

- Decided: without signing in, hearts are kept in the browser. Basis: owner, 2026-12-31.
- Decided: someone who signs in is asked once whether to add the browser's favorites to the account, because a shared computer can hold
  someone else's.

## Completion Expectations

- A visitor without an account saves a museum and an artwork, and both are there after a reload and on the Favorites page.
- That museum comes first when choosing museums for a trip.
- No request goes to ApiSpark, and a test checks this.
- A signed-in user sees no change, and sees only the account's favorites.
- It teaches whether people save museums first and plan later, or start with a trip.
