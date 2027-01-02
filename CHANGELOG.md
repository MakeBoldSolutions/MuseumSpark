# Changelog

## [Unreleased]

### Added

- Rubrics by users. A user writes the rules for a score of their own in a form, and `scripts/phases/phase1_94_user_rubrics.py` checks and saves it. Museums are scored on it with the same files as before. The score shows on museum pages and in "All museums", and as a slider in "My ranking" once 100 museums have it. It never changes the priority score. Each score by a user keeps the version of its rules, and the page says when the rules have changed since.
- "All museums" can show, sort and filter by a score: one of ours or one by a user. The choice is in the address, so it can be shared. Museums without that score say "Not scored".
- Visited museums. Mark where you have been, with a date if you want, on a museum's page, in lists and after a day of a trip. "Done" during a trip marks the museum too. Lists say "Visited", and "Hide visited" leaves those museums out. One page shows all visits. They stay in the browser without an account, and in the account of someone who signs in. They are in the backup file and never in the link of a trip.
- Trips and notes in your account. Someone who signs in sees the same trips, notes and membership cards on every device, and is asked first whether to move the ones in this browser. Changes from two devices are combined; when both changed the same text, you choose. Without a signal they can be read, not changed. Signing out removes them from the browser. Without an account everything works as before.
- During a trip, the phone opens on today: the stops in order, what comes next, and tomorrow's first stop. You can mark stops as done for the day, and call a museum from the plan.
- Trips, with their addresses and notes, open without a signal once you have opened one in that browser. The page says when it cannot reach the site and how old the museum details are.
- A calendar file of a trip, with an all-day entry for each day. Your notes are not in it.
- Each score has a rubric in `data/rubrics/`: what it measures, what each step means, and example museums. The prompt for the language model, the instructions for users and the methodology page all come from these files. On a museum page, the name of a score leads to its rubric.
- Users can score museums on one rubric at a time, with a file and instructions for that rubric. Loading it leaves the user's other scores alone.
- Choosing museums for a trip starts with the best art near each city, and each museum says why. A ranking saved in "My ranking" gives the order instead, and "Nearest first" is still there. From a museum in the trip you can see what is close to it. For each day the site can suggest a shorter order, in straight lines, which you accept or refuse.
- A small AI model on the owner's computer suggests scores for art museums without one. `scripts/phases/phase1_96_score_suggestions.py` asks it, makes a list, and saves what the owner accepts. An accepted score counts after every other one, and can be taken back.
- Users can score museums in a CSV file. `scripts/phases/phase1_95_user_scores.py` makes the file, checks it and shows what would change before it saves. For each score the owner counts first, then users, then AI. When users disagree the owner chooses, and scores can be taken back.
- Museum pages say who gave each score: the owner, a user, AI, or the paintings we know of. They show the owner's score when there is one, where they showed the one by AI, and also scores of 0.
- A backup file with your trips, notes and favorites. Restoring it adds what is missing and replaces nothing.
- Hearts work without an account. Saved museums and artworks are kept in the browser, have a Favorites page, come first when choosing museums for a trip, and are in the backup file. Someone who signs in is asked once whether to add them to the account.
- Notes on museums, in five categories: see, to do, practical, nearby and memory. Write one on a museum's page or in a trip, and every trip with that museum shows it in the right place. To-dos are a checklist that is ticked for each trip. Museums with notes come first when choosing museums. Notes stay in the browser, are never in the link of a trip, and can be left out when printing. A note that you did not save yet is still there when you come back.
- Trips, without an account, in four steps: pick a city, pick museums, arrange your days and take the plan with you. Set how long you want to stay, and see where your membership card is good. Each stop has directions and a link to opening hours or the museum's website. A trip can be printed, or sent as a link that opens a copy. Trips stay in the browser, and the site receives nothing about them.
- Trips with several cities: choose cities and the nights in each, and where the trip starts and ends. Museums stay with their city when the plan changes. Each day shows its towns, the distance and directions between them, and starts where you woke up. A museum far from that day's towns gets a note. Trips and links made before still work.
- The collection of the Art Institute of Chicago, which was the ArtSpark site: search it, see what is on view, save artworks and ask AI about them with a MuseumSpark account.
- "My ranking": start with our pick, choose a style or move sliders, and the list follows. Sliders for kinds of art, realistic or abstract, art or history, hidden gem or famous, small or large, your painters and distance. Each museum says why it is where it is and what we do not know. A ranking can be saved in the browser or shared as a link.
- The scores of the newer planner spreadsheet, for museums from Alabama to Kentucky. A planner score now comes before one by a language model. More than 100 museums have a priority score for the first time.
- Mood sliders in "My ranking": for adults or families, calm or lively, indoors or outdoors, and "More like this" on museum pages. A small open model reads them from the descriptions on our own computer (`scripts/builders/build-moods.py`); the site says that they are guesses.
- Birth years, movements and citizenship of the painters, from Wikidata. Museums without a score, such as the Met and MoMA, can be ranked on their paintings.
- An About page: what the site is, and how far to trust it.
- Museum pages show which reciprocal programs a museum is in (NARM, ROAM, Mod/Co, MARP, AMRN), what a card gets you and the limits. "Find art" and Browse can show only the museums in a program.
- "Memberships" page: how reciprocal programs work, what each one offers, and how to find the best places for what you want to see.
- A directory of every place in the five programs, with the limits, how the list is made and kept current, and who joined or left.
- The weekly refresh reads the NARM, ROAM, MARP and Walker lists again. Unusual changes wait for a person.
- 197 museums that are in a program and were missing, the Walker Art Center among them.
- The footer shows the version, when the site was built and when the museum data last changed.
- "Find art" page: the closest museums that own paintings by an artist, from a town or the visitor's own location. It runs in the browser, and the location is never sent or stored.
- The data refresh container has a status page: a "Refresh now" button, a check of the GitHub token, what needs a person, what each run changed, the gaps in the dataset and the log.
- A list of US and Canadian towns from GeoNames (CC BY 4.0), made by `scripts/builders/build-places.py`.
- Museum pages list the artists whose paintings the museum owns, with the number of paintings and links to the source. The facts come from Wikidata through `scripts/builders/build-art-holdings.py`.
- Accounts and favorites are open: ask for an account, sign in, reset a password, manage the account, see favorites, and a privacy notice. Hearts in the list and on museum pages save a museum. An administrator approves each account.

