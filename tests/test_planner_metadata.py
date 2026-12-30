"""Tests for matching the planner spreadsheet with museums."""
import json

import pytest

from helpers import STATES_DIR

pytest.importorskip("pandas")
pytest.importorskip("openpyxl")
from scripts.phases.phase1_9_planner_metadata import PlannerMetadata, load_decisions, match_museum  # noqa: E402

SHEET = {
    ("AL", "montgomery museum of fine arts"): PlannerMetadata(city="Montgomery", state="AL", priority_score=12),
    ("AZ", "scottsdale museum of contemporary art"): PlannerMetadata(city="Scottsdale", state="AZ", priority_score=14),
    ("AZ", "heard museum"): PlannerMetadata(city="Phoenix", state="AZ", priority_score=5),
    ("", "usa-az-shell"): PlannerMetadata(city="Mesa", state="AZ", priority_score=7),
}


@pytest.mark.parametrize("name, city, state, expected", [
    ("Montgomery Museum of Fine Arts", "Montgomery", "AL", 12),
    ("Museum of Fine Arts", "Boston", "MA", None),
    ("Museum of Contemporary Art", "Tucson", "AZ", None),
    ("Montgomery Museum of Fine Arts", "Montgomery", "NY", None),
    ("Heard Museum", "Phoenix", "AZ", 5),
])
def test_a_shared_name_is_not_enough(name, city, state, expected):
    found = match_museum({"museum_name": name, "city": city}, SHEET, state)
    assert (found and found.priority_score) == expected


def test_a_person_can_match_a_row_with_another_name_or_city():
    assert match_museum({"museum_id": "usa-az-shell", "museum_name": "Shells", "city": "Tempe"}, SHEET, "AZ").priority_score == 7


def test_every_matched_museum_exists():
    museums = {m["museum_id"] for path in STATES_DIR.glob("*.json") for m in json.loads(path.read_text(encoding="utf-8"))["museums"]}
    assert [i for i in load_decisions().values() if i and i not in museums] == []
