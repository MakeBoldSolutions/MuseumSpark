#!/usr/bin/env python3
"""Phase 1.96: Score suggestions from a small language model on this computer.

For art museums without a priority score, the model answers small questions and fixed rules turn the answers into scores
(museum_questions.py). They are only suggestions: the owner accepts or refuses each museum. An accepted score counts as one by AI, after
every score that someone else or another AI gave. A score that the owner changed counts as the owner's.

Suggestions and decisions are in scripts/sources/score-suggestions/. The museum records follow from the decisions, so taking one back brings
the earlier state back.

Usage:
    # Ask the model, which runs in llama-server on this computer. When it stops, run it again: it continues where it was
    python scripts/phases/phase1_96_score_suggestions.py ask

    # Make the list, and fill in "accept" or "refuse" for each museum. Change a score, or empty it to leave it out
    python scripts/phases/phase1_96_score_suggestions.py list --out reports/score-suggestions.csv

    # Check the list, then save it. Museums without a decision wait
    python scripts/phases/phase1_96_score_suggestions.py decide reports/score-suggestions.csv
    python scripts/phases/phase1_96_score_suggestions.py decide reports/score-suggestions.csv --save

    # Take decisions back
    python scripts/phases/phase1_96_score_suggestions.py undo usa-ca-example --save
    python scripts/phases/phase1_96_score_suggestions.py undo --everything --save

    # After changing the decisions by hand
    python scripts/phases/phase1_96_score_suggestions.py apply --save
"""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import io
import json
import sys
import threading
import urllib.error
import urllib.request
from collections import Counter
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.phases import museum_questions as questions  # noqa: E402
from scripts.phases.phase1_95_user_scores import (  # noqa: E402
    SCORES, allowed, describe, load_states, plain, read_score, rebuild, source_of, write_csv,
)
from scripts.phases.phase3_priority import now_utc_iso, rescore, resolve_collection_penalty, resolve_reputation_penalty, score_of  # noqa: E402

SAVED_DIR = PROJECT_ROOT / "scripts" / "sources" / "score-suggestions"
SUGGESTIONS = "suggestions.json"
DECISIONS = "decisions.csv"
DECISION_COLUMNS = ("museum_id", "museum_name", "decision", *SCORES, "changed", "left_out", "decided_on")
LIST_COLUMNS = ("museum_id", "museum_name", "city", "state", "decision", *SCORES, "less_sure", "already_given", "priority_score", "tier",
                "model_says_yes", "page")
PAGE = "https://museum.makeboldspark.com/museums/"
LARGEST_FILE = 2_000_000


@dataclass
class Decision:
    """What the owner decided about one museum."""
    museum_id: str
    accepted: bool
    scores: dict[str, Any] = field(default_factory=dict)
    changed: list[str] = field(default_factory=list)    # The owner gave these, not the model
    left_out: list[str] = field(default_factory=list)   # The model suggested these, and the owner did not want them
    on: str = ""


# --- Which museums, and which of their scores ---

def without_suggestions(museum: dict) -> dict:
    """The museum as it would be when no suggestion was accepted."""
    if "suggested_scores" not in museum:
        return dict(museum)
    other = {name: value for name, value in museum.items() if name != "suggested_scores"}
    rescore(other)
    return other


def current(museum: dict, name: str) -> Any:
    """The score from everyone else. Older records have a level as a number, and that counts too."""
    if name == "reputation_level":
        return resolve_reputation_penalty(museum)[0]
    if name == "collection_level":
        return resolve_collection_penalty(museum)[0]
    return score_of(museum, name)


def offered(museum: dict, suggested: dict[str, Any]) -> dict[str, Any]:
    """The suggested scores that nobody gave yet."""
    before = without_suggestions(museum)
    return {name: value for name, value in suggested.items() if current(before, name) is None}


