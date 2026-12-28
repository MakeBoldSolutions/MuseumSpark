#!/usr/bin/env python3
"""
Build data/places/places.json: the US and Canadian towns that a visitor can search from.

Source: GeoNames cities500 (CC BY 4.0, the site has to credit it). Kept: towns with at least 2,500 people, and smaller
ones that have a museum in the dataset. The file has to stay small, because visitors download it.

Format, for each state or province: "names" separated by |, then for the same towns "lat" and "lon" in steps of 1/50
degree (about 2 km), and "size", one digit per town from 0 (small) to 9 (largest), to list large towns first.

Usage:
    python scripts/builders/build-places.py             # uses the downloads in data/cache/places
    python scripts/builders/build-places.py --refresh   # downloads them again
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
import urllib.request
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "cache" / "places"
OUTPUT = ROOT / "data" / "places" / "places.json"
DOWNLOADS = "https://download.geonames.org/export/dump/"
TOWNS, REGIONS = "cities500.zip", "admin1CodesASCII.txt"

MIN_PEOPLE = 2500
MIN_PEOPLE_DISTRICT = 50000  # Parts of a city, such as Hollywood
STEPS = 50                   # Per degree
GONE = {"PPLH", "PPLQ", "PPLW"}  # Historical, abandoned and destroyed places
MIN_TOWNS = 8000             # Fewer means that the download is incomplete

# GeoNames numbers the Canadian provinces; for the US it uses the postal codes.
PROVINCES = {"01": "AB", "02": "BC", "03": "MB", "04": "NB", "05": "NL", "07": "NS", "08": "ON", "09": "PE", "10": "QC",
             "11": "SK", "12": "YT", "13": "NT", "14": "NU"}


def plain(text: str) -> str:
    text = "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn").lower()
    text = re.sub(r"[^a-z0-9]+", " ", re.sub(r"[.'’]", "", text)).strip()
    return re.sub(r"\bsaint\b", "st", text)


def museum_towns(museums: list[dict]) -> set[tuple[str, str]]:
    """Town and state. The dataset does not name the province of Canadian museums, so those towns fit any province."""
    return {(plain(m["city"]), "Canada" if m["country"] == "Canada" else m["state_province"]) for m in museums
            if m.get("city") and m["country"] in ("USA", "Canada")}


def build(towns: str, regions: str, wanted: set[tuple[str, str]]) -> dict[str, dict]:
    region_names = {code: name for code, name, *_ in (line.split("\t") for line in regions.splitlines() if line)}
    largest: dict[tuple[str, str], tuple] = {}
    for line in towns.splitlines():
        cells = line.split("\t")
        name, lat, lon, kind, country, region, people = (cells[i] for i in (1, 4, 5, 7, 8, 10, 14))
        if country not in ("US", "CA") or kind in GONE or f"{country}.{region}" not in region_names:
            continue
        state = region_names[f"{country}.{region}"] if country == "US" else "Canada"
        people = int(people or 0)
        if people < (MIN_PEOPLE_DISTRICT if kind == "PPLX" else MIN_PEOPLE) and (plain(name), state) not in wanted:
            continue
        code = region if country == "US" else PROVINCES[region]
        # Two towns with one name in one state cannot be told apart in the list; the larger one stays.
        if (code, plain(name)) not in largest or people > largest[code, plain(name)][0]:
            largest[code, plain(name)] = people, name, round(float(lat) * STEPS), round(float(lon) * STEPS), region_names[f"{country}.{region}"]

    found = defaultdict(list)
    for (code, _), town in sorted(largest.items()):
        found[code].append(town)
    return {code: {"name": rows[0][4], "names": "|".join(r[1] for r in rows), "lat": [r[2] for r in rows], "lon": [r[3] for r in rows],
                   "size": "".join(str(min(9, int(r[0] ** 0.16))) for r in rows)} for code, rows in found.items()}


def download(name: str, refresh: bool) -> Path:
    target = CACHE / name
    if refresh or not target.exists():
        request = urllib.request.Request(DOWNLOADS + name, headers={"User-Agent": "museum-place-builder/1.0"})
        with urllib.request.urlopen(request, timeout=120) as response:
            body = response.read()
        CACHE.mkdir(parents=True, exist_ok=True)
        partial = target.with_suffix(".part")
        partial.write_bytes(body)
        partial.replace(target)
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the list of towns that visitors can search from.")
    parser.add_argument("--refresh", action="store_true", help="download the sources again")
    refresh = parser.parse_args().refresh
    sys.stdout.reconfigure(encoding="utf-8")

    archive, regions = download(TOWNS, refresh), download(REGIONS, refresh)
    with zipfile.ZipFile(archive) as opened:
        towns = opened.read(TOWNS.replace(".zip", ".txt")).decode("utf-8")
    museums = json.loads((ROOT / "data" / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]
    states = build(towns, regions.read_text(encoding="utf-8"), museum_towns(museums))
    count = sum(len(state["lat"]) for state in states.values())
    if count < MIN_TOWNS or len(states) < 60:
        raise SystemExit(f"[ERROR] Only {count} towns in {len(states)} states and provinces. The previous file was kept.")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    downloaded = datetime.fromtimestamp(archive.stat().st_mtime, timezone.utc).date().isoformat()
    OUTPUT.write_text(json.dumps({
        "source": "GeoNames", "source_url": "https://www.geonames.org/", "license": "CC BY 4.0",
        "retrieved_on": downloaded, "steps_per_degree": STEPS, "states": states,
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"[OK] {count} towns in {len(states)} states and provinces -> {OUTPUT.relative_to(ROOT)}, {OUTPUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
