"""Tests for the refresh container's web page, over a real connection."""
from __future__ import annotations

import http.client
import importlib.util
import re
import sys
import threading
import time

import pytest
from helpers import PROJECT_ROOT


def load(name):
    spec = importlib.util.spec_from_file_location(name, PROJECT_ROOT / "docker" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


refresh, dashboard = load("refresh_worker"), load("refresh_dashboard")


class FakeGitHub:
    def token_state(self):
        return {"ok": True, "text": "Works."}


@pytest.fixture
def worker(tmp_path):
    worker = refresh.Worker(refresh.Settings("owner/name", "unused", "secret-token", tmp_path, 7 * 86400, 3600, 60, False), github=FakeGitHub())
    worker.tell = lambda *_: None
    worker.beat()
    return worker


@pytest.fixture
def ask(worker):
    listening = dashboard.start(worker, 0)

    def ask(method="GET", path="/", body=None):
        connection = http.client.HTTPConnection("127.0.0.1", listening.server_address[1], timeout=5)
        connection.request(method, path, body)
        answer = connection.getresponse()
        text = answer.read().decode()
        connection.close()
        return answer.status, text
    yield ask
    listening.shutdown()
    listening.server_close()


def form(text):
    return "token=" + re.search(r'name="token" value="([^"]+)"', text)[1]


def test_shows_the_last_runs_without_the_token_and_as_text(worker, ask):
    worker.run = lambda: (setattr(worker, "summary", "5 artists <b>x</b>"), "published")[1]
    worker.attempt()

    def broken():
        raise RuntimeError("no <i>network</i>")
    worker.run = broken
    worker.attempt()
    status, text = ask()
    assert status == 200 and "The last run failed" in text and "Published" in text
    assert "5 artists &lt;b&gt;x" in text and "no &lt;i&gt;network" in text and "secret-token" not in text


def test_says_when_it_needs_attention(worker, ask):
    worker.write("status.json", {"failures": 3, "last_attempt": time.time(), "problem": "no network"})
    assert "Needs attention" in ask()[1]


def test_the_button_starts_one_run(worker, ask):
    assert ask("POST", "/run", form(ask()[1]))[0] == 303
    assert worker.requested.is_set() and "disabled" in ask()[1]


@pytest.mark.parametrize("path, body, code", [("/run", "token=wrong", 403), ("/run", "", 403), ("/other", "token=x", 404), ("/run", "x" * 2000, 404)])
def test_another_website_cannot_start_a_run(worker, ask, path, body, code):
    assert ask("POST", path, body)[0] == code and not worker.requested.is_set()


def test_a_requested_run_happens_before_its_time_and_only_once(worker, ask):
    worker.write("status.json", {"failures": 0, "last_success": time.time()})
    runs, go = [], threading.Event()

    def run():
        runs.append(1)
        go.wait(10)
        return "unchanged"
    worker.run = run
    loop = threading.Thread(target=worker.forever)
    loop.start()
    try:
        ask("POST", "/run", form(ask()[1]))
        deadline = time.time() + 8
        while not runs and time.time() < deadline:
            time.sleep(0.05)
        text = ask()[1]
        ask("POST", "/run", form(text))   # Pressed again during the run
        assert "Running now" in text
        go.set()
        time.sleep(1.5)
    finally:
        go.set()
        worker.stop.set()
        loop.join(10)
    assert runs == [1] and not loop.is_alive() and worker.read("status.json")["runs"][0]["result"] == "unchanged"


def test_keeps_the_last_ten_runs(worker):
    worker.run = lambda: "unchanged"
    for _ in range(12):
        worker.attempt()
    assert len(worker.read("status.json")["runs"]) == refresh.RUNS_KEPT == 10


@pytest.mark.parametrize("value, text", [(20, "less than a minute"), (60, "1 minute"), (7 * 86400, "7 days"), (5400, "2 hours")])
def test_words_a_duration(value, text):
    assert dashboard.duration(value) == text


def test_the_image_can_copy_every_file_it_needs():
    folder = PROJECT_ROOT / "docker"
    allowed = (folder / "refresh.Dockerfile.dockerignore").read_text(encoding="utf-8").split()
    lines = (folder / "refresh.Dockerfile").read_text(encoding="utf-8").splitlines()
    copied = [name for line in lines if line.startswith("COPY ") for name in line.split()[1:-1]]
    assert copied and [name for name in copied if f"!{name}" not in allowed] == []


LATEST = {"at": 1, "result": "held", "concerns": ["<m>: all 20 paintings are gone"], "on_branch": True,
          "museums": {"closed": [{"museum_id": "usa-x", "name": "A <b>Museum</b>", "text": "Wikidata says it closed in 2025", "link": "https://example.com/?a=1&b=2"}],
                      "renamed": [], "website": [{"museum_id": "usa-y", "name": "Y", "text": "The page is gone", "link": "javascript:alert(1)"}]},
          "inventory": {"museums": 1302, "closed": 4, "complete": 32, "with_art": 305, "artists": 676, "paintings": 40445, "retrieved_on": "2026-12-28",
                        "gaps": [{"what": "No position", "museums": [{"museum_id": "usa-z", "name": "Z"}]}, {"what": "No description", "museums": []}]}}


def test_shows_what_needs_a_person_and_the_inventory(worker, ask):
    worker.write("latest.json", LATEST)
    text = ask()[1]
    assert "all 20 paintings are gone" in text and "compare/main...data-refresh-review" in text
    assert "A &lt;b&gt;Museum" in text and "/museums/usa-x" in text and "https://example.com/?a=1&amp;b=2" in text
    assert "javascript:" not in text and "May have a new name" not in text
    assert "1,302, of which 4 closed" in text and "No position: 1" in text and "/museums/usa-z" in text


def test_shows_when_each_membership_list_was_read(worker, ask):
    listed = {"name": "NARM", "museums": 1157, "listed": 1580, "list_date": "Winter 2026-2027", "read_on": "2026-12-29"}
    worker.write("latest.json", {**LATEST, "programs": {"lists": [listed, {**listed, "name": "AMRN", "read_on": ""}], "unlisted": 525, "problems": ["The ROAM list was last read on <b>"], "unread": []}})
    text = ask()[1]
    assert "1,157 of 1,580" in text and "Winter 2026-2027" in text and "kept by hand" in text and "525 places" in text and "last read on &lt;b&gt;" in text


def test_before_the_first_run_it_says_what_is_not_known(ask):
    assert ask()[1].count("Known after the first finished run") == 3


def test_shows_what_a_run_changed(worker, ask):
    def run():
        worker.changes = [{"museum_id": f"m{n}", "name": f"Museum {n}", "before": 3, "after": 5} for n in range(60)]
        return "published"
    worker.run = run
    worker.attempt()
    text = ask()[1]
    assert "60 changes" in text and "Museum 0</a>: 3 → 5" in text and "And 10 more" in text


@pytest.mark.parametrize("token, expected", [
    ({"ok": False, "text": "GitHub does not accept the token."}, "Needs attention"),
    ({"ok": True, "text": "Works.", "expires": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime(time.time() + 5 * 86400))}, "Make a new one"),
    ({"ok": True, "text": "Works.", "expires": "2099-01-01 00:00:00 UTC"}, "Works. Expires in")])
