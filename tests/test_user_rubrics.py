"""Tests for rubrics that users make: the form, the scores on them, other rules, and retiring one."""
from __future__ import annotations

import csv
import io
import json

import jsonschema
import pytest

from helpers import SCHEMA_PATH, minimal_museum
from scripts.phases import phase1_94_user_rubrics as phase
from scripts.phases import phase1_95_user_scores as scores
from scripts.phases import phase2_scoring_impl, rubrics

ART, TWO = ("usa-co-art", "Café Museum"), ("usa-co-two", "Museum of Art")
GARDENS = "extra_gardens"


@pytest.fixture
def folder(tmp_path, monkeypatch):
    """A small dataset of its own, without rubrics by users."""
    (tmp_path / "states").mkdir()
    museums = [minimal_museum(museum_id=i, museum_name=name, primary_domain="Art") for i, name in (ART, TWO)]
    trains = minimal_museum(museum_id="usa-co-trains", museum_name="Trains", primary_domain="History", is_scoreable=False)
    (tmp_path / "states" / "CO.json").write_text(json.dumps({"museums": [*museums, trains]}), encoding="utf-8")
    monkeypatch.setattr(scores, "STATES_DIR", tmp_path / "states")
    monkeypatch.setattr(scores, "rebuild", lambda: 0)
    monkeypatch.setattr(rubrics, "USER_RUBRICS_DIR", tmp_path / "rubrics")
    for name in ("read_saved", "read_choices", "write_saved"):
        monkeypatch.setattr(scores, name, lambda *a, _f=getattr(scores, name): _f(*a, tmp_path / "saved"))
    return tmp_path


def form(**changes):
    """The rows of a good form. A change is for one part, as "does_not_count" or "step_5"."""
    rows = {"measures": ("Gardens", "Art and plants outdoors", ""), "counts": ("", "Sculpture gardens", ""), "does not count": ("", "", "")}
    rows |= {str(step): (f"Step {step}", f"At least {step} gardens", "") for step in rubrics.STEPS}
    rows |= {name.removeprefix("step_").replace("_", " "): value for name, value in changes.items()}
    return [("part", "name", "text", "example"), *((part, *row) for part, row in rows.items() if row)]


def write(folder, rows):
    text = io.StringIO()
    csv.writer(text).writerows(rows)
    (folder / "form.csv").write_text(text.getvalue(), encoding="utf-8")
    return str(folder / "form.csv")


def make(folder, *more, rubric=GARDENS, user="user-1", save=True, **changes):
    return phase.main(["load", write(folder, form(**changes)), "--rubric", rubric, "--user", user, *(["--save"] if save else []), *more])


def score(folder, user, *rows, rubric=GARDENS):
    lines = [f"museum_id,museum_name,{rubric},reason,source", *(f"{i},{name},{value},Large,{source}" for (i, name), value, source in rows)]
    (folder / "in.csv").write_text("\n".join(lines), encoding="utf-8")
    return scores.main(["load", str(folder / "in.csv"), "--user", user, "--save"])


def saved(folder):
    return json.loads((folder / "rubrics" / f"{GARDENS}.json").read_text(encoding="utf-8"))


def records(folder):
    return {museum["museum_id"]: museum for museum in json.loads((folder / "states" / "CO.json").read_text(encoding="utf-8"))["museums"]}


def files(folder):
    return {path: path.read_bytes() for path in folder.rglob("*") if path.is_file() and path.name not in ("form.csv", "in.csv")}


def test_a_form_becomes_a_rubric_only_when_asked(folder):
    before = files(folder)
    assert make(folder, save=False) == 0 and files(folder) == before
    assert make(folder, step_5=("Outstanding", "More than 20", "usa-co-art")) == 0
    rubric = saved(folder)
    assert (rubric["name"], rubric["made_by"], rubric["retired"], rubric["in_priority_score"]) == ("Gardens", "user-1", False, False)
    assert rubric["about"] == ["Art and plants outdoors", "What counts: Sculpture gardens"]
    assert rubric["steps"][0] == {"value": 5, "name": "Outstanding", "text": "More than 20", "example": "usa-co-art"}
    assert scores.every_score() == (*scores.SCORES, GARDENS)


@pytest.mark.parametrize("changes, problem", [
    ({"step_3": None}, "3: name is empty"),
    ({"step_3": ("Good", "", "")}, "3: text is empty"),
    ({"measures": ("", "Text", "")}, "measures: name is empty"),
    ({"counts": None}, "counts: text is empty"),
    ({"counts": ("Name", "Text", "")}, "counts: name must be empty"),
    ({"measures": ("Historical art", "Text", "")}, "already called"),
    ({"measures": ("historical  ART traditions", "Text", "")}, "already called"),
    ({"step_5": ("Good", "Text", "usa-co-gone")}, 'no museum has the ID "usa-co-gone"'),
    ({"step_5": ("Good", "Text", "usa-co-trains")}, "not an art museum"),
    ({"counts": ("", "Text", "usa-co-art")}, "only a step has an example"),
    ({"counts": ("", "Ask me@example.com", "")}, "email address"),
    ({"counts": ("", "=HYPERLINK(1)", "")}, "formula"),
    ({"counts": ("", "x" * 601, "")}, "601 characters"),
    ({"step_5": ("x" * 41, "Text", "")}, "41 characters"),
    ({"six": ("Good", "Text", "")}, '"six" is not a part'),
])
def test_a_wrong_form_says_what_is_wrong_and_saves_nothing(folder, capsys, changes, problem):
    before = files(folder)
    assert make(folder, **changes) == 1
    assert problem in capsys.readouterr().out and files(folder) == before


