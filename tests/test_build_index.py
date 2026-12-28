"""Tests for the deterministic index builder helpers."""
from __future__ import annotations

import importlib.util
import json

from helpers import PROJECT_ROOT


def load_build_index_module():
    module_path = PROJECT_ROOT / "scripts" / "builders" / "build-index.py"
    spec = importlib.util.spec_from_file_location("build_index", module_path)
    assert spec is not None
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def test_time_needed_accepts_schema_values():
    build_index = load_build_index_module()

    assert build_index.normalize_time_needed("Quick stop") == "Quick stop"
    assert build_index.normalize_time_needed("Half day") == "Half day"
    assert build_index.normalize_time_needed("Most of the Day") == "Most of the Day"
    assert build_index.normalize_time_needed("All Day") == "All Day"


def test_time_needed_normalizes_legacy_values():
    build_index = load_build_index_module()

    assert build_index.normalize_time_needed("Quick stop (<1 hr)") == "Quick stop"
    assert build_index.normalize_time_needed("Full day") == "All Day"


def test_priority_scores_are_copied_from_the_state_record():
    build_index = load_build_index_module()
    museums = [
        # The retired v1.0 formula would have scored this 5 instead of 1.
        {"primary_domain": "Art", "priority_score": 1, "impressionist_strength": 5, "modern_contemporary_strength": 5,
         "historical_context_score": 4, "reputation": 0, "collection_tier": 0},
        {"primary_domain": "Art", "priority_score": None},
        {"primary_domain": "History"},
    ]

    assert build_index.mark_scored(museums) == 1
    assert [m.get("priority_score") for m in museums] == [1, None, None]
    assert [m["is_scored"] for m in museums] == [True, False, False]


def test_published_index_scores_match_the_state_files():
    states = {}
    for path in (PROJECT_ROOT / "data" / "states").glob("*.json"):
        for museum in json.loads(path.read_text(encoding="utf-8")).get("museums", []):
            states[museum["museum_id"]] = museum.get("priority_score")

    for name in ("all-museums.json", "all-museums-enriched.json"):
        index = json.loads((PROJECT_ROOT / "data" / "index" / name).read_text(encoding="utf-8"))
        assert {m["museum_id"]: m.get("priority_score") for m in index["museums"]} == states, name
