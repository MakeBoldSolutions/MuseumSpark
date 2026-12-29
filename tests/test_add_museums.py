"""Checks on the museums added from outside the Walker roster."""
from __future__ import annotations

import csv
import importlib.util
import json

import pytest
from helpers import DATA_DIR, PROJECT_ROOT

spec = importlib.util.spec_from_file_location("add_museums", PROJECT_ROOT / "scripts" / "pipeline" / "add-museums.py")
adder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adder)
ROWS = adder.read_added()


@pytest.fixture
def states(tmp_path, monkeypatch):
    monkeypatch.setattr(adder.walker, "STATES_DIR", tmp_path)
    for code in {row["state_code"] for row in ROWS}:
        (tmp_path / f"{code}.json").write_text(json.dumps({"state_code": code, "museums": []}), encoding="utf-8")
    return tmp_path


def test_every_listed_museum_is_in_the_state_files():
    assert adder.add(ROWS, dry_run=True) == []


def test_a_second_run_adds_nothing_and_keeps_edits(states):
    assert len(adder.add(ROWS)) == len(ROWS)
    path = states / "WA.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    data["museums"][0]["museum_name"] = "Edited name"
    path.write_text(json.dumps(data), encoding="utf-8")
    assert adder.add(ROWS) == []
    assert json.loads(path.read_text(encoding="utf-8"))["museums"][0]["museum_name"] == "Edited name"


def test_records_make_no_claim_about_scores_or_reciprocal_entry():
    for row in ROWS:
        record = adder.build_record(row, "2026-12-28")
        assert "walker_reciprocal" not in record["data_sources"]
        assert record["priority_score"] is None and record["reputation"] is None


def test_an_id_spells_accented_letters_plainly():
    ids = [adder.build_record(row, "2026-12-28")["museum_id"] for row in ROWS]
    assert "canada-zz-quebec-musee-national-des-beaux-arts-du-quebec" in ids


def test_none_of_them_is_on_the_walker_roster():
    with (DATA_DIR / "index" / "walker-reciprocal.csv").open(encoding="utf-8-sig", newline="") as f:
        roster = {(row["STATE"], row["NAME"].casefold()) for row in csv.DictReader(f)}
    for row in ROWS:
        state = adder.STATE_NAMES.get(row["state_code"], row["country"])   # Two states can have a museum with the same name
        assert not roster & {(state, name) for name in (row["name"].casefold(), *row["alternate_names"].casefold().split("|"))}
