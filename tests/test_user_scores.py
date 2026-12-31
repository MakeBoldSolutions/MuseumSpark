"""Tests for scores from users: checking a file, combining users, and taking scores back."""
from __future__ import annotations

import copy

import pytest

from helpers import STATES_DIR, SCHEMA_PATH, minimal_museum
from scripts.phases import phase1_95_user_scores as phase
from scripts.phases.phase3_priority import compute_priority_score, may_score, rescore

ART = {"museum_id": "usa-co-art", "museum_name": "Café Museum", "alternate_names": ["Old Café"], "primary_domain": "Art"}
MUSEUMS = {
    "usa-co-art": ART,
    "usa-co-two": {"museum_id": "usa-co-two", "museum_name": "Museum of Art", "primary_domain": "Art"},
    "usa-co-trains": {"museum_id": "usa-co-trains", "museum_name": "Trains", "primary_domain": "History"},
}
HEADER = ",".join(phase.COLUMNS)


def line(museum_id="usa-co-art", name="Café Museum", imp="", modern="", hat="", history="", eca="", reputation="", collection="", reason="Large", source="Visited"):
    return ",".join((museum_id, name, "Denver", "Colorado", imp, modern, hat, history, eca, reputation, collection, reason, source))


def check(*lines, header=HEADER, encoding="utf-8"):
    return phase.check_file("\n".join((header, *lines)).encode(encoding), MUSEUMS)


def row(value, museum_id="usa-co-art", name="hat_strength", on="2027-01-02"):
    return phase.Row(museum_id, {name: value}, "Large", "Visited", on)


def test_a_good_file_is_read_and_empty_means_no_opinion():
    checked = check(line(imp="0", hat="3", reputation="supra-local"), line("usa-co-two", "Museum of Art", reason="", source=""))
    assert checked.errors == []
    assert [(r.museum_id, r.scores) for r in checked.rows] == [("usa-co-art", {"impressionist_strength": 0, "hat_strength": 3, "reputation_level": "Supra-Local"})]


@pytest.mark.parametrize("name", ["cafe museum", "Old Café", "Café Museum."])
def test_a_former_name_or_another_spelling_fits(name):
    assert check(line(name=name, imp="1")).errors == []


@pytest.mark.parametrize("lines, problem", [
    ([line("usa-co-gone", imp="1")], 'no museum has the ID "usa-co-gone"'),
    ([line(name="Other", imp="1")], "does not fit the ID"),
    ([line("usa-co-trains", "Trains", imp="1")], "not an art museum"),
    ([line(imp="6")], 'impressionist_strength is "6"'),
    ([line(imp="2.5")], 'impressionist_strength is "2.5"'),
    ([line(imp="²")], 'impressionist_strength is "²"'),
    ([line(collection="Huge")], 'collection_level is "Huge"'),
    ([line(imp="1"), line(imp="1")], "also in row 2"),
    ([line(imp="1", reason="")], "reason is empty"),
    ([line(imp="1", source="")], "source is empty"),
    ([line(imp="1", reason="=1+1")], "formula"),
    ([line(imp="1", reason="x" * 501)], "501 characters"),
    ([line(imp="1", source="ask me@example.com")], "email address"),
    ([line(imp="1") + ",more"], "column without a name"),
    ([line(imp="1", reason="\x1b[2J")], "control characters"),
    ([line()], "no scores"),
])
def test_a_wrong_file_says_what_is_wrong(lines, problem):
    assert problem in "\n".join(check(*lines).errors)


def test_every_problem_is_reported_at_once():
    assert len(check(line("usa-co-gone", imp="9"), line(imp="7", reason="")).errors) == 4


def test_files_that_are_not_what_we_expect():
    assert "UTF-8" in check(line(imp="1"), encoding="cp1252").errors[0]
    assert "Missing columns: source" in check(line(imp="1"), header=HEADER.replace("source", "origin")).errors[0]
    assert "Unknown columns: hat" in check(line(imp="1"), header=HEADER.replace("hat_strength", "hat")).errors[0]
    assert "no column with scores" in check("usa-co-art,Café Museum,r,s", header="museum_id,museum_name,reason,source").errors[0]
    assert "larger" in phase.check_file(b"x" * (phase.LARGEST_FILE + 1), MUSEUMS).errors[0]
    assert "more than" in check(*["," * 12] * (phase.MOST_ROWS + 1)).errors[0]
    assert phase.check_file(b"", MUSEUMS).errors


