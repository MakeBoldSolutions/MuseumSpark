"""Tests for matching the planner spreadsheet with museums."""
import pytest

pytest.importorskip("pandas")
pytest.importorskip("openpyxl")
from scripts.phases.phase1_9_planner_metadata import PlannerMetadata, match_museum  # noqa: E402

SHEET = {
    ("AL", "montgomery museum of fine arts"): PlannerMetadata(city="Montgomery", state="AL", priority_score=12),
    ("AZ", "scottsdale museum of contemporary art"): PlannerMetadata(city="Scottsdale", state="AZ", priority_score=14),
    ("AZ", "heard museum phoenix"): PlannerMetadata(city="Phoenix", state="AZ", priority_score=5),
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
