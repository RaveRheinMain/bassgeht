# Automatic checks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Checks" workflow that runs the events check, the form tests, a `?v=` check and browser tests on every pull request and push to `main`.

**Architecture:** Plain Node scripts and `node:test`; Playwright (library) drives Chromium against a tiny static server started inside the tests. Test-only dependencies live in `tools/tests/`.

**Tech Stack:** Node 22, node:test, Playwright 1.66.0 (Chromium), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-checks-design.md`

## Global Constraints

- Nothing new is loaded by the site; no build step; no `package.json` at the repository root.
- Browser tests are deterministic: fixture data, fixed clock 2027-03-10T18:00 Europe/Berlin, timezone Europe/Berlin, every non-local request aborted.
- Messages a person reads (workflow step names, failure texts) in plain English, saying what to change.

## Review Focus

1. A shared link to an event that is over: the list shows, the address loses `event=`.
2. Search with accents and genre names ("noah" finds NØAH, "drum" finds Drum & Bass).
3. Back button after opening an event closes it and restores the address.
4. An asset changed in one HTML file's tag but not another's (`style.css` is loaded by three pages).
5. A push of a brand-new branch (`before` is all zeros) must not fail the `?v=` check.

---

### Task 1: `?v=` check

**Files:** Create `tools/check-version-tags.mjs`, `tools/tests/version-tags.test.mjs`

**Interfaces:**
- Produces: `findVersionTags(text: string) -> Array<{ file: string, tag: string }>` (matches `assets/…?v=` and `worker/…?v=`);
  `staleTags({ changed: string[], before: Record<page, text>, after: Record<page, text> }) -> string[]` (problems);
  CLI `node tools/check-version-tags.mjs <base-commit>`.

- [ ] Tests: unchanged asset → no problem; changed `assets/app.js` with same tag in `index.html` → one problem naming `index.html` and `assets/app.js`; changed `style.css`, bumped in `index.html` only → problems for `impressum.html` and `datenschutz.html`; changed worker file with `RULES_URL` unchanged in `assets/form.js` → problem; base `0000…` → skipped.
- [ ] Run, see them fail; implement; run, see them pass; commit.

### Task 2: Browser tests

**Files:** Create `tools/tests/package.json` (+ lock), `tools/tests/server.mjs`, `tools/tests/fixtures/events.json`, `tools/tests/site.test.mjs`, `tools/tests/real-data.test.mjs`

**Interfaces:**
- Produces: `startServer(root: string) -> Promise<{ url: string, close(): Promise<void> }>`; `openPage({ viewport, url, fixture = true }) -> { page, errors: string[], foreign: string[] }`.

- [ ] Tests in `site.test.mjs` (phone 390×844 unless named): 5 of 6 fixture events show, past one doesn't, first group "Heute"; no console errors; no foreign requests; genre chip `dnb` → 1 flyer, `genre=dnb` in the address, reset → 5; search "noah" → 1, "drum" → 1; `?when=weekend` → 2; open an event → dialog with name, line-up, "12,50 €"; back → closed, no `event=`; `?event=<id>` opens it; `?event=<past id>` → list, no `event=`; EN button → `lang="en"`, "Data last updated"; "+ Event" → form opens, empty submit → fields marked invalid, no request to the Worker; desktop 1280×900 shows the filters without the toggle; impressum and datenschutz load without errors.
- [ ] `real-data.test.mjs`: with the real `data/events.json` and the real clock, the number of flyers equals the number of events whose end (`endOf` in `tools/lib/event-time.mjs`) is after now in Berlin.
- [ ] Run, make a deliberate break (e.g. drop the search's genre names) to see a test fail, undo, run green; commit.

### Task 3: Workflow and docs

**Files:** Create `.github/workflows/checks.yml`; Modify `README.md`

- [ ] Workflow: `on: pull_request, push: branches [main], workflow_dispatch`; `permissions: contents: read`; steps: checkout (`fetch-depth: 0`), Node 22, events check, form tests, `?v=` check against the PR base or `github.event.before`, `npm ci` + `npx playwright install --with-deps chromium` in `tools/tests`, `npm test` there.
- [ ] README: a "Checks" section (what runs, how to run it locally, what a red cross means).
- [ ] Run every step locally; commit.