### Changed

- Accounts are by invitation, and the sign-in pages say so. Planning trips and keeping notes need no account.
- "Plan a trip" is the main button of the home page and asks for a city first. "Add to trip" beside a museum starts a trip in its city, or asks which trip when there are several. It no longer picks one by itself.
- The heart says "Save for later". Saved museums come first when choosing museums for a trip.
- The link of a trip has a separate choice for your towns and for your note. Both are left out unless you choose them.
- The plan on "Progress and plans" puts notes and trips first. Scores for history and science museums, and museums in Europe and Asia, are no longer planned.
- The top bar has four sections: Explore, Trips, Memberships and About. The pages of a section are tabs under it. Favorites and the account stay in the top bar.
- Roadmap and Progress are one page, "Progress and plans": now, next, later, what works, and how many museums have each kind of detail. It no longer counts internal fields, which made 2% of the museums look finished. `/progress` leads there.

### Security

- Museum descriptions are shown as text. HTML in them can no longer run on the page.
- The site no longer loads the family bar script from `makeboldspark.com`. The footer link stays.

### Fixed

- Typing "New York, NY" finds New York City.
- A shared or reloaded address with choices in it, such as a search for Monet near Pittsburgh, opens with those choices again.
- The AI scoring step keeps the scores for historical art, reputation and collection level that it asks for; it lost them before. The model no longer sees earlier scores.
- The step that reads the planner spreadsheet matches the state and city too, not only the name. Many cities have a "Museum of Fine Arts".
- Known paintings raise the art strengths of museums that were scored too low, such as the Frick and Cleveland. They never lower one.
- 14 museums no longer have planner scores or notes of a museum with a similar name. Four of them have no priority score until they are judged.
- The Museum of Sonoma County (renamed from "Museums of Sonoma County") and the Customs House Museum (Clarksville) are no longer described as children's museums. The Walker Art Center has a description. All three texts come from the museums' own websites and Wikipedia.
- The Heritage Museum of Montgomery County (Texas) links to its own website, no longer to The Heritage Society in Houston.
- Milton Historical Society (Georgia) no longer shows the address, phone, hours and position of the museum of the same name in Milton, Delaware. Winterthur and the Cape Ann Museum have a position.
- Museums with a stored `reputation` of 3 are scored as Local, not Supra-Local. 81 museums are rescored. The schema now limits `reputation` to 0-3.

