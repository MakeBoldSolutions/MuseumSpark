#!/usr/bin/env python3
"""Phase 1.95: Scores from users.

A user scores museums in a CSV file and sends it to the owner. This script checks the file, shows what would change, and
saves it only with --save. For each score the owner comes first, then users, then a language model.

Each score has a rubric with its rules (data/rubrics/). A file can be about one rubric or about all of them. Loading it replaces what the
same user gave on the rubrics in the file, and nothing else.

Users can also make rubrics of their own (phase1_94_user_rubrics.py). Scores on those work in the same way, by the ID of the rubric, such as
extra_gardens. They are in a field of their own in the museum record, "extra_scores", and never change a priority score.

Saved files are in scripts/sources/user-scores/, one for each user and rubric. They are public, so a user is only "user-1", "user-2" and
so on. The files are the source: the museum records follow from them, so taking a file or a row away brings the earlier
score back. When users give different scores for the same thing, none of them counts until the owner chooses.

Usage:
    # Make the file to send to a user, with the instructions. Only art museums that the owner did not score, unless --all
    python scripts/phases/phase1_95_user_scores.py template --rubric hat_strength --out reports/for-users
    python scripts/phases/phase1_95_user_scores.py template --out reports/for-users
    python scripts/phases/phase1_95_user_scores.py template --out reports/for-users --state CA --all

    # Check a file from a user, then save it. A later file replaces everything from that user on the same rubrics
    python scripts/phases/phase1_95_user_scores.py load path/to/file.csv --user user-1
    python scripts/phases/phase1_95_user_scores.py load path/to/file.csv --user user-1 --save

    # Take back everything from a user, or one rubric, or one museum
    python scripts/phases/phase1_95_user_scores.py remove user-1 --save
    python scripts/phases/phase1_95_user_scores.py remove user-1 --rubric hat_strength --save
    python scripts/phases/phase1_95_user_scores.py remove user-1 --museum usa-ca-example --save

    # Users disagree: choose whose score counts
    python scripts/phases/phase1_95_user_scores.py choose usa-ca-example hat_strength user-2 --save

    # After changing the saved files by hand
    python scripts/phases/phase1_95_user_scores.py apply --save
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import subprocess
import sys
import unicodedata
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.phases.phase2_scoring_impl import LEVELS  # noqa: E402
from scripts.phases.phase3_priority import now_utc_iso, owner_score, rescore, score_of  # noqa: E402
from scripts.phases import rubrics as rules  # noqa: E402

STATES_DIR = PROJECT_ROOT / "data" / "states"
SAVED_DIR = PROJECT_ROOT / "scripts" / "sources" / "user-scores"
CHOICES = "choices.csv"

NUMBERS = ("impressionist_strength", "modern_contemporary_strength", "hat_strength", "historical_context_score", "eca_score")
SCORES = (*NUMBERS, *LEVELS)
"""The scores of the priority formula. every_score() also has those of users' own rubrics."""
ABOUT = ("museum_id", "museum_name", "city", "state")
WHY = {"reason": 500, "source": 300}   # The most characters
COLUMNS = (*ABOUT, *SCORES, *WHY)
NEEDED = ("museum_id", "museum_name", *WHY)
CHOICE_COLUMNS = ("museum_id", "score", "user")

LARGEST_FILE = 2_000_000
MOST_ROWS = 5_000
# A saved file also has these. Someone who corrects a saved file can send them back
ADDED = ("saved_on", "rules")
FIELDS = ("user_scores", "user_scores_given", "extra_scores")

USER = re.compile(r"user-[1-9][0-9]*")
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")

INTRODUCTION = """HOW TO SCORE MUSEUMS

Fill in {file}, for as many museums as you know well. Leave the other rows as they are.

- Leave a score empty when you do not know. Empty means "no opinion". A 0 means that the museum has none of it.
- Do not change museum_id or museum_name. They show which museum you mean.
- For each museum that you score, write a reason, and the source: how you know. "Visited in May 2026" is a good source.
- Everything in the file becomes public, but not your name. Leave out names, email addresses and anything else that is private.
{more}- In Excel, save the file as "CSV UTF-8".

WHAT EACH SCORE MEANS

"""
FIRST_PRIORITY_SCORE = """- A museum gets its first priority score when it has at least one of the three art strengths, a reputation level and a
  collection level. They can come from different people and at different times.
"""


