"""Tests for the suggestions of the small model: the rules, the owner's list, and taking decisions back. No test asks a model."""
from __future__ import annotations

import copy
import csv
import hashlib
import json

import jsonschema
import pytest

from helpers import SCHEMA_PATH, STATES_DIR, minimal_museum
from scripts.phases import museum_questions as questions
from scripts.phases import phase1_96_score_suggestions as phase
from scripts.phases.phase3_priority import compute_priority_score, may_score, owner_score, rescore, score_of

RULES = questions.load_rules()
NO = dict.fromkeys(questions.QUESTIONS, 0.03)
TEXT = "A museum with paintings. " * 20
EMPTY = dict.fromkeys(("impressionist_strength", "modern_contemporary_strength", "hat_strength", "historical_context_score", "eca_score", "reputation_level", "collection_level"))
NEW = {"museum_id": "usa-co-new", "museum_name": "New Museum", "primary_domain": "Art", "is_scoreable": False, "content_description": TEXT, **EMPTY,
       "priority_score": None, "primary_art": None, "scoring_version": None}
SUGGESTED = {"impressionist_strength": 0, "modern_contemporary_strength": 3, "hat_strength": 1, "historical_context_score": 2, "eca_score": 3,
             "reputation_level": "Regional", "collection_level": "Moderate"}
ENTRY = {"on": "2027-01-01", "scores": SUGGESTED, "less_sure": ["eca_score"], "answers": {**NO, "mod_strength": 0.9}, "paintings": {}}


def test_questions_and_rules_are_the_ones_that_passed_the_test():
    """When this fails, the suggestions were not tested. Do the test against the owner's scores again before changing these numbers."""
    asked = json.dumps([questions.QUESTIONS, questions.about({"museum_name": "N", "city": "C", "state_province": "S", "content_description": "T" * 4000}), questions.PAINTINGS])
    used = json.dumps({name: [rule["start"], rule["weights"], rule["limits"]] for name, rule in RULES["scores"].items()})
    assert [hashlib.sha256(text.encode()).hexdigest()[:16] for text in (asked, used)] == ["71596ea94dce796b", "3a5f4d070c79d48c"]


def test_answers_become_scores_on_every_scale():
    low, _ = questions.scores_from(NO, {}, RULES)
    high, _ = questions.scores_from({**dict.fromkeys(NO, 0.97), "center": 0.03, "one_subject": 0.03, "university": 0.03, "contemporary": 0.03}, {"impressionist_strength": 4}, RULES)
    assert set(low) == set(phase.SCORES)
    assert all(questions.scale(name).index(high[name]) > questions.scale(name).index(low[name]) for name in low)


def test_a_score_close_to_a_limit_is_less_sure_but_not_when_that_says_nothing():
    rule = {"start": 1.6, "weights": [0] * 28, "limits": [1.5], "sure": 0.2}
    assert questions.scores_from(NO, {}, {"scores": {"hat_strength": rule, "historical_context_score": rule}}) == ({"hat_strength": 1, "historical_context_score": 1}, ["hat_strength"])


def test_only_art_museums_without_a_score_and_with_enough_text():
    assert phase.why_not(NEW) is None
    assert [phase.why_not({**NEW, **change}) for change in ({"primary_domain": "History"}, {"status": "closed"}, {"priority_score": 9}, {"content_description": "Short"})] \
        == ["not an art museum", "closed", "has a priority score", "too little text"]


def test_a_score_that_someone_gave_is_not_suggested_also_not_an_older_number():
    museum = {**NEW, "historical_context_score": 0, "user_scores": {"hat_strength": 2}, "planner_exhibition_advantage": 1, "reputation": 3}
    assert set(phase.offered(museum, SUGGESTED)) == {"impressionist_strength", "modern_contemporary_strength", "collection_level"}


def accepted(**changed):
    return {"model": "M", "rules": "2026-12-31", "on": "2027-01-02", "by_ai": SUGGESTED, **({"by_owner": changed} if changed else {})}


def test_an_accepted_score_counts_last_and_one_by_the_owner_right_after_the_spreadsheet():
    museum = minimal_museum(suggested_scores=accepted(eca_score=5, reputation_level="Local"), user_scores={"eca_score": 1, "reputation_level": "National"})
    found = compute_priority_score(museum)
    assert (found.impressionist_strength, found.collection_level, found.eca_score, found.reputation_level) == (3, "Moderate", 5, "Local")
    museum.update(planner_exhibition_advantage=2, planner_reputation_level="International")
    found = compute_priority_score(museum)
    assert (found.eca_score, found.reputation_level) == (2, "International")
    older = compute_priority_score({**NEW, "suggested_scores": accepted(), "reputation": 1, "collection_tier": 3})
    assert (older.reputation_level, older.collection_level, older.modern_contemporary_strength) == ("National", "Small", 3)