### Removed

- Artist lists that a language model wrote without a source (`signature_artists`) are no longer published.

---

## [v0.2.0] - 2026-12-28

### Added

- Free replacements for the Google location details, from OpenStreetMap, Wikidata and IMLS, in `reports/locations/` for review. No museum uses them yet.
- A small file for each museum, so a museum page no longer downloads its whole state.
- Tests for the built index, museum records, museum text and location matching.
- Pull requests that change the site or the data are now built before they are merged.

### Changed

- The site uses the Make Bold Spark header, footer, fonts and colours.
- Browse loads a 0.6 MB museum list instead of a 14.5 MB one.
- Current documentation is in `.knowledge/`, starting at its README. The constitution is version 2.0.0 to match.
- The README, data guide, scripts guide and Copilot instructions describe the project as it is now. Outdated scoring formulas are gone.
- Upgraded to DevSpark 9.12.0, React 19.3 and Vite 8.4, with other dependency updates.

### Fixed

- The museum list and museum pages show the same priority score. 229 museums differed.
- Six duplicate museums are merged, leaving 1,263. Ten museums that had another place's location are corrected.
- Scores and descriptions based on a different museum are removed, rewritten or recalculated.
- A collection strength of 0 counts as a score, so museums without a collection can be scored.
- The planner spreadsheet sync finds its spreadsheet again.

### Removed

- Google reviews are no longer in the data. Google ratings and maintainers' notes are no longer published.
- Old pipeline run summaries, test output and reports moved to `.archive/`; the run summaries are no longer published with the site.

### Known issues

- 81 scored museums with a stored `reputation` of 3 (Local) are scored as Supra-Local, so their priority score is up to one point too low.

---

## [v0.1.0] - 2026-05-14

### Phase 1 Milestone — Public Site + Data Pipeline

This release marks the completion of the Phase 0–1 data foundation: a live
React site served from a custom domain with a functional multi-phase enrichment
pipeline and a validated dataset of 1,269 reciprocal museums.

### Added

- **Live site** at [https://museum.makeboldspark.com/](https://museum.makeboldspark.com/)
  (React 19 + Vite 7, served via GitHub Pages custom domain).
- **Custom domain** `museum.makeboldspark.com` with `CNAME` and SPA routing via
  `404.html` redirect shim.
- **pytest suite** (`tests/`) covering Phase 3 priority scoring formula
  (`compute_priority_score`, `assign_outcome_tier`) and JSON Schema validation
  — 37 tests, 0 failures.
- **CI test workflow** (`.github/workflows/test.yml`) running pytest on every
  push/PR that touches `scripts/`, `tests/`, or `data/schema/`.
- **RELEASING** section in `CONTRIBUTING.md` documenting how future tags are cut.
- **Social preview source** SVG under `docs/branding/` for reproducible
  1280×640 Open Graph image.
- GitHub repository topics: `museums`, `travel-planning`, `react`, `python`,
  `data-enrichment`, `tailwindcss`, `pydantic`, `walker-art-center`.

### Changed

- Updated GitHub Pages workflow to target `museum.makeboldspark.com`; pinned
  action versions to current stable (`checkout@v4`, `setup-node@v4`,
  `upload-pages-artifact@v3`, `deploy-pages@v4`).
- `vite.config.ts` base changed from `/MuseumSpark/` to `/` for custom domain.
- README attribution updated to `Make Bold Spark` portfolio name and
  `Solutions Architect` title.

### Fixed

- Footer company name link text corrected to "Make Bold Solutions".

### Contributors

- Mark Hazleton
- dependabot[bot]

---

## [v0.0.1] - 2026-04-28

### Added

- Initial release documentation and archival structure under `.documentation/releases/`.
- Repository history and governance documentation to support ongoing DevSpark workflows.

### Changed

- Upgraded the repository to the current DevSpark framework layout with defaults, scripts, templates, and agent shims.
- Refactored oversized documentation pages and the Phase 2 scoring entrypoint into thin wrappers backed by implementation modules.
- Normalized invalid dataset values to satisfy schema validation requirements.

### Fixed

- Cleared site-audit TODO and BUG marker findings in pipeline comments.
- Aligned dependency versions for the site build and refreshed Dependabot-managed package groups.

### Architectural Decisions

- No new ADRs were captured for this release.

### Contributors

- Mark Hazleton
- dependabot[bot]