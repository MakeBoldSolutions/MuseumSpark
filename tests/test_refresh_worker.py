"""Tests for the refresh container's program, against a local git repository and a stand-in for GitHub."""
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import time

import pytest
from helpers import PROJECT_ROOT

spec = importlib.util.spec_from_file_location("refresh_worker", PROJECT_ROOT / "docker" / "refresh_worker.py")
refresh = importlib.util.module_from_spec(spec)
sys.modules["refresh_worker"] = refresh
spec.loader.exec_module(refresh)

HOLDINGS = "data/art/holdings.json"
NOTHING = {"closed": [], "renamed": [], "website": []}


def git(folder, *arguments):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", *arguments],
                          cwd=folder, check=True, capture_output=True, text=True).stdout.strip()


class FakeGitHub:
    def __init__(self):
        self.issues, self.comments = {}, 0

    def call(self, method, path, body=None):
        if path == "issues":
            number = len(self.issues) + 1
            self.issues[number] = {"number": number, "state": "open", **body}
            return self.issues[number]
        if path.endswith("/comments"):
            self.comments += 1
            return {}
        issue = self.issues[int(path.split("/")[1])]
        issue.update(body or {})
        return issue


@pytest.fixture
def remote(tmp_path):
    source, bare = tmp_path / "source", tmp_path / "remote.git"
    for name in refresh.PUBLISHED:
        (source / name).parent.mkdir(parents=True, exist_ok=True)
        (source / name).write_text("old\n")
    git(tmp_path, "init", "-q", "-b", "main", str(source))
    git(source, "add", ".")
    git(source, "commit", "-q", "-m", "start")
    git(tmp_path, "clone", "-q", "--bare", str(source), str(bare))
    return bare


@pytest.fixture
def worker(tmp_path, remote):
    settings = refresh.Settings("owner/name", remote.as_uri(), "secret-token", tmp_path / "state", 7 * 86400, 3600, 60, False)
    return refresh.Worker(settings, FakeGitHub())


def job(worker, files=None, concerns=(), museums=NOTHING):
    """Replaces the job with one that writes these files."""
    def run_job():
        for name, text in (files or {}).items():
            (worker.repo / name).write_text(text)
        return {"art": {"changed": bool(files), "concerns": list(concerns), "summary": "1 artist"}, "museums": museums}
    worker.run_job = run_job


def test_a_normal_change_goes_to_main(worker, remote):
    job(worker, {HOLDINGS: "new\n"})
    assert worker.run() == "published"
    assert git(remote, "show", f"main:{HOLDINGS}") == "new" and worker.github.issues == {}


def test_membership_lists_are_published_and_held_like_the_art_facts(worker, remote):
    programs = {"changed": True, "concerns": [], "changes": [{"museum_id": "m", "name": "M", "text": "joined NARM"}], "summary": "5 museums", "problems": []}
    def run_job():
        (worker.repo / "data/programs/memberships.json").write_text("new\n")
        return {"art": {"changed": False, "concerns": [], "summary": "1 artist"}, "museums": NOTHING, "programs": programs}
    worker.run_job = run_job
    programs["concerns"] = ["NARM: 300 of 900 museums left"]
    assert worker.run() == "held" and git(remote, "show", "main:data/programs/memberships.json") == "old"
    programs["concerns"], programs["problems"] = [], ["The ROAM list was last read on 2026-11-01"]
    assert worker.run() == "published" and git(remote, "show", "main:data/programs/memberships.json") == "new"
    assert "ROAM list was last read" in [i for i in worker.github.issues.values() if i["title"] == refresh.LOOK][0]["body"]


def test_no_change_makes_no_commit(worker, remote):
    before = git(remote, "rev-parse", "main")
    job(worker)
    assert worker.run() == "unchanged" and git(remote, "rev-parse", "main") == before


def test_an_unusual_change_waits_on_a_branch_with_one_issue(worker, remote):
    before = git(remote, "rev-parse", "main")
    job(worker, {HOLDINGS: "odd\n"}, ["m: all 20 paintings are gone"])
    assert worker.run() == "held" and worker.run() == "held"
    assert git(remote, "rev-parse", "main") == before
    assert git(remote, "show", f"{refresh.REVIEW_BRANCH}:{HOLDINGS}") == "odd"
    assert len(worker.github.issues) == 1 and "all 20 paintings are gone" in worker.github.issues[1]["body"]

    job(worker)
    worker.run()
    assert worker.github.issues[1]["state"] == "closed"