def test_users_who_agree_count_and_users_who_disagree_do_not():
    fields, conflicts = phase.combine({"user-1": [row(3)], "user-2": [row(3)]}, {})
    assert fields["usa-co-art"]["user_scores"] == {"hat_strength": 3} and conflicts == []
    users = {"user-1": [row(3)], "user-2": [row(4)]}
    fields, conflicts = phase.combine(users, {})
    assert "user_scores" not in fields["usa-co-art"] and len(fields["usa-co-art"]["user_scores_given"]) == 2
    assert conflicts[0].given == {"user-1": 3, "user-2": 4}
    choice = {("usa-co-art", "hat_strength"): "user-2"}
    assert phase.combine(users, choice)[0]["usa-co-art"]["user_scores"] == {"hat_strength": 4}
    # Without the chosen user there is no conflict left
    assert phase.combine({"user-1": [row(3)]}, choice)[0]["usa-co-art"]["user_scores"] == {"hat_strength": 3}


def test_a_row_that_did_not_change_keeps_its_date():
    rows = phase.with_dates([row(3, on=""), row(1, "usa-co-two", on="")], [row(3), row(2, "usa-co-two")], "2027-05-05")
    assert [r.saved_on for r in rows] == ["2027-01-02", "2027-05-05"]


def fields_for(**scores):
    return {"user_scores": scores, "user_scores_given": [{"by": "user-1", "on": "2027-01-02", "reason": "r", "source": "s", "scores": scores}]}


def test_a_user_comes_after_the_owner_and_before_a_language_model():
    museum = minimal_museum(user_scores={"impressionist_strength": 0, "hat_strength": 5, "collection_level": "Strong", "reputation_level": "National"},
                            planner_traditional_strength=2, planner_reputation_level="Local")
    found = compute_priority_score(museum)
    assert (found.impressionist_strength, found.hat_strength, found.collection_level, found.reputation_level) == (0, 2, "Strong", "Local")


def test_known_paintings_do_not_raise_a_users_score():
    museum = minimal_museum(user_scores={"impressionist_strength": 1}, art_from_paintings={"impressionist_strength": 4, "hat_strength": 3})
    found = compute_priority_score(museum)
    assert (found.impressionist_strength, found.hat_strength) == (1, 3)


def test_taking_scores_back_gives_the_same_record():
    museum = minimal_museum()
    rescore(museum)
    start = copy.deepcopy(museum)
    assert phase.update(museum, fields_for(hat_strength=5)) and museum["outcome_tier"] == "Must-See"
    assert not phase.update(museum, fields_for(hat_strength=5))
    assert phase.update(museum, {})
    museum.pop("updated_at")
    assert museum == start


def test_a_first_score_needs_every_value_of_the_formula_and_can_be_taken_back():
    start = {"museum_id": "x", "museum_name": "X", "primary_domain": "Art", "is_scoreable": False, "priority_score": None, "primary_art": None, "scoring_version": None}
    museum = dict(start)
    phase.update(museum, fields_for(hat_strength=3, reputation_level="Regional"))
    assert museum["priority_score"] is None
    phase.update(museum, fields_for(hat_strength=3, reputation_level="Regional", collection_level="Small"))
    assert museum["priority_score"] == 18 and may_score(museum)
    phase.update(museum, {})
    museum.pop("updated_at")
    assert museum == start


@pytest.fixture
def folder(tmp_path, monkeypatch):
    """A small dataset of its own."""
    import json
    states = tmp_path / "states"
    states.mkdir()
    (states / "CO.json").write_text(json.dumps({"museums": [minimal_museum(**MUSEUMS["usa-co-art"]), minimal_museum(**MUSEUMS["usa-co-two"])]}), encoding="utf-8")
    monkeypatch.setattr(phase, "STATES_DIR", states)
    monkeypatch.setattr(phase, "rebuild", lambda: 0)
    for name in ("read_saved", "read_choices", "write_saved"):
        monkeypatch.setattr(phase, name, lambda *a, _f=getattr(phase, name): _f(*a, tmp_path / "saved"))
    return tmp_path


def files(folder):
    return {path: path.read_bytes() for path in folder.rglob("*") if path.is_file()}


