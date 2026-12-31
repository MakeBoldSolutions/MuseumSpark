"""A series of small Yes/No questions about one museum. For each answer we keep how sure the model is of Yes, from 0 to 1.

The questions were written by a frontier model for a small one: one subject at a time, in plain words, about things that a description can show.
The museum comes first and the questions after it, so the model reads the museum once. Asking for a letter from A to F did not work:
the small model leaned to the high letters, even for a place without a collection.
The rules that turn answers into scores are in rules.py. Usage, from the repository root:

    python .devspark.work/research/local-model-scoring/steps.py tune ANSWERS.json [SERVER]     # the 120 museums for tuning
    python .devspark.work/research/local-model-scoring/steps.py final ANSWERS.json [SERVER]    # the others: once, after the rules are fixed
"""
import concurrent.futures as cf, glob, json, math, random, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from scripts.phases.phase1_95_user_scores import SCORES  # noqa: E402
from scripts.phases.phase3_priority import PLANNER_FIELD  # noqa: E402

TUNING = 120
SLOTS = 2   # Museums at the same time; start the server with -np 2
QUESTIONS = {
    # What kind of place
    "university": "Is this the museum of a university or college?",
    "center": "Is this a place for changing shows and classes that owns little or no collection?",
    "contemporary": "Does this museum show only art of our own time?",
    "general": "Does this museum own art from many periods and parts of the world?",
    "one_subject": "Is this museum about one artist, one house or one craft?",
    # What it owns
    "large": "Does this museum own more than 10,000 works of art?",
    "strong": "Is the collection of this museum known outside its own state?",
    "great": "Is the collection of this museum one of the 30 best art collections in North America?",
    # Impressionist
    "imp_any": "Does this museum own any Impressionist or Post-Impressionist paintings?",
    "imp_famous": "Does this museum own Impressionist or Post-Impressionist paintings by famous artists such as Monet, Renoir or Van Gogh?",
    "imp_strength": "Is Impressionist painting one of the main reasons to visit this museum?",
    # Modern and contemporary
    "mod_any": "Does this museum own modern or contemporary art?",
    "mod_strength": "Is modern or contemporary art a main strength of the collection that this museum owns?",
    "mod_famous": "Does this museum own works by famous modern artists such as Picasso, Warhol, Rothko or Calder?",
    # Older art and traditions
    "old_europe": "Does this museum own European art made before 1850?",
    "old_world": "Does this museum own ancient, Asian, African or Indigenous art?",
    "old_strength": "Is older art, or the art of a lasting tradition, a main strength of the collection that this museum owns?",
    # History
    "hist_place": "Does this museum explain the history of its area or of a people?",
    "hist_story": "Is history as important as art in this museum?",
    "hist_deep": "Does this museum have important original material, such as archives or a historic building, that explains its subject?",
    # Exhibitions
    "ex_own": "Does this museum make its own exhibitions, instead of only showing borrowed ones or work by members?",
    "ex_known": "Are the exhibitions of this museum reviewed or known across the country?",
    # Fame
    "known_region": "Would people who love art drive three hours to visit this museum?",
    "known_nation": "Is this museum known in the whole country by people who love art?",
    "known_world": "Is this museum known in the whole world?",
}


def scored_museums():
    """Art museums that the owner scored and that have a description. The order never changes: the first 120 are for tuning."""
    everything = [m for f in sorted(glob.glob(str(ROOT / "data/states/*.json"))) for m in json.load(open(f, encoding="utf-8"))["museums"]]
    found = [m for m in everything if m.get("primary_domain") == "Art" and all(m.get(PLANNER_FIELD[n]) is not None for n in SCORES)
             and len(m.get("content_description") or m.get("content_summary") or "") > 200]
    random.Random(7).shuffle(found)
    return found


def about(museum):
    text = (museum.get("content_description") or museum.get("content_summary"))[:3000]
    return ("You know the art museums of North America well. Here is one museum.\n\n"
            f"{museum['museum_name']}, {museum['city']}, {museum['state_province']}\n\n{text}\n\n"
            "Answer each question with Yes or No. Say Yes only when the text or your knowledge gives a clear reason. The text praises every museum: praise is not a reason.")


def ask(server, slot, museum, question):
    body = {"messages": [{"role": "system", "content": about(museum)}, {"role": "user", "content": QUESTIONS[question]}], "temperature": 0,
            "max_tokens": 1, "logprobs": True, "top_logprobs": 20, "id_slot": slot, "cache_prompt": True, "chat_template_kwargs": {"enable_thinking": False}}
    request = urllib.request.Request(f"{server}/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    choice = json.load(urllib.request.urlopen(request, timeout=1800))["choices"][0]
    chance = {"yes": 0.0, "no": 0.0}
    for option in choice["logprobs"]["content"][0]["top_logprobs"]:
        if option["token"].strip().lower() in chance:
            chance[option["token"].strip().lower()] += math.exp(option["logprob"])
    if sum(chance.values()) < 0.5:
        raise RuntimeError(f"{museum['museum_id']}, {question}: the answer is not Yes or No: {choice['message']}")
    return round(chance["yes"] / sum(chance.values()), 4)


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
