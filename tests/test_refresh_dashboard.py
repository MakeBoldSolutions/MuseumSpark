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


@pytest.fixture
def worker(tmp_path):
    worker = refresh.Worker(refresh.Settings("owner/name", "unused", "secret-token", tmp_path, 7 * 86400, 3600, 60, False), github=object())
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
