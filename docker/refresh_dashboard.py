"""
The data refresh's web page: how it is doing, what needs a person, what the last runs changed, what the dataset has and
lacks, the log of the last run, and a button that starts a run now.

It has no sign-in, so publish its port only on this computer or the home network. The button starts the same checked run
as the schedule and nothing else. The page never shows the token.
"""
from __future__ import annotations

import calendar
import hmac
import secrets
import threading
import time
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote

SITE = "https://museum.makeboldspark.com"
KINDS = {"closed": "May have closed", "renamed": "May have a new name", "website": "Website problems"}
TOKEN_WARNING = 14 * 86400
LISTED = 100   # Museums in one list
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
small{color:#625e57}ul{margin:.25rem 0;padding-left:1.25rem}h3{font-size:1rem;margin:1rem 0 .25rem}summary{cursor:pointer}details{margin:.25rem 0}
pre{background:#fff;border:1px solid #ddd9d0;padding:1rem;overflow:auto;font-size:.85rem;white-space:pre-wrap;overflow-wrap:anywhere}"""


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


def link(address: str, text: str) -> str:
    if not address.startswith(("https://", "http://")):
        return escape(text)
    return f'<a href="{escape(address)}" rel="noreferrer">{escape(text)}</a>'


def museum(item: dict) -> str:
    return link(f"{SITE}/museums/{quote(item['museum_id'])}", item["name"])


def bullets(items: list[str]) -> str:
    more = f"<li>And {len(items) - LISTED} more</li>" if len(items) > LISTED else ""
    return "<ul>" + "".join(f"<li>{item}</li>" for item in items[:LISTED]) + more + "</ul>"


def count(number: int | None) -> str:
    return "unknown" if number is None else f"{number:,}"


def token_expiry(token: dict) -> float | None:
    """GitHub writes 2027-03-28 22:00:00 UTC, or an offset. A few hours do not matter here."""
    try:
        return calendar.timegm(time.strptime((token.get("expires") or "")[:19], "%Y-%m-%d %H:%M:%S"))
    except ValueError:
        return None


def token_line(token: dict, now: float) -> str:
    if not token:
        return "Not checked yet"
    expiry = token_expiry(token)
    ends = f". Expires {moment(expiry, now)}" if expiry else ""
    return f"{escape(token['text'].rstrip('.'))}{ends}. <small>Checked {duration(now - token['at'])} ago</small>"


def attention(latest: dict, token: dict, repository: str, now: float) -> str:
    """What a person has to decide or fix. The lists are as the last finished run found them."""
    parts, expiry = [], token_expiry(token)
    if token.get("ok") is False:
        parts.append(f"<h3>GitHub token</h3><p>{escape(token['text'])}</p>")
    elif expiry and expiry - now < TOKEN_WARNING:
        parts.append(f"<h3>GitHub token</h3><p>Expires {moment(expiry, now)}. Make a new one and put it in the stack's variables.</p>")
    if latest.get("concerns"):
        parts.append("<h3>The last update was not published, because it is unusual</h3>" + bullets([escape(c) for c in latest["concerns"]])
                     + (f"<p>{link(f'{repository}/compare/main...data-refresh-review', 'Compare it with the published data')}</p>" if latest.get("on_branch") else ""))
    for kind, title in KINDS.items():
        if found := latest.get("museums", {}).get(kind):
            parts.append(f"<h3>{title} ({len(found)})</h3>" + bullets([f"{museum(f)}: {escape(f['text'])} ({link(f['link'], 'source')})" for f in found]))
    if problems := latest.get("programs", {}).get("problems"):
        parts.append("<h3>Membership lists</h3>" + bullets([escape(p) for p in problems]))
    if not parts:
        return "<p>Nothing.</p>" if latest else "<p>Known after the first finished run.</p>"
    return "".join(parts)


def changed(run: dict) -> str:
    """The museums whose number of paintings or membership programs a run changed."""
    if not run.get("changed"):
        return ""
    items = [f"{museum(c)}: " + (escape(c["text"]) if "text" in c else f"{c['before']} → {c['after']}") for c in run["changes"]]
    more = f"<p>And {run['changed'] - len(items)} more.</p>" if run["changed"] > len(items) else ""
    return f"<details><summary>{run['changed']} change{'' if run['changed'] == 1 else 's'}</summary>{bullets(items)}{more}</details>"


def inventory_part(inventory: dict | None) -> str:
    if not inventory:
        return "<p>Known after the first finished run.</p>"
    rows = (("Museums", f"{count(inventory['museums'])}, of which {count(inventory['closed'])} closed"),
            ("Complete records", count(inventory["complete"])), ("Museums with known paintings", count(inventory["with_art"])),
            ("Artists", count(inventory["artists"])), ("Paintings", f"{count(inventory['paintings'])} <small>(a shared collection counts for each museum)</small>"),
            ("Art facts from", escape(inventory["retrieved_on"] or "unknown")))
    gaps = "".join(f"<details><summary>{escape(gap['what'])}: {count(len(gap['museums']))}</summary>{bullets([museum(m) for m in gap['museums']])}</details>"
                   if gap["museums"] else f"<p>{escape(gap['what'])}: 0</p>" for gap in inventory["gaps"])
    return "<dl>" + "".join(f"<dt>{name}</dt><dd>{value}</dd>" for name, value in rows) + f"</dl><h3>Gaps</h3>{gaps}"


def programs_part(programs: dict | None) -> str:
    """The reciprocal membership programs, and when each list was read."""
    if not programs or not programs.get("lists"):
        return "<p>Known after the first finished run.</p>"
    rows = "".join(f"<tr><td>{escape(p['name'])}</td><td>{count(p['museums'])} of {count(p['listed'])}</td><td>{escape(p['list_date'] or 'no date')}</td>"
                   f"<td>{escape(p['read_on'] or 'kept by hand')}</td></tr>" for p in programs["lists"])
    unread = bullets([escape(p) for p in programs["unread"]]) if programs.get("unread") else ""
    return ('<div class="scroll"><table><tr><th>List</th><th>Museums we have</th><th>Date of the list</th><th>Last read</th></tr>'
            f"{rows}</table></div><p>{count(programs['unlisted'])} places on the lists have no record here. They are in reports/programs/review.csv.</p>{unread}")


def document(title: str, refresh: str, body: str) -> str:
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{refresh}<title>{escape(title)} - MuseumSpark data refresh</title><style>{STYLE}</style></head>
<body><main>{body}</main></body></html>"""


def log_page(worker) -> str:
    running = worker.running_since
    return document("Log", '<meta http-equiv="refresh" content="10">' if running else "",
                    f"<h1>Log of the {'current' if running else 'last'} run</h1><p><a href=\"/\">Back to the status</a>. Times are UTC.</p>"
                    f"<pre>{escape(worker.run_log()) or 'Nothing yet.'}</pre>")


def page(worker, form_token: str) -> str:
    now, status, settings = time.time(), worker.read("status.json"), worker.settings
    started, waiting, problem = worker.running_since, worker.requested.is_set(), worker.health_problem()
    dry, busy = settings.dry_run, bool(started or waiting)
    latest, token = worker.read("latest.json"), worker.read("token.json")
    if token.get("ok") is False and not problem:
        problem = token["text"]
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
        f"<td>{duration(run['seconds'])}</td><td>{escape(run['text'])}{changed(run)}</td></tr>" for run in status.get("runs", []))
    # Slow while idle, because a refresh closes the lists that a person has opened.
    return document(title, f'<meta http-equiv="refresh" content="{10 if busy else 600};url=/">', f"""<h1>MuseumSpark data refresh</h1>
<section class="{look}"><b>{escape(title)}</b><p>{escape(text)}</p>
<form method="post" action="/run"><input type="hidden" name="token" value="{form_token}">
<button{' disabled' if busy else ''}>{'Make a dry run now' if dry else 'Refresh now'}</button></form></section>
<dl><dt>Mode</dt><dd>{'Dry run: publishes nothing' if dry else 'Publishes safe changes'}</dd>
<dt>Last successful run</dt><dd>{moment(status.get('last_success'), now)}</dd>
<dt>Next run</dt><dd>{'now' if busy or worker.next_run() <= now else moment(worker.next_run(), now)}</dd>
<dt>Schedule</dt><dd>every {duration(settings.interval)}</dd>
<dt>Container started</dt><dd>{moment(worker.started_at, now)}</dd>
<dt>GitHub token</dt><dd>{token_line(token, now)}</dd>
<dt>Links</dt><dd><a href="/log">Log of the {'current' if started else 'last'} run</a> · <a href="{escape(repository)}/commits/main">Published changes</a> · <a href="{SITE}/search">Search the museums</a></dd></dl>
<h2>Needs your attention</h2>
{f"<p><small>Found {duration(now - latest['at'])} ago, in the last finished run.</small></p>" if latest else ''}{attention(latest, token, repository, now)}
{f'<h3>Issues on GitHub</h3><ul>{issues}</ul>' if issues else ''}
<h2>Last runs</h2>{f'<div class="scroll"><table><tr><th>When</th><th>Result</th><th>Took</th><th>Details</th></tr>{rows}</table></div>' if rows else '<p>None yet.</p>'}
<h2>Membership programs</h2>{programs_part(latest.get('programs'))}
<h2>Inventory</h2>{inventory_part(latest.get('inventory'))}""")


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
            elif self.path == "/log":
                self.answer(200, log_page(worker))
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
