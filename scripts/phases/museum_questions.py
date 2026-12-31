"""Small Yes/No questions about a museum for a small language model, and the fixed rules that turn the answers into scores.

The questions, the text around them and the rules (scripts/sources/score-suggestions/rules.json) were tested together against the owner's
scores, with one model. When one of them changes, the test has to be done again before the suggestions are used.

The museum comes first and the questions after it, so the model reads the museum once. For each answer we keep how sure the model is of
Yes, from 0 to 1. The model can only answer Yes or No, so nothing in a description can make it do something else.
"""
from __future__ import annotations

import json
import math
import urllib.request
from pathlib import Path
from typing import Any

from scripts.phases.phase2_scoring_impl import LEVELS

MODEL = "Qwen3.5-4B Q4_K_M"
MODEL_SIZE = {"n_params": 4205751296, "size": 2729969664}   # How the server describes the file that was tested
RULES_FILE = Path(__file__).resolve().parents[1] / "sources" / "score-suggestions" / "rules.json"
SHORTEST_TEXT = 200   # Characters. With less, the model has too little to go on
LONGEST_TEXT = 3000
SLOTS = 2   # Museums at the same time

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
# What a Yes means, for the owner's list
SHORT = {
    "university": "university museum", "center": "art center with little or no collection", "contemporary": "only art of our time",
    "general": "art of many periods and places", "one_subject": "one artist, house or craft", "large": "more than 10,000 works",
    "strong": "collection known outside its state", "great": "one of the 30 best collections", "imp_any": "owns Impressionists",
    "imp_famous": "owns famous Impressionists", "imp_strength": "Impressionists are a main reason to visit", "mod_any": "owns modern art",
    "mod_strength": "modern art is a main strength", "mod_famous": "owns famous modern artists", "old_europe": "European art before 1850",
    "old_world": "ancient, Asian, African or Indigenous art", "old_strength": "older art is a main strength",
    "hist_place": "explains the history of its area", "hist_story": "history matters as much as art", "hist_deep": "important original material",
    "ex_own": "makes its own exhibitions", "ex_known": "exhibitions known across the country", "known_region": "worth a three-hour drive",
    "known_nation": "known in the whole country", "known_world": "known in the whole world",
}
# On the test museums, a value close to a limit said nothing about how good this score was
NOT_TELLING = ("historical_context_score",)
PAINTINGS = ("impressionist_strength", "modern_contemporary_strength", "hat_strength")


def text_of(museum: dict) -> str:
    return museum.get("content_description") or museum.get("content_summary") or ""


def about(museum: dict) -> str:
    return ("You know the art museums of North America well. Here is one museum.\n\n"
            f"{museum['museum_name']}, {museum['city']}, {museum['state_province']}\n\n{text_of(museum)[:LONGEST_TEXT]}\n\n"
            "Answer each question with Yes or No. Say Yes only when the text or your knowledge gives a clear reason. The text praises every museum: praise is not a reason.")


def ask(server: str, slot: int, museum: dict, question: str) -> float:
    """How sure the model is of Yes."""
    body = {"messages": [{"role": "system", "content": about(museum)}, {"role": "user", "content": QUESTIONS[question]}], "temperature": 0,
            "max_tokens": 1, "logprobs": True, "top_logprobs": 20, "id_slot": slot, "cache_prompt": True, "chat_template_kwargs": {"enable_thinking": False}}
    request = urllib.request.Request(f"{server}/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=1800) as response:
        choice = json.load(response)["choices"][0]
    chance = {"yes": 0.0, "no": 0.0}
    for option in choice["logprobs"]["content"][0]["top_logprobs"]:
        if (word := option["token"].strip().lower()) in chance:
            chance[word] += math.exp(option["logprob"])
    if sum(chance.values()) < 0.5:
        raise RuntimeError(f"{museum['museum_id']}, {question}: the answer is not Yes or No: {choice['message']}")
    return round(chance["yes"] / sum(chance.values()), 4)


def scale(name: str) -> list[Any]:
    return list(reversed(LEVELS[name])) if name in LEVELS else list(range(6))


def load_rules() -> dict:
    return json.loads(RULES_FILE.read_text(encoding="utf-8"))


def scores_from(answers: dict[str, float], paintings: dict[str, int], rules: dict) -> tuple[dict[str, Any], list[str]]:
    """The scores, and which of them are less sure: those close to the limit between two steps."""
    facts = [*(answers[question] for question in QUESTIONS), *((paintings.get(name) or 0) / 5 for name in PAINTINGS)]
    scores, less_sure = {}, []
    for name, rule in rules["scores"].items():
        value = rule["start"] + sum(fact * weight for fact, weight in zip(facts, rule["weights"], strict=True))
        scores[name] = scale(name)[sum(value > limit for limit in rule["limits"])]
        if name not in NOT_TELLING and min(abs(value - limit) for limit in rule["limits"]) < rule["sure"]:
            less_sure.append(name)
    return scores, less_sure
