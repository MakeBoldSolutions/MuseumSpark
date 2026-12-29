#!/usr/bin/env python3
"""Add the museums in data/index/added-museums.csv to the state files.

These museums are not on the Walker roster. They are here because they own paintings that people look for, or because
a reciprocal membership program lists them. data/programs/memberships.json says which programs.
The script only adds. It leaves a museum alone when its state file already has that museum's ID, website, or
name and city, so later edits to a record are kept.

A new record holds facts only: no scores and no descriptions. Its data_sources leave out walker_reciprocal, so
nobody reads the record as a promise of free entry with a reciprocal membership.

Usage:
  python scripts/pipeline/add-museums.py [--dry-run]

Then rebuild the indexes; see scripts/README.md.
"""
from __future__ import annotations

import argparse
import csv
import importlib.util
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
ADDED_CSV = PROJECT_ROOT / "data" / "index" / "added-museums.csv"

_spec = importlib.util.spec_from_file_location("ingest_walker", Path(__file__).with_name("ingest-walker-reciprocal.py"))
walker = importlib.util.module_from_spec(_spec)
sys.modules["ingest_walker"] = walker  # its dataclass looks itself up
_spec.loader.exec_module(walker)

STATE_NAMES = {code: name.title().replace(" Of ", " of ") for name, code in walker.US_STATE_TO_CODE.items()}


def read_added(path: Path = ADDED_CSV) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def plain(text: str) -> str:
    """Text without accents, so an ID reads quebec and not qu-bec."""
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


def build_record(row: dict[str, str], today: str) -> dict[str, Any]:
    state = "Canada" if row["country"] == "Canada" else STATE_NAMES[row["state_code"]]
    source = walker.RosterRow(state=state, name=row["name"], city=row["city"], url=row["website"])
    record = walker.add_stub_museum(state, row["state_code"], source)
    record.update(
        museum_id=walker.compute_museum_id(row["country"], row["state_code"], plain(row["city"]), plain(row["name"])),
        country=row["country"],
        alternate_names=[name for name in row["alternate_names"].split("|") if name] or None,
        status=row["status"] or "unknown",
        street_address=row["street_address"],
        postal_code=row["postal_code"],
        latitude=float(row["latitude"]),
        longitude=float(row["longitude"]),
        address_source="manual",
        address_last_verified=today,
        museum_type=row["museum_type"],
        primary_domain=row["primary_domain"] or None,
        data_sources=list(dict.fromkeys([*([f"https://www.wikidata.org/wiki/{row['wikidata']}"] if row["wikidata"] else []), row["position_source"]])),
        row_notes_internal="Added from added-museums.csv; not on the Walker roster.",
        notes=row["notes"] or None,
    )
    return record


def is_same(existing: dict[str, Any], record: dict[str, Any]) -> bool:
    if existing["museum_id"] == record["museum_id"]:
        return True
    if walker.normalize_url(existing.get("website") or "") == walker.normalize_url(record["website"]):
        return True
    names = {existing["museum_name"].casefold(), *(n.casefold() for n in existing.get("alternate_names") or [])}
    return record["museum_name"].casefold() in names and existing["city"].casefold() == record["city"].casefold()


def add(rows: list[dict[str, str]], dry_run: bool = False) -> list[str]:
    """Add what is missing and return the new IDs."""
    today = datetime.now(timezone.utc).date().isoformat()
    added: list[str] = []
    for code in sorted({row["state_code"] for row in rows}):
        path = walker.STATES_DIR / f"{code}.json"
        data = walker.load_json(path)
        new = []
        for row in rows:
            if row["state_code"] != code:
                continue
            record = build_record(row, today)
            if not any(is_same(museum, record) for museum in data["museums"] + new):
                new.append(record)
        if new and not dry_run:
            data["museums"] += new
            data["last_updated"] = data["updated_at"] = walker.now_iso()
            walker.save_json(path, data)
        added += [record["museum_id"] for record in new]
    return added


def main() -> None:
    parser = argparse.ArgumentParser(description="Add the museums in added-museums.csv to the state files")
    parser.add_argument("--dry-run", action="store_true", help="show what would be added and write nothing")
    args = parser.parse_args()
    added = add(read_added(), args.dry_run)
    print("\n".join(added))
    print(f"{'Would add' if args.dry_run else 'Added'} {len(added)} museums")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
