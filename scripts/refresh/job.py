#!/usr/bin/env python3
"""
One data refresh. It changes files in this checkout and writes a report; it never uses git or GitHub.

Only free public information is used: Wikidata and the open catalogues of three museums (all CC0), and the public lists of
the reciprocal membership programs, of which only the facts are kept. Museum websites are only asked whether the page is
still there; nothing is copied from them.

1. Downloads the art facts again, checks that they did not change more than a normal week would, and runs the tests.
2. With --programs: reads the membership programs' lists again, with the same kind of check.
3. Lists museums a person should look at: web addresses that are gone, closures and new names in Wikidata.
   It never changes a museum record.

Usage:
    python scripts/refresh/job.py --state DIR --report FILE [--programs]     # --state remembers earlier runs
"""
from __future__ import annotations

import argparse
import csv
import importlib.util
import json
import re
import socket
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOLDINGS = ROOT / "data" / "art" / "holdings.json"
MUSEUMS = ROOT / "data" / "index" / "all-museums.json"
MEMBERSHIPS = ROOT / "data" / "programs" / "memberships.json"
PROGRESS = ROOT / "data" / "index" / "progress.json"
IGNORED = ROOT / "reports" / "refresh" / "ignore.csv"

_spec = importlib.util.spec_from_file_location("build_art_holdings", ROOT / "scripts" / "builders" / "build-art-holdings.py")
art = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(art)

# More than this is not a normal week, so a person looks first.
TOTAL_FALL, TOTAL_RISE = 0.02, 0.10
MUSEUM_CHANGE, MUSEUM_PAINTINGS = 0.20, 10
LIST_FALL, LIST_RISE = 0.05, 0.15   # Membership programs publish a new list each quarter.
LIST_AGE = timedelta(days=28)       # Publish the date of the check at least this often, and report a list we cannot read.
RUNS_BEFORE_REPORT = 2     # A website has to fail in this many runs in a row.
OFFLINE_SHARE = 0.20       # More failures than this means our own connection is the problem.
CLOSED_WITHIN = timedelta(days=3 * 365)

CLOSED_QUERY = """SELECT DISTINCT ?c ?when WHERE { ?c wdt:P17 wd:%s; wdt:P576|wdt:P3999 ?when; wdt:P31/wdt:P279* wd:Q33506. }"""


def read(path: Path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def write(path: Path, value) -> None:
    partial = path.with_suffix(".part")
    partial.write_text(json.dumps(value, ensure_ascii=False, indent=1), encoding="utf-8")
    partial.replace(path)


# --- Art facts ---

def without_date(facts: dict) -> dict:
    return {key: value for key, value in facts.items() if key != "retrieved_on"}


def totals(facts: dict) -> dict[str, int]:
    """Museum to the sum of its artists' paintings."""
    found: dict[str, int] = {}
    for holding in facts["holdings"]:
        found[holding["museum_id"]] = found.get(holding["museum_id"], 0) + holding["paintings"]
    return found


def unusual(old: dict, new: dict) -> list[str]:
    """Why a person should look at these facts before they are published."""
    before, after = totals(old), totals(new)
    concerns = []
    for what, was, now in (("artists", len(old["artists"]), len(new["artists"])),
                           ("museums with artists", len(before), len(after)),
                           ("paintings", sum(before.values()), sum(after.values()))):
        if now < was * (1 - TOTAL_FALL) or now > was * (1 + TOTAL_RISE):
            concerns.append(f"All {what}: {was} before, {now} now")
    for museum in sorted(before.keys() | after.keys()):
        was, now = before.get(museum, 0), after.get(museum, 0)
        if was and not now:
            concerns.append(f"{museum}: all {was} paintings are gone")
        elif abs(now - was) >= MUSEUM_PAINTINGS and abs(now - was) > MUSEUM_CHANGE * max(was, 1):
            concerns.append(f"{museum}: {was} paintings before, {now} now")
    return concerns


def changes(old: dict, new: dict, names: dict[str, str]) -> list[dict]:
    """Museums whose number of paintings changed, largest change first."""
    before, after = totals(old), totals(new)
    found = [{"museum_id": key, "name": names.get(key, key), "before": before.get(key, 0), "after": after.get(key, 0)}
             for key in before.keys() | after.keys() if before.get(key, 0) != after.get(key, 0)]
    return sorted(found, key=lambda c: (-abs(c["after"] - c["before"]), c["museum_id"]))


def inventory(facts: dict, museums: list[dict], complete: int | None) -> dict:
    """What the dataset has, and which museums lack something. Closed museums are not counted as gaps."""
    lacks = lambda museum, field: str(museum.get(field) or "").strip().lower() in ("", "unknown", "tbd", "n/a")
    gaps = {"No position, so distance search cannot place them": lambda m: m.get("latitude") is None or m.get("longitude") is None,
            "No street address": lambda m: lacks(m, "street_address"),
            "No description": lambda m: lacks(m, "content_summary"),
            "Art museums without a priority score": lambda m: bool(m.get("is_scoreable")) and m.get("priority_score") is None}
    current = [m for m in museums if m.get("status") != "closed"]
    owned = totals(facts)
    return {"museums": len(museums), "closed": len(museums) - len(current), "complete": complete,
            "with_art": len(owned), "artists": len(facts["artists"]), "paintings": sum(owned.values()), "retrieved_on": facts.get("retrieved_on"),
            "gaps": [{"what": what, "museums": [{"museum_id": m["museum_id"], "name": m["museum_name"]} for m in current if missing(m)]}
                     for what, missing in gaps.items()]}


def run(*arguments: str) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, *arguments], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")


