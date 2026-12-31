# Hearts without an account

**Status**: Complete

## Intended outcome

Every visitor can save a museum or an artwork for later and find it again. Without an account it is kept in the browser.

| | Not signed in | Signed in |
|---|---|---|
| Hearts | Kept in this browser | Kept in the account, as today |
| Favorites page and its link in the top bar | Shown, and says that they are kept in this browser | As today |
| Step 2 of a trip | Saved museums first | As today |
| Requests to ApiSpark | None | As today |

- Hearts work for museums and for artworks of the Art Institute
- Favorites are in the same backup file as notes. Backup files made before this still work
- Also in this branch, agreed with the owner on 2026-12-31: trips in the backup file, a note that is not saved yet stays when leaving the
  page, a correct label for the order in step 2, and a clean type check that is part of the build
- Someone who signs in while this browser has favorites is asked once whether to add them to the account

## Acceptance evidence

1. A visitor who is not signed in saves a museum and an artwork. Both are there after a reload, on their pages and on the Favorites
   page, and can be removed.
2. That museum comes first in step 2 of a trip.
3. Saving, removing and opening the Favorites page without signing in sends nothing to ApiSpark.
4. A signed-in user sees and changes only the account's favorites. The existing account tests pass without weaker checks.
5. After signing out, none of the account's favorites are shown or left in the browser.
6. When a signed-in user cannot reach the server, a heart says so and nothing is kept in the browser instead.
7. At sign-in with favorites in the browser: "Add" puts each one in the account once, and one that fails stays in the browser. "No"
   changes nothing in the account and does not ask again.
8. A museum that the site no longer has stays in the list with its name, and can be removed.
9. A backup restores favorites in another browser, twice without repeats. An older backup file still restores its notes. A damaged file
   changes nothing.
10. A change in another tab is kept. Favorites that cannot be read, or a browser that keeps nothing, give a clear message, and nothing is
    overwritten.
11. It works with a keyboard, a screen reader and a 360-pixel screen. `npm test`, lint and `npm run build` pass in `site/`.

## Material exclusions

Trips and notes in an account, asking AI about an artwork without an account, sharing favorites, and changes to ApiSpark.

## Operating assumptions

- Public visitors on the static site at GitHub Pages. Most have no account, because accounts are by invitation.
- Several people can use one browser, one after the other.

## Material Decisions

- **Without signing in, hearts are kept in the browser. Signed in, they go to the account.** Basis: owner, 2026-12-31.
- **Artworks are included**, because their hearts have the same problem. Basis: roadmap item, agreed on 2026-12-31.
- **At sign-in, ask once whether to add this browser's favorites to the account.** A shared browser can hold someone else's. Basis:
  recommended to the owner on 2026-12-31, who then started the implementation without another choice.
- **One backup file for notes and favorites.** Basis: roadmap item.

Domain invariant: the account's favorites and the browser's favorites are never mixed without the user's agreement.

Architectural constraint: without signing in, the site sends ApiSpark nothing.

## Starting points

- `site/src/trips/useStored.ts`: keeping things in the browser. It is used inside the trips provider, which is inside the members provider
- `site/src/members/MemberProvider.tsx` and `context.ts`: `favorites`, `artworks`, `setFavorite`, `setArtwork` and the session
- `site/src/members/FavoriteButton.tsx`: a heart sends a visitor who is not signed in to the sign-in page
- `site/src/members/MemberPages.tsx`: `FavoritesPage` and `MembersOnly`; `site/src/components/Navigation.tsx`: the link
- `site/src/artic/ArtworkChat.tsx`: reads the same artworks and status. Asking AI must keep needing an account
- `site/src/trips/StepMuseums.tsx`: saved museums first
- `site/src/trips/YourNotes.tsx` and `notes.ts`: the backup file
- `site/src/members/PrivacyPage.tsx`, `site/src/pages/MembershipsPage.tsx`: what they say about favorites

## Verification

Prove in a browser as well as in tests: reload, two tabs, a backup in another browser, no request to ApiSpark, and the 360-pixel layout.
Signing in is proven in tests with the fictional server; the owner checks it with a real account. After deployment, save a museum on the live
site without signing in and find it in a trip (`stage: post-deploy`).

## Unresolved blockers

None.

## Implementation status

Built and tested in `site/`, and in Chrome at 360 pixels: reload, two tabs, a backup in another browser, an older backup, and no request to
ApiSpark. The Art Institute refuses automated browsers, so the artwork page used a stand-in answer there. Sign-in is tested with the
fictional server only. Not tested: a real account, a real phone and a screen reader. Not deployed.

## Next useful action

Merge. After deployment, save a museum on the live site without signing in and find it in a trip.

## Spec disposition

ps: ps-010
closes_ps: yes

Leftovers: none