def why_not(museum: dict) -> Optional[str]:
    """Why a museum gets no suggestion, or None when it does."""
    if museum.get("primary_domain") != "Art":
        return "not an art museum"
    if museum.get("status") == "closed":
        return "closed"
    if without_suggestions(museum).get("priority_score") is not None:
        return "has a priority score"
    if len(questions.text_of(museum)) <= questions.SHORTEST_TEXT:
        return "too little text"
    return None


# --- The saved files ---

def read_suggestions(directory: Path) -> dict[str, dict]:
    path = directory / SUGGESTIONS
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if (data["model"], data["rules"]) != (questions.MODEL, questions.load_rules()["version"]):
        raise SystemExit(f"[ERROR] {SUGGESTIONS} was made with another model or other rules. Move it away and ask again")
    return data["museums"]


def write_suggestions(directory: Path, museums: dict[str, dict]) -> None:
    lines = ",\n".join(f"{json.dumps(museum_id)}: {json.dumps(entry)}" for museum_id, entry in sorted(museums.items()))
    head = f'"model": {json.dumps(questions.MODEL)},\n"rules": {json.dumps(questions.load_rules()["version"])}'
    directory.mkdir(parents=True, exist_ok=True)
    new = directory / f"{SUGGESTIONS}.new"   # So that stopping halfway never leaves half a file
    new.write_text(f'{{\n{head},\n"museums": {{\n{lines}\n}}\n}}\n', encoding="utf-8", newline="\n")
    new.replace(directory / SUGGESTIONS)


def read_scores(row: dict[str, str]) -> tuple[dict[str, Any], list[str]]:
    scores, problems = {}, []
    for name in SCORES:
        if text := (row.get(name) or "").strip():
            scores[name] = read_score(name, text)
            if scores[name] is None:
                problems.append(f'{name} is "{text}", and it must be {allowed(name)}')
    return scores, problems


def read_decisions(museums: dict[str, dict], directory: Path) -> tuple[dict[str, Decision], list[str]]:
    path = directory / DECISIONS
    if not path.exists():
        return {}, []
    decisions, errors = {}, []
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            museum_id = row.get("museum_id") or ""
            scores, problems = read_scores(row)
            changed, left_out = (row.get("changed") or "").split(), (row.get("left_out") or "").split()
            if museum_id not in museums:
                problems.append("no museum has this ID any more. Correct the ID or delete the row, then run apply --save")
            if museum_id in decisions:
                problems.append("this museum is there twice")
            if row.get("decision") not in ("accept", "refuse"):
                problems.append("the decision must be accept or refuse")
            if not set(changed) <= set(scores) or not set(left_out) <= set(SCORES):
                problems.append("changed and left_out must be names of scores")
            try:
                date.fromisoformat(row.get("decided_on") or "")
            except ValueError:
                problems.append("decided_on must be a date such as 2027-01-31")
            errors += [f"{DECISIONS}, {museum_id}: {problem}" for problem in problems]
            decisions[museum_id] = Decision(museum_id, row.get("decision") == "accept", scores, changed, left_out, row.get("decided_on") or "")
    return decisions, errors


def write_decisions(directory: Path, decisions: dict[str, Decision], museums: dict[str, dict]) -> None:
    if not decisions:
        (directory / DECISIONS).unlink(missing_ok=True)
        return
    write_csv(directory / DECISIONS, DECISION_COLUMNS, [
        {"museum_id": d.museum_id, "museum_name": museums[d.museum_id]["museum_name"], "decision": "accept" if d.accepted else "refuse", **d.scores,
         "changed": " ".join(d.changed), "left_out": " ".join(d.left_out), "decided_on": d.on}
        for _, d in sorted(decisions.items())])


# --- Asking the model ---

def check_model(server: str) -> Optional[str]:
    """What is wrong with the server, or None. Only the tested model may answer."""
    try:
        with urllib.request.urlopen(f"{server}/v1/models", timeout=10) as response:
            facts = json.load(response)["data"][0].get("meta") or {}
    except (urllib.error.URLError, OSError, ValueError, KeyError, IndexError) as error:
        return f"llama-server does not answer on {server}: {error}"
    if any(facts.get(name) != value for name, value in questions.MODEL_SIZE.items()):
        return f"The server runs another model than {questions.MODEL}, and only that one passed the test"
    return None