def refresh_art() -> dict:
    old = read(HOLDINGS)
    built = run("scripts/builders/build-art-holdings.py", "--refresh")
    if built.returncode:
        raise RuntimeError(f"The art facts could not be downloaded.\n{built.stderr[-1500:]}")
    print(built.stdout.strip(), flush=True)
    new = read(HOLDINGS)
    concerns = unusual(old, new)
    for name, command in (("The museum records are not valid", ["scripts/validation/validate-json.py"]),
                          ("The tests failed", ["-m", "pytest", "tests", "-q", "-p", "no:cacheprovider"])):
        checked = run(*command)
        if checked.returncode:
            concerns.append(name)
            print(checked.stdout[-3000:], checked.stderr[-1000:], flush=True)
    before, after = totals(old), totals(new)
    museums = read(MUSEUMS)["museums"]
    return {"inventory": inventory(old if concerns else new, museums, (read(PROGRESS) or {}).get("full")),   # What the site shows
            "changes": changes(old, new, {m["museum_id"]: m["museum_name"] for m in museums}),
            "changed": without_date(old) != without_date(new), "concerns": concerns,
            "summary": f"{len(new['artists'])} artists and {sum(after.values())} paintings in {len(after)} museums "
                       f"(was {len(old['artists'])}, {sum(before.values())} and {len(before)})"}


# --- Membership programs ---

def members(facts: dict) -> dict[str, set[str]]:
    """Program to its museums, with the Walker's page as one more."""
    found = {program: {key for key, m in facts["museums"].items() if program in m["programs"]} for program in facts["programs"]}
    return {**found, "Walker": {key for key, m in facts["museums"].items() if m.get("walker")}}


def unusual_lists(old: dict, new: dict) -> list[str]:
    before, after, concerns = members(old), members(new), []
    listed = lambda facts, program: (facts["walker"] if program == "Walker" else facts["programs"].get(program, {})).get("listed", 0)
    for program, was in before.items():
        now = after.get(program, set())
        if len(was - now) > max(3, LIST_FALL * len(was)):
            concerns.append(f"{program}: {len(was - now)} of {len(was)} museums left")
        elif len(now - was) > max(5, LIST_RISE * len(was)):
            concerns.append(f"{program}: {len(now - was)} museums joined, {len(was)} before")
        elif listed(new, program) < (1 - LIST_FALL) * listed(old, program):
            concerns.append(f"{program}: {listed(old, program)} names on the list before, {listed(new, program)} now")
    return concerns


