#!/usr/bin/env python3
"""
List which museums own paintings by which artists, from Wikidata (CC0).

A collection in Wikidata is matched to a museum only if its name agrees and its place or website does too. Everything
else goes to a person. AI-written text is never a source.

Wikidata calls many drawings and prints paintings. Three museums publish what each object is (all CC0), so a work is
left out when its own museum says it is something else.

Writes:
    data/art/holdings.json    the facts; the site publishes them
    reports/art/review.csv    collections without a museum in our data, most paintings first; "is_museum" is no for
                              dealers, universities, private collections and other owners that are not museums

Reads reports/art/decisions.csv: collections a person decided, with the museum IDs, or the reason they are not covered.

Usage:
    python scripts/builders/build-art-holdings.py             # uses the downloads in data/cache/art
    python scripts/builders/build-art-holdings.py --refresh   # downloads from Wikidata again
"""
from __future__ import annotations

import argparse
import csv
import importlib.util
import io
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "cache" / "art"
HOLDINGS = ROOT / "data" / "art" / "holdings.json"
REPORTS = ROOT / "reports" / "art"

_spec = importlib.util.spec_from_file_location("build_location_data", Path(__file__).with_name("build-location-data.py"))
places = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(places)

CITY_KM = 25          # An equal name also has to be this near, or have the same website.
SAME_PLACE_KM = 2     # A similar name with the same website also has to be this near.
MINIMUM_MUSEUMS = 3   # Artists in fewer museums are left out, except the ones below.
NOTABLE = 5
BATCH = 50

# Few museums own a painting by them, but visitors look for them.
ALWAYS = {
    "Q41264": "Johannes Vermeer", "Q762": "Leonardo da Vinci", "Q5588": "Frida Kahlo", "Q155407": "Jean-Michel Basquiat",
    "Q5669": "Sandro Botticelli", "Q42207": "Caravaggio", "Q5597": "Raphael", "Q130531": "Hieronymus Bosch",
}

# Museums with an open catalogue: the Wikidata property for its object IDs, the file, and its columns.
CATALOGUES = {
    "Q160236": {"property": "P3634", "id": "Object ID", "kinds": ("Classification", "Object Name"),
                "url": "https://media.githubusercontent.com/media/metmuseum/openaccess/master/MetObjects.csv"},
    "Q188740": {"property": "P2014", "id": "ObjectID", "kinds": ("Classification",),
                "url": "https://media.githubusercontent.com/media/MuseumofModernArt/collection/main/Artworks.csv"},
    "Q214867": {"property": "P4683", "id": "objectid", "kinds": ("classification",),
                "url": "https://raw.githubusercontent.com/NationalGalleryOfArt/opendata/main/data/objects.csv"},
}

# --- Downloads ---

ARTISTS_QUERY = """SELECT ?a (COUNT(DISTINCT ?c) AS ?m) WHERE { ?c wdt:P17 wd:%s; wdt:P31/wdt:P279* wd:Q33506.
?w wdt:P195 ?c; wdt:P31 wd:Q3305213; wdt:P170 ?a. ?a wdt:P31 wd:Q5. } GROUP BY ?a ORDER BY DESC(?m) ?a LIMIT 500"""

# Leaves out "after", "attributed to", "workshop of" and the like, and collections the painting has left.
WORKS_QUERY = """SELECT ?w ?a ?c ?s ?l WHERE { VALUES ?a { %s } ?w p:P170 ?made. ?made ps:P170 ?a; a wikibase:BestRank.
FILTER NOT EXISTS { VALUES ?unsure { pq:P1773 pq:P1774 pq:P1775 pq:P1776 pq:P1777 pq:P1778 pq:P1779 pq:P1780 pq:P1877 pq:P5102 }
?made ?unsure ?x } ?w wdt:P31 wd:Q3305213; p:P195 ?kept. ?kept ps:P195 ?c; a wikibase:BestRank.
FILTER NOT EXISTS { ?kept pq:P582 ?end } VALUES ?land { wd:Q30 wd:Q16 } ?c wdt:P17 ?land. ?w wikibase:sitelinks ?s.
OPTIONAL { ?w rdfs:label ?l FILTER(LANG(?l) = "en") } }"""