def test_other_things_that_are_not_a_form(folder, capsys):
    for rows, problem in (([("part", "name"), ("5", "x")], "The columns must be"), ([*form(), ("5", "Again", "Text", "")], "twice"), ([], "The columns must be"),
                          ([*form(), ("", "", "", "", "more")], "The columns must be")):
        assert phase.main(["load", write(folder, rows), "--rubric", GARDENS, "--user", "user-1", "--save"]) == 1
        assert problem in capsys.readouterr().out
    assert phase.main(["load", str(folder / "none.csv"), "--rubric", GARDENS, "--user", "user-1"]) == 1


@pytest.mark.parametrize("rubric", ["gardens", "extra_", "extra_Gardens", "extra_a__b", "extra_../x", "extra_" + "a" * 40, "hat_strength"])
def test_an_id_that_cannot_be_used(folder, rubric):
    with pytest.raises(SystemExit):
        make(folder, rubric=rubric)


def test_a_name_is_not_a_maker(folder):
    with pytest.raises(SystemExit):
        make(folder, user="jane")


def test_only_the_maker_and_the_owner_change_a_rubric(folder, capsys):
    make(folder)
    assert make(folder, user="user-2", step_5=("Best", "Text", "")) == 1 and "is taken" in capsys.readouterr().out
    assert make(folder, rubric="extra_parks", user="user-2") == 1 and "already called" in capsys.readouterr().out
    assert make(folder, user="owner", step_5=("Best", "Text", "")) == 0
    assert saved(folder)["made_by"] == "user-1" and saved(folder)["steps"][0]["name"] == "Best"


def test_only_other_rules_give_a_new_version(folder):
    make(folder)
    first = saved(folder)["version"]
    make(folder, measures=("Gardens and parks", "Art and plants outdoors", ""), step_5=("Step 5", "At least 5 gardens", "usa-co-art"))
    assert (saved(folder)["version"], saved(folder)["name"]) == (first, "Gardens and parks")
    make(folder, step_5=("Step 5", "At least 9 gardens", ""))
    assert saved(folder)["version"] == f"{first}.2"
    make(folder, step_5=("Step 5", "At least 10 gardens", ""))
    assert saved(folder)["version"] == f"{first}.3"
    assert phase.next_version("2027-01-02.3", "2027-01-03") == "2027-01-03"


def test_scores_on_it_have_their_own_field_and_never_change_a_priority_score(folder):
    make(folder)
    start = records(folder)
    assert score(folder, "user-1", (ART, 5, "Visited"), (TWO, 0, "Visited")) == 0
    after = records(folder)
    given = after["usa-co-art"]["extra_scores"][GARDENS]
    assert given["score"] == 5 and given["given"][0]["rules"] == saved(folder)["version"] and given["given"][0]["by"] == "user-1"
    assert after["usa-co-two"]["extra_scores"][GARDENS]["score"] == 0
    for museum_id, museum in after.items():
        assert {key: value for key, value in museum.items() if key not in ("extra_scores", "updated_at")} == start[museum_id]
    # A score of the formula from the same user stays apart
    assert score(folder, "user-1", (ART, 4, "Visited"), rubric="hat_strength") == 0
    assert records(folder)["usa-co-art"]["user_scores"] == {"hat_strength": 4} and records(folder)["usa-co-art"]["extra_scores"] == {GARDENS: given}
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    for museum in records(folder).values():
        jsonschema.validate({name: museum[name] for name in scores.FIELDS if name in museum}, {"$defs": schema["$defs"], "properties": schema["$defs"]["museum"]["properties"]})
    assert scores.main(["remove", "user-1", "--save"]) == 0
    assert not any(name in museum for museum in records(folder).values() for name in scores.FIELDS)


def test_users_who_disagree_and_a_rubric_that_goes_away(folder):
    make(folder)
    score(folder, "user-1", (ART, 5, "Visited"))
    score(folder, "user-2", (ART, 3, "Visited"))
    found = lambda: records(folder)["usa-co-art"]["extra_scores"][GARDENS]
    assert "score" not in found() and len(found()["given"]) == 2
    assert scores.main(["choose", "usa-co-art", GARDENS, "user-2", "--save"]) == 0 and found()["score"] == 3
    assert phase.main(["remove", GARDENS, "--save"]) == 1   # It has scores
    for user in ("user-1", "user-2"):
        scores.main(["remove", user, "--rubric", GARDENS, "--save"])
    assert phase.main(["remove", GARDENS, "--save"]) == 0
    assert scores.main(["apply"]) == 0 and not list((folder / "saved").rglob("*.csv"))