def ask_all(museums: list[dict], known: dict[str, dict], server: str, directory: Path) -> None:
    rules, lock, todo = questions.load_rules(), threading.Lock(), iter(museums)
    total, done = len(museums), 0

    def work(slot: int) -> None:
        nonlocal done
        while True:
            with lock:
                museum = next(todo, None)
            if museum is None:
                return
            answers = {name: questions.ask(server, slot, museum, name) for name in questions.QUESTIONS}
            paintings = museum.get("art_from_paintings") or {}
            scores, less_sure = questions.scores_from(answers, paintings, rules)
            with lock:
                known[museum["museum_id"]] = {"on": date.today().isoformat(), "scores": scores, "less_sure": less_sure, "answers": answers, "paintings": paintings}
                write_suggestions(directory, known)
                done += 1
                if done % 10 == 0 or done == total:
                    print(f"{done} of {total} museums", flush=True)

    with concurrent.futures.ThreadPoolExecutor(questions.SLOTS) as pool:
        for job in [pool.submit(work, slot) for slot in range(questions.SLOTS)]:
            job.result()


# --- The list for the owner ---

def list_row(museum: dict, entry: dict, decision: Optional[Decision]) -> dict[str, Any]:
    before = without_suggestions(museum)
    new = offered(museum, entry["scores"])
    preview = {**before, "suggested_scores": {"by_ai": new}}
    rescore(preview)
    yes = sorted((q for q, chance in entry["answers"].items() if chance >= 0.5), key=lambda q: -entry["answers"][q])
    already = [f"{name}: {current(before, name)} ({'AI' if source_of(before, name) == 'nobody' else source_of(before, name)})"
               for name in SCORES if current(before, name) is not None]
    return {
        "museum_id": museum["museum_id"], "museum_name": museum["museum_name"], "city": museum.get("city"), "state": museum["state_province"],
        "decision": "" if decision is None else "accept" if decision.accepted else "refuse",
        **(decision.scores if decision and decision.accepted else new), "less_sure": ", ".join(name for name in entry["less_sure"] if name in new),
        "already_given": ", ".join(already), "priority_score": preview.get("priority_score"), "tier": preview.get("outcome_tier"),
        "model_says_yes": ", ".join(questions.SHORT[q] for q in yes), "page": PAGE + museum["museum_id"]}


def make_list(museums: dict[str, dict], known: dict[str, dict], decisions: dict[str, Decision], out: Path, everything: bool) -> int:
    chosen = [m for m in museums.values() if m["museum_id"] in known and not why_not(m) and (everything or m["museum_id"] not in decisions)]
    if not chosen:
        print("[ERROR] No museums for the list. Ask the model first, or add --all for museums that you decided about")
        return 1
    if out.exists():
        print(f"[ERROR] {out} is already there, and it can have decisions. Choose another name")
        return 1
    rows = [list_row(m, known[m["museum_id"]], decisions.get(m["museum_id"])) for m in chosen]
    rows.sort(key=lambda row: (row["priority_score"], row["museum_name"]))   # The most promising first
    write_csv(out, LIST_COLUMNS, rows, for_excel=True)
    left = Counter(reason for m in museums.values() if m.get("primary_domain") == "Art" and (reason := why_not(m)))
    waiting = sum(not why_not(m) and m["museum_id"] not in known for m in museums.values())
    print(f"[OK] {len(rows)} museums in {out}, the best first")
    print(f"Art museums that are not in it: {', '.join(f'{number} {reason}' for reason, number in left.most_common())}, {waiting} not asked yet, "
          f"{0 if everything else sum(m['museum_id'] in decisions and not why_not(m) for m in museums.values())} decided")
    print("These are rough. In the test, 56% of museums got the owner's tier. Less sure scores were further from the owner's.")
    return 0


