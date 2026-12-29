# Which reciprocal programs a museum is in

`scripts/builders/build-memberships.py` reads the programs' lists and matches them to our museums. The result is
`data/programs/memberships.json`. The site shows it on museum pages, in the filters, and on `/memberships` and
`/memberships/directory`.

| File | What it has |
|---|---|
| `decisions.csv` | Names a person matched, or left out with a reason. Edit this one |
| `review.csv` | Names on a list without a museum in our data. Written again on every run |
| `../../data/programs/fixed-rosters.csv` | The Mod/Co and AMRN lists, kept by hand |
| `../../data/programs/rosters.json` | The lists as they were last read. Not published on the site |

## Where each list comes from

| List | Source | Kept current |
|---|---|---|
| NARM | The PDF on narmassociation.org, new every three months | Weekly, by the container |
| ROAM | The PDF on the program's site | Weekly, by the container |
| MARP | The program's web page | Weekly, by the container |
| Walker Art Center | Its page of reciprocal museums | Weekly, by the container |
| Mod/Co | The 2026-27 brochure. The program's server asks programs not to read its files | By hand, once a year |
| AMRN | A list from November 2019, the latest we found | By hand |

## Updating

```bash
python scripts/builders/build-memberships.py --refresh
```

Without `--refresh` it uses the lists it has. If a list cannot be read or is much too short, the earlier one stays. Run it
again after museums are added, renamed or removed: the site's build stops when the file names a museum that no longer exists.

**A new Mod/Co or AMRN list:** change the rows in `fixed-rosters.csv` and the `list_date` in the script, then run it.

**A name without a museum:** add a line to `decisions.csv` with `place` and `name` from `review.csv`, and either `museum_id`
or `not_covered` with the reason. If we do not have the museum, add it to `data/index/added-museums.csv` instead.

## How names are matched

In this order: exact name in the same state, website, phone number with a similar name, similar name in the same city. An
uncertain match is never made; it goes to `review.csv`. Names are shared between lists, so a phone number on one list helps
to match the same name on another.

## Limits

`limits` in the data are the symbols on the lists: `events` (events and special exhibitions may cost extra), `miles` (not for
members of a museum within this distance), `except` (what is not included), `mutual` (not for members of museums that limit
this one's members) and `note`. No limit on the list does not prove that there is none.

`changes` is a log of names that joined or left a list, newest first, at most 300.
