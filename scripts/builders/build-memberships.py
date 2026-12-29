#!/usr/bin/env python3
"""
List which reciprocal membership programs each museum is in, with the limits its program publishes.

Only facts are taken from the rosters: which museum takes part, and under which limits. No text is copied.

    NARM, ROAM, MARP    read from the programs' own public lists
    Walker              the Walker Art Center's page, which combines five programs; it says that a museum is listed there
    AMRN, Mod/Co        from data/programs/fixed-rosters.csv. AMRN has not published a new list since 2019, and the host
                        of the Mod/Co brochure asks programs to stay away, so a person updates these

A roster entry is matched to a museum by phone number, website, or name and place. What is not certain goes to a person.
A roster that cannot be read, or looks incomplete, keeps its earlier version; the others are still updated.

Writes:
    data/programs/rosters.json       what each program's list said
    data/programs/memberships.json   the programs of each museum; the site publishes this
    reports/programs/review.csv      roster entries without a museum in our data

Reads reports/programs/decisions.csv: entries a person decided.

Usage:
    python scripts/builders/build-memberships.py             # uses rosters.json
    python scripts/builders/build-memberships.py --refresh   # reads the programs' lists again
"""
from __future__ import annotations

import argparse
import csv
import html
import importlib.util
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROGRAMS_DIR = ROOT / "data" / "programs"
ROSTERS, MEMBERSHIPS, FIXED = PROGRAMS_DIR / "rosters.json", PROGRAMS_DIR / "memberships.json", PROGRAMS_DIR / "fixed-rosters.csv"
REPORTS = ROOT / "reports" / "programs"

_spec = importlib.util.spec_from_file_location("build_location_data", Path(__file__).with_name("build-location-data.py"))
places = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(places)

WALKER = "Walker"
PROGRAMS = {
    "NARM": {"name": "North American Reciprocal Museum Association", "url": "https://narmassociation.org/"},
    "ROAM": {"name": "Reciprocal Organization of Associated Museums", "url": "https://sites.google.com/site/roammuseums/home"},
    "Mod/Co": {"name": "Modern and Contemporary Reciprocal Program", "url": "https://mcachicago.org/support/membership/mod-co", "list_date": "2026-27"},
    "MARP": {"name": "Museum Alliance Reciprocal Program", "url": "https://sites.google.com/view/marplist/participating-museums"},
    "AMRN": {"name": "Art Museum Reciprocal Network", "url": "https://cdn.givecloud.co/s/files/1/0000/0335/files/the-art-museum-reciprocal-network-final.pdf",
             "list_date": "November 2019"},
}
WALKER_URL = "https://www.walkerart.org/join-give/membership/reciprocal-museums/"
READ = ("NARM", "ROAM", "MARP", WALKER)
FEWEST = {"NARM": 1300, "ROAM": 500, "MARP": 35, WALKER: 1000}   # Fewer entries than this is a misread, not a roster.
SIMILAR = 0.75
CHANGES_KEPT = 300

PLACES = {name.casefold(): (code, "USA") for name, code in {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE",
    "District of Columbia": "DC", "Washington, DC": "DC", "Washington, D.C.": "DC", "Washington D.C.": "DC", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI",
    "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
    "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH",
    "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA", "Puerto Rico": "PR", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI",
    "Wyoming": "WY"}.items()}
PLACES |= {name.casefold(): ("", "Canada") for name in (
    "Canada", "Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland", "Newfoundland and Labrador", "Nova Scotia", "Ontario",
    "Prince Edward Island", "Québec", "Quebec", "Saskatchewan", "Yukon")}
PLACES |= {name.casefold(): ("", name) for name in ("Bermuda", "Cayman Islands", "Mexico", "Brazil", "El Salvador", "Panama", "Colombia", "England")}
PLACES |= {"panamá": ("", "Panama"), "bogota": ("", "Colombia")}


# --- Reading the lists ---

def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; museum-roster-reader/1.0)"})
    with urllib.request.urlopen(request, timeout=90) as response:
        return response.read()


