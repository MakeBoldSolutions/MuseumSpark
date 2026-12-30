"""Tests for what the scoring step asks a language model, and what it keeps of the answer. No model is called."""
import json

import pytest

from helpers import SCHEMA_PATH, minimal_museum
from scripts.phases import phase2_scoring_impl as phase2

ANSWER = {
    "impressionist_strength": 1, "modern_contemporary_strength": 2, "hat_strength": 4, "historical_context_score": 3, "eca_score": 2,
    "collection_based_strength": 4, "reputation_level": "Supra-Local", "collection_level": "Strong", "confidence": 4, "score_notes": "Notes.",
}


@pytest.fixture
def answered(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(phase2, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(phase2, "call_openai_scoring", lambda evidence, **_: calls.append(evidence) or dict(ANSWER))
    return calls


def score(**more):
    return phase2.score_museum(minimal_museum(**more), provider="openai", api_key="x", model="some-model")


def test_keeps_every_score_that_it_asks_for(answered):
    patch = score().to_patch()
    assert {name: patch.get(name) for name in ANSWER} == ANSWER
    assert patch["reputation"] == 3 and patch["primary_art_focus"] == "Historical Art Traditions"


def test_the_prompt_and_the_stored_scores_have_the_same_names():
    asked = phase2.SCORING_SYSTEM_PROMPT.split("RESPONSE FORMAT:")[1]
    assert all(f'"{name}"' in asked for name in phase2.SCORES)


def test_what_is_stored_fits_the_schema(answered):
    allowed = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))["$defs"]["museum"]["properties"]
    for name, value in score().to_patch().items():
        assert "enum" not in allowed.get(name, {}) or value in allowed[name]["enum"], name


def test_a_stored_answer_is_complete_too(answered):
    first, second = score().to_patch(), score().to_patch()
    assert len(answered) == 1 and first == second


def test_the_model_does_not_see_earlier_scores(answered):
    score(reputation=0, collection_tier=1, impressionist_strength=5)
    assert "existing_assessments" not in answered[0] and "prior" not in json.dumps(answered[0])


def test_an_unknown_level_is_left_out():
    assert phase2.validate_scores({"reputation_level": "Famous", "collection_level": None, "hat_strength": 9}) == {"hat_strength": 5}