@dataclass
class Row:
    """What one user says about one museum. In a saved file it is about one rubric."""
    museum_id: str
    scores: dict[str, Any]
    reason: str
    source: str
    saved_on: str = ""
    rules: str = ""
    """The version of the rubric."""


@dataclass
class Checked:
    """The rows of a file, and what is wrong with it."""
    rows: list[Row] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    rubrics: tuple[str, ...] = ()
    """The rubrics that have a column."""


@dataclass
class Conflict:
    """Users who give different scores for the same thing."""
    museum_id: str
    score: str
    given: dict[str, Any]
    chosen: Optional[str]


def user_rubrics() -> dict[str, dict]:
    return rules.load_user_rubrics(rules.USER_RUBRICS_DIR)


def every_score() -> tuple[str, ...]:
    return (*SCORES, *user_rubrics())


def is_extra(name: str) -> bool:
    """Whether this is a score on a rubric that a user made."""
    return name not in SCORES


# --- Checking a file. Nothing here reads or writes the museum records. ---

def plain(text: str) -> str:
    """A name without accents, capitals, punctuation and extra spaces."""
    letters = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^\w\s]", " ", re.sub(r"['’]", "", letters)).split())


def is_art(museum: dict) -> bool:
    return museum.get("primary_domain") == "Art" or bool(museum.get("is_scoreable"))


def read_score(name: str, text: str) -> Any:
    """The score, or None when it is not allowed."""
    if name not in LEVELS:
        return int(text) if text in ("0", "1", "2", "3", "4", "5") else None
    return next((level for level in LEVELS[name] if level.lower() == text.lower()), None)


def allowed(name: str) -> str:
    return "a whole number from 0 to 5" if name not in LEVELS else ", ".join(LEVELS[name])


def check_words(name: str, text: str, longest: int) -> Optional[str]:
    """What is wrong with words that a user wrote. They become public."""
    if not text:
        return f"{name} is empty"
    if len(text) > longest:
        return f"{name} has {len(text)} characters, and {longest} is the most"
    if text[0] in "=+-@":
        return f"{name} starts with {text[0]}, which a spreadsheet can run as a formula. Start with a word"
    if EMAIL.search(text):
        return f"{name} has an email address, and the file becomes public"
    return None


def read_table(content: bytes) -> tuple[list[list[str]], Optional[str]]:
    """The cells of a CSV file from a user, or what is wrong with it."""
    if len(content) > LARGEST_FILE:
        return [], f"The file is larger than {LARGEST_FILE // 1_000_000} MB"
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return [], 'The file is not UTF-8. In Excel, save it as "CSV UTF-8"'
    try:
        table = [[" ".join(cell.split()) for cell in cells] for cells in csv.reader(io.StringIO(text, newline=""), strict=True)]
    except csv.Error as error:
        return [], f"The file cannot be read as CSV: {error}"
    if any(unicodedata.category(c) == "Cc" for cells in table for cell in cells for c in cell):
        return [], "The file has control characters, so it is not a normal CSV file"
    if len(table) > MOST_ROWS + 1:
        return [], f"The file has more than {MOST_ROWS} rows"
    return table, None


def check_file(content: bytes, museums: dict[str, dict], names: Optional[tuple[str, ...]] = None) -> Checked:
    """Check a file from a user. One error means that nothing of the file may be saved. `names` are the scores that exist."""
    checked = Checked()
    names = every_score() if names is None else names
    table, problem = read_table(content)
    if problem:
        checked.errors.append(problem)
        return checked

    header = table[0] if table else []
    needed = [name for name in NEEDED if name not in header]
    checked.rubrics = tuple(name for name in names if name in header)
    unknown = [name for name in header if name and name not in (*ABOUT, *names, *WHY, *ADDED)]
    if needed:
        checked.errors.append(f"Missing columns: {', '.join(needed)}")
    if not checked.rubrics:
        checked.errors.append(f"There is no column with scores. Its name must be one of {', '.join(names)}")
    if unknown:
        checked.errors.append(f"Unknown columns: {', '.join(unknown)}")
    if twice := sorted({name for name in header if name and header.count(name) > 1}):
        checked.errors.append(f"Columns that are there twice: {', '.join(twice)}")
    if checked.errors:
        return checked

    seen: dict[str, int] = {}
    for number, cells in enumerate(table[1:], 2):
        row = {name: cell for name, cell in zip(header, cells) if name}
        problems: list[str] = []
        if any(cells[len(header):]) or any(cell for name, cell in zip(header, cells) if not name):
            problems.append("there is text in a column without a name")
        given = {name: row.get(name, "") for name in names if row.get(name)}
        if not given and not problems:
            continue   # No opinion
        museum_id, name = row.get("museum_id", ""), row.get("museum_name", "")
        museum = museums.get(museum_id)
        if not museum:
            problems.append(f'no museum has the ID "{museum_id}"')
        else:
            known_as = {plain(other) for other in (museum["museum_name"], *(museum.get("alternate_names") or [])) if other}
            if plain(name) not in known_as:
                problems.append(f'the name "{name}" does not fit the ID, which is for {museum["museum_name"]}')
            if not is_art(museum):
                problems.append("this is not an art museum, and only those get scores")
            if museum_id in seen:
                problems.append(f"this museum is also in row {seen[museum_id]}")
            seen.setdefault(museum_id, number)
        scores = {}
        for score, value in given.items():
            scores[score] = read_score(score, value)
            if scores[score] is None:
                problems.append(f'{score} is "{value}", and it must be {allowed(score)}')
        problems += [problem for column in WHY if (problem := check_words(column, row.get(column, ""), WHY[column]))]
        checked.errors += [f"Row {number}, {name or museum_id}: {problem}" for problem in problems]
        if not problems:
            checked.rows.append(Row(museum_id, scores, row["reason"], row["source"], row.get("saved_on", ""), row.get("rules", "")))
    if not checked.rows and not checked.errors:
        checked.errors.append('The file has no scores. To take back what a user gave, use "remove"')
    return checked


# --- The saved files ---

def read_saved(museums: dict[str, dict], directory: Path = SAVED_DIR) -> tuple[dict[str, list[Row]], list[str]]:
    """What every user gave, with one score in each row. A file changed by hand is checked like a new one."""
    users, errors, names = {}, [], every_score()
    for path in sorted((path for path in directory.rglob("*.csv") if path != directory / CHOICES), key=lambda path: (len(path.parent.name), path.parent.name, path.name)):
        user, name = path.parent.name, path.relative_to(directory).as_posix()
        if path.parent.parent != directory or not USER.fullmatch(user) or path.stem not in names:
            errors.append(f"{name}: the name must be a user and a rubric, such as user-1/hat_strength.csv")
            continue
        checked = check_file(path.read_bytes(), museums, names)
        if checked.rubrics != (path.stem,):
            checked.errors.append(f"it must have scores for {path.stem} only")
        for row in checked.rows:
            try:
                date.fromisoformat(row.saved_on)
            except ValueError:
                checked.errors.append(f'{row.museum_id}: saved_on is "{row.saved_on}", and it must be a date such as 2027-01-31')
            if not rules.VERSION.fullmatch(row.rules):
                checked.errors.append(f'{row.museum_id}: rules is "{row.rules}", and it must be the version of the rubric, such as 2027-01-31')
        users.setdefault(user, []).extend(checked.rows)
        errors += [f"{name}: {error}" for error in checked.errors]
    return users, errors


def read_choices(directory: Path = SAVED_DIR) -> tuple[dict[tuple[str, str], str], list[str]]:
    """Whose score the owner chose, by museum and score."""
    path, names = directory / CHOICES, every_score()
    if not path.exists():
        return {}, []
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    wrong = [f"{CHOICES}: row {number} is not a museum, a score and a user" for number, row in enumerate(rows, 2)
             if not row.get("museum_id") or row.get("score") not in names or not USER.fullmatch(row.get("user") or "")]
    return ({} if wrong else {(row["museum_id"], row["score"]): row["user"] for row in rows}), wrong


def write_csv(path: Path, columns: tuple[str, ...], rows: list[dict], *, for_excel: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    # Excel needs the mark at the start to read accents
    with path.open("w", encoding="utf-8-sig" if for_excel else "utf-8", newline="") as file:
        writer = csv.DictWriter(file, columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def write_saved(users: dict[str, list[Row]], choices: dict[tuple[str, str], str], museums: dict[str, dict], directory: Path = SAVED_DIR) -> None:
    for user, rows in users.items():
        folder = directory / user
        for rubric in every_score():
            about = sorted((row for row in rows if rubric in row.scores), key=lambda row: row.museum_id)
            if not about:
                (folder / f"{rubric}.csv").unlink(missing_ok=True)
                continue
            write_csv(folder / f"{rubric}.csv", ("museum_id", "museum_name", rubric, *WHY, *ADDED), [
                {"museum_id": row.museum_id, "museum_name": museums[row.museum_id]["museum_name"], rubric: row.scores[rubric],
                 "reason": row.reason, "source": row.source, "saved_on": row.saved_on, "rules": row.rules} for row in about])
        if folder.is_dir() and not any(folder.iterdir()):
            folder.rmdir()
    if choices:
        write_csv(directory / CHOICES, CHOICE_COLUMNS, [dict(zip(CHOICE_COLUMNS, (*key, user))) for key, user in sorted(choices.items())])
    else:
        (directory / CHOICES).unlink(missing_ok=True)


def one_score_each(rows: list[Row]) -> list[Row]:
    return [Row(row.museum_id, {name: value}, row.reason, row.source, row.saved_on, row.rules) for row in rows for name, value in row.scores.items()]


def versions() -> dict[str, str]:
    """The version of every rubric now."""
    return {name: rubric["version"] for name, rubric in {**rules.load_rubrics(), **user_rubrics()}.items()}


def with_dates(rows: list[Row], earlier: list[Row], today: str) -> list[Row]:
    """A row that did not change keeps its date and the version of its rules: we do not know that the user looked at the museum again. Each
    row has one score."""
    now = versions()
    known = {(row.museum_id, *row.scores): row for row in earlier}
    for row in rows:
        old = known.get((row.museum_id, *row.scores))
        same = old and (old.scores, old.reason, old.source) == (row.scores, row.reason, row.source)
        row.saved_on, row.rules = (old.saved_on, old.rules) if same else (today, now[next(iter(row.scores))])
    return rows


# --- From the saved files to the museum records ---

def combine(users: dict[str, list[Row]], choices: dict[tuple[str, str], str], extras: Optional[dict[str, dict]] = None) -> tuple[dict[str, dict], list[Conflict]]:
    """The fields of each museum, and where users disagree. `extras` are the rubrics by users. The scores of a retired one stay in the
    saved files and are not in the records."""
    extras = user_rubrics() if extras is None else extras
    names = (*SCORES, *(name for name, rubric in extras.items() if not rubric["retired"]))
    given: dict[str, list[tuple[str, Row]]] = {}
    for user, rows in users.items():
        for row in rows:
            if row.scores.keys() <= set(names):
                given.setdefault(row.museum_id, []).append((user, row))
    fields, conflicts = {}, []
    for museum_id, all_given in given.items():
        counts, entries, extra = {}, [], {}
        for name in names:
            about = [(user, row, {"by": user, "on": row.saved_on, "reason": row.reason, "source": row.source, "rules": row.rules})
                     for user, row in all_given if name in row.scores]
            if not about:
                continue
            values = {user: row.scores[name] for user, row, _ in about}
            score = next(iter(values.values()))
            if len(set(values.values())) > 1:
                chosen = choices.get((museum_id, name))
                chosen = chosen if chosen in values else None
                conflicts.append(Conflict(museum_id, name, values, chosen))
                score = values[chosen] if chosen else None
            if is_extra(name):
                extra[name] = {**({} if score is None else {"score": score}), "given": [{**entry, "score": row.scores[name]} for _, row, entry in about]}
                continue
            if score is not None:
                counts[name] = score
            for _, row, entry in about:
                # Scores with the same reason and source are shown together
                same = next((other for other in entries if {key: other[key] for key in entry} == entry), None)
                if same:
                    same["scores"][name] = row.scores[name]
                else:
                    entries.append({**entry, "scores": {name: row.scores[name]}})
        entries.sort(key=lambda entry: list(users).index(entry["by"]))
        fields[museum_id] = {**({"user_scores": counts} if counts else {}), **({"user_scores_given": entries} if entries else {}), **({"extra_scores": extra} if extra else {})}
    return fields, conflicts


def update(museum: dict, fields: dict) -> bool:
    """Put what users gave into a record, or take it away. Returns whether the record changed."""
    if {name: museum[name] for name in FIELDS if name in museum} == fields:
        return False
    before = {name: score_of(museum, name) for name in SCORES}
    had_scores = bool(museum.get("user_scores"))
    for name in FIELDS:
        museum.pop(name, None)
    museum.update(fields)
    if before != {name: score_of(museum, name) for name in SCORES} or had_scores != bool(museum.get("user_scores")):
        rescore(museum)
    museum["updated_at"] = now_utc_iso()
    return True


# --- What would change ---

def extra_score(museum: dict, name: str) -> Any:
    return (museum.get("extra_scores") or {}).get(name, {}).get("score")


def source_of(museum: dict, name: str) -> str:
    if owner_score(museum, name) is not None:
        return "owner"
    if name in (museum.get("user_scores") or {}):
        return "user"
    return "AI" if score_of(museum, name) is not None else "nobody"


def describe(before: dict, after: dict) -> list[str]:
    """One museum: each score that changes, and what a user gave that does not count."""
    lines = []
    for name in SCORES:
        old, new = score_of(before, name), score_of(after, name)
        was, now = source_of(before, name), source_of(after, name)
        if (old, was) != (new, now):
            lines.append(f"{name}: {'none' if old is None else f'{old} ({was})'} -> {'none' if new is None else f'{new} ({now})'}")
        elif now == "owner" and any(name in entry["scores"] for entry in after.get("user_scores_given", [])):
            lines.append(f"{name}: stays {new}, because the owner's score comes first")
    for name in sorted({**(before.get("extra_scores") or {}), **(after.get("extra_scores") or {})}):
        old, new = extra_score(before, name), extra_score(after, name)
        if old != new:
            lines.append(f"{name}: {'none' if old is None else old} -> {'none' if new is None else new}")
    if before.get("priority_score") != after.get("priority_score"):
        lines.append(f"PRIORITY SCORE: {before.get('priority_score') or 'none'} -> {after.get('priority_score') or 'none'}")
    if before.get("outcome_tier") != after.get("outcome_tier"):
        lines.append(f"TIER: {before.get('outcome_tier') or 'none'} -> {after.get('outcome_tier') or 'none'}")
    return lines or ["only the reason, the source or the user changes"]


def load_states() -> dict[Path, dict]:
    return {path: json.loads(path.read_text(encoding="utf-8")) for path in sorted(STATES_DIR.glob("*.json"))}


def finish(states: dict[Path, dict], users: dict[str, list[Row]], choices: dict[tuple[str, str], str], save: bool, extras: Optional[dict[str, dict]] = None) -> int:
    """Show what these files change, and save it when asked."""
    fields, conflicts = combine(users, choices, extras)
    museums = {museum["museum_id"]: museum for data in states.values() for museum in data["museums"]}
    changed_files, changed, first, gone = [], 0, 0, 0
    for path, data in states.items():
        file_changed = False
        for museum in data["museums"]:
            before = dict(museum)
            if not update(museum, fields.get(museum["museum_id"], {})):
                continue
            file_changed, changed = True, changed + 1
            first += before.get("priority_score") is None and museum.get("priority_score") is not None
            gone += before.get("priority_score") is not None and museum.get("priority_score") is None
            print(f"\n{museum['museum_name']}, {museum.get('city')} ({museum['museum_id']})")
            print("\n".join(f"  {line}" for line in describe(before, museum)))
        if file_changed:
            data["updated_at"] = now_utc_iso()
            changed_files.append(path)

    for conflict in conflicts:
        museum = museums[conflict.museum_id]
        said = ", ".join(f"{user} says {value}" for user, value in conflict.given.items())
        if conflict.chosen:
            result = f"you chose {conflict.chosen}"
        elif not is_extra(conflict.score) and owner_score(museum, conflict.score) is not None:
            result = "the owner's score counts, so there is nothing to choose"
        else:
            result = f"none counts. To choose: choose {conflict.museum_id} {conflict.score} USER --save"
        print(f"\n[{'OK' if conflict.chosen else 'WARNING'}] Users disagree on {museum['museum_name']}, {conflict.score}: {said}; {result}")

    print(f"\n{changed} museums change. {first} get a first priority score, and {gone} lose theirs.")
    if not save:
        print("[OK] Nothing is saved. Add --save to save it.")
        return 0
    # The files first: when something stops this, "apply --save" finishes the work
    write_saved(users, choices, museums)
    for path in changed_files:
        path.write_text(json.dumps(states[path], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Saved {len(changed_files)} state files")
    return rebuild() if changed_files else 0


def rebuild() -> int:
    """Check the records, and make the lists that copy from them."""
    index = PROJECT_ROOT / "data" / "index"
    enriched = {path: path.read_bytes() for path in (index / "all-museums-enriched.json", index / "tour-planning-scores.json")}
    for script in ("validation/validate-json.py", "builders/build-index.py", "builders/build-enriched-index.py", "builders/build-progress.py"):
        done = subprocess.run([sys.executable, str(PROJECT_ROOT / "scripts" / script)], cwd=PROJECT_ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if done.returncode:
            print(f"[ERROR] {script} failed\n{done.stdout[-1500:]}{done.stderr[-1500:]}")
            return 1
        print(f"[OK] {script}")
    # The enriched index also needs working files that are not in Git
    had, has = (json.loads(content)["scored_museums"] for content in (enriched[index / "all-museums-enriched.json"], (index / "all-museums-enriched.json").read_bytes()))
    if has < had:
        for path, content in enriched.items():
            path.write_bytes(content)
        print(f"[ERROR] The scores are saved, but the enriched index is still the old one: {had - has} museums would lose details, because "
              "data/states/*/m_*/cache/ is not on this computer. Run build-enriched-index.py where it is")
        return 1
    print("[OK] The site shows this after the next push to main.")
    return 0


def instructions(file: str, names: tuple[str, ...], museums: dict[str, dict]) -> str:
    """The instructions for a user: the same rules that a language model gets, with a museum as an example for each step."""
    parts = [INTRODUCTION.format(file=file, more="" if all(is_extra(name) for name in names) else FIRST_PRIORITY_SCORE)]
    for name, rubric in {**rules.load_rubrics(), **user_rubrics()}.items():
        if name not in names:
            continue
        who = "scored by the owner of the site" if not is_extra(name) else f"chosen by {maker(rubric)}, who made these rules"
        examples = [f"{step['value']} — {museums[step['example']]['museum_name']}, {museums[step['example']]['city']}" for step in rubric["steps"] if step.get("example") in museums]
        title = f"{rubric['name']}\n" if is_extra(name) else ""
        parts.append(title + rules.as_text(rubric) + ("\n" + "\n".join((f"Examples, {who}:", *examples)) + "\n" if examples else "") + "\n")
    return "".join(parts).rstrip() + "\n"


def maker(rubric: dict) -> str:
    return "the owner of the site" if rubric["made_by"] == "owner" else rubric["made_by"]


def make_template(museums: dict[str, dict], out: Path, state: Optional[str], everything: bool, states: dict[Path, dict], rubric: Optional[str] = None) -> int:
    rubrics = (rubric,) if rubric else SCORES
    chosen = [museum for path, data in states.items() if not state or path.stem.upper() == state.upper() for museum in data["museums"]
              if is_art(museum) and museum.get("status") != "closed"
              and (everything or any(is_extra(name) or owner_score(museum, name) is None for name in rubrics))]
    if not chosen:
        print("[ERROR] No museums for this template")
        return 1
    table, text = (f"{rubric}.csv", f"how-to-score-{rubric}.txt") if rubric else ("museum-scores.csv", "how-to-score.txt")
    if existing := [name for name in (table, text) if (out / name).exists()]:
        print(f"[ERROR] {out} already has {' and '.join(existing)}. Choose another folder, because a file can have someone's scores")
        return 1
    chosen.sort(key=lambda museum: (museum["state_province"], museum.get("city") or "", museum["museum_name"]))
    write_csv(out / table, (*ABOUT, *rubrics, *WHY), [
        {"museum_id": m["museum_id"], "museum_name": m["museum_name"], "city": m.get("city"), "state": m["state_province"]} for m in chosen], for_excel=True)
    (out / text).write_text(instructions(table, rubrics, museums), encoding="utf-8-sig")
    print(f"[OK] {len(chosen)} museums in {out / table}, and the instructions in {out / text}")
    return 0


def user_label(text: str) -> str:
    if not USER.fullmatch(text):
        raise argparse.ArgumentTypeError("use user-1, user-2 and so on, never a name: the file is public")
    return text


def main(arguments: Optional[list[str]] = None) -> int:
    try:
        extras = user_rubrics()
    except ValueError as error:
        print(f"[ERROR] {error}")
        return 1
    every = (*SCORES, *extras)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    template = commands.add_parser("template", help="make the file and the instructions for a user")
    template.add_argument("--out", type=Path, required=True, help="a folder")
    template.add_argument("--rubric", choices=every, help="only this score. Without it, the seven of the priority score")
    template.add_argument("--state", help="only this state, such as CA")
    template.add_argument("--all", action="store_true", help="also museums that the owner scored")
    load = commands.add_parser("load", help="check a file from a user, and save it with --save")
    load.add_argument("file", type=Path)
    load.add_argument("--user", type=user_label, required=True)
    remove = commands.add_parser("remove", help="take back what a user gave")
    remove.add_argument("user", type=user_label)
    remove.add_argument("--museum", help="only this museum ID")
    remove.add_argument("--rubric", choices=every, help="only this score")
    choose = commands.add_parser("choose", help="choose whose score counts when users disagree")
    choose.add_argument("museum")
    choose.add_argument("score", choices=every)
    choose.add_argument("user", type=user_label)
    apply = commands.add_parser("apply", help="use the saved files again, after changing them by hand")
    for command in (load, remove, choose, apply):
        command.add_argument("--save", action="store_true", help="save it. Without this, nothing changes")
    args = parser.parse_args(arguments)

    retired = [name for name, rubric in extras.items() if rubric["retired"]]
    if args.command == "template" and args.rubric in retired:
        print(f"[ERROR] {args.rubric} is retired. Bring it back first, with phase1_94_user_rubrics.py restore")
        return 1

    states = load_states()
    museums = {museum["museum_id"]: museum for data in states.values() for museum in data["museums"]}
    if args.command == "template":
        return make_template(museums, args.out, args.state, args.all, states, args.rubric)

    users, errors = read_saved(museums)
    choices, wrong = read_choices()
    errors += wrong
    if args.command == "load":
        if not args.file.is_file():
            errors.append(f"There is no file {args.file}")
        else:
            checked = check_file(args.file.read_bytes(), museums)
            errors += checked.errors
            errors += [f"{name} is retired, so it takes no scores. Bring it back first, with phase1_94_user_rubrics.py restore" for name in checked.rubrics if name in retired]
            print(f"{len(checked.rows)} museums with scores, {len(checked.errors)} errors")
            # A new file replaces the old ones of this user on the same rubrics, also when these have errors
            errors = [error for error in errors if not error.startswith(tuple(f"{args.user}/{name}.csv: " for name in checked.rubrics))]
            earlier = users.get(args.user, [])
            stay = [row for row in earlier if not row.scores.keys() & set(checked.rubrics)]
            print(f"It replaces what {args.user} gave on: {', '.join(checked.rubrics)}" + (f". {len(stay)} scores on other rubrics stay" if stay else ""))
            users[args.user] = stay + with_dates(one_score_each(checked.rows), earlier, date.today().isoformat())
    elif args.command == "remove":
        rows = users.get(args.user, [])
        users[args.user] = [row for row in rows if (args.museum and row.museum_id != args.museum) or (args.rubric and args.rubric not in row.scores)]
        if len(users[args.user]) == len(rows):
            errors.append(f"{args.user} gave no scores{f' for {args.museum}' if args.museum else ''}{f' on {args.rubric}' if args.rubric else ''}")
    elif args.command == "choose":
        _, conflicts = combine(users, choices)
        conflict = next((c for c in conflicts if (c.museum_id, c.score) == (args.museum, args.score)), None)
        if not conflict or args.user not in conflict.given:
            errors.append(f"{args.user} is not one of several users who disagree on {args.score} of {args.museum}")
        choices[(args.museum, args.score)] = args.user

    if errors:
        print("\n".join(f"[ERROR] {error}" for error in errors))
        print("Nothing is saved.")
        return 1
    return finish(states, users, choices, args.save)


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
