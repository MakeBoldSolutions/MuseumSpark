# MuseumSpark v0.2.0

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

## Archive record

- `.devspark.work/` did not exist, so there were no completed specs or work products to sweep and no archive manifest.
- Moved by hand at the maintainer's request, keeping their relative paths: `data/runs/` summaries, `data/archive/`
  test output, the August git-spark report, the phase 1.9 quick reference, the site build notes, an old backup of `AL.json`, the April 12 repo
  story and its data file, and the former `.documentation/` folder under `documentation/`.
- Left for a decision: the integer `reputation` scale described under Known issues.
