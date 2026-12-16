# Automatic checks on every change (design)

Approved by David on 16.12.2026 ("do 1 and 2 now", ideas 1 and 2 of the improvement list).

## Why

Changes reach `main` in three ways: merged pull requests (daily update, event form, and from now on
Claude's work), files uploaded on github.com, and edits with the pencil icon. Only the first two
kinds of pull request run any check, and only on `data/events.json`. A broken `app.js`, a typo in
`events.json` made with the pencil, or a forgotten `?v=` bump goes live unnoticed until a visitor
sees it.

## Goals

- One workflow, **Checks**, that runs on every pull request and on every push to `main`.
- It runs what already exists (the events check, the 30 form tests) plus:
  - **browser tests** of the real page in Chromium, on a phone-size and a desktop-size screen:
    the list loads, filters, search, the event view, shared links, language switch, the form opens
    and refuses an empty entry, the legal pages load, and the page sends no request to any other
    site (the "no third-party requests" promise);
  - a **smoke test with the real `data/events.json`**: every upcoming event in the file shows as a flyer;
  - a **`?v=` check**: if `assets/*.js`, `assets/*.css` or the Worker file changed, the version tag
    that loads it must have changed too.
- When a check fails, GitHub shows a red cross on the pull request or commit and emails the person
  who pushed.

## Non-goals

- No build step for the site, and nothing the site itself loads. The test tools live in `tools/tests/`.
- No automatic bump of `?v=` (the workflow would have to push to `main` by itself). The check says
  what to change instead.
- No change to the daily update or event form workflows. Their pull requests are opened with the
  workflow's own key, which GitHub does not let start other workflows, so Checks runs on them
  after the merge (the push to `main`), not before. They already run the events check themselves.

## Anti-goals

- Tests that fail by themselves (depending on today's date, the network or other sites). The
  browser tests use their own small events file and a fixed clock (Wednesday 10.03.2027, 18:00,
  Berlin), and block every request that doesn't go to the local test server.

## Approaches

1. **Playwright as a library under Node's own test runner** (chosen). Matches the existing tests
   (`node:test`, no framework), one pinned dependency in `tools/tests/package.json`.
2. Playwright Test (`@playwright/test`). Nicer reports, but a second test style and config file.
3. No browser, only DOM tests with jsdom. Cheaper, but `<dialog>`, layout and real navigation
   (back button) can't be tested, which is where the bugs of the last weeks were.

## Left to the builder

Exact assertions, the fixture's events, the local static server.
