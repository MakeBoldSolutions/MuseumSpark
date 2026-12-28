# Free replacements for Google location details

These files are made by `scripts/builders/build-location-data.py`. No museum uses them yet, and the site does not publish them.

| File | What it has |
|---|---|
| `replacement.json` | Accepted positions, addresses, phone numbers and hours, with the source of each one |
| `review.csv` | Matches that a person has to decide |
| `no-match.csv` | Museums that none of the sources has |

## Reviewing

1. Open `review.csv` in Excel. The rows are in order of importance.
2. Compare the current address with the suggestion. `suggested_map` and `source_link` open the suggested place.
3. Put `yes` in `decision` to use the suggestion, or `no` to leave it out. `note` is for you.
4. Save it as a CSV file, close it, and run the script again. It keeps your decisions and adds every `yes` to `replacement.json`.

A blank row is not used. "Only the house number differs" is about the address alone: the museum's other details are already accepted.

## How a match is accepted

Museums are matched by name, city and website. A match is accepted when it is also within 500 m of the current position
(1 km for IMLS, whose positions are less exact). The current position and address are only used for that check and are
never copied. OpenStreetMap is used first, then Wikidata, then IMLS.

## Licence

`replacement.json` contains data from OpenStreetMap, © OpenStreetMap contributors, and is available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Wikidata is CC0. The IMLS Museum Data Files (2018)
are in the public domain; source: Institute of Museum and Library Services.

A page or API that shows these details must credit OpenStreetMap with a link to <https://www.openstreetmap.org/copyright>.
