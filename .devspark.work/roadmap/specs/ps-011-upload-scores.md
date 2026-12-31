---
id: ps-011
title: Upload scores on the site
status: proposed
order: 70
depends_on: [ps-009]
blockers: []
delivery: []
---

# ps-011: Upload scores on the site

## Outcome

A signed-in user uploads a CSV file with scores and sees what it would change. The owner no longer has to run a script for each file.

## Current Reality

- ps-009 adds the template, the checks and the script. The owner runs it with a file that a user sends.
- Accounts exist in ApiSpark, and an administrator approves each one. ApiSpark takes no scores or files from users.
- Scores must reach the state files in the repository, which are the source of truth.

## Scope and Independence

In scope:

- An upload page for signed-in users, with the same checks and preview as the script
- Saving the scores without the owner approving each museum
- Showing the owner what changed, and letting the owner undo it

Out of scope: a form to score one museum, scores from visitors without an account, and changing the formula or the order of sources.

It needs ApiSpark. Build it only if the first files from users prove useful and running the script becomes a burden.

## Future Health

- The page and the script share one set of checks.
- An update that changes unusually many museums waits for the owner, as in the weekly refresh.
- A file is data from outside: limit its size and rows, and show its text as text.
- Uploading a corrected file replaces that user's values, and does not add them twice.

## Dependencies and Decisions

- Decided: every user can upload, and an account is enough. Basis: owner, 2026-12-31.
- Decided: this is separate from ps-009. Basis: owner, 2026-12-31.
- Open: how do scores get from ApiSpark into the repository? Decide before building. Recommended: a container on the owner's server asks
  ApiSpark for waiting files, checks them and sends back a report. The server then needs no open port to the internet. Keep it apart from the
  refresh container, which can write to the repository and should not read files from outside. No model is needed for this.

## Completion Expectations

- A user updates many museums with one upload, and the site shows the new scores after its next build.
- Someone who is not signed in cannot upload.
- A file with errors changes nothing and says what is wrong.
- The owner sees each update and can take it back.
