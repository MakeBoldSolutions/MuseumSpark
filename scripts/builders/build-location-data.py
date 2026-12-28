#!/usr/bin/env python3
"""
Find free replacements for the Google positions, addresses, phone numbers and hours.

Sources, in order of preference: OpenStreetMap (ODbL), Wikidata (CC0), the 2018 IMLS museum files (public domain).
Museums are matched by name, city and website. The current address and position only decide whether a match is
accepted or goes to a person; they are never copied to the replacement data.

Writes to reports/locations/, which the site does not publish. It does not change any museum:
    replacement.json  accepted details, with the source of each one
    review.csv        matches a person has to decide; put yes or no in "decision" and run this again
    no-match.csv      museums that none of the sources has

Usage:
    python scripts/builders/build-location-data.py             # uses the downloads in data/cache/free-sources
    python scripts/builders/build-location-data.py --refresh   # downloads the sources again
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
import statistics
import sys
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "cache" / "free-sources"
OUTPUT = ROOT / "reports" / "locations"
SOURCES = ("osm", "wikidata", "imls")
SOURCE_NAMES = {"osm": "OpenStreetMap", "wikidata": "Wikidata", "imls": "IMLS 2018"}

CITY_KM = 40          # A match by name alone has to be this near the centre of the museum's city.
SAME_PLACE_KM = 0.5   # Nearer than this to the current position: the same place.
IMLS_PLACE_KM = 1.0   # IMLS positions were computed from addresses, so they are less exact.
NEAR_NAME_KM = 0.25   # A similar but not equal name also has to be this near.

STATES = dict(pair.split(":") for pair in (
    "Alabama:AL,Alaska:AK,Arizona:AZ,Arkansas:AR,California:CA,Colorado:CO,Connecticut:CT,Delaware:DE,"
    "District of Columbia:DC,Florida:FL,Georgia:GA,Hawaii:HI,Idaho:ID,Illinois:IL,Indiana:IN,Iowa:IA,Kansas:KS,"
    "Kentucky:KY,Louisiana:LA,Maine:ME,Maryland:MD,Massachusetts:MA,Michigan:MI,Minnesota:MN,Mississippi:MS,"
    "Missouri:MO,Montana:MT,Nebraska:NE,Nevada:NV,New Hampshire:NH,New Jersey:NJ,New Mexico:NM,New York:NY,"
    "North Carolina:NC,North Dakota:ND,Ohio:OH,Oklahoma:OK,Oregon:OR,Pennsylvania:PA,Rhode Island:RI,"
    "South Carolina:SC,South Dakota:SD,Tennessee:TN,Texas:TX,Utah:UT,Vermont:VT,Virginia:VA,Washington:WA,"
    "West Virginia:WV,Wisconsin:WI,Wyoming:WY").split(","))
COUNTRIES = {"USA": "US", "Canada": "CA"}

# --- Downloads ---

OVERPASS = "https://overpass-api.de/api/interpreter"
OSM_QUERY = """[out:json][timeout:110][maxsize:1000000000];area["ISO3166-1"="%s"][admin_level=2]->.a;(
nwr[tourism~"^(museum|gallery|zoo|aquarium|attraction)$"][name](area.a);
nwr[amenity~"^(arts_centre|planetarium)$"][name](area.a);
nwr[historic][historic!~"^(memorial|district|wayside_shrine|boundary_stone|milestone|tomb|marker)$"][name](area.a);
nwr[leisure=garden][name](area.a);
nwr[building][name~"Museum|Gallery|Art |Arts |Historic|Mansion|Planetarium"](area.a);
nwr[shop=art][name](area.a););out center tags;"""
WIKIDATA_QUERY = """SELECT DISTINCT ?i ?l ?c ?w ?a ?z WHERE { ?i wdt:P31/wdt:P279* wd:Q33506; wdt:P17 wd:%s.
?i rdfs:label ?l. FILTER(LANG(?l)='en') OPTIONAL{?i wdt:P625 ?c} OPTIONAL{?i wdt:P856 ?w} OPTIONAL{?i wdt:P6375 ?a}
OPTIONAL{?i wdt:P281 ?z} }"""
IMLS_ZIP = "https://www.imls.gov/sites/default/files/2018_csv_museum_data_files.zip"


def fetch(url: str, data: dict | None = None) -> bytes:
    request = urllib.request.Request(
        url, data=urllib.parse.urlencode(data).encode() if data else None,
        headers={"User-Agent": "museum-location-builder/1.0", "Accept": "application/json, */*"})
    with urllib.request.urlopen(request, timeout=150) as response:
        return response.read()


def download(refresh: bool) -> None:
    sparql = "https://query.wikidata.org/sparql?format=json&query="
    wanted = {
        "imls.zip": lambda: fetch(IMLS_ZIP),
        "osm_US.json": lambda: fetch(OVERPASS, {"data": OSM_QUERY % "US"}),
        "osm_CA.json": lambda: fetch(OVERPASS, {"data": OSM_QUERY % "CA"}),
        "wikidata_US.json": lambda: fetch(sparql + urllib.parse.quote(WIKIDATA_QUERY % "Q30")),
        "wikidata_CA.json": lambda: fetch(sparql + urllib.parse.quote(WIKIDATA_QUERY % "Q16")),
    }

    def save(name: str) -> None:
        target = CACHE / name
        if target.exists() and not refresh:
            return
        body = wanted[name]()
        if name.startswith("osm") and (remark := json.loads(body).get("remark")):
            raise RuntimeError(f"OpenStreetMap returned an incomplete answer: {remark}")
        if name.startswith("wikidata"):
            json.loads(body)
        partial = target.with_suffix(".part")
        partial.write_bytes(body)
        partial.replace(target)
        print(f"[OK] Downloaded {name}: {len(body) / 1e6:.1f} MB")

    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(len(wanted)) as pool:
        list(pool.map(save, wanted))


# --- Names, websites, addresses ---

SAME_WORDS = {"centre": "center", "st": "saint", "mt": "mount", "museums": "museum", "galleries": "gallery", "arts": "art",
              "univ": "university", "gardens": "garden"}
SMALL_WORDS = {"the", "of", "and", "at", "for", "in", "a", "inc", "foundation", "on"}


def words(text: str | None) -> tuple[str, ...]:
    text = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn").lower()
    text = re.sub(r"\(.*?\)", " ", text.replace("&", " and ").replace("'", "").replace("’", ""))
    found = (SAME_WORDS.get(word, word) for word in re.findall(r"[a-z0-9]+", text))
    return tuple(word for word in found if word not in SMALL_WORDS)


def similarity(a: tuple[str, ...], b: tuple[str, ...]) -> float:
    """1 for equal names, otherwise how many words they share (below 1)."""
    if not a or not b:
        return 0
    return 1 if a == b else 0.99 * 2 * sum((Counter(a) & Counter(b)).values()) / (len(a) + len(b))


def domain(address: str | None) -> str | None:
    address = (address or "").strip().lower()
    if not address:
        return None
    try:
        host = urllib.parse.urlparse(address if "//" in address else "http://" + address).hostname or ""
    except ValueError:
        return None
    return re.sub(r"^www\d?\.", "", host) or None


def kilometres(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lat2, east = math.radians(a[0]), math.radians(b[0]), math.radians(b[1] - a[1])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(east / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def street(text: str | None) -> str | None:
    """A street address with a house number, or None. IMLS writes in capitals; post boxes are not places."""
    text = " ".join((text or "").split()).strip(" ,.")
    if not re.match(r"\d", text) or not re.search(r"[A-Za-z]{2}", text) or re.search(r"\bP\.? ?O\.? ?BOX\b", text, re.I):
        return None
    if text.isupper():
        text = re.sub(r"[A-Z]+(?:'[A-Z]+)?", lambda m: m[0] if m[0] in {"NE", "NW", "SE", "SW", "US", "N", "S", "E", "W"}
                      else m[0].capitalize(), text)
        text = re.sub(r"(\d)(St|Nd|Rd|Th)\b", lambda m: m[1] + m[2].lower(), text)
    return text


def house_number(text: str | None) -> str | None:
    found = re.match(r"\s*(\d+)", text or "")
    return found[1] if found else None


def phone(text: str | None) -> str | None:
    """The first number as +1-000-000-0000, or None if it is not a North American number."""
    digits = re.sub(r"\D", "", re.split(r"[;,/]|ext|x", text or "", flags=re.I)[0])
    digits = digits[1:] if len(digits) == 11 and digits[0] == "1" else digits
    return f"+1-{digits[:3]}-{digits[3:6]}-{digits[6:]}" if re.fullmatch(r"[2-9]\d{2}[2-9]\d{6}", digits) else None


def postal_code(text: str | None, country: str) -> str | None:
    pattern = r"\d{5}(?=-\d{4}$|$)" if country == "US" else r"[A-Z]\d[A-Z] ?\d[A-Z]\d$"
    found = re.match(pattern, (text or "").strip().upper())
    return found[0] if found else None


def address_state(address: str | None) -> str | None:
    found = re.search(r",\s*([A-Z]{2})\s+\d{5}(?:-\d{4})?(?:, USA)?$", address or "")
    return found[1] if found else None


# --- Records from the sources ---

def record(source, key, names, country, position=None, state=None, city=None, website=None, address=None, postcode=None,
           number=None, hours=None, hours_checked=None, kind=0) -> dict:
    return dict(source=source, key=key, name=names[0], names=sorted({w for n in names if n and (w := words(n))}), country=country,
                position=position, state=state, city=city, domain=domain(website), street=street(address),
                postcode=postal_code(postcode, country), phone=phone(number), hours=hours, hours_checked=hours_checked, kind=kind)


def read_osm(country: str) -> list[dict]:
    found = []
    for element in json.loads((CACHE / f"osm_{country}.json").read_text(encoding="utf-8"))["elements"]:
        tags, place = element["tags"], element.get("center") or element
        if "lat" not in place:
            continue
        number, road = tags.get("addr:housenumber"), tags.get("addr:street")
        found.append(record(
            "osm", f"{element['type']}/{element['id']}",
            [tags["name"], *(tags.get(k) for k in ("name:en", "alt_name", "official_name", "old_name", "short_name"))], country,
            position=(place["lat"], place["lon"]), city=tags.get("addr:city"), website=tags.get("website") or tags.get("contact:website"),
            address=f"{number} {road}" if number and road else None, postcode=tags.get("addr:postcode"),
            number=tags.get("phone") or tags.get("contact:phone"), hours=tags.get("opening_hours"),
            hours_checked=tags.get("check_date:opening_hours"),
            kind=int(tags.get("tourism") in ("museum", "gallery") or tags.get("amenity") == "arts_centre")))
    return found


def read_wikidata(country: str) -> list[dict]:
    found: dict[str, dict] = {}
    for row in json.loads((CACHE / f"wikidata_{country}.json").read_text(encoding="utf-8"))["results"]["bindings"]:
        value = {name: cell["value"] for name, cell in row.items()}
        point = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", value.get("c", ""))
        key = value["i"].rsplit("/", 1)[-1]
        found.setdefault(key, record("wikidata", key, [value["l"]], country, website=value.get("w"), postcode=value.get("z"),
                                     position=(float(point[2]), float(point[1])) if point else None,
                                     address=value.get("a", "").split(",")[0]))
    return list(found.values())


def read_imls() -> list[dict]:
    found = []
    with zipfile.ZipFile(CACHE / "imls.zip") as archive:
        for name in archive.namelist():
            for row in csv.DictReader(io.TextIOWrapper(archive.open(name), encoding="latin-1")):
                row = {k: (v or "").strip() for k, v in row.items() if k}
                if not row["COMMONNAME"]:
                    continue
                try:
                    position = (float(row["LATITUDE"]), float(row["LONGITUDE"]))
                except ValueError:
                    position = None
                kind = "PH" if row["PHSTREET"] else "AD"  # physical, otherwise administrative
                found.append(record(
                    "imls", row["MID"], [row[k] for k in ("COMMONNAME", "ALTNAME", "AKADBA", "LEGALNAME")], "US",
                    position=position, state=row[kind + "STATE"], city=row[kind + "CITY"], website=row["WEBURL"],
                    address=row[kind + "STREET"], postcode=row[kind + "ZIP5"], number=row["PHONE"]))
    return found


# --- Matching ---

def state_of(museum: dict) -> str | None:
    return STATES.get(museum["state_province"]) if museum["country"] == "USA" else museum["country"]


def city_centres(records: list[dict]) -> dict:
    """The middle of the known places in each city. This keeps the current positions out of the matching."""
    places = defaultdict(list)
    for item in records:
        state = item["state"] or ("Canada" if item["country"] == "CA" else None)
        if item["position"] and item["city"] and state:
            places[words(item["city"]), state].append(item["position"])
    return {key: tuple(statistics.median(p[i] for p in found) for i in (0, 1)) for key, found in places.items()}


class Matcher:
    def __init__(self, records: list[dict], centres: dict):
        self.records, self.centres = records, centres
        self.by_word, self.by_domain = defaultdict(set), defaultdict(set)
        for number, item in enumerate(records):
            for word in {word for name in item["names"] for word in name}:
                self.by_word[word].add(number)
            if item["domain"]:
                self.by_domain[item["domain"]].add(number)

    def find(self, museum: dict) -> dict | None:
        """The best record for a museum, with how sure the match is, or None."""
        country, state = COUNTRIES.get(museum["country"]), state_of(museum)
        names = [w for n in [museum["museum_name"], *(museum.get("alternate_names") or [])] if (w := words(n))]
        centre, site = self.centres.get((words(museum["city"]), state)), domain(museum.get("website"))
        candidates = set(self.by_domain.get(site, ()))
        for name in names:
            for word in sorted(set(name), key=lambda w: (len(self.by_word.get(w, ())) or 1e9, w))[:2]:
                if len(self.by_word.get(word, ())) < 4000:
                    candidates |= self.by_word.get(word, set())

        best = None
        for number in sorted(candidates):
            item = self.records[number]
            if item["country"] != country or (item["state"] and item["state"] != state):
                continue
            alike = max((similarity(a, b) for a in names for b in item["names"]), default=0)
            away = kilometres(centre, item["position"]) if centre and item["position"] else None
            same_site = bool(site and item["domain"] == site)
            if away is not None and away > 60 and not (same_site and alike >= 0.8):
                continue
            strong = ((same_site and alike >= 0.5)
                      or (alike >= 0.9 and away is not None and away <= CITY_KM)
                      or (alike == 1 and len(names[0]) >= 3 and bool(item["state"] or away is None)))
            if not strong and not (alike >= 0.65 and away is not None and away <= CITY_KM):
                continue
            rank = (strong, alike + 0.15 * same_site, item["kind"], bool(item["position"]) + bool(item["street"]), -(away or 50))
            if best is None or rank > best[0]:
                best = rank, dict(record=item, strong=strong, alike=alike, same_site=same_site)
        return best[1] if best else None


def judge(museum: dict, match: dict) -> str:
    """'accept', or why a person has to look at this match."""
    item = match["record"]
    if address_state(museum.get("street_address")) not in (None, state_of(museum)):
        return "Our record contradicts itself: the current address is in another state"
    if museum.get("latitude") is None:
        return "accept" if match["alike"] >= 0.9 and match["strong"] else "Similar name, and we have no position to compare"
    if not item["position"]:
        return "accept" if match["alike"] == 1 and match["same_site"] else "The source has no position to compare"
    away = kilometres(item["position"], (museum["latitude"], museum["longitude"]))
    if away > (IMLS_PLACE_KM if item["source"] == "imls" else SAME_PLACE_KM):
        return "The source has a different place"
    if not match["strong"] and (match["alike"] < 0.8 or away > NEAR_NAME_KM):
        return "Similar name"
    return "accept"


FIELDS = ("position", "street", "postcode", "phone", "hours")


def details(museum: dict, accepted: dict[str, dict]) -> tuple[dict, dict | None]:
    """The details to use, and the record whose address needs a person, if any."""
    use, doubt = {}, None
    current = house_number(museum.get("street_address"))
    for source in SOURCES:
        if not (item := accepted.get(source)):
            continue
        # Another house number is probably an old address (IMLS) or a side entrance (OpenStreetMap).
        other_building = bool(current and item["street"] and house_number(item["street"]) != current)
        if other_building:
            doubt = doubt or item
        for field in FIELDS:
            if item[field] and field not in use and not (other_building and field in ("street", "postcode")):
                use[field] = (item[field], source)
    return use, None if "street" in use else doubt


def link(item: dict) -> str:
    return {"osm": "https://www.openstreetmap.org/", "wikidata": "https://www.wikidata.org/wiki/", "imls": "IMLS "}[item["source"]] + item["key"]


def cell(value) -> str:
    """Text from the sources must not run as a formula when the file is opened in Excel."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


