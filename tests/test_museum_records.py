"""Checks on the museum records themselves."""
from __future__ import annotations

import importlib.util
import json
import sys
from collections import defaultdict

from helpers import PROJECT_ROOT, STATES_DIR

MUSEUMS = [m for path in sorted(STATES_DIR.glob("*.json")) for m in json.loads(path.read_text(encoding="utf-8"))["museums"]]


def test_only_a_closed_museum_may_have_no_website():
    assert [m["museum_id"] for m in MUSEUMS if not m.get("website") and m.get("status") != "closed"] == []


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
    assert [m["museum_id"] for m in MUSEUMS if "walkerart.org/" in (m.get("website") or "") and "walker-art-center" not in m["museum_id"]] == []


def test_a_renamed_museum_keeps_its_former_name():
    """Search, the Walker roster and the planner spreadsheet can all still have it."""
    buffalo = next(m for m in MUSEUMS if m["museum_id"] == "usa-ny-buffalo-albright-knox-art-gallery")
    assert buffalo["museum_name"] == "Buffalo AKG Art Museum" and "Albright-Knox Art Gallery" in buffalo["alternate_names"]


# Google's terms allow keeping the place ID, but not these.
GOOGLE_FIELDS = {
    "google_reviews", "google_reviews_count", "google_rating", "opening_hours_structured", "open_now",
    "business_status", "website_google",
}


def test_no_record_keeps_google_hours_or_ratings():
    assert [m["museum_id"] for m in MUSEUMS if GOOGLE_FIELDS & m.keys()] == []
    # Google writes the week as seven lines: "Monday: 10:00 AM - 5:00 PM", with narrow spaces.
    assert [m["museum_id"] for m in MUSEUMS if "\u202f" in (m.get("open_hour_notes") or "")] == []


def test_the_identity_phase_does_not_ask_google_for_them(monkeypatch, tmp_path):
    path = PROJECT_ROOT / "scripts" / "phases" / "phase0_identity.py"
    spec = importlib.util.spec_from_file_location("phase0_identity", path)
    phase = importlib.util.module_from_spec(spec)
    sys.modules["phase0_identity"] = phase  # its dataclass looks itself up
    spec.loader.exec_module(phase)
    asked = []

    class Client:
        def __init__(self, key):
            pass

        def places(self, query):
            return {"results": [{"place_id": "p1", "geometry": {"location": {"lat": 1.0, "lng": 2.0}}}]}

        def place(self, place_id, fields):
            asked.extend(fields)
            return {"result": {
                "address_components": [{"types": ["locality"], "long_name": "Hartford"}],
                "formatted_address": "1 Main St", "formatted_phone_number": "555-0100", "website": "https://example.org",
                "business_status": "OPERATIONAL", "opening_hours": {"open_now": True}, "rating": 4.5, "user_ratings_total": 9,
            }}

    monkeypatch.setattr(phase, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(phase, "HAS_GOOGLE_MAPS", True)
    monkeypatch.setattr(phase, "googlemaps", type("Maps", (), {"Client": Client}), raising=False)
    patch = phase.resolve_identity_google_places("Museum", "CT", api_key="none").to_patch()

    assert set(asked) == {"address_component", "formatted_address", "geometry", "formatted_phone_number"}
    assert set(patch) == {"city", "street_address", "latitude", "longitude", "place_id", "phone"}