def test_any_other_changed_file_stops_the_run(worker, remote):
    before = git(remote, "rev-parse", "main")
    job(worker, {HOLDINGS: "new\n", "extra.txt": "x"})
    with pytest.raises(RuntimeError, match="extra.txt"):
        worker.run()
    assert git(remote, "rev-parse", "main") == before


def test_a_run_starts_from_the_latest_main(worker, remote, tmp_path):
    job(worker)
    worker.run()
    git(tmp_path / "source", "commit", "-q", "--allow-empty", "-m", "later")
    git(tmp_path / "source", "push", "-q", str(remote), "main")
    job(worker, {HOLDINGS: "new\n"})
    assert worker.run() == "published" and "later" in git(remote, "log", "--format=%s", "main")


def test_the_list_of_museums_is_one_issue_that_a_person_can_close(worker):
    finding = {"museum_id": "m", "name": "A @someone <b>Museum</b>", "text": "Wikidata says it closed in 2025", "link": "https://example.com"}
    job(worker, museums={**NOTHING, "closed": [finding]})
    worker.run()
    assert "@someone" not in worker.github.issues[1]["body"] and "<b>" not in worker.github.issues[1]["body"]
    worker.github.issues[1]["state"] = "closed"
    worker.run()
    assert len(worker.github.issues) == 1
    job(worker, museums={**NOTHING, "closed": [finding, {**finding, "museum_id": "n"}]})
    worker.run()
    assert len(worker.github.issues) == 2


def test_a_dry_run_publishes_nothing(worker, remote):
    worker.settings.dry_run = True
    before = git(remote, "rev-parse", "main")
    job(worker, {HOLDINGS: "new\n"}, museums={**NOTHING, "website": [{"museum_id": "m", "name": "M", "text": "x", "link": "https://example.com"}]})
    worker.run()
    assert git(remote, "rev-parse", "main") == before and worker.github.issues == {}


def test_failures_are_retried_later_and_then_reported(worker):
    def broken():
        raise RuntimeError("no network")
    worker.run_job = broken
    assert worker.next_run() <= time.time()
    waits = []
    for _ in range(3):
        assert worker.attempt() is False
        waits.append(round((worker.next_run() - time.time()) / 3600))
    worker.beat()
    assert waits == [1, 2, 4] and "3 runs failed" in worker.health_problem()
    assert [i["title"] for i in worker.github.issues.values()] == [refresh.FAILING]

    job(worker)
    assert worker.attempt() and worker.health_problem() is None and worker.github.issues[1]["state"] == "closed"
    assert round((worker.next_run() - time.time()) / 86400) == 7


def test_the_token_is_not_given_to_the_job_or_left_on_disk(worker, monkeypatch):
    monkeypatch.setenv("GITHUB_TOKEN", "secret-token")
    worker.latest()
    script = worker.repo / "scripts" / "refresh" / "job.py"
    script.parent.mkdir(parents=True)
    script.write_text("import json, os, sys\nprint('caf\\u00e9 from the job')\njson.dump({'token': 'GITHUB_TOKEN' in os.environ}, open(sys.argv[4], 'w'))\n")
    assert worker.run_job() == {"token": False}
    assert list(worker.lines) == ["café from the job"]
    assert "secret-token" not in (worker.repo / ".git" / "config").read_text()


def test_settings(tmp_path):
    with pytest.raises(SystemExit):
        refresh.Settings.from_environment({})
    with pytest.raises(SystemExit):
        refresh.Settings.from_environment({"GITHUB_TOKEN": "t", "REFRESH_INTERVAL": "weekly"})
    (tmp_path / "token").write_text("from-file\n")
    settings = refresh.Settings.from_environment({"GITHUB_TOKEN": "", "GITHUB_TOKEN_FILE": str(tmp_path / "token")})
    assert settings.token == "from-file" and settings.interval == 7 * 86400
