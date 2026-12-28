"""Checks on the museum records themselves."""
from __future__ import annotations

import importlib.util
import json
import sys
from collections import defaultdict

from helpers import PROJECT_ROOT, STATES_DIR

MUSEUMS = [m for path in sorted(STATES_DIR.glob("*.json")) for m in json.loads(path.read_text(encoding="utf-8"))["museums"]]


def test_no_two_museums_are_the_same_place():
    """Either one museum is listed twice, or one of them has another museum's address."""
    places = defaultdict(list)
    for museum in MUSEUMS:
        if museum.get("place_id"):
            places[museum["place_id"]].append(museum["museum_id"])
    assert [ids for ids in places.values() if len(ids) > 1] == []


def test_reading_the_roster_again_adds_no_museum():
    path = PROJECT_ROOT / "scripts" / "pipeline" / "ingest-walker-reciprocal.py"
    spec = importlib.util.spec_from_file_location("ingest_walker", path)
    ingest = importlib.util.module_from_spec(spec)
    sys.modules["ingest_walker"] = ingest  # its dataclass looks itself up
    spec.loader.exec_module(ingest)
    assert ingest.ingest(dry_run=True)[1] == 0


def test_roster_rows_with_a_former_name_do_not_add_the_museum_again():
    path = PROJECT_ROOT / "scripts" / "pipeline" / "ingest-walker-reciprocal.py"
    spec = importlib.util.spec_from_file_location("ingest_walker", path)
    ingest = importlib.util.module_from_spec(spec)
    sys.modules["ingest_walker"] = ingest  # its dataclass looks itself up
    spec.loader.exec_module(ingest)

    row = ingest.RosterRow(state="New York", name="Adirondack Museum", city="Blue Mountain", url="http://www.adkmuseum.org/")
    found = [m["museum_id"] for m in MUSEUMS if ingest.museum_matches(m, row, "New York")]
    assert found == ["usa-ny-unknown-adirondack-experience"]


def test_websites_are_the_museums_own():
    """The Walker roster page has some links that its own address was put in front of."""
    assert [m["museum_id"] for m in MUSEUMS if "walkerart.org/" in m["website"].rstrip("/") and "walker-art-center" not in m["museum_id"]] == []


def test_a_renamed_museum_keeps_its_former_name():
    """Search, the Walker roster and the planner spreadsheet can all still have it."""
    buffalo = next(m for m in MUSEUMS if m["museum_id"] == "usa-ny-buffalo-albright-knox-art-gallery")
    assert buffalo["museum_name"] == "Buffalo AKG Art Museum" and "Albright-Knox Art Gallery" in buffalo["alternate_names"]