def check_list(content: bytes, museums: dict[str, dict], known: dict[str, dict], today: str) -> tuple[dict[str, Decision], int, list[str]]:
    """The decisions in the owner's list, how many museums have none, and what is wrong."""
    if len(content) > LARGEST_FILE:
        return {}, 0, ["The file is too large"]
    try:
        reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig"), newline=""), strict=True)
        rows = list(reader)
    except (UnicodeDecodeError, csv.Error) as error:
        return {}, 0, [f'The file cannot be read. In Excel, save it as "CSV UTF-8" ({error})']
    if missing := [name for name in ("museum_id", "museum_name", "decision", *SCORES) if name not in (reader.fieldnames or [])]:
        return {}, 0, [f"Missing columns: {', '.join(missing)}"]
    decisions, waiting, errors, seen = {}, 0, [], set()
    for number, row in enumerate(rows, 2):
        museum_id, word = (row["museum_id"] or "").strip(), (row["decision"] or "").strip().lower()
        if not word:
            waiting += bool(museum_id)
            continue
        scores, problems = read_scores(row)
        museum, entry = museums.get(museum_id), known.get(museum_id)
        if word not in ("accept", "refuse"):
            problems.append(f'the decision is "{word}", and it must be accept, refuse or empty')
        if museum_id in seen:
            problems.append("this museum is there twice")
        seen.add(museum_id)
        if not museum or not entry:
            problems.append(f'there is no suggestion for "{museum_id}"')
        elif plain(row["museum_name"] or "") != plain(museum["museum_name"]):
            problems.append(f'the name "{row["museum_name"]}" does not fit the ID, which is for {museum["museum_name"]}')
        elif word == "accept" and not scores:
            problems.append("it is accepted without any score. Use refuse")
        if problems:
            errors += [f"Row {number}, {row['museum_name'] or museum_id}: {problem}" for problem in problems]
            continue
        new = offered(museum, entry["scores"])
        if word == "refuse":
            decisions[museum_id] = Decision(museum_id, False, left_out=list(new), on=today)
        else:
            decisions[museum_id] = Decision(museum_id, True, scores, [n for n, value in scores.items() if new.get(n) != value], [n for n in new if n not in scores], today)
    if not decisions and not errors:
        errors.append("The file has no decisions")
    return decisions, waiting, errors


# --- From the decisions to the museum records ---

def record_of(decision: Optional[Decision]) -> Optional[dict]:
    """What a museum record keeps. A refused museum keeps nothing."""
    if not decision or not decision.accepted:
        return None
    by_ai = {name: value for name, value in decision.scores.items() if name not in decision.changed}
    by_owner = {name: value for name, value in decision.scores.items() if name in decision.changed}
    return {"model": questions.MODEL, "rules": questions.load_rules()["version"], "on": decision.on,
            **({"by_ai": by_ai} if by_ai else {}), **({"by_owner": by_owner} if by_owner else {})}


def update(museum: dict, record: Optional[dict]) -> bool:
    if museum.get("suggested_scores") == record:
        return False
    museum.pop("suggested_scores", None)
    if record:
        museum["suggested_scores"] = record
    rescore(museum)
    museum["updated_at"] = now_utc_iso()
    return True


def report(decisions: dict[str, Decision]) -> str:
    """How often the model was right, for each score."""
    lines = [f"Decisions: {sum(d.accepted for d in decisions.values())} accepted, {sum(not d.accepted for d in decisions.values())} refused",
             f"{'':30}{'as suggested':>14}{'changed':>9}{'left out':>10}"]
    for name in SCORES:
        kept = sum(name in d.scores and name not in d.changed for d in decisions.values())
        lines.append(f"{name:30}{kept:>14}{sum(name in d.changed for d in decisions.values()):>9}{sum(name in d.left_out for d in decisions.values()):>10}")
    return "\n".join(lines)


