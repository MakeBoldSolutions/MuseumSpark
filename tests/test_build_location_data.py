"""Tests for the free location data builder."""
from __future__ import annotations

import csv
import importlib.util
import json
import re

import pytest
from helpers import PROJECT_ROOT, minimal_museum

spec = importlib.util.spec_from_file_location("build_location_data", PROJECT_ROOT / "scripts" / "builders" / "build-location-data.py")
locations = importlib.util.module_from_spec(spec)
spec.loader.exec_module(locations)

DENVER = (39.74, -104.99)


def place(source="osm", key="node/1", name="Test Art Museum", position=DENVER, **details):
    state = "CO" if source == "imls" else None
    return locations.record(source, key, [name], "US", position=position, state=state, **details)


def museum(**overrides):
    return minimal_museum(**{"museum_id": "m", "museum_name": "Test Art Museum", "website": None, "latitude": DENVER[0], "longitude": DENVER[1],
                             "street_address": "123 Main St, Denver, CO 80201, USA", "priority_score": None, **overrides})


def run(museums, *records, decisions=None):
    centres = {(("denver",), "CO"): DENVER}
    matchers = {s: locations.Matcher([r for r in records if r["source"] == s], centres) for s in locations.SOURCES}
    return locations.build(museums, matchers, decisions or {})


def test_details_come_from_the_preferred_source_and_name_it():
    found, review, unmatched = run(
        [museum()],
        place(address="123 Main Street", hours="Tu-Su 10:00-17:00", hours_checked="2026-05-01"),
        place("imls", "840", name="TEST ART MUSEUM", address="123 MAIN ST", postcode="80202", number="3035551234"))

    assert (review, unmatched) == ([], [])
    assert found == [{
        "museum_id": "m", "latitude": 39.74, "longitude": -104.99, "position_source": "osm",
        "street_address": "123 Main Street", "street_address_source": "osm", "postal_code": "80202", "postal_code_source": "imls",
        "phone": "+1-303-555-1234", "phone_source": "imls", "opening_hours": "Tu-Su 10:00-17:00", "opening_hours_source": "osm",
        "opening_hours_checked": "2026-05-01", "source_records": {"osm": "node/1", "imls": "840"}}]


def test_a_place_elsewhere_waits_for_a_decision():
    far = place(position=(39.80, -104.99))
    found, [row], _ = run([museum()], far)
    assert found == [] and row["problem"] == "The source has a different place" and row["km_apart"] == 6.7

    key = ("m", "osm:node/1")
    assert run([museum()], far, decisions={key: ("no", "")})[0] == []
    [used], [row], _ = run([museum()], far, decisions={key: ("yes", "moved")})
    assert used["latitude"] == 39.80 and (row["decision"], row["note"]) == ("yes", "moved")
    # A decision about another suggestion does not count.
    assert run([museum()], far, decisions={("m", "osm:node/2"): ("yes", "")})[0] == []


def test_another_house_number_holds_back_only_the_address():
    old = place("imls", "840", address="9 Old Rd", postcode="80299", number="3035551234")
    [used], [row], _ = run([museum()], old)
    assert "street_address" not in used and "postal_code" not in used and used["phone"] == "+1-303-555-1234"
    assert row["problem"] == locations.ADDRESS_PROBLEM

    [used], _, _ = run([museum()], old, decisions={("m", "imls:840:address"): ("yes", "")})
    assert (used["street_address"], used["postal_code"]) == ("9 Old Rd", "80299")


def test_an_address_in_another_state_is_never_accepted_automatically():
    found, [row], _ = run([museum(street_address="123 Main St, Wichita, KS 67214, USA")], place())
    assert found == [] and row["problem"].startswith("Our record contradicts itself")


@pytest.mark.parametrize("name", ["Test Railway Museum", "Museum"])
def test_a_different_museum_in_the_same_place_is_not_accepted(name):
    assert run([museum()], place(name=name))[0] == []


def test_no_match_is_listed():
    assert [m["museum_id"] for m in run([museum()], place(name="Something Else"))[2]] == ["m"]


@pytest.mark.parametrize(("text", "expected"), [
    ("4850 MUSEUM DR", "4850 Museum Dr"), ("12 NE 5TH ST", "12 NE 5th St"), ("PO BOX 12", None), ("12 P.O. BOX 7", None),
    ("Main Street", None), ("55 rue Saint-Paul", "55 rue Saint-Paul"), (None, None)])
def test_street(text, expected):
    assert locations.street(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("+1 231-264-5692", "+1-231-264-5692"), ("2512085200", "+1-251-208-5200"), ("(303) 555-1234 ext 5", "+1-303-555-1234"),
    ("303-555-1234;303-555-9999", "+1-303-555-1234"), ("555-1234", None), (None, None)])
def test_phone(text, expected):
    assert locations.phone(text) == expected


def test_review_file_keeps_decisions_and_never_holds_formulas(tmp_path):
    path = tmp_path / "review.csv"
    row = {"decision": "Y", "note": "=1+1", "museum_name": "Musée", "museum_id": "m", "suggestion": "osm:node/1", "suggested_name": "=HYPERLINK(1)"}
    locations.write_csv(path, locations.REVIEW_COLUMNS, [row])
    with path.open(encoding="utf-8-sig", newline="") as file:
        assert next(csv.DictReader(file))["suggested_name"] == "'=HYPERLINK(1)"
    expected = {("m", "osm:node/1"): ("yes", "=1+1")}
    assert locations.read_decisions(path) == expected

    path.write_bytes(path.read_text(encoding="utf-8-sig").encode("cp1252"))  # as Excel may save it
    assert locations.read_decisions(path) == expected

    locations.write_csv(path, locations.REVIEW_COLUMNS, [{**row, "decision": "maybe"}])
    with pytest.raises(SystemExit, match="maybe"):
        locations.read_decisions(path)


def test_the_replacement_data_names_a_source_for_every_detail():
    data = json.loads((PROJECT_ROOT / "reports" / "locations" / "replacement.json").read_text(encoding="utf-8"))
    ids = {m["museum_id"] for path in (PROJECT_ROOT / "data" / "states").glob("*.json") for m in json.loads(path.read_text(encoding="utf-8"))["museums"]}
    found = [item["museum_id"] for item in data["museums"]]
    assert len(found) == len(set(found)) and set(found) <= ids
    assert "google" not in json.dumps(data).lower()
    for item in data["museums"]:
        for name, value in item.items():
            if re.fullmatch("street_address|postal_code|phone|opening_hours", name):
                assert value and item[f"{name}_source"] in item["source_records"], item["museum_id"]
        assert ("latitude" in item) == ("position_source" in item)
