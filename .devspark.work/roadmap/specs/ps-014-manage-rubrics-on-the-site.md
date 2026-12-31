---
id: ps-014
title: Manage rubrics on the site
status: proposed
order: 100
depends_on: [ps-011, ps-013]
blockers: []
delivery: []
---

# ps-014: Manage rubrics on the site

## Outcome

A signed-in user makes, changes and retires rubrics on the site, and sees how many museums each one covers. Nobody has to send files.

## Current Reality

- ps-013 plans rubrics as files, which the owner checks with a script. ps-011 plans the way for users' scores from the site into the repository.
- Accounts exist in ApiSpark, and an administrator approves each one. ApiSpark takes no rubrics.

## Scope and Independence

In scope:

- A list of all rubrics: the rules, who made them, the version, and how many museums have a score
- Making and changing a rubric, with the same checks as the script of ps-013 and a preview of what it affects
- Retiring a rubric, and bringing it back
- Scoring museums on one rubric, one museum after the other

Out of scope: rubrics from visitors without an account, and changing the priority formula.

It needs ApiSpark. Build it only if users make rubrics with files first and the files become a burden.

## Future Health

- The page and the script share one set of checks.
- Two people who change the same rubric must not erase each other's work.
- A rubric is text from outside: limit its size, and show it as text.

## Dependencies and Decisions

- Decided: users manage the rubrics. Basis: owner, 2026-12-31.
- Open: does the owner approve a rubric before everyone sees it? The answer to the open questions of ps-013 settles most of this.

## Completion Expectations

- A user makes a rubric and scores museums on it without help, and the site shows both after its next build.
- Someone who is not signed in can read rubrics and cannot change them.
- The owner can undo each change.
