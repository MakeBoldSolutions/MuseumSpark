"""Guards against museum text and scores taken from the wrong museum."""

import importlib.util
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / "phases" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def test_content_only_uses_the_museums_own_cache(tmp_path, monkeypatch):
    content = load("phase2_5_content")
    cache = tmp_path / "MI" / "usa-mi-first-museum" / "cache"
    cache.mkdir(parents=True)
    (cache / "website_content.json").write_text('{"meta_description": "First"}', encoding="utf-8")
    monkeypatch.setattr(content, "STATES_DIR", tmp_path)

    own = content.load_museum_cache("usa-mi-first-museum", "MI", "website_content")
    assert own == {"meta_description": "First"}
    assert content.load_museum_cache("usa-mi-second-museum", "MI", "website_content") is None
    assert content.load_museum_cache("", "MI", "website_content") is None


def test_zero_strength_is_a_score_not_a_missing_value():
    priority = load("phase3_priority")
    museum = {
        "museum_id": "non-collecting",
        "impressionist_strength": 0,
        "modern_contemporary_strength": 0,
        "hat_strength": 0,
        "planner_modern_contemporary_strength": 4,
        "historical_context_score": 2,
        "eca_score": 3,
        "reputation_level": "Regional",
        "collection_level": "Small",
    }
    result = priority.compute_priority_score(museum)
    assert result.can_score
    assert result.collection_based_pas == 0
    assert result.priority_score == 16


def test_descriptions_have_no_runs_of_stray_symbols():
    bad = []
    for path in (ROOT / "data" / "states").glob("*.json"):
        for museum in json.loads(path.read_text(encoding="utf-8"))["museums"]:
            if re.search(r"(.{4,40})\1{4,}", museum.get("content_description") or ""):
                bad.append(museum["museum_id"])
    assert bad == []