NAMES_QUERY = """SELECT ?a ?l (GROUP_CONCAT(DISTINCT ?o; separator="|") AS ?others) WHERE { VALUES ?a { %s }
OPTIONAL { ?a rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?a rdfs:label ?mul FILTER(LANG(?mul) = "mul") }
BIND(COALESCE(?en, ?mul) AS ?l) OPTIONAL { ?a skos:altLabel ?o FILTER(LANG(?o) = "en") } } GROUP BY ?a ?l"""

# Facts about the painters for the sliders of the ranking page: birth, movements, citizenships, and whether it is a woman.
# What they mean for a museum is decided in site/scripts/ranking-signals.mjs.
LIVES_QUERY = """SELECT ?a (MIN(YEAR(?b)) AS ?born) (GROUP_CONCAT(DISTINCT ?m; separator="|") AS ?movements)
(GROUP_CONCAT(DISTINCT ?n; separator="|") AS ?countries) (SAMPLE(?g) AS ?woman) WHERE { VALUES ?a { %s } OPTIONAL { ?a wdt:P569 ?b }
OPTIONAL { ?a wdt:P135 ?mm BIND(STRAFTER(STR(?mm), "/entity/") AS ?m) } OPTIONAL { ?a wdt:P27 ?nn BIND(STRAFTER(STR(?nn), "/entity/") AS ?n) }
OPTIONAL { VALUES ?g { wd:Q6581072 wd:Q1052281 } ?a wdt:P21 ?g } } GROUP BY ?a"""

COLLECTIONS_QUERY = """SELECT ?c ?land (SAMPLE(?en) AS ?l) (GROUP_CONCAT(DISTINCT ?o; separator="|") AS ?others)
(SAMPLE(?p) AS ?point) (GROUP_CONCAT(DISTINCT STR(?u); separator="|") AS ?sites) (GROUP_CONCAT(DISTINCT ?t; separator="|") AS ?towns)
(SAMPLE(?is) AS ?museum) WHERE { VALUES ?c { %s } VALUES ?land { wd:Q30 wd:Q16 } ?c wdt:P17 ?land. BIND(EXISTS { ?c wdt:P31/wdt:P279* wd:Q33506 } AS ?is)
OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en) IN ("en", "mul")) }
OPTIONAL { ?c skos:altLabel ?o FILTER(LANG(?o) = "en") } OPTIONAL { ?c wdt:P625 ?p } OPTIONAL { ?c wdt:P856 ?u }
OPTIONAL { ?c wdt:P131 ?town. ?town rdfs:label ?t FILTER(LANG(?t) = "en") } } GROUP BY ?c ?land"""