def test_a_file_is_saved_only_when_asked_and_only_without_errors(folder, capsys):
    good, bad = folder / "good.csv", folder / "bad.csv"
    good.write_text("\n".join((HEADER, line(hat="5"))), encoding="utf-8")
    bad.write_text("\n".join((HEADER, line(hat="5"), line("usa-co-two", "Museum of Art", hat="9"))), encoding="utf-8")
    before = files(folder)
    assert phase.main(["load", str(good), "--user", "user-1"]) == 0
    assert "hat_strength: 1 (AI) -> 5 (user)" in capsys.readouterr().out
    assert phase.main(["load", str(bad), "--user", "user-1", "--save"]) == 1
    assert files(folder) == before
    assert phase.main(["load", str(good), "--user", "user-1", "--save"]) == 0
    saved = files(folder)
    assert saved.keys() - before.keys() == {folder / "saved" / "user-1" / "hat_strength.csv"}
    assert phase.main(["load", str(good), "--user", "user-1", "--save"]) == 0 and phase.main(["apply", "--save"]) == 0
    assert files(folder) == saved


def test_the_owner_chooses_and_takes_back(folder):
    for user, value in (("user-1", "4"), ("user-2", "5")):
        (folder / "in.csv").write_text("\n".join((HEADER, line(hat=value))), encoding="utf-8")
        phase.main(["load", str(folder / "in.csv"), "--user", user, "--save"])
    museum = lambda: next(iter(phase.load_states().values()))["museums"][0]
    assert "user_scores" not in museum()
    assert phase.main(["choose", "usa-co-art", "hat_strength", "user-3", "--save"]) == 1
    assert phase.main(["choose", "usa-co-art", "hat_strength", "user-2", "--save"]) == 0
    assert phase.main(["apply", "--save"]) == 0 and museum()["user_scores"] == {"hat_strength": 5}
    assert phase.main(["remove", "user-2", "--museum", "usa-co-art", "--save"]) == 0 and museum()["user_scores"] == {"hat_strength": 4}
    assert phase.main(["remove", "user-1", "--save"]) == 0 and "user_scores_given" not in museum()
    assert phase.main(["remove", "user-1", "--save"]) == 1


def test_a_name_is_not_a_user_label(folder):
    with pytest.raises(SystemExit):
        phase.main(["load", "x.csv", "--user", "jane"])


def test_the_template_is_a_file_that_the_check_accepts(folder):
    out = folder / "out"
    assert phase.main(["template", "--out", str(out)]) == 0
    assert "no scores" in phase.check_file((out / "museum-scores.csv").read_bytes(), MUSEUMS).errors[0]
    text = (out / "how-to-score.txt").read_text(encoding="utf-8-sig")
    assert all(f"=== {name}" in text for name in phase.SCORES) and "collection_based_strength" not in text and "RESPONSE FORMAT" not in text
    assert phase.main(["template", "--out", str(out)]) == 1   # Never over someone's scores


def test_the_saved_files_are_valid_and_match_the_records():
    import json
    records = [m for path in STATES_DIR.glob("*.json") for m in json.loads(path.read_text(encoding="utf-8"))["museums"]]
    users, errors = phase.read_saved({m["museum_id"]: m for m in records})
    choices, wrong = phase.read_choices()
    assert errors + wrong == []
    fields, _ = phase.combine(users, choices)
    stored = {m["museum_id"]: {k: m[k] for k in ("user_scores", "user_scores_given") if k in m} for m in records if "user_scores_given" in m or "user_scores" in m}
    assert stored == fields


def test_the_schema_accepts_what_is_written_and_no_name():
    import json
    import jsonschema
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    check_one = jsonschema.Draft202012Validator({"$defs": schema["$defs"], "type": "object", "properties": {
        name: schema["$defs"]["museum"]["properties"][name] for name in ("user_scores", "user_scores_given")}})
    good = fields_for(hat_strength=3, reputation_level="Regional")
    assert check_one.is_valid(good)
    good["user_scores_given"][0]["by"] = "Jane"
    assert not check_one.is_valid(good)


def test_a_file_with_every_rubric_replaces_everything_from_that_user(folder):
    for lines in ((line(hat="4", eca="5"), line("usa-co-two", "Museum of Art", hat="5")), (line(hat="3"),)):
        (folder / "in.csv").write_text("\n".join((HEADER, *lines)), encoding="utf-8")
        assert phase.main(["load", str(folder / "in.csv"), "--user", "user-1", "--save"]) == 0
    first, second = next(iter(phase.load_states().values()))["museums"]
    assert first["user_scores"] == {"hat_strength": 3} and "user_scores" not in second


