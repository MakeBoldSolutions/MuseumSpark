#!/usr/bin/env python3
"""
Place museums between two moods, such as calm and lively, and find museums that are alike. Both come from the descriptions.

A small open model (all-MiniLM-L6-v2, Apache 2.0) turns each sentence into numbers on this computer. Nothing is sent
anywhere. A mood is the direction from example sentences for one end to example sentences for the other.

This says what a description sounds like, not how good a museum is. Most descriptions were written by AI, so the site
labels these sliders. Each mood is first tested on museums whose answer is known, such as botanical gardens and art
museums. If a mood cannot tell those apart, nothing is written.

Writes data/moods/moods.json. Run it again after descriptions change: the site leaves out a museum whose text is different.

Usage:
    pip install -r scripts/requirements-moods.txt
    python scripts/builders/build-moods.py
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[2]
MOODS = ROOT / "data" / "moods" / "moods.json"
MODELS = ROOT / "data" / "cache" / "moods"
MODEL = "sentence-transformers/all-MiniLM-L6-v2"
ALIKE = 6              # Similar museums kept for each museum
SHORT = 5              # A text with this many sentences keeps half of its lean; short texts say little.
GOOD_ENOUGH = 0.9      # 0.5 is guessing, 1 is always right

# Two ends of each mood. "without" takes the lean of another mood out: places for families are often outdoors.
AXES = {
    "outdoors": {
        "low": ["Paintings and objects shown in indoor galleries.", "Exhibition rooms inside a city building.", "Display cases and gallery walls."],
        "high": ["Beautiful gardens, trails, trees and flowers to walk through.", "An outdoor sculpture park in the open air.",
                 "Extensive grounds with nature, lawns and landscapes."],
    },
    "lively": {
        "low": ["A quiet, peaceful place for slow looking and reflection.", "Serene, contemplative galleries with a calm and intimate atmosphere.",
                "A tranquil retreat away from the crowds."],
        "high": ["A lively, bustling place full of energy, noise and activity.", "Interactive exhibits, live performances, festivals and crowds.",
                 "An exciting, high-energy experience with lots going on."],
    },
    "family": {
        "low": ["Scholarly exhibitions for adults and serious art lovers.", "A sophisticated collection for connoisseurs, with in-depth scholarship.",
                "Challenging works that reward knowledge and study."],
        "high": ["Fun for children and families, with hands-on play.", "Kids can touch, climb, build and explore.", "A family day out with activities for young children."],
        "without": "outdoors",
    },
}


def called(words: str) -> Callable[[dict], bool]:
    return lambda museum: bool(re.search(words, museum["museum_name"], re.IGNORECASE))


def typed(*types: str) -> Callable[[dict], bool]:
    return lambda museum: museum.get("museum_type") in types


def is_garden(museum: dict) -> bool:
    return typed("Botanical Garden")(museum) or called(r"\bgardens?\b|arboretum|sculpture park")(museum)


def is_for_children(museum: dict) -> bool:
    return typed("Children's Museum")(museum) or called("children")(museum)


# "Children" in these texts is often about victims. The site must not call such a place a family day out.
is_memorial = called(r"holocaust|genocide|lynching|slavery|internment|civil rights")


# Museums whose answer is known from their type or name. The names are taken out of the texts.
TESTS = {
    "outdoors": [(typed("Art Museum"), is_garden)],
    "lively": [(called(r"\bzen\b|chapel|abbey|monaster|retreat|noguchi|japanese garden|sculpture garden|\bhouse\b"), typed("Children's Museum", "Science Museum", "Zoo/Aquarium"))],
    "family": [(typed("Art Museum"), is_for_children), (is_garden, is_for_children), (typed("Historic Preservation", "History Museum"), is_for_children)],
}


def text_of(museum: dict) -> str:
    return "\n".join([museum.get("content_summary") or "", museum.get("content_description") or "", *(museum.get("content_highlights") or [])])


def fingerprint(museum: dict) -> str:
    """Changes when the text does. site/scripts/sync-data.mjs makes the same one."""
    return hashlib.sha256(text_of(museum).encode("utf-8")).hexdigest()[:12]


def sentences(museum: dict) -> list[str]:
    text = re.sub(r"[*#_]", "", text_of(museum)).replace(museum["museum_name"], "the museum")
    return [part.strip() for part in re.split(r"(?<=[.!?])\s+|\n+", text) if len(part.split()) >= 4]


def how_often_right(low: list[float], high: list[float]) -> float:
    """How often a museum of the high kind scores above one of the low kind."""
    if not low or not high:
        raise ValueError("There are no museums to test with.")
    return sum((h > l) + (h == l) / 2 for h in high for l in low) / (len(low) * len(high))


def test_moods(museums: list[dict], scores: dict[str, list[float]]) -> dict[str, float]:
    """The worst test of each mood."""
    results = {}
    for mood, tests in TESTS.items():
        found = []
        for is_low, is_high in tests:
            high = [s for m, s in zip(museums, scores[mood]) if is_high(m)]
            low = [s for m, s in zip(museums, scores[mood]) if is_low(m) and not is_high(m)]
            found.append(how_often_right(low, high))
        results[mood] = round(min(found), 3)
    return results


def without_style(means, museums: list[dict]):
    """Takes out how each writer (a person, or one of the AI models) writes. Otherwise short, plain texts look alike and seem
    to be for families. Writers are compared on museums of the same type, because they did not describe the same mix."""
    import numpy as np

    def columns(values: list) -> "np.ndarray":
        kinds = sorted(set(values))
        return np.array([[float(value == kind) for kind in kinds] for value in values])

    writers = columns([m.get("content_model") or "" for m in museums])
    types = columns([m.get("museum_type") or "" for m in museums])
    effects = np.linalg.lstsq(np.hstack([writers, types]), means, rcond=None)[0][:writers.shape[1]]
    return means - writers @ effects


def build(museums: list[dict], embed: Callable[[list[str]], "numpy.ndarray"]) -> dict:   # noqa: F821
    import numpy as np

    unit = lambda rows: rows / np.maximum(np.linalg.norm(rows, axis=-1, keepdims=True), 1e-12)
    museums = [m for m in sorted(museums, key=lambda m: m["museum_id"]) if m.get("content_description") and sentences(m)]
    texts = [sentences(m) for m in museums]
    vectors = unit(embed([sentence for text in texts for sentence in text]))
    vectors = vectors - vectors.mean(axis=0)   # What all descriptions share, such as praise, says nothing
    ends = np.cumsum([0] + [len(text) for text in texts])
    means = without_style(np.array([vectors[a:b].mean(axis=0) for a, b in zip(ends, ends[1:])]), museums)
    counts = np.diff(ends)[:, None]
    means = means * counts / (counts + SHORT)

    directions = {}
    for mood, axis in AXES.items():
        direction = unit(unit(embed(axis["high"])).mean(axis=0) - unit(embed(axis["low"])).mean(axis=0))
        if other := axis.get("without"):
            direction = unit(direction - (direction @ directions[other]) * directions[other])
        directions[mood] = direction
    scores = {mood: [round(float(s), 4) for s in means @ direction] for mood, direction in directions.items()}

    alike = unit(means) @ unit(means).T
    np.fill_diagonal(alike, -1)
    nearest = np.argsort(-alike, axis=1, kind="stable")[:, :min(ALIKE, len(museums) - 1)]
    return {
        "model": MODEL, "tests": test_moods(museums, scores),
        "museums": {m["museum_id"]: {"text": fingerprint(m), **{mood: scores[mood][i] for mood in AXES if not (mood == "family" and is_memorial(m))}, "alike": [museums[j]["museum_id"] for j in nearest[i]]}
                    for i, m in enumerate(museums)},
    }


def to_text(facts: dict) -> str:
    line = lambda part: json.dumps(part, ensure_ascii=False, separators=(",", ":"))
    head = "".join(f"{line(key)}:{line(value)},\n" for key, value in facts.items() if key != "museums")
    return "{\n" + head + '"museums":{\n' + ",\n".join(f"{line(k)}:{line(v)}" for k, v in facts["museums"].items()) + "\n}\n}\n"


def main() -> int:
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    try:
        import numpy as np
        from fastembed import TextEmbedding
    except ImportError:
        print("[ERROR] Install the model's tools first: pip install -r scripts/requirements-moods.txt")
        return 1
    museums = [m for path in sorted((ROOT / "data" / "states").glob("*.json")) for m in json.loads(path.read_text(encoding="utf-8"))["museums"]]
    model = TextEmbedding(MODEL, cache_dir=str(MODELS))
    facts = build(museums, lambda texts: np.array(list(model.embed(texts, batch_size=128))))
    for mood, right in facts["tests"].items():
        print(f"[{'OK' if right >= GOOD_ENOUGH else 'ERROR'}] {mood}: right {right:.0%} of the time in its hardest test")
    if min(facts["tests"].values()) < GOOD_ENOUGH:
        print("[ERROR] A mood is not reliable enough. Nothing was changed.")
        return 1
    MOODS.parent.mkdir(parents=True, exist_ok=True)
    MOODS.write_text(to_text(facts), encoding="utf-8", newline="\n")
    print(f"[OK] {len(facts['museums'])} museums -> {MOODS.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