def finish(states: dict[Path, dict], museums: dict[str, dict], decisions: dict[str, Decision], directory: Path, save: bool) -> int:
    changed_files, changed, first, gone = [], 0, 0, 0
    for path, data in states.items():
        file_changed = False
        for museum in data["museums"]:
            before = dict(museum)
            if not update(museum, record_of(decisions.get(museum["museum_id"]))):
                continue
            file_changed, changed = True, changed + 1
            first += before.get("priority_score") is None and museum.get("priority_score") is not None
            gone += before.get("priority_score") is not None and museum.get("priority_score") is None
            print(f"\n{museum['museum_name']}, {museum.get('city')} ({museum['museum_id']})")
            print("\n".join(f"  {line}" for line in describe(before, museum)))
        if file_changed:
            data["updated_at"] = now_utc_iso()
            changed_files.append(path)
    print(f"\n{changed} museums change. {first} get a first priority score, and {gone} lose theirs.\n{report(decisions)}")
    if not save:
        print("[OK] Nothing is saved. Add --save to save it.")
        return 0
    # The decisions first: when something stops this, "apply --save" finishes the work
    write_decisions(directory, decisions, museums)
    for path in changed_files:
        path.write_text(json.dumps(states[path], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Saved {len(changed_files)} state files")
    return rebuild() if changed_files else 0


def main(arguments: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    asking = commands.add_parser("ask", help="ask the model about museums that it did not see yet")
    asking.add_argument("--port", type=int, default=8099, help="where llama-server listens on this computer")
    asking.add_argument("--limit", type=int, help="only this many museums")
    listing = commands.add_parser("list", help="make the list to decide in")
    listing.add_argument("--out", type=Path, required=True)
    listing.add_argument("--all", action="store_true", help="also museums that you decided about")
    decide = commands.add_parser("decide", help="check the list, and save it with --save")
    decide.add_argument("file", type=Path)
    undo = commands.add_parser("undo", help="take decisions back")
    which = undo.add_mutually_exclusive_group(required=True)
    which.add_argument("museum", nargs="?")
    which.add_argument("--everything", action="store_true")
    apply = commands.add_parser("apply", help="use the decisions again, after changing them by hand")
    for command in (decide, undo, apply):
        command.add_argument("--save", action="store_true", help="save it. Without this, nothing changes")
    args = parser.parse_args(arguments)

    states = load_states()
    museums = {museum["museum_id"]: museum for data in states.values() for museum in data["museums"]}
    known = read_suggestions(SAVED_DIR)
    if args.command == "ask":
        todo = [m for m in museums.values() if not why_not(m) and m["museum_id"] not in known][:args.limit]
        if not todo:
            print("[OK] No museum is waiting for a suggestion")
            return 0
        server = f"http://127.0.0.1:{args.port}"
        if problem := check_model(server):
            print(f"[ERROR] {problem}")
            return 1
        print(f"Asking about {len(todo)} museums. Stopping is safe")
        ask_all(todo, known, server, SAVED_DIR)
        return 0

    decisions, errors = read_decisions(museums, SAVED_DIR)
    if args.command == "decide":
        if not args.file.is_file():
            errors.append(f"There is no file {args.file}")
        else:
            new, waiting, wrong = check_list(args.file.read_bytes(), museums, known, date.today().isoformat())
            errors += wrong
            for museum_id, decision in new.items():
                old = decisions.get(museum_id)
                if old and (old.accepted, old.scores, old.changed) == (decision.accepted, decision.scores, decision.changed):
                    decision.on = old.on
                decisions[museum_id] = decision
            print(f"{len(new)} decisions, {waiting} museums wait, {len(wrong)} errors")
    elif args.command == "undo":
        if args.everything:
            decisions = {}
        elif decisions.pop(args.museum, None) is None:
            errors.append(f"There is no decision about {args.museum}")
    if errors:
        print("\n".join(f"[ERROR] {error}" for error in errors))
        print("Nothing is saved.")
        return 1
    if args.command == "list":
        return make_list(museums, known, decisions, args.out, args.all)
    return finish(states, museums, decisions, SAVED_DIR, args.save)


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