def list_changes(old: dict, new: dict, names: dict[str, str]) -> list[dict]:
    before, after = members(old), members(new)
    return [{"museum_id": key, "name": names.get(key, key), "text": text}
            for program in after for keys, text in ((after[program] - before.get(program, set()), f"joined {program}"),
                                                    (before.get(program, set()) - after[program], f"left {program}")) for key in sorted(keys)]


def without_check_dates(facts: dict) -> dict:
    drop = lambda part: {key: value for key, value in part.items() if key != "read_on"}
    return {**facts, "programs": {key: drop(p) for key, p in facts["programs"].items()}, "walker": drop(facts["walker"])}


def check_dates(facts: dict) -> dict[str, date]:
    parts = {**facts["programs"], "Walker": facts["walker"]}
    return {name: date.fromisoformat(part["read_on"]) for name, part in parts.items() if part.get("read_on")}


def refresh_programs(state: Path, today: date) -> dict:
    """Never raises for a list that cannot be read: the art facts must not wait for another website."""
    old, note = read(MEMBERSHIPS), state / "program-problems.json"
    note.unlink(missing_ok=True)
    built = run("scripts/builders/build-memberships.py", "--refresh", "--problems", str(note))
    print(built.stdout.strip(), flush=True)
    if built.returncode:
        print(built.stderr[-1500:], flush=True)
        return {"changed": False, "concerns": [], "changes": [], "problems": ["The membership lists could not be processed; the log says why"],
                "summary": "The membership lists were not updated", "lists": [], "unlisted": None}
    new = read(MEMBERSHIPS)
    dates, names = check_dates(new), {m["museum_id"]: m["museum_name"] for m in read(MUSEUMS)["museums"]}
    old_dates = check_dates(old)
    changed = without_check_dates(old) != without_check_dates(new) or any(when - old_dates.get(name, when) >= LIST_AGE for name, when in dates.items())
    late = [f"The {name} list was last read on {when}" for name, when in dates.items() if today - when >= LIST_AGE]
    count = {name: len(keys) for name, keys in members(new).items()}
    return {"changed": changed, "concerns": unusual_lists(old, new), "changes": list_changes(old, new, names), "problems": late, "unread": read(note, []),
            "lists": [{"name": name, "museums": count[name], "listed": part["listed"], "list_date": part.get("list_date", ""), "read_on": part.get("read_on", "")}
                      for name, part in {**new["programs"], "Walker": new["walker"]}.items()],
            "unlisted": len(new["others"]), "summary": f"{len(new['museums'])} museums in membership programs (was {len(old['museums'])})"}


# --- Museums to look at ---

def fetch(url: str) -> int | None:
    """The status code. None if the address does not exist, and 0 for every other failure."""
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; museum-link-check/1.0)", "Accept": "text/html"})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code
    except urllib.error.URLError as error:
        return None if isinstance(error.reason, socket.gaierror) and error.reason.errno == socket.EAI_NONAME else 0
    except Exception:
        return 0


def website_problem(url: str, fetch=fetch) -> str | None:
    """What is wrong with a website, only when it is certain.

    Many museums block programs: they hang up, time out, or answer 403, 404 or 5xx on every page. That says nothing about
    what a visitor sees. An address that does not exist does, and so does a missing page on a site that works.
    """
    status = fetch(url)
    if status is None:
        return "web address no longer exists"
    parts = urllib.parse.urlsplit(url)
    if status in (404, 410) and parts.path.strip("/") and fetch(f"{parts.scheme}://{parts.netloc}/") == 200:
        return "page is gone, but the website works"
    return None


