"""Tests for the art facts builder."""
from __future__ import annotations

import importlib.util
import json
import re

import pytest
from helpers import PROJECT_ROOT, minimal_museum

spec = importlib.util.spec_from_file_location("build_art_holdings", PROJECT_ROOT / "scripts" / "builders" / "build-art-holdings.py")
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)

DENVER, PORTLAND_OR, PORTLAND_ME = (39.74, -104.99), (45.52, -122.68), (43.65, -70.26)


def museum(key="m", name="Test Art Museum", position=DENVER, city="Denver", **more):
    return minimal_museum(museum_id=key, museum_name=name, city=city, latitude=position and position[0], longitude=position and position[1],
                          website=None, **more)


def collection(key="C1", name="Test Art Museum", position=DENVER, museum=True, land="Q30", **more):
    row = {"c": key, "land": land, "l": name, "museum": str(museum).lower(), **more}
    return row | ({"point": f"Point({position[1]} {position[0]})"} if position else {})


def work(key, artist="A1", where="C1", links=0, title=None):
    return {"w": key, "a": artist, "c": where, "s": str(links), **({"l": title} if title else {})}


def build(museums, collections, works, decisions=None, artists=("A1",), not_paintings=()):
    raw = {"retrieved_on": "2026-12-28", "collections": collections, "works": works, "not_paintings": list(not_paintings), "artists": [{"a": a, "l": f"Artist {a}"} for a in artists]}
    return art.build(raw, museums, decisions or {})


@pytest.fixture(autouse=True)
def keep_small_artists(monkeypatch):
    monkeypatch.setattr(art, "MINIMUM_MUSEUMS", 1)


def test_an_equal_name_nearby_is_the_same_museum():
    facts, review, _ = build([museum()], [collection()], [work("W1", title="Hills", links=2), work("W2", title="Sea", links=9), work("W3")])
    assert review == []
    assert facts["holdings"] == [{"museum_id": "m", "artist": "A1", "paintings": 3,
                                  "notable": [{"id": "W2", "title": "Sea"}, {"id": "W1", "title": "Hills"}]}]


def test_a_series_with_one_title_is_named_once():
    facts, _, _ = build([museum()], [collection()], [work("W1", title="Series"), work("W2", title="Series", links=3)])
    assert facts["holdings"][0]["paintings"] == 2 and facts["holdings"][0]["notable"] == [{"id": "W2", "title": "Series"}]


def test_a_name_alone_is_not_enough():
    museums = [museum("oregon", "Portland Art Museum", PORTLAND_OR, "Portland"), museum("maine", "Portland Museum of Art", PORTLAND_ME, "Portland")]
    facts, _, _ = build(museums, [collection(name="Portland Museum of Art", position=PORTLAND_ME)], [work("W1")])
    assert [h["museum_id"] for h in facts["holdings"]] == ["maine"]

    facts, review, _ = build(museums[:1], [collection(name="Portland Museum of Art", position=PORTLAND_ME)], [work("W1")])
    assert facts["holdings"] == [] and review[0]["collection"] == "C1"


def test_a_name_without_any_place_goes_to_a_person():
    facts, review, _ = build([museum()], [collection(position=None)], [work("W1")])
    assert facts["holdings"] == [] and len(review) == 1
    facts, _, _ = build([museum()], [collection(position=None, towns="Denver")], [work("W1")])
    assert len(facts["holdings"]) == 1


def test_a_similar_name_needs_the_same_website_and_place():
    ours = {**museum(name="Test Art Museum at the University"), "website": "https://www.test.example/visit"}
    assert build([ours], [collection(sites="https://test.example")], [work("W1")])[0]["holdings"]
    assert not build([ours], [collection(sites="https://other.example")], [work("W1")])[0]["holdings"]
    assert not build([ours], [collection(sites="https://test.example", position=PORTLAND_ME)], [work("W1")])[0]["holdings"]


def test_the_city_after_a_name_is_ignored():
    assert build([museum(name="Test Art Museum, Denver")], [collection()], [work("W1")])[0]["holdings"]


def test_a_museum_in_another_country_is_never_the_same():
    assert not build([museum()], [collection(land="Q16")], [work("W1")])[0]["holdings"]


def test_two_equal_candidates_go_to_a_person():
    facts, review, _ = build([museum("a"), museum("b")], [collection()], [work("W1")])
    assert facts["holdings"] == [] and review[0]["nearby_museums"] == "a b"


def test_one_painting_in_two_collections_of_a_museum_counts_once():
    facts, _, _ = build([museum()], [collection(), collection("C2", "Prints of the museum", museum=False)],
                        [work("W1"), work("W1", where="C2")], {"C2": {"museums": ["m"], "reason": ""}})
    assert facts["holdings"][0]["paintings"] == 1


def test_decisions_share_a_collection_or_leave_it_out():
    museums = [museum("a", "Hill House"), museum("b", "Lake House")]
    facts, review, counts = build(museums, [collection(), collection("C2", "Closed Museum")], [work("W1"), work("W2", where="C2")],
                                  {"C1": {"museums": ["a", "b"], "reason": ""}, "C2": {"museums": [], "reason": "Closed"}})
    assert [(h["museum_id"], h["shared_with"]) for h in facts["holdings"]] == [("a", ["b"]), ("b", ["a"])]
    assert facts["artists"]["A1"]["paintings"] == 1 and review == []
    assert counts["decided_paintings"] == counts["paintings"] == 2


