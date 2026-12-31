"""The rubrics: for each score, the rules for giving it.

Each file in data/rubrics/ is one rubric: what the score measures, what each step means, and a museum as an example. The prompt for the
language model, the instructions for users and the methodology page of the site all come from these files, so a rule is written once.

The ID of a rubric is the name of its field in a museum record. The priority formula does not read these files.
"""
from __future__ import annotations

import json
from pathlib import Path

RUBRICS_DIR = Path(__file__).resolve().parents[2] / "data" / "rubrics"


def load_rubrics(directory: Path = RUBRICS_DIR) -> dict[str, dict]:
    """Every rubric by its ID, in the order of the prompt."""
    rubrics = [json.loads(path.read_text(encoding="utf-8")) for path in directory.glob("*.json")]
    return {rubric["id"]: rubric for rubric in sorted(rubrics, key=lambda rubric: rubric["order"])}


def as_text(rubric: dict) -> str:
    """A rubric in the words that a language model and a user get. A change here or in a file changes the prompt."""
    in_words = isinstance(rubric["steps"][0]["value"], str)
    title = f"=== {rubric['id']} ({'string' if in_words else '0-5'}){' — ' + rubric['full_name'] if 'full_name' in rubric else ''} ==="
    steps = [f'"{step["value"]}" — {step["text"]}' if in_words else f"{step['value']} — {step['name']}: {step['text']}" for step in rubric["steps"]]
    return "\n".join((title, *rubric["about"], "", *steps)) + "\n"
