---
id: data-refresh
type: operations-runbook
title: Data Refresh
source_of_truth:
  - docker/refresh_worker.py
  - docker/refresh_dashboard.py
  - scripts/refresh/job.py
  - docker-compose.yml
aliases:
  - refresh worker
  - portainer
---

# Data Refresh

A container refreshes the free data once a week and publishes it when nothing looks wrong. It is one worker with
a small status page. The site stays on GitHub Pages.

## The rule: free public information only

The refresh updates data only from free public information: Wikidata and the open catalogues of the Metropolitan Museum,
the Museum of Modern Art and the National Gallery of Art, all CC0. It never uses Google data, paid services or language
models. It asks museum websites whether the page is still there and copies nothing from them. A new source needs a license that
allows this use, and a line here.

**One exception: the lists of the reciprocal membership programs.** NARM, ROAM, MARP and the Walker Art Center publish who takes
part, without a license. The refresh reads these public lists and keeps facts only: name, place, phone, website and limits. It copies
no descriptions, pictures or logos, and the site links to each list. A list whose server asks programs to stay away is kept by hand.
See [the guide to the lists](../../reports/programs/README.md).

## What a run does

1. Gets the latest `main` and runs `scripts/refresh/job.py` from it.
2. Reads the membership programs' lists again and refreshes `data/programs/rosters.json`, `data/programs/memberships.json` and
   `reports/programs/review.csv`. When no museum changed, it saves the new check date only once every 28 days.
3. Refreshes `data/art/holdings.json` and `reports/art/review.csv`. These five files are the only ones it can commit.
4. Checks the museum records and runs the Python tests.
5. Commits a normal change to `main`, which publishes the site. Without a change there is no commit.
6. Looks for museums that a person should check. It never changes, adds or removes a museum record.

A change is held when a test fails, a museum loses all its paintings, a museum changes by at least 10 paintings and more
than 20%, or a total falls more than 2% or rises more than 10%. It is also held when more than 5% of a program's museums leave at
once, more than 15% join, or its list gets more than 5% shorter.

## Issues it opens

| Issue | What to do |
|---|---|
| Changes held for review | Compare the branch `data-refresh-review` with `main`. Merge it if the changes are right |
| Museums to look at | Correct the record, or add a line to `reports/refresh/ignore.csv` (`kind` is `closed`, `renamed` or `website`) |
| Runs are failing | Three runs failed in a row. Read the container's log |

- A website is listed when its address no longer exists, or its page is gone while the front page works, in two runs in a
  row. Other failures are ignored, because many museums block programs.
- A closure is listed when Wikidata dates it in the last three years. Wikidata can be wrong, so check first.
- An issue closes by itself when it is settled. If you close the museum list yourself, it returns only when the list changes.

When you correct a website, add the old link to `data/index/former-websites.csv`. The Walker roster still has it, and
without that line the next roster import could add the museum a second time.

The repository is public, so the issues are too.

## The status page

It shows:

- whether the refresh works, the next run, and whether the GitHub token works, can write, and when it expires. The token is
  checked at the start and once a day, without changing anything on GitHub
- what needs a person: why an update was held, and museums that may have closed, been renamed or lost their website
- the last ten runs, with the museums whose number of paintings changed, and the log of the last run
- what the dataset has, and which museums lack a position, address, description or score

The lists come from the last finished run. A correction shows after the next one.

The button starts the same checked run as the schedule, and the next scheduled run is then a full interval later. In a dry
run it publishes nothing.

- By default only the server itself can open it, on port 8087. For the home network, set the stack variable `BIND_ADDRESS`
  to the server's address on that network, and `WEB_PORT` if 8087 is taken. Then open `http://<that address>:8087`.
- It has no sign-in. Anyone who can reach it can read the status and start a run, so never put it on the internet.
- It never shows the token.

## Setting it up in Portainer

1. On GitHub, make a fine-grained personal access token for this repository only, with **Contents** and **Issues** set to
   read and write.
2. In Portainer: Stacks, Add stack, Repository. Use this repository, `refs/heads/main` and `docker-compose.yml`.
3. Add the stack variables `GITHUB_TOKEN` and `REFRESH_DRY_RUN=true`, and deploy. The first run starts at once.
4. Read the container's log. It says what it would publish, and ends with "Run finished".
5. Remove `REFRESH_DRY_RUN` and update the stack. A dry run counts as a run, so the first real one is a week later. To
   start one now, use "Refresh now" on the status page.

To change a setting later, edit the variables of the stack, not of the container, and redeploy the stack.

`docker-compose.secrets.yml` reads the token from a file instead, which keeps it out of Portainer.

| Variable | Default | |
|---|---|---|
| `REFRESH_INTERVAL` | `7d` | Time between runs |
| `REFRESH_RETRY` | `1h` | Wait after a failed run; doubles each time, up to a day |
| `REFRESH_TIMEOUT` | `30m` | Longest time a run can take |
| `REFRESH_DRY_RUN` | `false` | `true` publishes nothing |
| `BIND_ADDRESS` | `127.0.0.1` | Address of the status page |
| `WEB_PORT` | `8087` | Port of the status page |

## Updating it

Changes to `scripts/` need nothing: each run uses the latest `main`. After a change to `docker/`, the compose file or
`scripts/requirements.txt`, choose "Pull and redeploy" in Portainer. The workflow `refresh-image.yml` builds the image and
makes a dry run when those files change.

The volume `refresh-state` remembers the last run, failing websites and issue numbers. It can be deleted. The next run
then starts again, and open issues may be opened a second time.

## Not included yet

Addresses and positions. `build-location-data.py` can compare them, but its main source is OpenStreetMap. That needs
credit on the site and a decision first.
