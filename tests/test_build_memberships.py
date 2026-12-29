"""Tests for reading the membership programs' lists and matching them to museums."""
from __future__ import annotations

import csv
import importlib.util
import json
from datetime import date

import pytest
from helpers import DATA_DIR, PROJECT_ROOT, minimal_museum

spec = importlib.util.spec_from_file_location("build_memberships", PROJECT_ROOT / "scripts" / "builders" / "build-memberships.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def museum(key, name, city="Denver", state="Colorado", **more):
    return minimal_museum(**{"museum_id": key, "museum_name": name, "city": city, "state_province": state, "website": f"https://{key}.example", **more})


def test_narm_lines_give_place_phone_and_limits():
    lines = [("How to use this list, 803-555-0100", False), ("Colorado", True), ("Boulder, east window", False), ("Denver, Molly Brown House Museum***, 303-832-4092", False),
             ("Golden, A Museum With a Very Long Name That", False), ("Goes On, 303-555-0101", False), ("9 Restrictions", False),
             ("*NARM privileges may be restricted", False), ("District of Columbia, Washington", True), ("6 The Kreeger Museum, 202-337-3050", False), ("Canada", True), ("AB, Edmonton, Art Gallery of Alberta, 780-422-6223", False)]
    found = builder.read_narm(lines)
    assert [(e["name"], e["city"], e.get("state")) for e in found] == [
        ("east window", "Boulder", "CO"), ("Molly Brown House Museum", "Denver", "CO"), ("A Museum With a Very Long Name That Goes On", "Golden", "CO"),
        ("The Kreeger Museum", "Washington", "DC"), ("Art Gallery of Alberta", "Edmonton", None)]
    assert found[1]["phone"] == "3038324092" and found[1]["limits"] == {"events": True, "miles": 15} and "phone" not in found[0]


def test_roam_rows_give_limits_and_repair_a_cut_off_state():
    found = builder.read_roam([["State Full", "City", "Museum", "", ""], ["Massachuse", "ttBoston", "McMullen Museum", "* + ‡", "Films"], ["Online", "", "The Hunger Museum", "*", ""], ["", "", "", "", ""]])
    assert found == [{"name": "McMullen Museum", "city": "Boston", "state": "MA", "country": "USA", "limits": {"events": True, "miles": 25, "except": "Films"}}]


def test_the_menu_of_the_walker_page_is_not_a_list_of_museums():
    part = '<div class="js-accordion__header">{}<i class="x"></i></div><div class="js-accordion__panel"><ul><li><a href="https://a.example">{}</a></li></ul></div>'
    assert [e["name"] for e in builder.read_walker(part.format("Visit", "Get Tickets") + part.format("Colorado", "Denver Art Museum"))] == ["Denver Art Museum"]


@pytest.mark.parametrize("item, expected", [
    ({"name": "Old Name of It", "phone": "3035550100"}, None),                                       # A phone number alone is not enough
    ({"name": "Molly Brown House", "phone": "3038324092"}, "brown"),
    ({"name": "Denver Art Museum"}, "dam"),
    ({"name": "Something Else", "website": "http://www.dam.example/"}, "dam"),
    ({"name": "Denver Art Museum", "state": "TX"}, None)])
def test_matching(item, expected):
    museums = [museum("dam", "Denver Art Museum"), museum("brown", "Molly Brown House Museum", phone="3038324092"), museum("other", "Black American West", phone="3035550100")]
    assert builder.Museums(museums).find({"city": "Denver", "state": "CO", "country": "USA", **item})[0] == expected


def test_what_is_not_matched_is_kept_apart_and_a_decision_settles_it():
    roster = {"NARM": {"list_date": "x", "entries": [{"name": "Newer Name", "city": "Denver", "state": "CO", "country": "USA", "limits": {"miles": 15}}]}}
    facts, review = builder.build(roster, [museum("m", "Former House")], {})
    assert facts["museums"] == {} and facts["others"][0]["programs"] == {"NARM": {"miles": 15}} and review[0]["programs"] == "NARM"
    facts, review = builder.build(roster, [museum("m", "Former House")], {("CO", "Newer Name"): "m"})
    assert facts["museums"] == {"m": {"programs": {"NARM": {"miles": 15}}}} and facts["others"] == review == []


def test_a_list_that_fails_or_looks_incomplete_keeps_its_earlier_version():
    def download(program):
        if program == "ROAM":
            raise OSError("no answer")
        return {"list_date": "new", "entries": [{}] * (10 if program == "NARM" else 2000)}
    rosters = {"NARM": {"list_date": "old"}, "ROAM": {"list_date": "old"}}
    problems = builder.refresh(rosters, date(2026, 12, 29), download)
    assert [rosters[p]["list_date"] for p in builder.READ] == ["old", "old", "new", "new"] and len(problems) == 2


def test_the_log_has_who_joined_and_left_but_not_new_spellings():
    roster = lambda *names: {"NARM": {"entries": [{"name": n, "city": "Denver", "state": "CO", "country": "USA"} for n in names]}}
    changes = builder.roster_changes(roster("The Old Mill", "Arts Center"), roster("Art Centre", "New House"), date(2027, 1, 5))
    assert [(c["what"], c["name"]) for c in changes] == [("joined", "New House"), ("left", "The Old Mill")]
    assert builder.roster_changes({}, roster("A"), date(2027, 1, 5)) == [], "the first reading is not news"


def test_the_published_facts_name_known_museums_and_programs():
    facts = json.loads((DATA_DIR / "programs" / "memberships.json").read_text(encoding="utf-8"))
    known = {m["museum_id"] for m in json.loads((DATA_DIR / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]}
    assert set(facts["museums"]) <= known
    assert {p for m in facts["museums"].values() for p in m["programs"]} <= set(facts["programs"])
    walker = facts["museums"]["usa-mn-minneapolis-walker-art-center"]["programs"]
    assert set(walker) == set(builder.PROGRAMS), "the Walker is in all five programs"


def test_every_decision_is_about_a_known_museum():
    known = {m["museum_id"] for m in json.loads((DATA_DIR / "index" / "all-museums.json").read_text(encoding="utf-8"))["museums"]}
    path = PROJECT_ROOT / "reports" / "programs" / "decisions.csv"
    with path.open(encoding="utf-8-sig", newline="") as file:
        assert len(builder.read_decisions(path, known)) == len(list(csv.DictReader(file)))