def test_known_paintings_raise_an_accepted_score_and_not_one_by_the_owner():
    museum = {**NEW, "suggested_scores": accepted(modern_contemporary_strength=1), "art_from_paintings": {"modern_contemporary_strength": 4, "hat_strength": 3}}
    found = compute_priority_score(museum)
    assert (found.modern_contemporary_strength, found.hat_strength) == (1, 3)
    assert owner_score(museum, "modern_contemporary_strength") == 1 and score_of(museum, "eca_score") == 3


@pytest.mark.parametrize("start", [NEW, {**NEW, "historical_context_score": 3, "reputation": 3, "is_scoreable": True, "scored_by": "assistant", "scoring_version": "v3.1.T"}])
def test_taking_a_decision_back_gives_the_same_record(start):
    museum = copy.deepcopy(start)
    assert phase.update(museum, accepted()) and museum["priority_score"] and may_score(museum)
    assert not phase.update(museum, accepted())
    assert phase.update(museum, None)
    museum.pop("updated_at")
    assert museum == start


@pytest.fixture
def folder(tmp_path, monkeypatch):
    """A small dataset of its own, with a suggestion for two of its museums."""
    states, saved = tmp_path / "states", tmp_path / "saved"
    states.mkdir()
    museums = [minimal_museum(**{**NEW, **EMPTY}), minimal_museum(**{**NEW, "museum_id": "usa-co-two", "museum_name": "Café, Two", "hat_strength": 1}), minimal_museum()]
    (states / "CO.json").write_text(json.dumps({"museums": museums}, indent=2) + "\n", encoding="utf-8")
    monkeypatch.setattr(phase, "SAVED_DIR", saved)
    monkeypatch.setattr(phase, "rebuild", lambda: 0)
    monkeypatch.setattr(phase, "load_states", lambda: {path: json.loads(path.read_text(encoding="utf-8")) for path in states.glob("*.json")})
    phase.write_suggestions(saved, {"usa-co-new": ENTRY, "usa-co-two": ENTRY})
    return tmp_path


def records(folder):
    return json.loads((folder / "states" / "CO.json").read_text(encoding="utf-8"))["museums"]


def scores(folder):
    return [{name: value for name, value in museum.items() if name != "updated_at"} for museum in records(folder)]


def make(folder, *more, name="list.csv"):
    assert phase.main(["list", "--out", str(folder / name), *more]) == 0
    with (folder / name).open(encoding="utf-8-sig", newline="") as file:
        return {row["museum_id"]: row for row in csv.DictReader(file)}


