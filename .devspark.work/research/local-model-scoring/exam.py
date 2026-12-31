"""Exam for a small local model: score museums from their description, and compare with the owner. The model runs in llama-server.

Usage, from the repository root: python .devspark.work/research/local-model-scoring/exam.py NUMBER RESULTS.json [http://HOST:8099]
"""
import concurrent.futures as cf, glob, json, random, sys, time, urllib.request
from pathlib import Path
R = Path(__file__).resolve().parents[3]; sys.path.insert(0, str(R))
from scripts.phases.phase1_95_user_scores import NUMBERS, SCORES, instructions
from scripts.phases.phase2_scoring_impl import LEVELS
from scripts.phases.phase3_priority import PLANNER_FIELD
N, OUT, SERVER = int(sys.argv[1]), Path(sys.argv[2]), (sys.argv[3] if len(sys.argv) > 3 else 'http://127.0.0.1:8099')
text = instructions(); SYSTEM = ("You judge art museums. Score the museum with these definitions, from the description and what you know. Be strict: most museums are "
    "local or regional and have a 0 for most kinds of art. Answer only with JSON.\n\n" + text[text.index("=== impressionist_strength"):])
SCHEMA = {"type": "object", "additionalProperties": False, "required": list(SCORES), "properties": {
    **{n: {"type": "integer", "minimum": 0, "maximum": 5} for n in NUMBERS}, **{n: {"enum": list(v)} for n, v in LEVELS.items()}}}
ms = [m for f in sorted(glob.glob(str(R / 'data/states/*.json'))) for m in json.load(open(f, encoding='utf-8'))['museums']]
own = [m for m in ms if m.get('primary_domain') == 'Art' and all(m.get(PLANNER_FIELD[n]) is not None for n in SCORES)
       and len(m.get('content_description') or m.get('content_summary') or '') > 200]
random.Random(7).shuffle(own); own = own[:N]


def ask(m):
    about = f"{m['museum_name']}, {m['city']}, {m['state_province']}. Type: {m.get('museum_type')}\n\n" + (m.get('content_description') or m.get('content_summary'))[:4000]
    body = {"messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": about}], "temperature": 0, "max_tokens": 250,
            "chat_template_kwargs": {"enable_thinking": False}, "response_format": {"type": "json_schema", "json_schema": {"name": "s", "schema": SCHEMA}}}
    t = time.time()
    r = json.load(urllib.request.urlopen(urllib.request.Request(f"{SERVER}/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"}), timeout=1800))
    return {"id": m["museum_id"], "said": json.loads(r["choices"][0]["message"]["content"]), "owner": {n: m[PLANNER_FIELD[n]] for n in SCORES},
            "ai": {n: m.get(n) for n in SCORES}, "seconds": round(time.time() - t, 1), "timings": r.get("timings")}


done = []
with cf.ThreadPoolExecutor(1) as pool:
    for i, row in enumerate(pool.map(ask, own), 1):
        done.append(row); OUT.write_text(json.dumps(done, indent=1), encoding='utf-8')
        if i % 10 == 0: print(i, 'of', len(own), row["seconds"], 's', flush=True)
print('finished', len(done))
