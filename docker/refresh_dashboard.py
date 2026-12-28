"""
The data refresh's web page: how it is doing, the last runs, and a button that starts a run now.

It has no sign-in, so publish its port only on this computer or the home network. The button starts the same checked run
as the schedule and nothing else. The page never shows the token.
"""
from __future__ import annotations

import hmac
import secrets
import threading
import time
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

RESULTS = {"published": "Published", "held": "Held for review", "unchanged": "No changes", "failed": "Failed"}
HEADERS = {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
}
STYLE = """
body{margin:0;background:#f8f6f2;color:#1e1e1e;font:16px/1.5 system-ui,sans-serif}main{max-width:56rem;margin:auto;padding:1.5rem 1rem}
h1{font-size:1.6rem;margin:0 0 1rem}h2{font-size:1.1rem;margin:2rem 0 .5rem}a{color:#982407}section,table{background:#fff;border:1px solid #ddd9d0;border-radius:.5rem}
section{padding:1rem 1.25rem;border-left:.4rem solid #2f6f4c}section.bad{border-left-color:#a8321a}section.busy{border-left-color:#8a4606}
section b{font-size:1.2rem}p{margin:.25rem 0}dl{display:grid;grid-template-columns:max-content 1fr;gap:.25rem 1.5rem;margin:1rem 0}dt{color:#625e57}dd{margin:0}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.5rem .75rem;border-bottom:1px solid #ddd9d0;vertical-align:top}
button{margin-top:.75rem;background:#982407;color:#fff;border:0;border-radius:.4rem;padding:.6rem 1.2rem;font:inherit;cursor:pointer}button:disabled{opacity:.5;cursor:default}
small{color:#625e57}"""


def duration(value: float) -> str:
    value = max(0, round(value))
    for size, name in ((86400, "day"), (3600, "hour"), (60, "minute")):
        if value >= size:
            count = round(value / size)
            return f"{count} {name}{'' if count == 1 else 's'}"
    return "less than a minute"


def moment(when: float | None, now: float) -> str:
    if not when:
        return "never"
    text = f"in {duration(when - now)}" if when > now else f"{duration(now - when)} ago"
    return f"{text} <small>({time.strftime('%Y-%m-%d %H:%M', time.gmtime(when))} UTC)</small>"


def page(worker, form_token: str) -> str:
    now, status, settings = time.time(), worker.read("status.json"), worker.settings
    started, waiting, problem = worker.running_since, worker.requested.is_set(), worker.health_problem()
    dry, busy = settings.dry_run, bool(started or waiting)
    if busy:
        look, title = "busy", "Running now" if started else "Starting"
        text = f"Started {duration(now - started)} ago. A run takes a few minutes." if started else "The run starts in a moment."
    elif problem:
        look, title, text = "bad", "Needs attention", problem
    elif status.get("failures"):
        look, title, text = "busy", "The last run failed", f"It tries again by itself. {status.get('problem', '')}"
    else:
        look, title, text = "good", "Working", "Waiting for the next run."

    repository = f"https://github.com/{settings.repository}"
    issues = "".join(f'<li><a href="{escape(repository)}/issues/{int(issue["number"])}">{escape(name)}</a></li>'
                     for name, issue in worker.read("issues.json").items())
    rows = "".join(
        f"<tr><td>{moment(run['at'], now)}</td><td>{escape(RESULTS.get(run['result'], run['result']))}{' (dry run)' if run.get('dry_run') else ''}</td>"
        f"<td>{duration(run['seconds'])}</td><td>{escape(run['text'])}</td></tr>" for run in status.get("runs", []))
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="{10 if busy else 60};url=/"><title>{escape(title)} - MuseumSpark data refresh</title><style>{STYLE}</style></head>
<body><main><h1>MuseumSpark data refresh</h1>
<section class="{look}"><b>{escape(title)}</b><p>{escape(text)}</p>
<form method="post" action="/run"><input type="hidden" name="token" value="{form_token}">
<button{' disabled' if busy else ''}>{'Make a dry run now' if dry else 'Refresh now'}</button></form></section>
<dl><dt>Mode</dt><dd>{'Dry run: publishes nothing' if dry else 'Publishes safe changes'}</dd>
<dt>Last successful run</dt><dd>{moment(status.get('last_success'), now)}</dd>
<dt>Next run</dt><dd>{'now' if busy or worker.next_run() <= now else moment(worker.next_run(), now)}</dd>
<dt>Schedule</dt><dd>every {duration(settings.interval)}</dd>
<dt>Container started</dt><dd>{moment(worker.started_at, now)}</dd>
<dt>Links</dt><dd><a href="{escape(repository)}/commits/main">Published changes</a></dd></dl>
{f'<h2>Open questions on GitHub</h2><ul>{issues}</ul>' if issues else ''}
<h2>Last runs</h2>{f'<div class="scroll"><table><tr><th>When</th><th>Result</th><th>Took</th><th>Details</th></tr>{rows}</table></div>' if rows else '<p>None yet.</p>'}
</main></body></html>"""


def server(worker, port: int = 8080) -> ThreadingHTTPServer:
    # Another website cannot read this value, so it cannot press the button through a visitor's browser.
    form_token = secrets.token_urlsafe(24)

    class Handler(BaseHTTPRequestHandler):
        timeout = 10
        server_version, sys_version = "data-refresh", ""

        def answer(self, code: int, body: str = "", **headers: str) -> None:
            data = body.encode()
            self.send_response(code)
            for name, value in (HEADERS | headers | {"Content-Length": str(len(data))}).items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path.split("?")[0] == "/":
                self.answer(200, page(worker, form_token))
            else:
                self.answer(404, "Not found")

        def do_POST(self) -> None:
            length = self.headers.get("Content-Length", "")
            if self.path != "/run" or not length.isdecimal() or int(length) > 1000:
                return self.answer(404, "Not found")
            sent = parse_qs(self.rfile.read(int(length)).decode("utf-8", "replace")).get("token", [""])[0]
            if not hmac.compare_digest(sent.encode(), form_token.encode()):
                return self.answer(403, '<p>This page was out of date. Nothing was started. <a href="/">Open it again</a>.</p>')
            worker.ask_for_run()
            self.answer(303, Location="/")

        def log_message(self, *_) -> None:
            """The container's log is for the runs."""

    listening = ThreadingHTTPServer(("", port), Handler)
    listening.daemon_threads = True
    return listening


def start(worker, port: int = 8080) -> ThreadingHTTPServer:
    listening = server(worker, port)
    threading.Thread(target=listening.serve_forever, daemon=True, name="dashboard").start()
    return listening