def clean(text: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", text)).replace("\u200b", "").split())


def place(text: str) -> tuple[str, str]:
    """The state code and country. A roster can cut a long name off or misspell its end: "Massachusse"."""
    text = " ".join(text.split()).casefold()
    if text in PLACES:
        return PLACES[text]
    longer = {value for name, value in PLACES.items() if len(text) >= 8 and name[:8] == text[:8]}
    return longer.pop() if len(longer) == 1 else ("", clean(text).title() or "Unknown")


def entry(where: str, city: str, name: str, *, phone: str = "", website: str = "", limits: dict | None = None) -> dict:
    state, country = place(where)
    found = {"name": name.strip(" ,"), "city": city.strip(), "state": state, "country": country, "phone": phone, "website": website, "limits": limits or {}}
    return {key: value for key, value in found.items() if value or key in ("name", "city", "country")}


# What NARM's marks after a name mean. "**" also occurs inside "***", so the longest comes first.
NARM_MARKS = {"***": {"events": True, "miles": 15}, "**": {"miles": 15}, "*": {"events": True}, "##": {"except": "Pacific Film Archive"}, "#": {"miles": 50}, "^": {"mutual": True}}
NARM_PHONE = re.compile(r"[\s,;]+(?:1[- ])?\(?(\d{3})\)?[-. ]+(\d{1,4}|CMA)\b[-. \dA-Z]*")   # The first number; some are misprinted
NARM_COLUMNS, NARM_HEADINGS = (0, 273, 520, 9999), (0, 230, 480, 9999)   # Headings start further left


def narm_lines(pdf: bytes) -> list[tuple[str, bool]]:
    """The lines of the list in reading order, and whether each is a heading."""
    import pdfplumber   # Only needed to read the lists again

    lines = []
    with pdfplumber.open(io.BytesIO(pdf)) as document:
        for page in document.pages:
            for column in range(3):
                def inside(item: dict, column: int = column) -> bool:
                    edges = NARM_HEADINGS if "Bold" in item.get("fontname", "") else NARM_COLUMNS
                    return edges[column] <= item["x0"] < edges[column + 1]
                for line in page.filter(inside).extract_text_lines(return_chars=True):
                    letters = [c for c in line["chars"] if c["text"].isalpha()]
                    lines.append((line["text"], sum("Bold" in c["fontname"] for c in letters) * 2 > len(letters)))
    return lines


def read_narm(lines: list[tuple[str, bool]]) -> list[dict]:
    found, where, before = [], None, ""

    def add(text: str, phone: str) -> None:
        city, _, name = ("Washington", "", text) if where == "District of Columbia" else text.partition(",")
        if where == "Canada" and re.fullmatch(r"[A-Z]{2}", city.strip()):
            city, _, name = name.partition(",")
        if not name.strip():
            return
        mark = next((m for m in NARM_MARKS if m in name), "")
        found.append(entry(where, city, clean(re.sub(r"[*#^]+", " ", name)), phone=phone, limits=NARM_MARKS.get(mark)))

    for text, heading in lines:
        text = text.strip()
        title = re.sub(r"^\d+\s+", "", text).strip(" ,")
        if heading:
            if title.casefold() in PLACES:
                where = title
            elif title.startswith("District of Columbia"):
                where = "District of Columbia"
            before = ""
            continue
        if where is None or re.search(r"NARM privileges|^\d*\s*Restrictions$|^©|^https?:", text):
            before = ""
            continue
        text = re.sub(r"^\d{1,2} (?=[A-Z])", "", text)   # The page number
        phone = NARM_PHONE.search(text)
        if before and not (phone and "," in text[:phone.start()]):   # A long name continues on this line
            text = f"{before} {text}"
            phone = NARM_PHONE.search(text)
        elif before:   # The line before had no number at all
            add(before, "")
        before = "" if phone else text
        if phone:
            digits = re.sub(r"\D", "", phone[0])[-10:]
            add(text[:phone.start()], digits if len(digits) == 10 else "")
    return found


def read_roam(rows: list[list]) -> list[dict]:
    """Rows of the table: state, city, museum, marks, what the marks refer to."""
    found = []
    for row in rows:
        state, city, name, marks, detail = (clean(cell or "") for cell in [*row, "", "", "", "", ""][:5])
        if not name or state in ("State Full", "Online") or not (state or city):
            continue
        city = re.sub(r"^t+s?(?=[A-Z])", "", city)   # "Massachuse" and "ttBoston": the first cell is too narrow
        limits = {**({"events": True} if "*" in marks else {}), **({"miles": 25} if "+" in marks else {}), **({"except": detail or "part of the museum"} if "‡" in marks else {})}
        found.append(entry(state, city, name, limits=limits))
    return found


def roam_rows(pdf: bytes) -> list[list]:
    import pdfplumber

    with pdfplumber.open(io.BytesIO(pdf)) as document:
        return [row for page in document.pages for table in page.extract_tables() for row in table]


def read_marp(page: str) -> list[dict]:
    """MARP publishes names with links, without places."""
    start = page.rfind("Participating Museums and Institutions")
    end = page.find("Restrictions may apply", start)
    if start < 0 or end < start:
        raise ValueError("the page has no list")
    found = []
    for block in re.findall(r"<(h\d|p)\b[^>]*>(.*?)</\1>", page[start:end], re.DOTALL):
        name, link = clean(block[1]), re.search(r'href="(https?://[^"]+)"', block[1])
        if not name:
            continue
        website = html.unescape(link[1]) if link else ""
        if "google.com/url" in website:
            website = urllib.parse.parse_qs(urllib.parse.urlsplit(website).query).get("q", [""])[0]
        limits = {"note": "Not for members of museums in Ontario within 150 km"} if "**" in name else {}
        found.append({**entry("", "", name.replace("*", ""), website=website, limits=limits), "country": ""})
    return found


def read_walker(page: str) -> list[dict]:
    found = []
    known = {country for _, country in PLACES.values()}
    for state, panel in re.findall(r'js-accordion__header">(.*?)<i .*?js-accordion__panel">(.*?)</ul>', page, re.DOTALL):
        for item in re.findall(r"<li[^>]*>(.*?)(?=<li|$)", panel, re.DOTALL):
            link = re.search(r'href="([^"]+)"', item)
            if (name := clean(item)) and place(clean(state))[1] in known:   # The page's menu looks the same
                found.append(entry(clean(state), "", name, website=html.unescape(link[1]).strip() if link else ""))
    return found


def list_date(text: str, pattern: str) -> str:
    found = re.search(pattern, text)
    return found[1].strip() if found else ""


def download(program: str) -> dict:
    """What one list says now."""
    if program == "NARM":
        address = re.search(r'https://narmassociation\.org/wp-content/uploads/[^"]+\.pdf', fetch(PROGRAMS["NARM"]["url"]).decode("utf-8", "replace"))
        if not address:
            raise ValueError("the website has no link to the list")
        lines = narm_lines(fetch(address[0]))
        return {"list_date": list_date("\n".join(text for text, _ in lines[:80]), r"((?:Winter|Spring|Summer|Fall) \d{4}(?:-\d{4})?)"), "entries": read_narm(lines)}
    if program == "ROAM":
        file = re.search(r"drive\.google\.com/file/d/([\w-]+)", fetch(PROGRAMS["ROAM"]["url"]).decode("utf-8", "replace"))
        if not file:
            raise ValueError("the website has no link to the list")
        rows = roam_rows(fetch(f"https://drive.google.com/uc?export=download&id={file[1]}"))
        return {"list_date": list_date(" ".join(str(cell) for row in rows[:3] for cell in row), r"as of (\w+ \d+, \d{4})"), "entries": read_roam(rows)}
    if program == "MARP":
        return {"list_date": "", "entries": read_marp(fetch(PROGRAMS["MARP"]["url"]).decode("utf-8", "replace"))}
    return {"list_date": "", "entries": read_walker(fetch(WALKER_URL).decode("utf-8", "replace"))}


def refresh(rosters: dict, today: date, download=download) -> list[str]:
    """Reads the lists again. Returns what went wrong; such a list keeps its earlier version."""
    problems = []
    for program in READ:
        try:
            new = download(program)
            if len(new["entries"]) < FEWEST[program]:
                raise ValueError(f"it has only {len(new['entries'])} museums, so it was probably misread")
            rosters[program] = {"read_on": today.isoformat(), **new}
        except Exception as error:
            problems.append(f"The {program} list could not be read: {error}")
    return problems


def roster_changes(old: dict, new: dict, today: date) -> list[dict]:
    """The names that a program added or removed. A new spelling of the same name is not a change."""
    def names(rosters: dict, program: str) -> dict:
        return {(e.get("state") or e["country"], places.words(e["name"])): e for e in rosters.get(program, {}).get("entries", [])}
    found = []
    for program in PROGRAMS:
        before, after = names(old, program), names(new, program)
        if before and after:
            for what, here, there in (("joined", after, before), ("left", before, after)):
                found += [{"date": today.isoformat(), "program": program, "what": what, "name": here[key]["name"], "city": here[key]["city"], "place": key[0]}
                          for key in sorted(here.keys() - there.keys())]
    return found


def read_fixed(path: Path = FIXED) -> dict[str, dict]:
    found: dict[str, dict] = {}
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            roster = found.setdefault(row["program"], {"list_date": PROGRAMS[row["program"]]["list_date"], "entries": []})
            roster["entries"].append(entry(row["state"], row["city"], row["name"], phone=row["phone"], website=row["website"]))
    return found


# --- Matching ---

def names_of(museum: dict) -> set[tuple[str, ...]]:
    """Each name, also without the city at its end or a part after a slash or bar."""
    city, found = places.words(museum.get("city")), set()
    for name in [museum["museum_name"], *(museum.get("alternate_names") or [])]:
        for part in {name, *re.split(r"\s*[/|]\s*", name)}:
            if words := places.words(part):
                found.add(words)
                if city and len(words) > len(city) + 1 and words[-len(city):] == city:
                    found.add(words[:-len(city)])
    return found


def address(url: str | None) -> str:
    """A website without the parts that differ between links to the same page."""
    return re.sub(r"^https?://(www\.)?|/+$|\s", "", (url or "").lower())


class Museums:
    def __init__(self, museums: list[dict]):
        self.by_place, self.phones, self.sites, self.hosts = defaultdict(list), defaultdict(set), defaultdict(set), defaultdict(set)
        self.names, self.city, self.known = {}, {}, {m["museum_id"]: m for m in museums}
        for museum in museums:
            key = museum["museum_id"]
            self.names[key], self.city[key] = names_of(museum), places.words(museum.get("city"))
            state, country = place(museum["state_province"])
            self.by_place[state if museum["country"] == "USA" else country].append(key)
            if digits := re.sub(r"\D", "", str(museum.get("phone") or ""))[-10:]:
                self.phones[digits].add(key)
            if site := address(museum.get("website")):
                self.sites[site].add(key)
                self.hosts[site.split("/")[0]].add(key)

    def alike(self, key: str, words: tuple[str, ...]) -> float:
        return max((places.similarity(words, name) for name in self.names[key]), default=0)

    def find(self, item: dict) -> tuple[str | None, list[str]]:
        """The museum, or None and the most similar ones for a person to choose from."""
        where = item.get("state") or item["country"]
        near = self.by_place[where] if where else list(self.known)
        options = {part for part in {item["name"], *re.split(r"\s*[/|]\s*", item["name"])} if places.words(part)}
        city = places.words(item["city"])
        scores = {}
        for key in near:
            scores[key] = max((self.alike(key, places.words(option)) for option in options), default=0)
            # The Walker's page often has the city in the name.
            if own := self.city[key]:
                for option in options:
                    words = places.words(option)
                    if len(words) > len(own) + 1 and words[-len(own):] == own:
                        scores[key] = max(scores[key], self.alike(key, words[:-len(own)]))
        same_city = lambda key: bool(city) and self.city[key] == city

        def only(keys) -> str | None:
            keys = list(keys)
            return keys[0] if len(keys) == 1 else None

        exact = [key for key in near if scores[key] == 1]
        if found := only(exact) or only(filter(same_city, exact)):
            return found, []
        site = address(item.get("website"))
        inside = set(near)
        if site and (found := only(self.sites[site] & inside)):
            return found, []
        if site and (found := only(self.hosts[site.split("/")[0]] & inside)) and scores[found] >= 0.3:
            return found, []
        if item.get("phone"):
            called = self.phones[re.sub(r"\D", "", item["phone"])[-10:]] & inside if re.fullmatch(r"\d{10}", item["phone"]) else set()
            if (found := only(called)) and scores[found] >= 0.3:
                return found, []
            likely = sorted(called, key=lambda key: -scores[key])
            if len(likely) > 1 and scores[likely[0]] >= SIMILAR and scores[likely[0]] > scores[likely[1]]:
                return likely[0], []
        close = sorted((key for key in near if scores[key] >= SIMILAR and same_city(key)), key=lambda key: -scores[key])
        if close and (len(close) == 1 or scores[close[0]] > scores[close[1]]):
            return close[0], []
        ranked = sorted((key for key in near if scores[key] >= 0.4 or (same_city(key) and scores[key] > 0)), key=lambda key: (-scores[key], key))
        return None, ranked[:3]


def read_decisions(path: Path, known: set[str]) -> dict[tuple[str, str], str]:
    """(state or country, name) to a museum, or to nothing when it is not covered."""
    decisions = {}
    if not path.exists():
        return decisions
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            if bool(row["museum_id"]) == bool(row["not_covered"]):
                raise ValueError(f"{row['name']}: fill in museum_id or not_covered, not both")
            if row["museum_id"] and row["museum_id"] not in known:
                raise ValueError(f"{row['name']}: there is no museum {row['museum_id']}")
            decisions[row["place"], row["name"]] = row["museum_id"]
    return decisions


def stricter(a: dict, b: dict) -> dict:
    """The limits of a museum that a list names twice, for two of its buildings."""
    return a if a == b else {key: value for key, value in a.items() if b.get(key) == value}


def build(rosters: dict, museums: list[dict], decisions: dict) -> tuple[dict, list[dict]]:
    index, member_of, unmatched, others = Museums(museums), defaultdict(dict), {}, {}
    on_walker, totals = set(), Counter()

    # A museum that one list identifies by phone or website is the same museum under that name on another list.
    also_called: dict[tuple, str | None] = {}
    for roster in rosters.values():
        for item in roster["entries"]:
            if found := index.find(item)[0]:
                key = (item.get("state") or item["country"], places.words(item["name"]))
                also_called[key] = found if also_called.get(key, found) == found else None

    for program, roster in rosters.items():
        totals[program] = len(roster["entries"])
        for item in roster["entries"]:
            where = item.get("state") or item["country"]
            found, options = (decisions[where, item["name"]] or None, []) if (where, item["name"]) in decisions else index.find(item)
            found = found or ((where, item["name"]) not in decisions and also_called.get((where, places.words(item["name"])))) or None
            if found:
                if program == WALKER:
                    on_walker.add(found)
                else:
                    limits = item.get("limits", {})
                    member_of[found][program] = stricter(member_of[found][program], limits) if program in member_of[found] else limits
            elif (where, item["name"]) not in decisions:
                row = unmatched.setdefault((where, item["name"]), {"place": where, "name": item["name"], "city": item["city"], "programs": [], "similar_museums": options,
                                                                  "website": item.get("website", "")})
                row["programs"].append(program)
                if program != WALKER:
                    other = others.setdefault((where, places.words(item["name"]), item["city"]), {**{k: item[k] for k in ("name", "city", "state", "country") if item.get(k)}, "programs": {}})
                    other["programs"][program] = item.get("limits", {})
    order = list(PROGRAMS)
    facts = {
        "programs": {key: {**PROGRAMS[key], "list_date": rosters[key].get("list_date") or "", **({"read_on": rosters[key]["read_on"]} if rosters[key].get("read_on") else {}),
                           "listed": totals[key], "museums": sum(key in programs for programs in member_of.values())} for key in order if key in rosters},
        "walker": {"url": WALKER_URL, "read_on": rosters.get(WALKER, {}).get("read_on", ""), "listed": totals[WALKER], "museums": len(on_walker)},
        "others": [other for _, other in sorted(others.items())],   # On a list, but without a record here
        "museums": {key: {"programs": {p: member_of[key][p] for p in order if p in member_of[key]}, **({"walker": True} if key in on_walker else {})}
                    for key in sorted(member_of.keys() | on_walker)},
    }
    review = [{**row, "programs": " ".join(row["programs"]), "similar_museums": " ".join(row["similar_museums"])}
              for _, row in sorted(unmatched.items())]
    return facts, review


def to_text(value: dict, key: str) -> str:
    """JSON with one museum or entry on each line, so that a new version is easy to compare."""
    line = lambda part: json.dumps(part, ensure_ascii=False, separators=(",", ":"))
    head = [f"{line(k)}:" + ("[\n" + ",\n".join(map(line, v)) + "\n]" if isinstance(v, list) and v else line(v)) for k, v in value.items() if k != key]
    return "{\n" + ",\n".join([*head, f"{line(key)}:{{\n" + ",\n".join(f"{line(k)}:{line(v)}" for k, v in value[key].items()) + "\n}"]) + "\n}\n"


def rosters_text(rosters: dict) -> str:
    line = lambda part: json.dumps(part, ensure_ascii=False, separators=(",", ":"))
    parts = [f'{line(name)}:{{"read_on":{line(r.get("read_on", ""))},"list_date":{line(r["list_date"])},"entries":[\n' + ",\n".join(map(line, r["entries"])) + "\n]}"
             for name, r in rosters.items()]
    return "{\n" + ",\n".join(parts) + "\n}\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="read the programs' lists again")
    parser.add_argument("--problems", type=Path, help="write what could not be read to this file, as JSON")
    args = parser.parse_args()

    rosters = json.loads(ROSTERS.read_text(encoding="utf-8")) if ROSTERS.exists() else {}
    earlier = dict(rosters)
    problems = refresh(rosters, date.today()) if args.refresh or not rosters else []
    log = json.loads(MEMBERSHIPS.read_text(encoding="utf-8")).get("changes", []) if MEMBERSHIPS.exists() else []
    for problem in problems:
        print(f"[WARNING] {problem}")
    if missing := [program for program in READ if program not in rosters]:
        print(f"[ERROR] There is no earlier list for {', '.join(missing)}. Nothing was changed.")
        return 1

    museums = json.loads((ROOT / "data" / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]
    rosters = {**{name: rosters[name] for name in READ}, **read_fixed()}
    facts, review = build(rosters, museums, read_decisions(REPORTS / "decisions.csv", {m["museum_id"] for m in museums}))

    facts = {"changes": [*roster_changes(earlier, rosters, date.today()), *log][:CHANGES_KEPT], **facts}
    ROSTERS.write_text(rosters_text(rosters), encoding="utf-8", newline="\n")
    MEMBERSHIPS.write_text(to_text(facts, "museums"), encoding="utf-8", newline="\n")
    REPORTS.mkdir(parents=True, exist_ok=True)
    with (REPORTS / "review.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, ["place", "name", "city", "programs", "similar_museums", "website"], lineterminator="\n")
        writer.writeheader()
        writer.writerows(review)
    if args.problems:
        args.problems.write_text(json.dumps(problems, ensure_ascii=False), encoding="utf-8")
    for name, program in facts["programs"].items():
        print(f"[OK] {name}: {program['museums']} museums from {program['listed']} on the list ({program['list_date'] or 'no date'})")
    print(f"[OK] Walker: {facts['walker']['museums']} museums from {facts['walker']['listed']} on the page")
    print(f"[OK] {len(review)} entries without a museum in our data")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