def test_warns_about_the_token(worker, ask, token, expected):
    worker.write("token.json", {"at": time.time(), **token})
    text = ask()[1]
    assert expected in text and ("Make a new one" in text) == (expected == "Make a new one")


@pytest.mark.parametrize("codes, ok, text", [
    ((200, 200, 422), True, "can write"), ((401,), False, "does not accept"), ((500,), None, "answered 500"),
    ((200, 403, 422), False, "cannot write: Contents."), ((200, 403, 403), False, "Contents and Issues"), ((200, 502, 422), None, "could not be checked")])
def test_checks_what_the_token_can_do(worker, codes, ok, text):
    github, answers = refresh.GitHub(worker.settings), iter(codes)
    github.check = lambda *_: (next(answers), None)
    state = github.token_state()
    assert state["ok"] is ok and text in state["text"]


def test_a_token_check_that_fails_does_not_stop_the_worker(worker):
    def broken():
        raise OSError("no network")
    worker.github.token_state = broken
    worker.check_token()
    assert worker.read("token.json")["ok"] is None


def test_the_log_page_has_the_last_run_without_the_token(worker, ask):
    def run():
        worker.say("from the job <b>secret-token</b>", stamp=False)
        return "unchanged"
    worker.run = run
    assert "Nothing yet" in ask("GET", "/log")[1]
    worker.attempt()
    text = ask("GET", "/log")[1]
    assert "from the job &lt;b&gt;***&lt;/b&gt;" in text and "secret-token" not in text
