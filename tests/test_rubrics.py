"""Tests for the rubrics: complete, true to the owner's document, and the only place with the rules."""
from __future__ import annotations

import hashlib
import json
import re

import pytest

from helpers import STATES_DIR
from scripts.phases.phase1_95_user_scores import SCORES as USER_SCORES
from scripts.phases.phase2_scoring_impl import LEVELS, PROJECT_ROOT, SCORES, SCORING_SYSTEM_PROMPT
from scripts.phases.phase3_priority import owner_score
from scripts.phases.rubrics import RUBRICS_DIR, load_rubrics

RUBRICS = load_rubrics()
# The words of the prompt, without spaces and line breaks
PROMPT = "4b127770d8e9c92a8bde66067b2bc737838e8ecf5782cf7d4e1d139885979f46"
# The section of the owner's document for each rubric
SECTIONS = {"impressionist_strength": 7, "modern_contemporary_strength": 8, "hat_strength": 9, "historical_context_score": 11, "eca_score": 12,
            "collection_based_strength": 13, "reputation_level": 14, "collection_level": 15}


def test_every_score_has_a_rubric():
    assert tuple(RUBRICS) == SCORES
    assert all((RUBRICS_DIR / f"{name}.json").is_file() for name in RUBRICS)
    assert tuple(name for name, rubric in RUBRICS.items() if rubric["users_score_it"]) == USER_SCORES


@pytest.mark.parametrize("name", RUBRICS)
def test_a_rubric_is_complete(name):
    rubric = RUBRICS[name]
    assert set(rubric) - {"full_name"} == {"id", "order", "name", "version", "in_priority_score", "users_score_it", "about", "steps"}
    assert [step["value"] for step in rubric["steps"]] == list(LEVELS.get(name, (5, 4, 3, 2, 1, 0)))
    assert rubric["name"] and rubric["about"] and re.fullmatch(r"\d{4}-\d\d-\d\d", rubric["version"])
    for step in rubric["steps"]:
        assert step["text"] and set(step) <= {"value", "name", "text", "example"} and ("name" in step) == (name not in LEVELS)


def test_the_owner_gave_each_example_that_score():
    museums = {m["museum_id"]: m for path in STATES_DIR.glob("*.json") for m in json.loads(path.read_text(encoding="utf-8"))["museums"]}
    wrong = [f"{name} {step['value']}: {step['example']}" for name, rubric in RUBRICS.items() for step in rubric["steps"] if "example" in step
             and (step["example"] not in museums or owner_score(museums[step["example"]], name) != step["value"])]
    assert wrong == [], "Choose another example in data/rubrics/, because the owner's score or the museum has changed"


def test_the_prompt_has_the_same_words():
    found = hashlib.sha256(" ".join(SCORING_SYSTEM_PROMPT.split()).encode()).hexdigest()
    assert found == PROMPT, "The prompt has other words, so a language model can give other scores. Test that first, then change PROMPT here"


@pytest.mark.parametrize("name", RUBRICS)
def test_the_owners_document_has_the_same_steps(name):
    document = (PROJECT_ROOT / ".knowledge/reference/product-requirements.md").read_text(encoding="utf-8")
    # The document numbers other lists too, and only these have steps
    section = next(part for part in re.findall(rf"(?ms)^{SECTIONS[name]}\. .+?(?=^---$)", document) if "\n* " in part)
    if name in LEVELS:
        assert re.findall(r"(?m)^\* ([\w-]+)", section) == list(LEVELS[name])
        return
    titles = {int(value): title for value, title in re.findall(r"(?m)^\* (\d) — (.+)$", section)}
    assert list(titles) == [step["value"] for step in RUBRICS[name]["steps"]]
    for step in RUBRICS[name]["steps"]:
        words = set(re.findall(r"\w+", step["name"].lower())) - {"none"}
        assert words <= set(re.findall(r"\w+", titles[step["value"]].lower())), f"{step['name']} is {titles[step['value']]} in the document"
        assert step["value"] or titles[0].startswith("No ")


def test_the_rules_are_written_once():
    code = [*PROJECT_ROOT.glob("scripts/**/*.py"), *(path for end in ("ts", "tsx", "mjs") for path in PROJECT_ROOT.glob(f"site/src/**/*.{end}"))]
    texts = {" ".join(path.read_text(encoding="utf-8").split()): path for path in code}
    copies = [f"{path.name}: {step['text']}" for text, path in texts.items() for rubric in RUBRICS.values() for step in rubric["steps"] if len(step["text"]) > 45 and step["text"].rstrip(".") in text]
    assert copies == []