def load(folder, user, rubric, *rows):
    """Loads a file about one rubric. Each row is a museum, its name, a score and a reason."""
    text = "\n".join((f"museum_id,museum_name,{rubric},reason,source", *(f"{museum_id},{name},{score},{reason},Visited" for museum_id, name, score, reason in rows)))
    (folder / "in.csv").write_text(text, encoding="utf-8")
    return phase.main(["load", str(folder / "in.csv"), "--user", user, "--save"])


def records():
    return {museum["museum_id"]: museum for museum in next(iter(phase.load_states().values()))["museums"]}


ART_ROW, TWO_ROW = ("usa-co-art", "Café Museum"), ("usa-co-two", "Museum of Art")


def test_a_file_about_one_rubric_changes_only_that_rubric(folder):
    start = records()
    assert load(folder, "user-1", "hat_strength", (*ART_ROW, 4, "Old masters"), (*TWO_ROW, 5, "Bronzes")) == 0
    assert load(folder, "user-1", "eca_score", (*ART_ROW, 2, "Few shows")) == 0
    given = records()["usa-co-art"]
    assert given["user_scores"] == {"hat_strength": 4, "eca_score": 2}
    assert [(entry["reason"], entry["scores"]) for entry in given["user_scores_given"]] == [("Old masters", {"hat_strength": 4}), ("Few shows", {"eca_score": 2})]
    # A corrected file, without the second museum
    assert load(folder, "user-1", "hat_strength", (*ART_ROW, 3, "Fewer than I thought")) == 0
    assert records()["usa-co-art"]["user_scores"] == {"hat_strength": 3, "eca_score": 2} and "user_scores" not in records()["usa-co-two"]
    assert phase.main(["remove", "user-1", "--rubric", "hat_strength", "--save"]) == 0
    assert records()["usa-co-art"]["user_scores"] == {"eca_score": 2}
    assert phase.main(["remove", "user-1", "--rubric", "hat_strength", "--save"]) == 1
    assert phase.main(["remove", "user-1", "--save"]) == 0
    assert not (folder / "saved" / "user-1").exists()
    after = records()
    for museum_id in start:
        assert {k: v for k, v in after[museum_id].items() if k not in ("updated_at", "scoring_version")} == {k: v for k, v in start[museum_id].items() if k not in ("updated_at", "scoring_version")} or start[museum_id].get("priority_score") is None


def test_users_disagree_about_one_rubric_and_agree_about_another(folder):
    load(folder, "user-1", "hat_strength", (*ART_ROW, 4, "a"))
    load(folder, "user-2", "hat_strength", (*ART_ROW, 5, "b"))
    load(folder, "user-2", "eca_score", (*ART_ROW, 3, "c"))
    assert records()["usa-co-art"]["user_scores"] == {"eca_score": 3}
    assert phase.main(["choose", "usa-co-art", "hat_strength", "user-1", "--save"]) == 0
    assert records()["usa-co-art"]["user_scores"] == {"hat_strength": 4, "eca_score": 3}


def test_a_saved_file_in_the_wrong_place_stops_everything(folder):
    load(folder, "user-1", "hat_strength", (*ART_ROW, 4, "a"))
    saved = folder / "saved"
    (saved / "user-1" / "hat_strength.csv").rename(saved / "user-1" / "eca_score.csv")
    (saved / "user-2.csv").write_text("x", encoding="utf-8")
    _, errors = phase.read_saved(MUSEUMS)
    assert any("scores for eca_score only" in error for error in errors) and any("user-2.csv: the name must be" in error for error in errors)
    assert phase.main(["apply", "--save"]) == 1


def test_the_template_for_one_rubric_has_one_score_and_its_rules_only(folder):
    out = folder / "out"
    assert phase.main(["template", "--rubric", "eca_score", "--out", str(out)]) == 0
    assert phase.main(["template", "--rubric", "hat_strength", "--out", str(out)]) == 0
    header = (out / "eca_score.csv").read_text(encoding="utf-8-sig").splitlines()[0]
    assert header == "museum_id,museum_name,city,state,eca_score,reason,source"
    text = (out / "how-to-score-eca_score.txt").read_text(encoding="utf-8-sig")
    assert "Fill in eca_score.csv" in text and text.count("===") == 2 and "=== eca_score" in text
    assert phase.main(["template", "--rubric", "eca_score", "--out", str(out)]) == 1