def decide(folder, rows, *more):
    with (folder / "in.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, phase.LIST_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)
    return phase.main(["decide", str(folder / "in.csv"), *more])


def test_the_list_shows_what_is_new_and_changes_nothing(folder):
    before = records(folder)
    rows = make(folder)
    assert set(rows) == {"usa-co-new", "usa-co-two"} and records(folder) == before
    two = rows["usa-co-two"]
    assert (two["decision"], two["hat_strength"], two["modern_contemporary_strength"], two["already_given"]) == ("", "", "3", "hat_strength: 1 (AI)")
    assert (two["less_sure"], two["model_says_yes"], two["priority_score"]) == ("eca_score", "modern art is a main strength", "14")
    assert phase.main(["list", "--out", str(folder / "list.csv")]) == 1   # Never over someone's decisions


def test_accept_change_leave_out_refuse_and_take_back(folder, capsys):
    start, rows = scores(folder), make(folder)
    new, two = rows["usa-co-new"], rows["usa-co-two"]
    new.update(decision="Accept", eca_score="5", impressionist_strength="")
    two.update(decision="refuse")
    assert decide(folder, [new, two]) == 0 and scores(folder) == start and not (folder / "saved" / "decisions.csv").exists()
    assert decide(folder, [new, two], "--save") == 0
    museum, refused, other = records(folder)
    assert museum["suggested_scores"]["by_owner"] == {"eca_score": 5} and "impressionist_strength" not in museum["suggested_scores"]["by_ai"]
    assert museum["priority_score"] and "suggested_scores" not in refused and other == start[2]
    out = capsys.readouterr().out
    assert "1 accepted, 1 refused" in out and [line.split()[1:] for line in out.splitlines() if line.startswith("eca_score")][-1] == ["0", "1", "1"]

    saved = (folder / "saved" / "decisions.csv").read_bytes(), records(folder)
    assert decide(folder, [new, two], "--save") == 0 and phase.main(["apply", "--save"]) == 0
    assert ((folder / "saved" / "decisions.csv").read_bytes(), records(folder)) == saved
    again = make(folder, "--all", name="again.csv")
    assert (again["usa-co-new"]["decision"], again["usa-co-new"]["eca_score"], again["usa-co-two"]["decision"]) == ("accept", "5", "refuse")
    assert decide(folder, again.values(), "--save") == 0 and records(folder) == saved[1]   # The list with decisions means the same

    assert phase.main(["undo", "usa-co-new"]) == 0 and records(folder) == saved[1]
    assert phase.main(["undo", "usa-co-new", "--save"]) == 0 and scores(folder) == start
    assert phase.main(["undo", "--everything", "--save"]) == 0 and not (folder / "saved" / "decisions.csv").exists()
    assert phase.main(["undo", "usa-co-new", "--save"]) == 1


def test_no_decision_is_never_a_yes(folder):
    rows = make(folder)
    rows["usa-co-new"]["decision"] = "refuse"
    assert decide(folder, rows.values(), "--save") == 0
    decisions, errors = phase.read_decisions({m["museum_id"]: m for m in records(folder)}, folder / "saved")
    assert errors == [] and set(decisions) == {"usa-co-new"}


@pytest.mark.parametrize("change, problem", [
    ({"decision": "maybe"}, 'the decision is "maybe"'),
    ({"hat_strength": "7"}, 'hat_strength is "7"'),
    ({"museum_id": "usa-co-gone"}, 'no suggestion for "usa-co-gone"'),
    ({"museum_name": "Other"}, "does not fit the ID"),
    (dict.fromkeys(phase.SCORES, ""), "without any score"),
])
def test_one_wrong_row_saves_nothing(folder, capsys, change, problem):
    before, rows = scores(folder), make(folder)
    for row in rows.values():
        row["decision"] = "accept"
    rows["usa-co-new"].update(change)
    assert decide(folder, rows.values(), "--save") == 1
    assert problem in capsys.readouterr().out and scores(folder) == before and not (folder / "saved" / "decisions.csv").exists()


def test_a_decision_about_a_museum_that_is_gone_says_what_to_do(folder, capsys):
    rows = make(folder)
    rows["usa-co-new"]["decision"] = "accept"
    decide(folder, rows.values(), "--save")
    path = folder / "states" / "CO.json"
    path.write_text(json.dumps({"museums": records(folder)[1:]}), encoding="utf-8")
    assert phase.main(["apply", "--save"]) == 1
    assert "Correct the ID or delete the row" in capsys.readouterr().out


def test_asking_continues_where_it_was_and_only_with_the_tested_model(folder, monkeypatch, capsys):
    (folder / "saved" / "suggestions.json").unlink()
    asked = []

    def answer(server, slot, museum, question):
        if museum["museum_id"] == "usa-co-two" and not asked.count("ready"):
            raise RuntimeError("stopped")
        asked.append(museum["museum_id"])
        return 0.1

    monkeypatch.setattr(questions, "ask", answer)
    monkeypatch.setattr(phase, "check_model", lambda server: "another model")
    assert phase.main(["ask"]) == 1 and asked == []
    monkeypatch.setattr(phase, "check_model", lambda server: None)
    with pytest.raises(RuntimeError):
        phase.main(["ask"])
    assert set(phase.read_suggestions(folder / "saved")) == {"usa-co-new"}
    asked[:] = ["ready"]
    assert phase.main(["ask"]) == 0 and set(asked) == {"ready", "usa-co-two"}
    assert phase.main(["ask"]) == 0 and "No museum is waiting" in capsys.readouterr().out


def test_the_schema_accepts_what_is_written():
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    check = jsonschema.Draft202012Validator({"$defs": schema["$defs"], **schema["$defs"]["museum"]["properties"]["suggested_scores"]})
    assert check.is_valid(accepted(eca_score=4)) and not check.is_valid({"model": "M", "rules": "2026-12-31", "on": "2027-01-02"})


def test_the_saved_decisions_are_valid_and_match_the_records():
    museums = {m["museum_id"]: m for path in STATES_DIR.glob("*.json") for m in json.loads(path.read_text(encoding="utf-8"))["museums"]}
    decisions, errors = phase.read_decisions(museums, phase.SAVED_DIR)
    assert errors == []
    assert {i: m["suggested_scores"] for i, m in museums.items() if "suggested_scores" in m} == {i: r for i, d in decisions.items() if (r := phase.record_of(d))}
    for entry in phase.read_suggestions(phase.SAVED_DIR).values():
        assert questions.scores_from(entry["answers"], entry["paintings"], RULES) == (entry["scores"], entry["less_sure"])
