"""Tests for the moods and similar museums that are read from descriptions. A word count stands in for the model."""
import importlib.util

import pytest

from helpers import PROJECT_ROOT

np = pytest.importorskip("numpy")
spec = importlib.util.spec_from_file_location("build_moods", PROJECT_ROOT / "scripts" / "builders" / "build-moods.py")
moods = importlib.util.module_from_spec(spec)
spec.loader.exec_module(moods)

WORDS = [["garden", "trail", "outdoor", "lawn"], ["indoor", "exhibition room", "display case"], ["quiet", "serene", "tranquil"],
         ["lively", "crowds and", "high-energy"], ["scholar", "connoisseur", "knowledge"], ["children", "kids", "family"]]


def embed(texts):
    return np.array([[0.1, *(float(any(word in text.lower() for word in group)) for group in WORDS)] for text in texts])


def museum(name, kind, text):
    return {"museum_id": name.lower().replace(" ", "-"), "museum_name": name, "museum_type": kind, "content_description": text}


MUSEUMS = [
    museum("Rose Arboretum", "Botanical Garden", "Walk along the garden trail here."),
    museum("City Gallery", "Art Museum", "The quiet indoor rooms please every scholar."),
    museum("Second Gallery", "Art Museum", "A serene and quiet indoor collection for the connoisseur."),
    museum("Children's Place", "Children's Museum", "A lively place where kids play."),
    museum("Old House", "Historic Preservation", "A quiet place with knowledge of the past."),
    museum("No Text", "Art Museum", None),
]


def test_places_museums_between_two_ends_and_finds_the_closest():
    facts = moods.build(MUSEUMS, embed)
    found = facts["museums"]
    assert "no-text" not in found
    assert max(found, key=lambda m: found[m]["outdoors"]) == "rose-arboretum"
    assert max(found, key=lambda m: found[m]["family"]) == "children's-place"
    assert found["city-gallery"]["lively"] < found["children's-place"]["lively"]
    assert found["city-gallery"]["alike"][0] == "second-gallery"
    assert all(name not in entry["alike"] for name, entry in found.items())
    assert min(facts["tests"].values()) == 1


def test_a_memorial_is_never_called_a_family_day_out():
    memorial = museum("Holocaust Center", "History Museum", "A quiet place that remembers the children.")
    found = moods.build([*MUSEUMS, memorial], embed)["museums"]
    assert "family" not in found["holocaust-center"] and "lively" in found["holocaust-center"]


def test_the_style_of_a_writer_does_not_count():
    museums = [{"museum_type": kind, "content_model": model} for model in (None, "ai") for kind in ("Art", "Art", "Zoo")]
    subject = np.array([[1.0, 0], [3, 0], [0, 5], [1, 0], [3, 0], [0, 5]])
    style = np.array([[0, 9.0]] * 3 + [[0, 0]] * 3)
    left = moods.without_style(subject + style, museums)
    assert np.allclose(left[:3], left[3:])
    assert np.allclose(left[1] - left[0], [2, 0])


def test_a_mood_that_guesses_is_noticed():
    assert moods.how_often_right([1, 1], [1, 1]) == 0.5
    assert moods.how_often_right([1, 2], [3]) == 1
    with pytest.raises(ValueError):
        moods.how_often_right([], [1])


def test_the_fingerprint_is_the_same_on_the_site():
    # site/scripts/moods.test.mjs has the same text and the same answer.
    assert moods.fingerprint({"content_summary": "A café.", "content_description": None, "content_highlights": ["One", "Two"]}) == "4be4e4ca58dc"


def test_the_name_of_the_museum_does_not_count():
    assert moods.sentences(museum("Garden House", None, "**Garden House** has many old chairs. Go!")) == ["the museum has many old chairs."]