def ask(query: str) -> list[dict]:
    """The rows of a Wikidata query. An incomplete answer is an error, never a shorter list."""
    request = urllib.request.Request(
        "https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": query}).encode(),
        headers={"User-Agent": "museum-art-builder/1.0", "Accept": "application/sparql-results+json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=75) as response:
                rows = json.loads(response.read())["results"]["bindings"]
            return [{name: re.sub(r"^http://www\.wikidata\.org/entity/", "", cell["value"]) for name, cell in row.items()} for row in rows]
        except urllib.error.HTTPError as error:
            if attempt == 3 or error.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(int(error.headers.get("Retry-After") or 5 * (attempt + 1)))
        except (TimeoutError, urllib.error.URLError):
            if attempt == 3:
                raise
            time.sleep(5)
    raise AssertionError("unreachable")


def ask_in_batches(query: str, ids: list[str]) -> list[dict]:
    batches = [ids[i:i + BATCH] for i in range(0, len(ids), BATCH)]
    with ThreadPoolExecutor(4) as pool:   # Wikidata allows five at a time
        return [row for rows in pool.map(lambda some: ask(query % " ".join(f"wd:{i}" for i in some)), batches) for row in rows]


def is_painting(kinds: str) -> bool:
    """Whether a catalogue's words describe a painting. "Painted" is not enough: that can be a bronze or a textile."""
    return bool(re.search(r"\b(painting|miniature)s?\b", kinds, re.IGNORECASE))


def other_kinds(catalogue: dict, lines, works: dict[str, str]) -> set[str]:
    """The works (Wikidata ID to object ID) that the museum says are not paintings. An unknown kind counts as a painting."""
    csv.field_size_limit(10**8)
    wanted, kinds = set(works.values()), {}
    for row in csv.DictReader(lines):
        if row[catalogue["id"]] in wanted:
            kinds[row[catalogue["id"]]] = " ".join(row[column] or "" for column in catalogue["kinds"]).strip()
    if len(kinds) < 0.8 * len(wanted):
        raise RuntimeError(f"{catalogue['url']} has only {len(kinds)} of {len(wanted)} works. Nothing was changed.")
    return {work for work, key in works.items() if kinds.get(key) and not is_painting(kinds[key])}


def read_catalogue(collection: str) -> set[str]:
    catalogue = CATALOGUES[collection]
    rows = ask(f"SELECT ?w ?id WHERE {{ ?w wdt:P195 wd:{collection}; wdt:P31 wd:Q3305213; wdt:{catalogue['property']} ?id }}")
    if not rows:
        raise RuntimeError(f"Wikidata returned no works for {collection}. Nothing was changed.")
    request = urllib.request.Request(catalogue["url"], headers={"User-Agent": "museum-art-builder/1.0"})
    with urllib.request.urlopen(request, timeout=75) as response:
        return other_kinds(catalogue, io.TextIOWrapper(response, encoding="utf-8-sig", newline=""), {row["w"]: row["id"] for row in rows})


def read_catalogues() -> list[str]:
    with ThreadPoolExecutor(len(CATALOGUES)) as pool:
        return sorted(set().union(*pool.map(read_catalogue, CATALOGUES)))


def read_lives(artists: list[str]) -> list[dict]:
    lives = ask_in_batches(LIVES_QUERY, artists)
    if sum("born" in row for row in lives) < 0.8 * len(artists):
        raise RuntimeError("Wikidata returned too few birth years. Nothing was changed.")
    return lives


def life(row: dict) -> dict:
    """What the ranking needs to know about a painter. Nothing is written when it is not known."""
    facts = {"born": int(row["born"]) if row.get("born") else None, "movements": sorted(split(row.get("movements"))),
             "countries": sorted(split(row.get("countries"))), "woman": bool(row.get("woman"))}
    return {key: value for key, value in facts.items() if value}


def download() -> dict:
    with ThreadPoolExecutor(2) as pool:
        lists = list(pool.map(lambda country: ask(ARTISTS_QUERY % country), ("Q30", "Q16")))
    if any(len(rows) < 100 for rows in lists):
        raise RuntimeError("Wikidata returned too few artists. Nothing was changed.")
    artists = sorted({row["a"] for rows in lists for row in rows} | set(ALWAYS))
    works = ask_in_batches(WORKS_QUERY, artists)
    collections = sorted({row["c"] for row in works})
    return {"retrieved_on": date.today().isoformat(), "works": works, "not_paintings": read_catalogues(), "artists": ask_in_batches(NAMES_QUERY, artists),
            "lives": read_lives(artists),
            "collections": ask_in_batches(COLLECTIONS_QUERY, collections)}


# --- Matching ---

def split(text: str | None) -> list[str]:
    return [part for part in (text or "").split("|") if part]


def read_collection(row: dict) -> dict:
    point = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", row.get("point", ""))
    return {
        "id": row["c"], "name": row.get("l") or row["c"], "country": {"Q30": "US", "Q16": "CA"}[row["land"]],
        "names": [w for name in [row.get("l"), *split(row.get("others"))] if (w := places.words(name))],
        "position": (float(point[2]), float(point[1])) if point else None,
        "sites": {d for site in split(row.get("sites")) if (d := places.domain(site))}, "towns": split(row.get("towns")),
        "is_museum": row.get("museum") == "true",
    }


def museum_names(museum: dict) -> list[tuple[str, ...]]:
    """Each name, also without the city at its end: "Art Gallery of Ontario, Toronto"."""
    names = [w for name in [museum["museum_name"], *(museum.get("alternate_names") or [])] if (w := places.words(name))]
    city = places.words(museum["city"])
    return names + [name[:-len(city)] for name in names if city and len(name) > len(city) + 1 and name[-len(city):] == city]


def distance(collection: dict, museum: dict) -> float | None:
    if not collection["position"] or museum.get("latitude") is None:
        return None
    return places.kilometres(collection["position"], (museum["latitude"], museum["longitude"]))


def compare(collection: dict, museum: dict) -> tuple[bool, float]:
    """Whether this is certainly the same museum, and how alike the names are."""
    if places.COUNTRIES.get(museum["country"]) != collection["country"]:
        return False, 0
    names = museum_names(museum)
    alike = max((places.similarity(a, b) for a in names for b in collection["names"]), default=0)
    if alike < 0.5:
        return False, alike
    same_site = places.domain(museum.get("website")) in collection["sites"]
    away = distance(collection, museum)
    same_town = places.words(museum["city"]) in [places.words(town) for town in collection["towns"]]
    near = away <= CITY_KM if away is not None else same_town
    if alike >= 0.9:
        return near or (same_site and away is None), alike
    return same_site and away is not None and away <= SAME_PLACE_KM, alike


def match(collection: dict, museums: list[dict]) -> tuple[str | None, list[dict]]:
    """The museum, or None and nearby museums for a person to choose from."""
    found = [(certain, alike, museum) for museum in museums for certain, alike in [compare(collection, museum)]]
    certain = sorted(((alike, m["museum_id"]) for ok, alike, m in found if ok), reverse=True)
    if certain and (len(certain) == 1 or certain[0][0] > certain[1][0]):
        return certain[0][1], []
    towns = [places.words(town) for town in collection["towns"]]
    nearby = [(alike, away, m) for _, alike, m in found for away in [distance(collection, m)]
              if (away <= 1 or (alike >= 0.5 and away <= CITY_KM) if away is not None else alike >= 0.5 and places.words(m["city"]) in towns)]
    return None, [m for _, _, m in sorted(nearby, key=lambda f: (-f[0], f[1] or 0, f[2]["museum_id"]))[:3]]


def read_decisions(path: Path, known: set[str]) -> dict[str, dict]:
    """Collection ID to museum IDs, or to the reason it is not covered."""
    if not path.exists():
        return {}
    decisions = {}
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            museums, reason = row["museum_ids"].split(), row["not_covered"].strip()
            if bool(museums) == bool(reason):
                raise ValueError(f"{path.name}: {row['collection']} needs either museum IDs or a reason, not both.")
            if wrong := [m for m in museums if m not in known]:
                raise ValueError(f"{path.name}: {row['collection']} names unknown museums: {', '.join(wrong)}")
            decisions[row["collection"]] = {"museums": museums, "reason": reason}
    return decisions


# --- The facts ---

def build(raw: dict, museums: list[dict], decisions: dict[str, dict]) -> tuple[dict, list[dict], dict]:
    known = {row["c"]: read_collection(row) for row in raw["collections"]}
    not_paintings = set(raw["not_paintings"])
    paintings = [row for row in raw["works"] if row["w"] not in not_paintings]
    works_in = defaultdict(set)
    for row in paintings:
        works_in[row["c"]].add(row["w"])

    museums_of, review, covered = {}, [], set()
    for key, collection in known.items():
        if key in decisions:
            museums_of[key] = decisions[key]["museums"]
            covered |= works_in[key]
            continue
        museum, similar = match(collection, museums)
        if museum:
            museums_of[key] = [museum]
            covered |= works_in[key]
        else:
            if not collection["is_museum"]:
                covered |= works_in[key]
            review.append({"collection": key, "name": collection["name"], "place": ", ".join(collection["towns"]),
                           "is_museum": "yes" if collection["is_museum"] else "no", "paintings": len(works_in[key]),
                           "nearby_museums": " ".join(m["museum_id"] for m in similar), "link": f"https://www.wikidata.org/wiki/{key}"})
    review.sort(key=lambda row: (row["is_museum"] == "no", -row["paintings"], row["name"]))

    owned = defaultdict(dict)   # (artist, museum) to its paintings
    shared = defaultdict(set)   # museums that show one collection together
    for row in paintings:
        for museum in museums_of.get(row["c"], []):
            owned[row["a"], museum][row["w"]] = (int(row["s"]), row.get("l"))
            if len(museums_of[row["c"]]) > 1:
                shared[row["a"], museum] |= set(museums_of[row["c"]]) - {museum}

    names = {row["a"]: row for row in raw["artists"] if row.get("l")}
    lives = {row["a"]: life(row) for row in raw.get("lives", [])}   # Older downloads do not have them
    museums_with, paintings_by = defaultdict(set), defaultdict(set)
    for (artist, museum), works in owned.items():
        museums_with[artist].add(museum)
        paintings_by[artist] |= set(works)
    kept = {a for a, found in museums_with.items() if a in names and (len(found) >= MINIMUM_MUSEUMS or a in ALWAYS)}

    holdings = []
    for (artist, museum), works in owned.items():
        if artist not in kept:
            continue
        titled = {}   # The best known painting of each title, because a series can share one
        for key, (_, title) in sorted(works.items(), key=lambda work: (-work[1][0], work[1][1] or "", work[0])):
            if title and not re.fullmatch(r"Q\d+", title):
                titled.setdefault(title, key)
        holding = {"museum_id": museum, "artist": artist, "paintings": len(works), "notable": [{"id": k, "title": t} for t, k in list(titled.items())[:NOTABLE]]}
        if shared[artist, museum]:
            holding["shared_with"] = sorted(shared[artist, museum])
        holdings.append(holding)
    holdings.sort(key=lambda h: (h["museum_id"], -h["paintings"], names[h["artist"]]["l"]))

    facts = {
        "source": "Wikidata", "source_url": "https://www.wikidata.org/", "license": "CC0-1.0", "retrieved_on": raw["retrieved_on"],
        "artists": {a: {"name": names[a]["l"], "other_names": sorted(set(split(names[a].get("others"))) - {names[a]["l"]}),
                        "museums": len(museums_with[a]), "paintings": len(paintings_by[a]), **lives.get(a, {})}
                    for a in sorted(kept, key=lambda a: (-len(museums_with[a]), names[a]["l"]))},
        "holdings": holdings,
    }
    everything = set().union(*works_in.values()) if works_in else set()
    counts = {"collections": len(known), "matched": sum(bool(m) for m in museums_of.values()), "missing": sum(row["is_museum"] == "yes" for row in review), "others": sum(row["is_museum"] == "no" for row in review),
              "paintings": len(everything), "decided_paintings": len(covered)}
    return facts, review, counts


def to_text(facts: dict) -> str:
    """JSON with one artist or holding on each line, so that a new version is easy to compare."""
    def line(value) -> str:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    head = [f"{line(key)}:{line(value)}" for key, value in facts.items() if key not in ("artists", "holdings")]
    artists = ",\n".join(f"{line(key)}:{line(value)}" for key, value in facts["artists"].items())
    holdings = ",\n".join(map(line, facts["holdings"]))
    return "{\n" + ",\n".join([*head, f'"artists":{{\n{artists}\n}}', f'"holdings":[\n{holdings}\n]']) + "\n}\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="download from Wikidata again")
    args = parser.parse_args()

    cache = CACHE / "wikidata.json"
    if args.refresh or not cache.exists():
        raw = download()   # Complete before anything is replaced
        CACHE.mkdir(parents=True, exist_ok=True)
        partial = cache.with_suffix(".part")
        partial.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
        partial.replace(cache)
        print(f"[OK] Downloaded {len(raw['works'])} rows from Wikidata")
    raw = json.loads(cache.read_text(encoding="utf-8"))
    if "not_paintings" not in raw:
        parser.error("the last download is from an older version of this script; run it with --refresh")

    museums = json.loads((ROOT / "data" / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]
    facts, review, counts = build(raw, museums, read_decisions(REPORTS / "decisions.csv", {m["museum_id"] for m in museums}))

    HOLDINGS.parent.mkdir(parents=True, exist_ok=True)
    HOLDINGS.write_text(to_text(facts), encoding="utf-8", newline="\n")
    REPORTS.mkdir(parents=True, exist_ok=True)
    with (REPORTS / "review.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, ["collection", "name", "place", "is_museum", "paintings", "nearby_museums", "link"], lineterminator="\n")
        writer.writeheader()
        writer.writerows(review)
    share = 100 * counts["decided_paintings"] / max(1, counts["paintings"])
    print(f"[OK] {len(facts['artists'])} artists, {len(facts['holdings'])} holdings in {len({h['museum_id'] for h in facts['holdings']})} museums")
    print(f"[OK] {counts['matched']} of {counts['collections']} collections matched, {counts['missing']} museums to review, "
          f"{counts['others']} owners that are not museums; "
          f"{counts['decided_paintings']} of {counts['paintings']} paintings decided ({share:.1f}%)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
