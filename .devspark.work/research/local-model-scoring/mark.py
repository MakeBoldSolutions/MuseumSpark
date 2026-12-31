"""Marks the exam against the pass marks in README.md. Usage: mark.py RESULTS.json"""
import json, random, statistics as st, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from scripts.phases.phase1_95_user_scores import SCORES
from scripts.phases.phase2_scoring_impl import LEVELS
rows = json.load(open(sys.argv[1], encoding='utf-8'))
num = lambda n, v: None if v is None else (list(reversed(LEVELS[n])).index(v) if n in LEVELS else v)
top = lambda n: len(LEVELS[n]) - 1 if n in LEVELS else 5
passed = 0
print(len(rows), 'museums, median seconds', st.median(r['seconds'] for r in rows))
print(f"{'score':30}{'off by':>8}{'median':>8}{'same':>6}{'in 1':>6}{'med in1':>8} | same museums as AI: n, model in 1, AI in 1, model off, AI off")
for n in SCORES:
    o = [num(n, r['owner'][n]) for r in rows]; s = [num(n, r['said'][n]) for r in rows]; med = st.median_low(o)
    e = [abs(a - b) for a, b in zip(o, s)]; b = [abs(a - med) for a in o]
    k = [i for i, r in enumerate(rows) if r['ai'].get(n) is not None]
    a = [abs(o[i] - num(n, rows[i]['ai'][n])) for i in k]; q = [e[i] for i in k]
    in1 = lambda x: sum(v <= 1 for v in x) / len(x) if x else float('nan')
    ok1, ok2 = st.mean(e) < st.mean(b), (in1(q) >= in1(a) if len(k) >= 10 else None)
    ok = ok1 and ok2 is not False; passed += ok
    print(f"{n:30}{st.mean(e):8.2f}{st.mean(b):8.2f}{sum(v == 0 for v in e) / len(e):6.0%}{in1(e):6.0%}{in1(b):8.0%} | {len(k)}, {in1(q):.0%}, {in1(a):.0%}, {st.mean(q) if q else 0:.2f}, {st.mean(a) if a else 0:.2f}  {'pass' if ok else 'FAIL'}{' (too few AI scores to compare)' if ok2 is None else ''}")
print('A:', passed, 'of 7 ->', 'PASS' if passed >= 5 else 'FAIL')
rng = random.Random(7)
for limit in (3, 2):
    caught = tried = false = 0
    for r in rows:
        false += any(abs(num(n, r['owner'][n]) - num(n, r['said'][n])) >= limit for n in SCORES)
        for n in SCORES:
            v = num(n, r['owner'][n]); wrong = [w for w in (v - 3, v + 3) if 0 <= w <= top(n)]
            if wrong:
                tried += 1; caught += abs(rng.choice(wrong) - num(n, r['said'][n])) >= limit
    print(f"B, flag at {limit} steps: caught {caught / tried:.0%} of {tried} wrong scores, false alarm in {false / len(rows):.0%} of museums", ('PASS' if caught / tried >= .7 and false / len(rows) <= .1 else 'FAIL') if limit == 3 else '(for information)')