def test_artists_in_few_museums_are_left_out_unless_visitors_look_for_them(monkeypatch):
    monkeypatch.setattr(art, "MINIMUM_MUSEUMS", 2)
    facts, _, _ = build([museum()], [collection()], [work("W1"), work("W2", artist="Q41264")], artists=("A1", "Q41264"))
    assert list(facts["artists"]) == ["Q41264"]


def test_owners_that_are_not_museums_come_last_in_the_review_and_count_as_decided():
    _, review, counts = build([], [collection(name="A Dealer", museum=False), collection("C2", "A Museum")],
                              [work("W1"), work("W2"), work("W3", where="C2")])
    assert [(r["name"], r["is_museum"]) for r in review] == [("A Museum", "yes"), ("A Dealer", "no")]
    assert (counts["decided_paintings"], counts["paintings"]) == (2, 3)


@pytest.mark.parametrize("row,message", [
    ("C1,Name,,", "either museum IDs or a reason"), ("C1,Name,m,Closed", "either museum IDs or a reason"), ("C1,Name,m typo,", "unknown museums: typo")])
def test_wrong_decisions_are_refused(tmp_path, row, message):
    path = tmp_path / "decisions.csv"
    path.write_text(f"collection,name,museum_ids,not_covered\n{row}\n", encoding="utf-8")
    with pytest.raises(ValueError, match=message):
        art.read_decisions(path, {"m"})


def test_a_failed_download_changes_nothing(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "CACHE", tmp_path / "cache")
    monkeypatch.setattr(art, "HOLDINGS", tmp_path / "holdings.json")
    (tmp_path / "holdings.json").write_text("before")
    monkeypatch.setattr(art, "ask", lambda query: [{"a": "A1", "m": "1"}])
    monkeypatch.setattr("sys.argv", ["build", "--refresh"])
    with pytest.raises(RuntimeError, match="too few artists"):
        art.main()
    assert (tmp_path / "holdings.json").read_text() == "before" and not (tmp_path / "cache").exists()


def test_the_published_file():
    facts = json.loads((PROJECT_ROOT / "data" / "art" / "holdings.json").read_text(encoding="utf-8"))
    known = {m["museum_id"] for m in json.loads((PROJECT_ROOT / "data" / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]}
    assert len(facts["artists"]) >= 200
    pairs = [(h["museum_id"], h["artist"]) for h in facts["holdings"]]
    assert len(pairs) == len(set(pairs)) and {m for m, _ in pairs} <= known and {a for _, a in pairs} == set(facts["artists"])
    assert all(h["paintings"] > 0 and len(h["notable"]) <= 5 and all(re.fullmatch(r"Q\d+", w["id"]) for w in h["notable"]) for h in facts["holdings"])
    assert art.to_text(facts) == (PROJECT_ROOT / "data" / "art" / "holdings.json").read_text(encoding="utf-8")


def test_a_work_its_museum_calls_something_else_is_not_counted():
    facts, _, counts = build([museum()], [collection()], [work("W1", title="Oil"), work("W2", title="Sketch")], not_paintings=["W2"])
    assert facts["holdings"][0]["paintings"] == 1 and facts["artists"]["A1"]["paintings"] == 1 and counts["paintings"] == 1


@pytest.mark.parametrize("kinds, expected", [
    ("Paintings Painting", True), ("Painting", True), ("Miniatures Painting, miniature", True), ("Drawings|Paintings Drawing", True),
    ("Drawings Drawing", False), ("Print", False), ("Textiles-Painted and Printed Textile", False)])
def test_what_a_catalogue_calls_a_painting(kinds, expected):
    assert art.is_painting(kinds) is expected


def test_only_a_clear_answer_from_the_catalogue_leaves_a_work_out():
    catalogue = {"id": "id", "kinds": ("kind", "name"), "url": "https://museum.example/objects.csv"}
    lines = ["id,kind,name", "1,Drawings,Drawing", "2,,Painting", "3,,", "4,Painting,", "9,Print,"]
    works = {"W1": "1", "W2": "2", "W3": "3", "W4": "4", "W5": "5"}
    assert art.other_kinds(catalogue, lines, works) == {"W1"}
    with pytest.raises(RuntimeError, match="Nothing was changed"):
        art.other_kinds(catalogue, lines[:3], works)


def test_a_painter_keeps_only_what_is_known_about_their_life(monkeypatch):
    assert art.life({"a": "A1", "born": "1841", "movements": "Q40415|Q1", "countries": "", "woman": "Q6581072"}) == {
        "born": 1841, "movements": ["Q1", "Q40415"], "woman": True}
    assert art.life({"a": "A1"}) == {}
    monkeypatch.setattr(art, "ask_in_batches", lambda query, ids: [{"a": i} for i in ids])
    with pytest.raises(RuntimeError, match="too few birth years"):
        art.read_lives(["A1", "A2"])