REVIEW_COLUMNS = ("decision", "note", "priority_score", "museum_name", "city", "state", "problem", "current_address", "suggested_name",
                  "suggested_address", "km_apart", "suggested_map", "source", "source_link", "museum_id", "suggestion")
ADDRESS_PROBLEM = "Only the house number differs"


def read_decisions(path: Path) -> dict[tuple[str, str], tuple[str, str]]:
    if not path.exists():
        return {}
    body = path.read_bytes()
    try:
        text = body.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = body.decode("cp1252", errors="replace")  # Excel's plain "CSV" format
    found = {}
    for row in csv.DictReader(io.StringIO(text, newline="")):
        decision = (row["decision"] or "").strip().lower()
        decision = {"y": "yes", "n": "no"}.get(decision, decision)
        if decision not in ("", "yes", "no"):
            raise SystemExit(f"[ERROR] {path.name}: the decision for {row['museum_name']} is \"{decision}\"; use yes or no")
        if decision or row["note"]:
            found[row["museum_id"], row["suggestion"]] = decision, row["note"].removeprefix("'")
    return found


def build(museums: list[dict], matchers: dict[str, Matcher], decisions: dict) -> tuple[list[dict], list[dict], list[dict]]:
    replacement, review, unmatched = [], [], []
    for museum in museums:
        accepted, doubts = {}, []
        matches = {source: found for source in SOURCES if (found := matchers[source].find(museum))}
        for source, match in matches.items():
            verdict = judge(museum, match)
            if verdict == "accept":
                accepted[source] = match["record"]
            else:
                doubts.append((verdict, match["record"]))

        def ask(problem: str, item: dict) -> str:
            suggestion = f"{item['source']}:{item['key']}" + (":address" if problem == ADDRESS_PROBLEM else "")
            decision, note = decisions.get((museum["museum_id"], suggestion), ("", ""))
            place, position = museum.get("latitude"), item["position"]
            review.append({
                "decision": decision, "note": note, "priority_score": museum.get("priority_score"), "museum_name": museum["museum_name"],
                "city": museum["city"], "state": museum["state_province"], "problem": problem,
                "current_address": museum.get("street_address"), "suggested_name": item["name"],
                "suggested_address": ", ".join(x for x in (item["street"], item["city"], item["postcode"]) if x),
                "km_apart": round(kilometres(position, (place, museum["longitude"])), 1) if position and place is not None else None,
                "suggested_map": f"https://www.openstreetmap.org/?mlat={position[0]}&mlon={position[1]}#map=17/{position[0]}/{position[1]}" if position else "",
                "source": SOURCE_NAMES[item["source"]], "source_link": link(item), "museum_id": museum["museum_id"], "suggestion": suggestion})
            return decision

        # With a good match from one source, a doubtful one from another adds nothing worth a person's time.
        # Otherwise only the best suggestion is asked about.
        if not accepted and doubts and ask(*doubts[0]) == "yes":
            chosen = doubts[0][1]
            accepted[chosen["source"]] = chosen
            use, doubt = details({**museum, "street_address": None}, accepted)
        else:
            use, doubt = details(museum, accepted)
            if doubt and ask(ADDRESS_PROBLEM, doubt) == "yes":
                use["street"] = doubt["street"], doubt["source"]
                if doubt["postcode"]:
                    use["postcode"] = doubt["postcode"], doubt["source"]

        if use:
            replacement.append(entry(museum, use, accepted))
        if not matches:
            unmatched.append(museum)
    # The reasons most likely to be a mistake in our own data come first, then the most important museums.
    order = lambda row: (not row["problem"].startswith("Our record"), row["problem"] == ADDRESS_PROBLEM, row["priority_score"] or 9999,
                         -(row["km_apart"] or 0), row["museum_id"])
    return replacement, sorted(review, key=order), unmatched