def test_scores_keep_the_version_of_the_rules_until_they_are_given_again(folder):
    make(folder)
    first = saved(folder)["version"]
    score(folder, "user-1", (ART, 5, "Visited"), (TWO, 2, "Visited"))
    make(folder, step_5=("Step 5", "At least 9 gardens", ""))
    version = lambda museum: records(folder)[museum[0]]["extra_scores"][GARDENS]["given"][0]["rules"]
    # The same row again does not say that someone looked at the museum with the new rules
    score(folder, "user-1", (ART, 5, "Visited again"), (TWO, 2, "Visited"))
    assert (version(ART), version(TWO)) == (f"{first}.2", first)


def test_retiring_keeps_the_scores_in_the_files_and_restoring_brings_them_back(folder, capsys):
    make(folder)
    score(folder, "user-1", (ART, 5, "Visited"))
    kept = (folder / "saved" / "user-1" / f"{GARDENS}.csv").read_bytes()
    before = files(folder)
    assert phase.main(["retire", GARDENS]) == 0 and files(folder) == before
    assert phase.main(["retire", GARDENS, "--save"]) == 0
    assert "extra_scores" not in records(folder)["usa-co-art"] and (folder / "saved" / "user-1" / f"{GARDENS}.csv").read_bytes() == kept
    assert scores.main(["apply", "--save"]) == 0 and "extra_scores" not in records(folder)["usa-co-art"]
    capsys.readouterr()
    assert score(folder, "user-1", (ART, 4, "Visited")) == 1 and "is retired" in capsys.readouterr().out
    assert scores.main(["template", "--rubric", GARDENS, "--out", str(folder / "out")]) == 1
    assert phase.main(["retire", GARDENS]) == 1
    assert phase.main(["restore", GARDENS, "--save"]) == 0
    assert records(folder)["usa-co-art"]["extra_scores"][GARDENS]["score"] == 5


def test_the_forms_are_files_that_the_checks_accept(folder):
    out = folder / "out"
    assert phase.main(["template", "--out", str(out)]) == 0
    _, errors = phase.read_form((out / phase.FORM).read_bytes(), GARDENS, {})
    assert errors and not any("not a part" in error or "columns" in error for error in errors)
    assert phase.main(["template", "--out", str(out)]) == 1   # Never over someone's rules
    make(folder, does_not_count=("", "Parking", ""), step_5=("Best", "Text", "usa-co-art"))
    before = files(folder)
    assert phase.main(["template", "--rubric", GARDENS, "--out", str(out)]) == 0
    assert phase.main(["load", str(out / f"{GARDENS}-rules.csv"), "--rubric", GARDENS, "--user", "user-1", "--save"]) == 0
    assert {path: text for path, text in files(folder).items() if path in before} == before
    assert scores.main(["template", "--rubric", GARDENS, "--out", str(out)]) == 0
    assert (out / f"{GARDENS}.csv").read_text(encoding="utf-8-sig").splitlines()[0] == f"museum_id,museum_name,city,state,{GARDENS},reason,source"
    text = (out / f"how-to-score-{GARDENS}.txt").read_text(encoding="utf-8-sig")
    assert "What does NOT count: Parking" in text and "chosen by user-1" in text and "Café Museum" in text and "priority score" not in text
    # Without --rubric a file has the seven scores of the formula only
    assert scores.main(["template", "--out", str(out)]) == 0
    assert GARDENS not in (out / "museum-scores.csv").read_text(encoding="utf-8-sig") and GARDENS not in (out / "how-to-score.txt").read_text(encoding="utf-8-sig")


def test_a_broken_file_stops_every_command(folder, capsys):
    make(folder)
    path = folder / "rubrics" / f"{GARDENS}.json"
    path.write_text(path.read_text(encoding="utf-8").replace('"value": 3', '"value": 7'), encoding="utf-8")
    assert scores.main(["apply"]) == 1 and phase.main(["list"]) == 1
    assert "not a complete rubric" in capsys.readouterr().out


def test_the_rules_of_a_user_never_reach_the_prompt(tmp_path):
    for path in rubrics.RUBRICS_DIR.glob("*.json"):
        (tmp_path / path.name).write_bytes(path.read_bytes())
    (tmp_path / "users").mkdir()
    (tmp_path / "users" / f"{GARDENS}.json").write_text(json.dumps({"id": GARDENS, "order": 1}), encoding="utf-8")
    texts = [rubrics.as_text(rubric) for rubric in rubrics.load_rubrics(tmp_path).values()]
    assert len(texts) == 8 and "\n".join(texts) in phase2_scoring_impl.SCORING_SYSTEM_PROMPT


def test_the_rubrics_by_users_in_the_repository_are_right():
    assert all(name.startswith("extra_") for name in rubrics.load_user_rubrics())
