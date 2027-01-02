#!/usr/bin/env python3
"""Phase 1.94: Rubrics that users make.

A rubric has the rules for one score, from 0 to 5. A user writes the rules in a CSV form and sends it to the owner. This script checks the
form, shows what would change, and saves it only with --save. Nobody has to change code for a new rubric. Users then score museums on it with
phase1_95_user_scores.py, as on the first seven.

Saved rubrics are in data/rubrics/users/. They are public, so the user who made one is only "user-1", "user-2" and so on. They never go into
the prompt of a language model, and their scores never change a priority score.

Usage:
    # Make the form to send to a user, with the instructions. With --rubric it has the rules of that rubric, to change them
    python scripts/phases/phase1_94_user_rubrics.py template --out reports/for-users
    python scripts/phases/phase1_94_user_rubrics.py template --out reports/for-users --rubric extra_gardens

    # Check a form, then save it. An ID that is there already means that this user changes that rubric
    python scripts/phases/phase1_94_user_rubrics.py load path/to/form.csv --rubric extra_gardens --user user-1
    python scripts/phases/phase1_94_user_rubrics.py load path/to/form.csv --rubric extra_gardens --user user-1 --save

    # See all of them
    python scripts/phases/phase1_94_user_rubrics.py list

    # Take one off the site and keep its scores, or bring it back
    python scripts/phases/phase1_94_user_rubrics.py retire extra_gardens --save
    python scripts/phases/phase1_94_user_rubrics.py restore extra_gardens --save

    # Delete one that has no scores
    python scripts/phases/phase1_94_user_rubrics.py remove extra_gardens --save
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path
from typing import Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.phases import phase1_95_user_scores as scores  # noqa: E402
from scripts.phases import rubrics as rules  # noqa: E402

COLUMNS = ("part", "name", "text", "example")
ABOUT = ("measures", "counts", "does not count")
PARTS = (*ABOUT, *(str(step) for step in rules.STEPS))
SHOWN = {"counts": "What counts: ", "does not count": "What does NOT count: "}
LONGEST = {"name": 60, "step": 40, "text": 600}

FORM, HOW_TO = "new-rubric.csv", "how-to-make-a-rubric.txt"
INSTRUCTIONS = """HOW TO MAKE A RUBRIC

A rubric has the rules for one score, from 0 to 5, such as "Gardens and sculpture outdoors". With good rules, two people who know
the same museum give it the same score.

Fill in {file}. Each row is one part:

- measures: write the name of the score in the column "name", and in "text" what the score measures
- counts: in "text", what counts. Leave "name" empty
- does not count: in "text", what people could think of and does not count. You may leave this row empty
- 5 to 0: each step has a short name, such as "Outstanding", and in "text" what a museum must have for it. 0 means that the museum has none of it

Good to know:

- In "example" you can put the ID of an art museum that fits the step: the last part of the address of its page here
- Write about what people can see or check, such as "at least 20 sculptures outdoors". "Beautiful" is different for everyone
- If one of the scores on https://museum.makeboldspark.com/roadmap/scoring already covers it, you do not need a new one
- Everything in the file becomes public, but not your name. Leave out names of people, email addresses and anything else that is private
- Do not change the column "part". In Excel, save the file as "CSV UTF-8"
"""


def read_form(content: bytes, rubric_id: str, museums: dict[str, dict]) -> tuple[Optional[dict], list[str]]:
    """The rules in a form, or everything that is wrong with it."""
    table, problem = scores.read_table(content)
    if problem:
        return None, [problem]
    table = [cells for cells in table if any(cells)]
    if not table or tuple(name for name in table[0] if name) != COLUMNS or any(any(cells[len(COLUMNS):]) for cells in table):
        return None, [f"The columns must be {', '.join(COLUMNS)}, and nothing else"]
    errors: list[str] = []
    found: dict[str, dict[str, str]] = {}
    for cells in table[1:]:
        row = dict(zip(COLUMNS, [*cells, *[""] * len(COLUMNS)]))
        part = row["part"].lower()
        if part not in PARTS:
            errors.append(f'"{row["part"]}" is not a part. The parts are {", ".join(PARTS)}')
        elif part in found:
            errors.append(f"{part}: this part is there twice")
        else:
            found[part] = row
    for part in PARTS:
        row = found.get(part, dict.fromkeys(COLUMNS, ""))
        named = part not in SHOWN
        if part == "does not count" and not any(row[name] for name in COLUMNS[1:]):
            continue
        for column, longest in (("name", LONGEST["name" if part in ABOUT else "step"]), ("text", LONGEST["text"])):
            if column == "text" or named:
                if problem := scores.check_words(column, row[column], longest):
                    errors.append(f"{part}: {problem}")
            elif row[column]:
                errors.append(f"{part}: name must be empty")
        if example := row["example"]:
            if part in ABOUT:
                errors.append(f"{part}: only a step has an example")
            elif example not in museums:
                errors.append(f'{part}: no museum has the ID "{example}"')
            elif not scores.is_art(museums[example]):
                errors.append(f"{part}: {museums[example]['museum_name']} is not an art museum, and only those get scores")
    if errors:
        return None, errors
    about = [SHOWN.get(part, "") + found[part]["text"] for part in ABOUT if found.get(part, {}).get("text")]
    steps = [{"value": step, "name": row["name"], "text": row["text"], **({"example": row["example"]} if row["example"] else {})}
             for step in rules.STEPS for row in (found[str(step)],)]
    return {"id": rubric_id, "name": found["measures"]["name"], "about": about, "steps": steps}, []


def rules_of(rubric: dict) -> tuple:
    """What makes older scores older. Another name of the rubric or another example does not."""
    return rubric["about"], [(step["value"], step["name"], step["text"]) for step in rubric["steps"]]


def next_version(earlier: Optional[str], today: str) -> str:
    """Today, with a number when the rules already changed today. Scores from between the two are then older too."""
    if not earlier or not earlier.startswith(today):
        return today
    return f"{today}.{int(earlier[len(today) + 1:] or 1) + 1}"


def may_change(rubric: dict, user: str) -> bool:
    return user in ("owner", rubric["made_by"])


def other_names(rubric_id: str, extras: dict[str, dict]) -> set[str]:
    return {scores.plain(name) for other in (*rules.load_rubrics().values(), *extras.values()) if other["id"] != rubric_id for name in (other["name"], other.get("full_name", "")) if name}


def write_rubric(rubric: dict) -> None:
    rules.USER_RUBRICS_DIR.mkdir(parents=True, exist_ok=True)
    (rules.USER_RUBRICS_DIR / f"{rubric['id']}.json").write_text(json.dumps(rubric, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def make_form(out: Path, rubric: Optional[dict]) -> int:
    form, how_to = (f"{rubric['id']}-rules.csv", f"how-to-change-{rubric['id']}.txt") if rubric else (FORM, HOW_TO)
    if existing := [name for name in (form, how_to) if (out / name).exists()]:
        print(f"[ERROR] {out} already has {' and '.join(existing)}. Choose another folder, because a form can have someone's rules")
        return 1
    rows = {part: dict.fromkeys(COLUMNS, "") | {"part": part} for part in PARTS}
    if rubric:
        for text in rubric["about"]:
            part = next((part for part, start in SHOWN.items() if text.startswith(start)), "measures")
            rows[part]["text"] = text.removeprefix(SHOWN.get(part, ""))
        rows["measures"]["name"] = rubric["name"]
        for step in rubric["steps"]:
            rows[str(step["value"])] |= {name: step.get(name, "") for name in COLUMNS[1:]}
    scores.write_csv(out / form, COLUMNS, list(rows.values()), for_excel=True)
    (out / how_to).write_text(INSTRUCTIONS.format(file=form), encoding="utf-8-sig")
    print(f"[OK] The form is {out / form}, and the instructions are in {out / how_to}")
    return 0


def load_form(args: argparse.Namespace, museums: dict[str, dict], extras: dict[str, dict], given: dict[str, list[scores.Row]]) -> int:
    earlier = extras.get(args.rubric)
    if not args.file.is_file():
        rubric, errors = None, [f"There is no file {args.file}"]
    else:
        rubric, errors = read_form(args.file.read_bytes(), args.rubric, museums)
    if earlier and not may_change(earlier, args.user):
        errors.append(f"{args.rubric} is taken: {earlier['made_by']} made it, and only {earlier['made_by']} or the owner may change it. Choose another ID for a new rubric")
    if rubric and scores.plain(rubric["name"]) in other_names(args.rubric, extras):
        errors.append(f'Another score is already called "{rubric["name"]}"')
    if errors or not rubric:
        print("\n".join(f"[ERROR] {error}" for error in errors))
        print("Nothing is saved.")
        return 1

    changed = not earlier or rules_of(earlier) != rules_of(rubric)
    version = next_version(earlier and earlier["version"], date.today().isoformat()) if changed else earlier["version"]
    rubric = {"id": rubric["id"], "name": rubric["name"], "version": version, "made_by": earlier["made_by"] if earlier else args.user,
              "retired": bool(earlier and earlier["retired"]), "in_priority_score": False, "about": rubric["about"], "steps": rubric["steps"]}
    print(rules.as_text(rubric))
    if rubric == earlier:
        print("Nothing changes: these are the rules that we have.")
        return 0
    count = sum(1 for rows in given.values() for row in rows if args.rubric in row.scores)
    if not earlier:
        print(f'A new rubric, "{rubric["name"]}". The site shows it as made by {rubric["made_by"]}.')
    elif changed:
        print(f"The rules change. {count} scores were given with older rules. They still count, and the site says that they are older.")
    else:
        print("Only the name or an example changes, so no score becomes older.")
    return saved(args, lambda: write_rubric(rubric))


def saved(args: argparse.Namespace, write) -> int:
    if not args.save:
        print("[OK] Nothing is saved. Add --save to save it.")
        return 0
    write()
    print("[OK] Saved. The site shows this after the next push to main.")
    return 0


def show(extras: dict[str, dict], given: dict[str, list[scores.Row]]) -> int:
    for name, rubric in extras.items():
        museums = {row.museum_id for rows in given.values() for row in rows if name in row.scores}
        print(f"{name}: {rubric['name']}, made by {rubric['made_by']}, rules from {rubric['version']}, {len(museums)} museums{', RETIRED' if rubric['retired'] else ''}")
    print(f"[OK] {len(extras)} rubrics by users")
    return 0


def rubric_id(text: str) -> str:
    if not rules.is_rubric_id(text):
        raise argparse.ArgumentTypeError(f"use extra_ and then small letters, digits and single underscores, such as extra_gardens, with at most {rules.LONGEST_ID} characters")
    return text


def maker(text: str) -> str:
    return text if text == "owner" else scores.user_label(text)


def main(arguments: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    template = commands.add_parser("template", help="make the form and the instructions for a user")
    template.add_argument("--out", type=Path, required=True, help="a folder")
    template.add_argument("--rubric", type=rubric_id, help="fill in the rules of this rubric, to change them")
    load = commands.add_parser("load", help="check a form from a user, and save it with --save")
    load.add_argument("file", type=Path)
    load.add_argument("--rubric", type=rubric_id, required=True, help="its ID, such as extra_gardens. It never changes")
    load.add_argument("--user", type=maker, required=True, help="user-1 and so on, or owner")
    commands.add_parser("list", help="every rubric by a user")
    retire = commands.add_parser("retire", help="take a rubric off the site and keep its scores in the files")
    restore = commands.add_parser("restore", help="bring a retired rubric back, with its scores")
    remove = commands.add_parser("remove", help="delete a rubric that has no scores")
    for command in (retire, restore, remove):
        command.add_argument("rubric", type=rubric_id)
    for command in (load, retire, restore, remove):
        command.add_argument("--save", action="store_true", help="save it. Without this, nothing changes")
    args = parser.parse_args(arguments)

    try:
        extras = scores.user_rubrics()
    except ValueError as error:
        print(f"[ERROR] {error}")
        return 1
    if args.command != "load" and getattr(args, "rubric", None) and args.rubric not in extras:
        print(f"[ERROR] There is no rubric {args.rubric}. See them with: list")
        return 1
    if args.command == "template":
        return make_form(args.out, extras.get(args.rubric))

    states = scores.load_states()
    museums = {museum["museum_id"]: museum for data in states.values() for museum in data["museums"]}
    given, errors = scores.read_saved(museums)
    choices, wrong = scores.read_choices()
    if errors + wrong:
        print("\n".join(f"[ERROR] {error}" for error in errors + wrong))
        print("Nothing is saved.")
        return 1
    if args.command == "list":
        return show(extras, given)
    if args.command == "load":
        return load_form(args, museums, extras, given)

    rubric = extras[args.rubric]
    if args.command == "remove":
        if any(args.rubric in row.scores for rows in given.values() for row in rows):
            print(f"[ERROR] {args.rubric} has scores. Retire it, or first take back its scores with phase1_95_user_scores.py remove")
            return 1

        def delete() -> None:
            # A choice between users about it would otherwise name a score that does not exist
            scores.write_saved(given, {key: user for key, user in choices.items() if key[1] != args.rubric}, museums)
            (rules.USER_RUBRICS_DIR / f"{args.rubric}.json").unlink()
        return saved(args, delete)
    retired = args.command == "retire"
    if rubric["retired"] == retired:
        print(f"[ERROR] {args.rubric} is {'already retired' if retired else 'not retired'}")
        return 1
    rubric = {**rubric, "retired": retired}
    if args.save:
        # Before the records: when something stops this, "phase1_95_user_scores.py apply --save" finishes the work
        write_rubric(rubric)
    return scores.finish(states, given, choices, args.save, {**extras, args.rubric: rubric})


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
