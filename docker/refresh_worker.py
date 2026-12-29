#!/usr/bin/env python3
"""
Runs the data refresh on a schedule and publishes safe changes. This is the program in the container.

Each run gets the latest main, runs scripts/refresh/job.py from it, and then:
- commits normal changes to main, which publishes the site
- puts unusual changes on the branch data-refresh-review and opens a GitHub issue
- keeps one GitHub issue with the museums a person should look at

It can commit only the files in PUBLISHED. Anything else the job changes stops the run. refresh_dashboard.py shows the
status on a web page and can ask for a run now.

Usage:
    python refresh_worker.py                  # keeps running
    python refresh_worker.py --once           # one run now
    python refresh_worker.py --healthcheck    # exit code 1 when something is wrong
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from dataclasses import dataclass
from pathlib import Path

PUBLISHED = ("data/art/holdings.json", "reports/art/review.csv",
             "data/programs/rosters.json", "data/programs/memberships.json", "reports/programs/review.csv")
REVIEW_BRANCH = "data-refresh-review"
HELD, LOOK, FAILING = "Data refresh: changes held for review", "Data refresh: museums to look at", "Data refresh: runs are failing"
KINDS = {"closed": "May have closed", "renamed": "May have a new name", "website": "Website problems"}
STALLED_SECONDS = 600
FAILURES_BEFORE_ISSUE = 3
RUNS_KEPT = 10
CHANGES_KEPT = 50       # For each run
TOKEN_CHECK_SECONDS = 86400
UNITS = {"m": 60, "h": 3600, "d": 86400}


def seconds(text: str) -> int:
    found = re.fullmatch(r"([1-9]\d*)([mhd])", text.strip())
    if not found:
        raise SystemExit(f"ERROR: '{text}' is not a duration such as 30m, 6h or 7d")
    return int(found[1]) * UNITS[found[2]]


@dataclass
class Settings:
    repository: str
    remote: str
    token: str
    state: Path
    interval: int
    retry: int
    timeout: int
    dry_run: bool

    @classmethod
    def from_environment(cls, env=os.environ) -> "Settings":
        repository = env.get("REFRESH_REPOSITORY") or "MakeBoldSolutions/MuseumSpark"
        token = env.get("GITHUB_TOKEN", "").strip()
        if not token and env.get("GITHUB_TOKEN_FILE"):
            token = Path(env["GITHUB_TOKEN_FILE"]).read_text(encoding="utf-8").strip()
        dry_run = env.get("REFRESH_DRY_RUN", "").lower() in ("1", "true", "yes")
        if not token and not dry_run:
            raise SystemExit("ERROR: set GITHUB_TOKEN or GITHUB_TOKEN_FILE, or REFRESH_DRY_RUN=true to publish nothing")
        return cls(repository, env.get("REFRESH_REMOTE") or f"https://github.com/{repository}.git", token,
                   Path(env.get("REFRESH_STATE") or "/state"), seconds(env.get("REFRESH_INTERVAL") or "7d"),
                   seconds(env.get("REFRESH_RETRY") or "1h"), seconds(env.get("REFRESH_TIMEOUT") or "30m"), dry_run)


def log(text: str) -> None:
    print(time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime()), text, flush=True)


def plain(text: str) -> str:
    """Text from outside, without anything that GitHub would turn into a mention, link or HTML."""
    return re.sub(r"[@<>\[\]`#|\r\n]+", " ", text).strip()


class GitHub:
    def __init__(self, settings: Settings):
        self.settings = settings

    def call(self, method: str, path: str, body: dict | None = None) -> dict:
        request = urllib.request.Request(
            f"https://api.github.com/repos/{self.settings.repository}/{path}", method=method,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Authorization": f"Bearer {self.settings.token}", "Accept": "application/vnd.github+json",
                     "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "data-refresh/1.0"})
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read() or b"{}")

    def check(self, url: str, scheme: str, body: bytes | None = None) -> tuple[int, str | None]:
        """The status code for the token, and when the token expires if GitHub says so."""
        secret = self.settings.token if scheme == "Bearer" else base64.b64encode(f"x-access-token:{self.settings.token}".encode()).decode()
        request = urllib.request.Request(url, data=body, headers={"Authorization": f"{scheme} {secret}", "User-Agent": "data-refresh/1.0"})
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, response.headers.get("github-authentication-token-expiration")
        except urllib.error.HTTPError as error:
            return error.code, error.headers.get("github-authentication-token-expiration")

    def token_state(self) -> dict:
        """Whether the token can do its work. Changes nothing on GitHub."""
        if not self.settings.token:
            return {"ok": self.settings.dry_run, "text": "No token is set. A dry run does not need one."}
        api = f"https://api.github.com/repos/{self.settings.repository}"
        code, expires = self.check(f"{api}/git/ref/heads/main", "Bearer")
        if code == 401:
            return {"ok": False, "text": "GitHub does not accept the token. It may have expired or been revoked."}
        if code != 200:
            return {"ok": None, "text": f"The token could not be checked: GitHub answered {code}."}
        # What git asks before a push. GitHub refuses it here when the token cannot write.
        push, _ = self.check(f"https://github.com/{self.settings.repository}.git/info/refs?service=git-receive-pack", "Basic")
        # An issue without a title is never created: 422 means that only the title is missing.
        issue, _ = self.check(f"{api}/issues", "Bearer", b"{}")
        lacking = [name for name, refused in (("Contents", push in (401, 403, 404)), ("Issues", issue in (401, 403, 404))) if refused]
        if lacking:
            return {"ok": False, "expires": expires, "text": f"The token works, but cannot write: {' and '.join(lacking)}. Set this to read and write on GitHub."}
        if push != 200 or issue != 422:
            return {"ok": None, "expires": expires, "text": f"GitHub accepts the token, but its write access could not be checked ({push}, {issue})."}
        return {"ok": True, "expires": expires, "text": "Works, and can write contents and issues."}


class Worker:
    def __init__(self, settings: Settings, github=None):
        self.settings, self.github = settings, github or GitHub(settings)
        self.repo, self.stop, self.requested = settings.state / "repo", threading.Event(), threading.Event()
        self.started_at, self.running_since, self.summary = time.time(), None, ""
        self.changes: list[dict] = []
        self.lines: deque[str] = deque(maxlen=500)   # The log of the current run
        settings.state.mkdir(parents=True, exist_ok=True)

    # --- Memory ---

    def read(self, name: str) -> dict:
        try:
            return json.loads((self.settings.state / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def write(self, name: str, value: dict) -> None:
        path = self.settings.state / name
        partial = path.with_suffix(".part")
        partial.write_text(json.dumps(value, indent=1), encoding="utf-8")
        partial.replace(path)

    def say(self, text: str, stamp: bool = True) -> None:
        """Writes to the container's log and to the run's own log, which the status page shows."""
        if self.settings.token:
            text = text.replace(self.settings.token, "***")
        log(text) if stamp else print(text, flush=True)
        self.lines.extend((time.strftime("%H:%M:%S ", time.gmtime()) + line if stamp and not n else line)[:1000] for n, line in enumerate(text.splitlines()))

    def run_log(self) -> str:
        if self.running_since:
            return "\n".join(list(self.lines))
        try:
            return (self.settings.state / "last-run.log").read_text(encoding="utf-8")
        except OSError:
            return ""

    def beat(self) -> None:
        (self.settings.state / "heartbeat").write_text(str(time.time()), encoding="utf-8")

    # --- Git ---

    def git(self, *arguments: str, publish: bool = False) -> str:
        env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
        for name in ("GITHUB_TOKEN", "GITHUB_TOKEN_FILE"):
            env.pop(name, None)
        if publish and self.settings.token:   # Passed this way, the token is never on a command line or on disk
            secret = base64.b64encode(f"x-access-token:{self.settings.token}".encode()).decode()
            env |= {"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "http.https://github.com/.extraheader",
                    "GIT_CONFIG_VALUE_0": f"AUTHORIZATION: basic {secret}"}
        done = subprocess.run(["git", *arguments], cwd=self.repo, env=env, capture_output=True, text=True, encoding="utf-8", timeout=300)
        if done.returncode:
            raise RuntimeError(f"git {arguments[0]} failed: {done.stderr.strip()[-500:]}")
        return done.stdout

    def latest(self) -> None:
        if not (self.repo / ".git").exists():
            self.repo.mkdir(parents=True, exist_ok=True)
            self.git("init", "-q")
            self.git("remote", "add", "origin", self.settings.remote)
        self.git("remote", "set-url", "origin", self.settings.remote)
        self.git("fetch", "-q", "--depth", "1", "origin", "main")
        self.git("checkout", "-q", "--force", "-B", "main", "FETCH_HEAD")
        self.git("clean", "-fdq")

    def commit(self, summary: str) -> None:
        self.git("add", "--", *PUBLISHED)
        self.git("-c", "user.name=MuseumSpark data refresh", "-c", "user.email=data-refresh@users.noreply.github.com", "-c", "commit.gpgsign=false",
                 "commit", "-q", "-m", f"data: refresh the art facts and membership programs\n\n{summary}\nMade by the data refresh worker.")

    # --- One run ---

    def run_job(self) -> dict:
        report = self.settings.state / "report.json"
        report.unlink(missing_ok=True)
        env = {k: v for k, v in os.environ.items() if k not in ("GITHUB_TOKEN", "GITHUB_TOKEN_FILE")} | {"PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"}
        job = subprocess.Popen([sys.executable, "scripts/refresh/job.py", "--state", str(self.settings.state / "job"), "--report", str(report), "--programs"],
                               cwd=self.repo, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")

        def pass_on() -> None:
            for line in job.stdout:
                self.say(line.rstrip(), stamp=False)
        reader = threading.Thread(target=pass_on, daemon=True)
        reader.start()
        deadline = time.monotonic() + self.settings.timeout
        try:
            while job.poll() is None:
                self.beat()
                if self.stop.is_set() or time.monotonic() > deadline:
                    raise RuntimeError("The refresh was stopped" if self.stop.is_set() else "The refresh took too long")
                time.sleep(1)
        finally:
            if job.poll() is None:
                job.kill()
                job.wait()
            reader.join(5)
        if job.returncode:
            raise RuntimeError("The refresh job failed; the container's log says why")
        return json.loads(report.read_text(encoding="utf-8"))

    def run(self) -> str:
        """Returns published, held or unchanged."""
        self.latest()
        report = self.run_job()
        facts = report["art"]
        programs = report.get("programs") or {"changed": False, "concerns": [], "changes": [], "summary": "", "problems": []}
        concerns = [*facts["concerns"], *programs["concerns"]]
        self.summary = ". ".join(filter(None, (facts["summary"], programs["summary"])))
        self.changes = [*programs["changes"], *facts.get("changes", [])]
        touched = [line[3:].strip('"') for line in self.git("status", "--porcelain", "--untracked-files=all").splitlines()]
        if extra := sorted(set(touched) - set(PUBLISHED)):
            raise RuntimeError(f"The job changed files it should not: {', '.join(extra[:5])}")

        result = "unchanged"
        if concerns:
            result = "held"
            link = ""
            if touched:
                self.commit(self.summary)
                self.push(f"+HEAD:refs/heads/{REVIEW_BRANCH}")
                link = (f"\n\n[See the changes](https://github.com/{self.settings.repository}/compare/main...{REVIEW_BRANCH}). If they are right, "
                        f"merge the branch `{REVIEW_BRANCH}`; the next run then continues from there.")
            self.tell(HELD, "The latest refresh was not published, because it is unusual:\n\n"
                      + "\n".join(f"- {plain(c)}" for c in concerns[:50]) + link)
        else:
            if facts["changed"] or programs["changed"]:
                self.commit(self.summary)
                self.push("HEAD:refs/heads/main")
                result = "published"
            self.tell(HELD, None)
        self.write("latest.json", {"at": time.time(), "result": result, "concerns": concerns, "on_branch": bool(touched),
                                   "museums": report["museums"], "inventory": facts.get("inventory"), "programs": programs})
        self.tell(LOOK, self.look_text(report["museums"], programs["problems"]))
        self.say(f"Run finished: {result}. {self.summary}")
        return result

    def push(self, target: str) -> None:
        if self.settings.dry_run:
            self.say(f"Dry run: would push {target}\n{self.git('show', '--stat', '--format=%B', 'HEAD')}")
        else:
            self.git("push", "-q", "origin", target, publish=True)

    @staticmethod
    def look_text(museums: dict, problems: list[str] = ()) -> str | None:
        parts = [f"## {title}\n\n" + "\n".join(f"- {plain(f['name'])} (`{plain(f['museum_id'])}`): {plain(f['text'])}. <{f['link'].replace('>', '')}>" for f in museums[kind])
                 for kind, title in KINDS.items() if museums.get(kind)]
        if problems:
            parts.append("## Membership lists\n\n" + "\n".join(f"- {plain(p)}" for p in problems))
        if not parts:
            return None
        return ("The refresh changed none of these museums. Correct the record, or add a line to `reports/refresh/ignore.csv` "
                "if it is right as it is. Each museum leaves this list by itself once it is settled.\n\n" + "\n\n".join(parts))

    def tell(self, title: str, body: str | None) -> None:
        """Keeps at most one issue for each title. Says nothing when nothing changed, also if a person closed the issue."""
        issues = self.read("issues.json")
        known = issues.get(title)
        digest = hashlib.sha256(body.encode()).hexdigest() if body else None
        if digest == (known or {}).get("digest"):
            return
        if self.settings.dry_run:
            self.say(f"Dry run: would {'write' if body else 'close'} the issue '{title}'\n{body or ''}")
            return
        is_open = False
        if known:
            try:
                is_open = self.github.call("GET", f"issues/{known['number']}")["state"] == "open"
            except urllib.error.HTTPError as error:
                if error.code not in (404, 410):
                    raise
        if body is None:
            if is_open:
                self.github.call("PATCH", f"issues/{known['number']}", {"state": "closed", "state_reason": "completed"})
            issues.pop(title)
        elif is_open:
            self.github.call("PATCH", f"issues/{known['number']}", {"body": body[:60000]})
            self.github.call("POST", f"issues/{known['number']}/comments", {"body": "The list above was updated."})
            known["digest"] = digest
        else:
            number = self.github.call("POST", "issues", {"title": title, "body": body[:60000]})["number"]
            issues[title] = {"number": number, "digest": digest}
        self.write("issues.json", issues)

    # --- The schedule ---

    def attempt(self) -> bool:
        self.lines.clear()
        self.running_since, self.summary, self.changes = time.time(), "", []
        try:
            return self.run_and_remember()
        finally:
            (self.settings.state / "last-run.log").write_text("\n".join(self.lines), encoding="utf-8")
            self.running_since = None

    def run_and_remember(self) -> bool:
        status = self.read("status.json")

        def runs(result: str, text: str) -> list[dict]:
            this = {"at": self.running_since, "seconds": round(time.time() - self.running_since), "result": result, "text": text,
                    "dry_run": self.settings.dry_run, "changes": self.changes[:CHANGES_KEPT], "changed": len(self.changes)}
            return [this, *status.get("runs", [])][:RUNS_KEPT]

        try:
            result = self.run()
        except Exception as error:
            if self.stop.is_set():
                return False   # Stopping the container is not a failure
            failures = status.get("failures", 0) + 1
            self.say(f"Run failed ({failures} in a row): {error}")
            self.write("status.json", {**status, "failures": failures, "last_attempt": time.time(), "problem": str(error)[-500:],
                                       "runs": runs("failed", str(error)[-500:])})
            if failures == FAILURES_BEFORE_ISSUE:
                self.try_to_tell(FAILING, f"The last {failures} runs failed. Nothing was published. The container's log has the details.")
            return False
        self.write("status.json", {"failures": 0, "last_attempt": time.time(), "last_success": time.time(), "result": result,
                                   "runs": runs(result, self.summary)})
        self.try_to_tell(FAILING, None)
        return True

    def try_to_tell(self, title: str, body: str | None) -> None:
        try:
            self.tell(title, body)
        except Exception as error:
            self.say(f"The issue '{title}' could not be updated: {error}")

    def next_run(self) -> float:
        status = self.read("status.json")
        if failures := status.get("failures"):
            return status["last_attempt"] + min(self.settings.retry * 2 ** min(failures - 1, 10), 86400)
        return status.get("last_success", -self.settings.interval) + self.settings.interval

    def ask_for_run(self) -> None:
        """Starts a run soon. Does nothing while one is running."""
        if not self.running_since:
            self.requested.set()

    def wait(self) -> None:
        for _ in range(30):
            if self.requested.is_set() or self.stop.wait(1):
                return

    def check_token(self) -> None:
        try:
            state = self.github.token_state()
        except Exception as error:
            state = {"ok": None, "text": f"The token could not be checked: {error}"}
        self.write("token.json", {"at": time.time(), **state})

    def forever(self) -> None:
        log(f"Started. Every {self.settings.interval // 3600} hours{', dry run' if self.settings.dry_run else ''}")
        checked = float("-inf")
        while not self.stop.is_set():
            self.beat()
            if time.monotonic() - checked >= TOKEN_CHECK_SECONDS:
                self.check_token()
                checked = time.monotonic()
            if self.requested.is_set() or time.time() >= self.next_run():
                self.running_since = time.time()   # Before the request is cleared, so that the page never says "waiting"
                self.requested.clear()
                self.attempt()
            self.wait()
        log("Stopped")

    def health_problem(self) -> str | None:
        try:
            beat = float((self.settings.state / "heartbeat").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return "no heartbeat"
        if time.time() - beat > STALLED_SECONDS:
            return "the worker has stalled"
        status = self.read("status.json")
        if status.get("failures", 0) >= FAILURES_BEFORE_ISSUE:
            return f"{status['failures']} runs failed in a row: {status.get('problem')}"
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--healthcheck", action="store_true")
    args = parser.parse_args()
    worker = Worker(Settings.from_environment())
    if args.healthcheck:
        problem = worker.health_problem()
        print(problem or "healthy")
        return 1 if problem else 0
    for name in (signal.SIGTERM, signal.SIGINT):
        signal.signal(name, lambda *_: worker.stop.set())
    if args.once:
        return 0 if worker.attempt() else 1
    try:
        import refresh_dashboard
        refresh_dashboard.start(worker)
    except OSError as error:   # The refresh matters more than its page
        log(f"The dashboard could not start: {error}")
    worker.forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
