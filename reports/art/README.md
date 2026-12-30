# Who painted what a museum owns

`scripts/builders/build-art-holdings.py` reads paintings and their owners from Wikidata and matches the owners to our
museums. The result is `data/art/holdings.json`, which the site publishes on museum pages.

| File | What it has |
|---|---|
| `decisions.csv` | Owners a person matched, or left out with a reason. Edit this one |
| `review.csv` | Owners without a museum in our data, most paintings first. Written again on every run |

## Updating

```bash
python scripts/builders/build-art-holdings.py --refresh
```

Without `--refresh` it uses the last download. If a download fails, nothing changes. Run it again after museums are
added, renamed or removed: the site's build stops when the file names a museum that no longer exists.

## Reviewing

`review.csv` lists museums first (`is_museum` is yes), then dealers, universities and private collections, which are not
expected to be in our data. If a museum is listed there and we do have it under another name, add a line to `decisions.csv`:

- `collection`: the Wikidata ID from `review.csv`
- `museum_ids`: our museum ID. Put a space between IDs when one collection is shown at several museums
- `not_covered`: the reason, if it should be left out. Fill in this or `museum_ids`, not both

## What counts

- An owner is matched only when its name agrees and its place or website does too.
- Paintings only. Works "after", "attributed to" or from the workshop of an artist are left out, and so are paintings that
  have left a collection.
- Wikidata calls many drawings and prints paintings. The Metropolitan Museum, the Museum of Modern Art and the National
  Gallery of Art publish what each object is, so a work is left out when they say it is not a painting. Other museums'
  counts are Wikidata's own.
- Artists need paintings in at least three of our museums, except a few that visitors look for, such as Vermeer.
- `born`, `movements`, `countries` and `woman` of a painter are Wikidata's. The site decides what they mean for a museum, in
  `site/scripts/ranking-signals.mjs`.
- Text written by a language model is never a source.
- Wikidata is incomplete, and it does not say whether a work is on display.

Wikidata is available under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