def check_websites(museums: list[dict], earlier: dict, problem=website_problem) -> tuple[dict, list[dict]]:
    """How often each website failed in a row, and the ones to report."""
    with ThreadPoolExecutor(16) as pool:
        problems = dict(zip((m["museum_id"] for m in museums), pool.map(lambda m: problem(m["website"]), museums)))
    failing = {key: reason for key, reason in problems.items() if reason}
    if len(failing) > OFFLINE_SHARE * len(museums):
        raise RuntimeError(f"{len(failing)} of {len(museums)} museum websites failed, so the connection is probably the problem.")
    failures = {key: earlier.get(key, 0) + 1 for key in failing}
    return failures, [{"museum_id": m["museum_id"], "name": m["museum_name"], "text": f"The {failing[m['museum_id']]}", "link": m["website"]}
                      for m in museums if failures.get(m["museum_id"], 0) >= RUNS_BEFORE_REPORT]


def find_closed(rows: list[dict], collections: list[dict], museums: list[dict], today: date) -> list[dict]:
    """Museums that Wikidata says closed recently. Older dates are mostly former buildings and former uses."""
    when = {}
    for row in rows:
        if re.match(r"\d{4}-\d\d-\d\d", row["when"]) and row["when"][:10] >= (today - CLOSED_WITHIN).isoformat():
            when[row["c"]] = row["when"][:4]
    found = []
    for collection in map(art.read_collection, collections):
        museum = art.match(collection, museums)[0] if collection["id"] in when else None
        if museum:
            found.append({"museum_id": museum, "name": collection["name"], "text": f"Wikidata says it closed in {when[collection['id']]}",
                          "link": f"https://www.wikidata.org/wiki/{collection['id']}"})
    return found


def find_renamed(collections: list[dict], museums: list[dict], first_names: dict[str, str]) -> tuple[dict[str, str], list[dict]]:
    """Museums whose Wikidata name changed since we first saw it, until our record has the new name."""
    by_id, names, found = {m["museum_id"]: m for m in museums}, dict(first_names), []
    for collection in map(art.read_collection, collections):
        key = collection["id"]
        if not collection["is_museum"] or names.setdefault(key, collection["name"]) == collection["name"]:
            continue
        museum = art.match(collection, museums)[0]
        if museum and art.places.words(collection["name"]) not in art.museum_names(by_id[museum]):
            found.append({"museum_id": museum, "name": names[key], "text": f"Wikidata now calls it {collection['name']}",
                          "link": f"https://www.wikidata.org/wiki/{key}"})
    return names, found


def read_ignored(path: Path = IGNORED) -> set[tuple[str, str]]:
    if not path.exists():
        return set()
    with path.open(encoding="utf-8-sig", newline="") as file:
        return {(row["museum_id"], row["kind"]) for row in csv.DictReader(file)}


def check_museums(state: Path) -> dict[str, list[dict]]:
    everything = read(MUSEUMS)["museums"]
    museums = [m for m in everything if m.get("status") != "closed"]
    memory = read(state / "museums.json", {"websites": {}, "names": {}})

    with ThreadPoolExecutor(2) as pool:
        closed = [row for rows in pool.map(lambda land: art.ask(CLOSED_QUERY % land), ("Q30", "Q16")) for row in rows]
    failures, websites = check_websites(museums, memory["websites"])
    collections = read(art.CACHE / "wikidata.json")["collections"]
    names, renamed = find_renamed(collections, museums, memory["names"])
    recent = find_closed(closed, art.ask_in_batches(art.COLLECTIONS_QUERY, sorted({row["c"] for row in closed})), museums, date.today())
    write(state / "museums.json", {"websites": failures, "names": names})

    ignored = read_ignored()
    return {kind: [f for f in found if (f["museum_id"], kind) not in ignored]
            for kind, found in (("closed", recent), ("renamed", renamed), ("website", websites))}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--programs", action="store_true", help="also read the membership programs' lists; the worker has to know these files")
    args = parser.parse_args()
    args.state.mkdir(parents=True, exist_ok=True)
    programs = {"programs": refresh_programs(args.state, date.today())} if args.programs else {}   # First, so that the tests see it
    report = {**programs, "art": refresh_art(), "museums": check_museums(args.state)}
    write(args.report, report)
    print(f"[OK] {report['art']['summary']}")
    print("[OK] To look at: " + ", ".join(f"{len(found)} {kind}" for kind, found in report["museums"].items()))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
