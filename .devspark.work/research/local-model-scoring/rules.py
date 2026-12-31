"""Turns the answers of steps.py into scores. For each score: a weighted sum of the answers, and limits between the steps of its scale.

    python .devspark.work/research/local-model-scoring/rules.py check TUNE.json OUT.json          # fair test on the tuning museums
    python .devspark.work/research/local-model-scoring/rules.py fix TUNE.json                     # writes the rules from all of them
    python .devspark.work/research/local-model-scoring/rules.py score ANSWERS.json OUT.json       # uses those rules

"check" learns from four fifths of the museums and scores the last fifth, five times. So no museum helps to make its own score.
OUT.json goes to mark.py.
"""
import json, random, sys
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from scripts.phases.phase1_95_user_scores import SCORES  # noqa: E402
from scripts.phases.phase2_scoring_impl import LEVELS  # noqa: E402

RULES = ROOT / "scripts/sources/score-suggestions/rules.json"
PAINTINGS = ("impressionist_strength", "modern_contemporary_strength", "hat_strength")
STRICT = (3, 10, 30, 100)   # How strongly to keep the weights small. The best one is chosen inside the museums that a rule learns from
scale = lambda name: list(reversed(LEVELS[name])) if name in LEVELS else list(range(6))


def facts(row):
    return [*row["answers"].values(), *((row["paintings"].get(n) or 0) / 5 for n in PAINTINGS)]


def learn(x, y, strict):
    middle, spread = x.mean(0), x.std(0) + 0.05
    z = (x - middle) / spread
    weights = np.linalg.solve(z.T @ z + strict * np.eye(z.shape[1]), z.T @ (y - y.mean()))
    return {"start": float(y.mean() - (middle / spread) @ weights), "weights": (weights / spread).tolist()}


def value(rule, x):
    return rule["start"] + x @ np.array(rule["weights"])


def parts(count, number, seed):
    order = list(range(count))
    random.Random(seed).shuffle(order)
    return [order[i::number] for i in range(number)]


def without(count, part):
    return [i for i in range(count) if i not in set(part)]


def make(x, y):
    """The rule for one score: weights, and limits that keep the average distance small."""
    def unseen(strict):
        said = np.zeros(len(y))
        for part in parts(len(y), 5, 1):
            rest = without(len(y), part)
            said[part] = value(learn(x[rest], y[rest], strict), x[part])
        return said
    strict, said = min(((s, unseen(s)) for s in STRICT), key=lambda pair: ((pair[1] - y) ** 2).mean())
    limits, low = [], -np.inf
    for step in range(int(y.max())):   # Between step and step + 1
        options = [c for c in np.arange(-0.5, 5.5, 0.05) if c >= low]
        cost = [(np.where(said > c, y <= step, y > step)).sum() + 0.01 * abs(c - step - 0.5) for c in options]
        low = options[int(np.argmin(cost))]
        limits.append(round(float(low), 2))
    rule = {**learn(x, y, strict), "limits": limits}
    # A value closer to a limit than the middle museum is "less sure"
    return {**rule, "sure": round(float(np.median(np.abs(value(rule, x)[:, None] - np.array(limits)).min(1))), 4)}


def steps(rule, x):
    return (value(rule, x)[:, None] > np.array(rule["limits"])).sum(1)


def result(rows, said):
    return [{"id": r["id"], "said": {n: scale(n)[int(said[n][i])] for n in SCORES}, "owner": r["owner"], "ai": r["ai"], "seconds": 0} for i, r in enumerate(rows)]


def main():
    rows = json.load(open(sys.argv[2], encoding="utf-8"))
    x = np.array([facts(r) for r in rows], float)
    owner = {n: np.array([scale(n).index(r["owner"][n]) for r in rows], float) for n in SCORES}
    if sys.argv[1] == "fix":
        RULES.write_text(json.dumps({"version": date.today().isoformat(), "facts": [*rows[0]["answers"], *(f"paintings: {n}" for n in PAINTINGS)], "scores": {n: make(x, owner[n]) for n in SCORES}}, indent=1) + "\n",
                         encoding="utf-8", newline="\n")
        return
    said = {n: np.zeros(len(rows)) for n in SCORES}
    for name in SCORES:
        if sys.argv[1] == "score":
            said[name] = steps(json.loads(RULES.read_text(encoding="utf-8"))["scores"][name], x)
            continue
        for part in parts(len(rows), 5, 7):
            rest = without(len(rows), part)
            said[name][part] = steps(make(x[rest], owner[name][rest]), x[part])
    Path(sys.argv[3]).write_text(json.dumps(result(rows, said), indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
