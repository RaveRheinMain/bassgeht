// Tests for tools/check-version-tags.mjs (the "?v=" check).
// Run with:  node --test tools/tests/version-tags.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findVersionTags, staleTags } from '../check-version-tags.mjs';

const page = (tag) =>
  `<link rel="stylesheet" href="assets/style.css?v=${tag}">\n` +
  `<script src="assets/app.js?v=${tag}" defer></script>\n`;
const legal = (tag) =>
  `<link rel="stylesheet" href="assets/style.css?v=${tag}">\n<script src="assets/legal.js?v=${tag}" defer></script>\n`;
const form = (tag) => `var RULES_URL = 'worker/bassgeht-submit.mjs?v=${tag}';`;

const files = (t) => ({
  'index.html': page(t.index || 'a'),
  'impressum.html': legal(t.impressum || 'a'),
  'datenschutz.html': legal(t.datenschutz || 'a'),
  'assets/form.js': form(t.form || 'a')
});

test('finds the version tags in a page', () => {
  assert.deepEqual(findVersionTags(page('2026-12-15-review')), [
    { file: 'assets/style.css', tag: '2026-12-15-review' },
    { file: 'assets/app.js', tag: '2026-12-15-review' }
  ]);
  assert.deepEqual(findVersionTags(form('x1')), [{ file: 'worker/bassgeht-submit.mjs', tag: 'x1' }]);
});

test('nothing changed: no problem', () => {
  assert.deepEqual(staleTags({ changed: [], before: files({}), after: files({}) }), []);
});

test('a changed file whose tag was raised everywhere: no problem', () => {
  assert.deepEqual(staleTags({
    changed: ['assets/style.css'],
    before: files({}),
    after: files({ index: 'b', impressum: 'b', datenschutz: 'b' })
  }), []);
});

test('changed app.js with the same tag: one problem that says what to do', () => {
  const problems = staleTags({ changed: ['assets/app.js'], before: files({}), after: files({}) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /assets\/app\.js/);
  assert.match(problems[0], /index\.html/);
  assert.match(problems[0], /\?v=a/);
});

test('changed style.css, raised only in index.html: the two legal pages are named', () => {
  const problems = staleTags({ changed: ['assets/style.css'], before: files({}), after: files({ index: 'b' }) });
  assert.equal(problems.length, 2);
  assert.match(problems.join('\n'), /impressum\.html/);
  assert.match(problems.join('\n'), /datenschutz\.html/);
  assert.doesNotMatch(problems.join('\n'), /index\.html/);
});

test('changed Worker file with RULES_URL unchanged in form.js: problem', () => {
  const problems = staleTags({ changed: ['worker/bassgeht-submit.mjs'], before: files({}), after: files({}) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /assets\/form\.js/);
  assert.match(problems[0], /worker\/bassgeht-submit\.mjs/);
});

test('a page that is new (no "before"): no problem', () => {
  const before = files({});
  delete before['impressum.html'];
  assert.deepEqual(staleTags({ changed: ['assets/style.css'], before, after: files({ index: 'b', datenschutz: 'b' }) }), []);
});

test('changed files that no page loads with a tag (fonts, data) are ignored', () => {
  assert.deepEqual(staleTags({ changed: ['data/events.json', 'assets/fonts/x.woff2'], before: files({}), after: files({}) }), []);
});
