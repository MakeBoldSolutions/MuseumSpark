"""The rubrics: for each score, the rules for giving it.

Each file in data/rubrics/ is one rubric: what the score measures, what each step means, and a museum as an example. The prompt for the
language model, the instructions for users and the methodology page of the site all come from these files, so a rule is written once.

The ID of a rubric is the name of its field in a museum record. The priority formula does not read these files.

Rubrics that users made are in data/rubrics/users/. They are apart because every file in data/rubrics/ itself goes into the prompt, and the
text of a user must not. phase1_94_user_rubrics.py makes them.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

RUBRICS_DIR = Path(__file__).resolve().parents[2] / "data" / "rubrics"
USER_RUBRICS_DIR = RUBRICS_DIR / "users"

STEPS = (5, 4, 3, 2, 1, 0)
# No field of a museum and no slider of the site starts like this, so a new rubric cannot take the place of one
RUBRIC_ID = re.compile(r"extra_[a-z][a-z0-9]*(?:_[a-z0-9]+)*")
LONGEST_ID = 40
# The day on which the rules changed, with a number when that was not the first time on that day
VERSION = re.compile(r"\d{4}-\d\d-\d\d(?:\.[1-9]\d*)?")
MAKER = re.compile(r"owner|user-[1-9][0-9]*")


def load_rubrics(directory: Path = RUBRICS_DIR) -> dict[str, dict]:
    """Every rubric of the owner by its ID, in the order of the prompt."""
    rubrics = [json.loads(path.read_text(encoding="utf-8")) for path in directory.glob("*.json")]
    return {rubric["id"]: rubric for rubric in sorted(rubrics, key=lambda rubric: rubric["order"])}


def load_user_rubrics(directory: Path = USER_RUBRICS_DIR) -> dict[str, dict]:
    """Every rubric that a user made, by its ID. A retired one is among them. A file that is not right raises ValueError."""
    rubrics = {}
    for path in sorted(directory.glob("*.json")):
        try:
            rubric = json.loads(path.read_text(encoding="utf-8"))
            good = (rubric["id"] == path.stem and is_rubric_id(rubric["id"]) and VERSION.fullmatch(rubric["version"]) and MAKER.fullmatch(rubric["made_by"])
                    and isinstance(rubric["retired"], bool) and bool(rubric["name"]) and bool(rubric["about"]) and not rubric["in_priority_score"]
                    and [step["value"] for step in rubric["steps"]] == list(STEPS) and all(step["name"] and step["text"] for step in rubric["steps"]))
        except (KeyError, TypeError, ValueError) as error:
            raise ValueError(f"data/rubrics/users/{path.name} cannot be read: {error!r}") from error
        if not good:
            raise ValueError(f"data/rubrics/users/{path.name} is not a complete rubric. Make it with phase1_94_user_rubrics.py")
        rubrics[rubric["id"]] = rubric
    return rubrics


def is_rubric_id(text: str) -> bool:
    return len(text) <= LONGEST_ID and bool(RUBRIC_ID.fullmatch(text))


def as_text(rubric: dict) -> str:
    """A rubric in the words that a language model and a user get. A change here or in a file changes the prompt."""
    in_words = isinstance(rubric["steps"][0]["value"], str)
    title = f"=== {rubric['id']} ({'string' if in_words else '0-5'}){' — ' + rubric['full_name'] if 'full_name' in rubric else ''} ==="
    steps = [f'"{step["value"]}" — {step["text"]}' if in_words else f"{step['value']} — {step['name']}: {step['text']}" for step in rubric["steps"]]
    return "\n".join((title, *rubric["about"], "", *steps)) + "\n"
