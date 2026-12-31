"""A series of small Yes/No questions about one museum. For each answer we keep how sure the model is of Yes, from 0 to 1.

The questions were written by a frontier model for a small one: one subject at a time, in plain words, about things that a description can show.
The museum comes first and the questions after it, so the model reads the museum once. Asking for a letter from A to F did not work:
the small model leaned to the high letters, even for a place without a collection.
The questions are in scripts/phases/museum_questions.py. rules.py turns answers into scores. Usage, from the repository root:

    python .devspark.work/research/local-model-scoring/steps.py tune ANSWERS.json [SERVER]     # the 120 museums for tuning
    python .devspark.work/research/local-model-scoring/steps.py final ANSWERS.json [SERVER]    # the others: once, after the rules are fixed
"""
import concurrent.futures as cf, glob, json, random, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from scripts.phases.museum_questions import QUESTIONS, SLOTS, ask  # noqa: E402
from scripts.phases.phase1_95_user_scores import SCORES  # noqa: E402
from scripts.phases.phase3_priority import PLANNER_FIELD  # noqa: E402

TUNING = 120


def scored_museums():
    """Art museums that the owner scored and that have a description. The order never changes: the first 120 are for tuning."""
    everything = [m for f in sorted(glob.glob(str(ROOT / "data/states/*.json"))) for m in json.load(open(f, encoding="utf-8"))["museums"]]
    found = [m for m in everything if m.get("primary_domain") == "Art" and all(m.get(PLANNER_FIELD[n]) is not None for n in SCORES)
             and len(m.get("content_description") or m.get("content_summary") or "") > 200]
    random.Random(7).shuffle(found)
    return found


def main():
    part, out = sys.argv[1], Path(sys.argv[2])
    server = sys.argv[3] if len(sys.argv) > 3 else "http://127.0.0.1:8099"
    museums = {"tune": lambda m: m[:TUNING], "final": lambda m: m[TUNING:], "try": lambda m: m[:4]}[part](scored_museums())
    started, rows = time.time(), {}

    def work(slot):
        for museum in museums[slot::SLOTS]:
            rows[museum["museum_id"]] = {
                "id": museum["museum_id"], "answers": {q: ask(server, slot, museum, q) for q in QUESTIONS}, "paintings": museum.get("art_from_paintings") or {},
                "owner": {n: museum[PLANNER_FIELD[n]] for n in SCORES}, "ai": {n: museum.get(n) for n in SCORES}}
            if len(rows) % 10 == 0:
                print(f"{len(rows)} of {len(museums)} museums, {time.time() - started:.0f} s", flush=True)

    with cf.ThreadPoolExecutor(SLOTS) as pool:
        for job in [pool.submit(work, slot) for slot in range(SLOTS)]:
            job.result()
    out.write_text("[\n" + ",\n".join(json.dumps(rows[m["museum_id"]]) for m in museums) + "\n]\n", encoding="utf-8", newline="\n")
    print(f"done: {len(rows)} museums, {time.time() - started:.0f} s")


if __name__ == "__main__":
    main()