def entry(museum: dict, use: dict, accepted: dict) -> dict:
    result = {"museum_id": museum["museum_id"]}
    if "position" in use:
        (latitude, longitude), source = use["position"]
        result |= {"latitude": round(latitude, 6), "longitude": round(longitude, 6), "position_source": source}
    for field, name in (("street", "street_address"), ("postcode", "postal_code"), ("phone", "phone"), ("hours", "opening_hours")):
        if field in use:
            result |= {name: use[field][0], f"{name}_source": use[field][1]}
    if "hours" in use and (checked := accepted[use["hours"][1]]["hours_checked"]):
        result["opening_hours_checked"] = checked
    result["source_records"] = {source: item["key"] for source, item in accepted.items() if any(value[1] == source for value in use.values())}
    return result


def write_csv(path: Path, columns, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows({name: cell(row.get(name)) for name in columns} for row in rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Find free replacements for the Google location details.")
    parser.add_argument("--refresh", action="store_true", help="download the sources again")
    arguments = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    decisions = read_decisions(OUTPUT / "review.csv")
    for name in ("review.csv", "no-match.csv"):
        try:
            if (OUTPUT / name).exists():
                (OUTPUT / name).open("r+b").close()
        except PermissionError:
            raise SystemExit(f"[ERROR] {name} is open in another program. Close it and run this again. Nothing changed.") from None
    download(arguments.refresh)
    records = {"osm": read_osm("US") + read_osm("CA"), "wikidata": read_wikidata("US") + read_wikidata("CA"), "imls": read_imls()}
    centres = city_centres(records["osm"] + records["imls"])
    matchers = {source: Matcher(found, centres) for source, found in records.items()}
    museums = [m for path in sorted((ROOT / "data" / "states").glob("*.json")) for m in json.loads(path.read_text(encoding="utf-8"))["museums"]]
    replacement, review, unmatched = build(museums, matchers, decisions)

    lost = len([d for d in decisions if d not in {(row["museum_id"], row["suggestion"]) for row in review}])
    downloaded = datetime.fromtimestamp((CACHE / "osm_US.json").stat().st_mtime, timezone.utc).date().isoformat()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "replacement.json").write_text(json.dumps({
        "licence": "Open Database License 1.0, https://opendatacommons.org/licenses/odbl/1-0/",
        "attribution": ["© OpenStreetMap contributors, https://www.openstreetmap.org/copyright",
                        "Wikidata (CC0), https://www.wikidata.org/", "Institute of Museum and Library Services, Museum Data Files 2018"],
        "sources_downloaded": downloaded, "museums": replacement}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    write_csv(OUTPUT / "review.csv", REVIEW_COLUMNS, review)
    write_csv(OUTPUT / "no-match.csv", ("priority_score", "museum_name", "city", "state_province", "country", "website", "museum_id"),
              sorted(unmatched, key=lambda m: (m.get("priority_score") or 9999, m["museum_id"])))

    count = lambda name: sum(name in item for item in replacement)
    print(f"[OK] {len(replacement)} of {len(museums)} museums have replacements: {count('latitude')} positions, {count('street_address')} addresses, "
          f"{count('postal_code')} postal codes, {count('phone')} phones, {count('opening_hours')} hours")
    print(f"[OK] {len(review)} to review ({sum(bool(row['decision']) for row in review)} decided), {len(unmatched)} without a match")
    for problem, number in Counter(row["problem"] for row in review).most_common():
        print(f"     {number:4} {problem}")
    if lost:
        print(f"[WARN] {lost} earlier decisions no longer apply, because the suggestion changed")


if __name__ == "__main__":
    main()
