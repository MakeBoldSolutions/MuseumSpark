"""Tests for what the data refresh publishes by itself and what it shows to a person."""
from __future__ import annotations

import importlib.util
from datetime import date

import pytest
from helpers import PROJECT_ROOT, minimal_museum

spec = importlib.util.spec_from_file_location("refresh_job", PROJECT_ROOT / "scripts" / "refresh" / "job.py")
job = importlib.util.module_from_spec(spec)
spec.loader.exec_module(job)

TODAY = date(2026, 12, 28)


def facts(**museums):
    return {"retrieved_on": "2026-12-28", "artists": {"A1": {}}, "holdings": [{"museum_id": m, "artist": "A1", "paintings": n} for m, n in museums.items()]}


def museum(key="m", name="Test Art Museum"):
    return minimal_museum(museum_id=key, museum_name=name, city="Denver", latitude=39.74, longitude=-104.99)


def collection(key="C1", name="Test Art Museum"):
    return {"c": key, "land": "Q30", "l": name, "museum": "true", "point": "Point(-104.99 39.74)", "sites": "https://example.com"}


def test_a_normal_week_is_published():
    assert job.unusual(facts(big=1000, small=20), facts(big=1010, small=23)) == []


@pytest.mark.parametrize("new, expected", [
    ({"big": 1000}, "small: all 20 paintings are gone"),
    ({"big": 1000, "small": 8}, "small: 20 paintings before, 8 now"),
    ({"big": 1000, "small": 45}, "small: 20 paintings before, 45 now"),
    ({"big": 900, "small": 20}, "All paintings: 1020 before, 920 now")])
def test_a_large_change_waits_for_a_person(new, expected):
    assert expected in job.unusual(facts(big=1000, small=20), facts(**new))


def test_a_new_date_alone_is_not_a_change():
    assert job.without_date(facts(m=1)) == job.without_date({**facts(m=1), "retrieved_on": "2027-01-04"})


def test_a_website_is_reported_after_two_failures_in_a_row():
    museums = [museum(str(n)) for n in range(10)]
    def problem(down):
        return lambda url: "does not answer" if down and url == "https://down.example" else None
    museums[0]["website"] = "https://down.example"
    failures, found = job.check_websites(museums, {}, problem(True))
    assert (failures, found) == ({"0": 1}, [])
    assert job.check_websites(museums, failures, problem(False)) == ({}, [])
    assert [f["museum_id"] for f in job.check_websites(museums, failures, problem(True))[1]] == ["0"]


def test_our_own_connection_failing_is_not_blamed_on_museums():
    with pytest.raises(RuntimeError, match="connection"):
        job.check_websites([museum(str(n)) for n in range(10)], {}, lambda url: "does not answer")


def test_only_recent_closures_are_reported():
    closed = lambda when: job.find_closed([{"c": "C1", "when": when}], [collection()], [museum()], TODAY)
    assert closed("2025-01-01T00:00:00Z")[0]["text"] == "Wikidata says it closed in 2025"
    assert closed("1971-01-01T00:00:00Z") == [] and closed("t123456") == []


def test_a_new_name_is_reported_until_our_record_has_it():
    names, found = job.find_renamed([collection()], [museum()], {})
    assert names == {"C1": "Test Art Museum"} and found == []
    ours = {**museum(), "website": "https://example.com"}
    renamed = [collection(name="Test Art Museum of Denver")]
    names, found = job.find_renamed(renamed, [ours], names)
    assert found[0]["text"] == "Wikidata now calls it Test Art Museum of Denver"
    assert job.find_renamed(renamed, [{**ours, "alternate_names": ["Test Art Museum of Denver"]}], names)[1] == []


@pytest.mark.parametrize("page, front, expected", [
    (200, 200, None), (403, 403, None), (404, 404, None), (503, 200, None), (0, 0, None),
    (404, 200, "page is gone, but the website works"), (None, None, "web address no longer exists")])
def test_a_website_that_only_blocks_programs_is_not_reported(page, front, expected):
    answers = {"https://museum.example/visit": page, "https://museum.example/": front}
    assert job.website_problem("https://museum.example/visit", answers.get) == expected


def test_lists_the_museums_that_changed_with_the_largest_change_first():
    found = job.changes(facts(a=5, b=20, same=1), facts(a=6, same=1, new=3), {"a": "Museum A"})
    assert [(c["museum_id"], c["name"], c["before"], c["after"]) for c in found] == [("b", "b", 20, 0), ("new", "new", 0, 3), ("a", "Museum A", 5, 6)]


def test_the_inventory_counts_gaps_but_not_for_closed_museums():
    whole = museum("whole") | {"content_summary": "Text", "priority_score": 3}
    bare = museum("bare") | {"latitude": None, "street_address": "Unknown"}
    found = job.inventory(facts(whole=7), [whole, bare, bare | {"museum_id": "shut", "status": "closed"}], 1)
    assert (found["museums"], found["closed"], found["with_art"], found["paintings"]) == (3, 1, 1, 7)
    assert [[m["museum_id"] for m in gap["museums"]] for gap in found["gaps"]] == [["bare"]] * 4


def lists(**programs):
    """Programs to their museums."""
    keys = {k for found in programs.values() for k in found}
    return {"programs": {p: {"listed": len(found), "read_on": "2026-12-01"} for p, found in programs.items()}, "walker": {"listed": 0, "read_on": "2026-12-01"},
            "others": [], "museums": {k: {"programs": {p: {} for p, found in programs.items() if k in found}} for k in keys}}


def test_a_few_museums_joining_and_leaving_is_normal():
    old, new = lists(NARM=[f"m{n}" for n in range(100)]), lists(NARM=[f"m{n}" for n in range(2, 104)])
    assert job.unusual_lists(old, new) == []
    assert [c["text"] for c in job.list_changes(old, new, {})] == ["joined NARM"] * 4 + ["left NARM"] * 2


@pytest.mark.parametrize("size, expected", [(90, "NARM: 10 of 100 museums left"), (130, "NARM: 30 museums joined, 100 before"), (0, "NARM: 100 of 100 museums left")])
def test_a_list_that_changes_a_lot_waits_for_a_person(size, expected):
    assert expected in job.unusual_lists(lists(NARM=[f"m{n}" for n in range(100)]), lists(NARM=[f"m{n}" for n in range(size)]))


def test_reading_the_same_lists_again_is_not_a_change():
    old, new = lists(NARM=["m"]), lists(NARM=["m"])
    new["programs"]["NARM"]["read_on"] = new["walker"]["read_on"] = "2026-12-08"
    assert job.without_check_dates(old) == job.without_check_dates(new)
