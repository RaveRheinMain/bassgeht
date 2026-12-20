// Tests for the event form: the Worker's checks and the workflow's changes to data/events.json.
// Run with:  node tools/submissions/test.mjs
// Uses only Node's built-in test runner, nothing to install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/bassgeht-submit.mjs';
import { applyEntry, prText, rebaseEvents, insertSorted, guessSourceName, mdEsc } from './lib.mjs';
import { checkEvents } from '../check-events.mjs';

const { normalizeSubmission, formToEvent, parsePrice, priceToText, checkUrl, splitLineup, checkNewGenre } = worker.rules;
const TODAY = '2026-12-14';
const ctx = { today: TODAY, events: null, genres: ['psytrance', 'hardcore'] };

const goodNew = () => ({
  kind: 'new',
  fields: {
    name: '  Bass  Nacht ', date: '2027-01-15', startTime: '23:00', endTime: '06:00', city: 'Mainz',
    venue: 'Haus Mainusch', address: 'Johannes-Gutenberg-Universität', genres: ['dnb', 'bass'],
    lineup: 'Artist One\nArtist Two\n\n', price: 'VVK 10 € / AK 12 €',
    sourceUrl: 'instagram.com/p/abc', ticketUrl: '', promoter: 'Crew X', description: 'Eine Nacht mit Bass.'
  },
  note: 'Hallo!',
  lang: 'de'
});

const DATA = () => ({
  updated: '2026-12-12',
  genres: { psytrance: { de: 'Psytrance', en: 'Psytrance', color: '#d4ff8a' } },
  events: [
    { id: '2027-01-15-early', name: 'Early', start: '2027-01-15T20:00', city: 'Mainz', venue: 'Haus Mainusch', genres: ['techno'], lineup: [], price: null, sourceName: 'x', sourceUrl: 'https://a.de', lastChecked: '2026-12-12' },
    { id: '2027-01-15-same-time', name: 'Same', start: '2027-01-15T23:00', city: 'Frankfurt', venue: 'Tanzhaus West', genres: ['techno'], lineup: [], price: 10, sourceName: 'y', sourceUrl: 'https://b.de', lastChecked: '2026-12-12' },
    { id: '2027-01-16-later', name: 'Later', start: '2027-01-16', city: 'Offenbach', venue: 'MTW', address: 'Nordring 131', genres: ['house'], lineup: ['A'], price: 15, priceNote: 'VVK 15 € / AK 18 €', sourceName: 'MTW', sourceUrl: 'https://c.de', lastChecked: '2026-12-12' }
  ]
});

// ---------- Field checks ----------

test('a correct new entry passes and is cleaned', () => {
  const { errors, payload } = normalizeSubmission(goodNew(), ctx);
  assert.deepEqual(errors, {});
  assert.equal(payload.fields.name, 'Bass Nacht');
  assert.deepEqual(payload.fields.lineup, ['Artist One', 'Artist Two']);
  assert.equal(payload.fields.sourceUrl, 'https://instagram.com/p/abc');
  assert.equal(payload.kind, 'new');
  assert.equal(payload.note, 'Hallo!');
});

test('required fields, past dates, wrong city and genres are refused', () => {
  const raw = goodNew();
  Object.assign(raw.fields, { name: '', date: '2026-12-13', city: 'Köln', genres: ['schlager'], sourceUrl: '' });
  const { errors } = normalizeSubmission(raw, ctx);
  assert.deepEqual(errors, { name: 'required', date: 'past', city: 'invalid', genres: 'invalid', sourceUrl: 'required' });
});

test('every city of every region is accepted, also of a region the site does not show yet', () => {
  for (const city of ['Frankfurt', 'Hanau', 'Mannheim', 'Heidelberg', 'Ludwigshafen']) {
    const raw = goodNew();
    raw.fields.city = city;
    assert.deepEqual(normalizeSubmission(raw, ctx).errors, {}, city);
  }
  assert.deepEqual(worker.rules.CITIES, Object.values(worker.rules.REGIONS).flat());
});

test('check-events refuses a city that is in no region', () => {
  const event = { id: '2027-01-15-x', name: 'X', start: '2027-01-15T23:00', city: 'Mainz-Kastel', venue: 'Y', genres: ['techno'], lineup: [], price: null, sourceName: 'x', sourceUrl: 'https://a.de', lastChecked: '2026-12-12' };
  assert.match(checkEvents({ events: [event] }).join('\n'), /city "Mainz-Kastel" is not one of/);
  assert.deepEqual(checkEvents({ events: [{ ...event, city: 'Mannheim' }] }), []);
});

test('check-events refuses a source on a third-party calendar, but not a big ticket shop', () => {
  const event = { id: '2027-01-15-x', name: 'X', start: '2027-01-15T23:00', city: 'Mainz', venue: 'Y', genres: ['techno'], lineup: [], price: null, sourceName: 'x', sourceUrl: 'https://de.ra.co/events/123', lastChecked: '2026-12-12' };
  assert.match(checkEvents({ events: [event] }).join('\n'), /"sourceUrl" is on de\.ra\.co, a third-party site/);
  assert.deepEqual(checkEvents({ events: [{ ...event, sourceUrl: 'https://club.de/programm', ticketUrl: 'https://www.eventim.de/event/1' }] }), []);
});

test('dates too far ahead, end without start and bad times are refused', () => {
  const raw = goodNew();
  Object.assign(raw.fields, { date: '2028-06-01', startTime: '', endTime: '25:00' });
  assert.deepEqual(normalizeSubmission(raw, ctx).errors, { date: 'too-far', endTime: 'invalid' });
  Object.assign(raw.fields, { date: '2027-01-01', startTime: '', endTime: '05:00' });
  assert.deepEqual(normalizeSubmission(raw, ctx).errors, { endTime: 'end-without-start' });
});

test('links: https only, no third-party calendars, no links in names', () => {
  assert.deepEqual(checkUrl('http://club.de'), ['http://club.de', 'https']);
  assert.equal(checkUrl('https://ra.co/events/123')[1], 'third-party');
  assert.equal(checkUrl('https://de.ra.co/events/123')[1], 'third-party');
  assert.equal(checkUrl('https://xceed.me/x')[1], 'third-party');
  assert.equal(checkUrl('https://bra.co/x')[1], '');
  assert.equal(checkUrl('javascript:alert(1)')[1], 'https');
  assert.equal(checkUrl('https://user:pw@club.de')[1], 'url');
  assert.equal(checkUrl('club')[1], 'url');
  const raw = goodNew();
  raw.fields.name = 'Cheap pills www.spam.example';
  raw.fields.ticketUrl = 'https://www.residentadvisor.net/x';
  assert.deepEqual(normalizeSubmission(raw, ctx).errors, { name: 'no-links', ticketUrl: 'third-party' });
});

test('too long texts and too many genres are refused', () => {
  const raw = goodNew();
  raw.fields.description = 'x'.repeat(401);
  raw.fields.genres = ['techno', 'house', 'dnb', 'bass', 'trance'];
  raw.note = 'y'.repeat(1001);
  assert.deepEqual(normalizeSubmission(raw, ctx).errors, { description: 'too-long', genres: 'too-many', note: 'too-long' });
});

test('extra genres from events.json are allowed', () => {
  const raw = goodNew();
  raw.fields.genres = ['psytrance'];
  assert.deepEqual(normalizeSubmission(raw, ctx).errors, {});
  raw.fields.genres = ['psytrance'];
  assert.deepEqual(normalizeSubmission(raw, { ...ctx, genres: [] }).errors, { genres: 'invalid' });
});

test('a suggested new genre is cleaned, capped and added to the genres', () => {
  const entry = (newGenre, genres = ['techno']) => { const e = goodNew(); e.fields.genres = genres; e.fields.newGenre = newGenre; return e; };
  let r = normalizeSubmission(entry('  dubstep '), ctx);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.payload.fields.genres, ['techno', 'dubstep']);
  assert.equal(r.payload.fields.newGenre, 'Dubstep');
  // a new genre alone is enough
  r = normalizeSubmission(entry('UK Garage', []), ctx);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.payload.fields.genres, ['uk-garage']);
  // other spellings of known genres become those, and are not new
  r = normalizeSubmission(entry('Drum & Bass'), ctx);
  assert.deepEqual(r.payload.fields.genres, ['techno', 'dnb']);
  assert.equal(r.payload.fields.newGenre, '');
  r = normalizeSubmission(entry('Psytrance'), ctx);
  assert.deepEqual(r.payload.fields.genres, ['techno', 'psytrance']);
  assert.equal(r.payload.fields.newGenre, '');
  // genres that events use already count as known
  r = normalizeSubmission(entry('Jungle'), { ...ctx, events: [{ id: 'x', genres: ['jungle'] }] });
  assert.equal(r.payload.fields.newGenre, '');
  // junk
  assert.equal(normalizeSubmission(entry('evil.com'), ctx).errors.newGenre, 'invalid');
  assert.equal(normalizeSubmission(entry('https://x.de'), ctx).errors.newGenre, 'invalid');
  assert.equal(normalizeSubmission(entry('1234'), ctx).errors.newGenre, 'invalid');
  assert.equal(normalizeSubmission(entry('<b>Bass</b>'), ctx).errors.newGenre, 'invalid');
  assert.equal(normalizeSubmission(entry('x'.repeat(31)), ctx).errors.newGenre, 'too-long');
  assert.equal(normalizeSubmission(entry(['a']), ctx).errors.newGenre, 'invalid');
  assert.equal(normalizeSubmission(entry('Dubstep', ['techno', 'house', 'dnb', 'bass']), ctx).errors.genres, 'too-many');
  // the workflow checks the cleaned entry again: still fine
  const once = normalizeSubmission(entry('Dubstep'), ctx).payload;
  const again = normalizeSubmission(once, { ...ctx, lenient: true });
  assert.deepEqual(again.errors, {});
  assert.deepEqual(again.payload.fields, once.fields);
  // in an edit, a new genre comes with the list of genres
  const edit = { kind: 'edit', id: 'e1', note: 'Dubstep fehlt', fields: { newGenre: 'Dubstep' } };
  assert.equal(normalizeSubmission(edit, ctx).errors.form, 'invalid');
  edit.fields.genres = ['techno'];
  r = normalizeSubmission(edit, ctx);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.payload.fields.genres, ['techno', 'dubstep']);
  assert.deepEqual(checkNewGenre('', []), { id: '', name: '' });
});

test('a new genre goes into "genres" of the file and is flagged in the pull request', () => {
  const e = goodNew(); e.fields.genres = ['techno']; e.fields.newGenre = 'Dubstep';
  const { payload } = normalizeSubmission(e, ctx);
  const result = applyEntry(DATA(), payload, TODAY);
  assert.deepEqual(result.data.genres.dubstep, { de: 'Dubstep', en: 'Dubstep' });
  assert.deepEqual(Object.keys(result.data), ['updated', 'genres', 'events']);
  assert.deepEqual(result.event.genres, ['techno', 'dubstep']);
  const pr = prText(payload, result);
  assert.match(pr.title, /neues Genre: Dubstep$/);
  assert.match(pr.body, /\*\*New genre: Dubstep\*\*/);
  assert.match(pr.body, /techno, \*\*dubstep \(new\)\*\*/);
  // without "genres" in the file, it is added before the events
  const bare = DATA(); delete bare.genres;
  assert.deepEqual(Object.keys(applyEntry(bare, payload, TODAY).data), ['updated', 'genres', 'events']);
  // an edit with a new genre
  const edit = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', note: 'Dubstep', fields: { genres: ['house'], newGenre: 'dubstep' } }, { ...ctx, events: DATA().events }).payload;
  const r2 = applyEntry(DATA(), edit, TODAY);
  assert.deepEqual(r2.event.genres, ['house', 'dubstep']);
  assert.ok(r2.data.genres.dubstep);
  assert.match(prText(edit, r2).body, /house, \*\*dubstep \(new\)\*\*/);
});

test('rebaseEvents keeps genres added on main next to the pull request\'s new genre', () => {
  const base = DATA();
  const head = DATA(); head.genres.dubstep = { de: 'Dubstep', en: 'Dubstep' };
  const main = DATA(); main.genres.hardcore = { de: 'Hardcore', en: 'Hardcore', color: '#ff7e7e' };
  const { data } = rebaseEvents(base, head, main);
  assert.deepEqual(Object.keys(data.genres).sort(), ['dubstep', 'hardcore', 'psytrance']);
});

test('control characters and line breaks are removed from single-line fields', () => {
  const raw = goodNew();
  raw.fields.name = 'Bass\u0000\nNacht‮';
  raw.fields.description = 'Zeile 1\r\nZeile 2\n\n\n\nZeile 3';
  const { payload } = normalizeSubmission(raw, ctx);
  assert.equal(payload.fields.name, 'Bass Nacht');
  assert.equal(payload.fields.description, 'Zeile 1\nZeile 2\n\nZeile 3');
});

test('edits: need a reason and a change, the event must exist, date and times come together', () => {
  const events = DATA().events;
  const base = { kind: 'edit', id: '2027-01-16-later', fields: {}, note: '' };
  assert.deepEqual(normalizeSubmission(base, { ...ctx, events }).errors, { note: 'required', form: 'nothing' });
  assert.deepEqual(normalizeSubmission({ ...base, note: 'x', remove: true }, { ...ctx, events }).errors, {});
  assert.deepEqual(normalizeSubmission({ ...base, id: 'nope', note: 'x', remove: true }, { ...ctx, events }).errors, { form: 'gone' });
  assert.deepEqual(normalizeSubmission({ ...base, id: '../etc', note: 'x', remove: true }, { ...ctx, events }).errors, { form: 'invalid' });
  assert.deepEqual(normalizeSubmission({ ...base, note: 'x', fields: { date: '2027-01-16' } }, { ...ctx, events }).errors, { form: 'invalid' });
  // an edit may not empty a required field
  assert.deepEqual(normalizeSubmission({ ...base, note: 'x', fields: { venue: ' ' } }, { ...ctx, events }).errors, { venue: 'required' });
  // yesterday is fine for an edit (the night may run past midnight), not for a new event
  assert.deepEqual(normalizeSubmission({ ...base, note: 'x', fields: { date: '2026-12-13', startTime: '', endTime: '' } }, { ...ctx, events }).errors, {});
});

test('unknown kinds and junk are refused', () => {
  assert.deepEqual(normalizeSubmission(null, ctx).errors, { form: 'invalid' });
  assert.deepEqual(normalizeSubmission({ kind: 'delete' }, ctx).errors, { form: 'invalid' });
  const raw = goodNew();
  raw.fields.name = { evil: true };
  assert.equal(normalizeSubmission(raw, ctx).errors.name, 'invalid');
});

test('prices', () => {
  assert.deepEqual(parsePrice(''), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('frei'), { price: 0, priceNote: null });
  assert.deepEqual(parsePrice('12'), { price: 12, priceNote: null });
  assert.deepEqual(parsePrice('12,50 €'), { price: 12.5, priceNote: null });
  assert.deepEqual(parsePrice('VVK 10 € / AK 12 €'), { price: 10, priceNote: 'VVK 10 € / AK 12 €' });
  assert.deepEqual(parsePrice('frei bis 0 Uhr'), { price: 0, priceNote: 'frei bis 0 Uhr' });
  assert.deepEqual(parsePrice('8 € / ab 0 Uhr 10 €'), { price: 8, priceNote: '8 € / ab 0 Uhr 10 €' });
  // not exact -> unknown (rule 6 in CLAUDE.md)
  assert.deepEqual(parsePrice('ausverkauft'), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('Sold out'), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('ab 8 €'), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('Tickets ab 5,00 €'), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('13–19 €'), { price: null, priceNote: null });
  assert.deepEqual(parsePrice('VVK 19-25 €'), { price: null, priceNote: null });
  assert.equal(priceToText({ price: 0 }), 'frei');
  assert.equal(priceToText({ price: 12.5 }), '12,5 €');
  assert.equal(priceToText({ price: 8, priceNote: 'VVK 8 € / AK 10 €' }), 'VVK 8 € / AK 10 €');
});

test('line-up: one per line, or split at commas on one line', () => {
  assert.deepEqual(splitLineup('A, B; C'), ['A', 'B', 'C']);
  assert.deepEqual(splitLineup('A, the B\n- C'), ['A, the B', 'C']);
  assert.deepEqual(splitLineup(['  A ', '']), ['A']);
});

test('form fields become event fields; the end after midnight is on the next day', () => {
  const { payload } = normalizeSubmission(goodNew(), ctx);
  const e = formToEvent(payload.fields, 'new');
  assert.equal(e.start, '2027-01-15T23:00');
  assert.equal(e.end, '2027-01-16T06:00');
  assert.equal(e.price, 10);
  assert.equal(e.priceNote, 'VVK 10 € / AK 12 €');
  assert.equal(e.ticketUrl, undefined);
  const edit = formToEvent({ date: '2027-01-15', startTime: '', endTime: '', ticketUrl: '', price: '15' }, 'edit');
  assert.deepEqual(edit, { start: '2027-01-15', end: null, ticketUrl: null, price: 15, priceNote: null });
});

// ---------- Applying to data/events.json ----------

test('a new event gets an id, a source name, today as lastChecked, and its sorted place', () => {
  const { payload } = normalizeSubmission(goodNew(), ctx);
  const r = applyEntry(DATA(), payload, TODAY);
  assert.equal(r.event.id, '2027-01-15-bass-nacht');
  assert.equal(r.event.sourceName, 'Crew X auf Instagram');
  assert.equal(r.event.lastChecked, TODAY);
  assert.deepEqual(r.data.events.map((e) => e.id), ['2027-01-15-early', '2027-01-15-same-time', '2027-01-15-bass-nacht', '2027-01-16-later']);
  assert.deepEqual(Object.keys(r.event), ['id', 'name', 'start', 'end', 'city', 'venue', 'address', 'genres', 'genresFromForm', 'lineup', 'price', 'priceNote', 'promoter', 'description', 'sourceName', 'sourceUrl', 'lastChecked']);
  assert.ok(r.warnings.some((w) => w.includes('Early')), 'warns about another event at the same venue that day');
  // the original data is not changed
  assert.equal(DATA().events.length, 3);
});

test('the same id twice gets a number', () => {
  const data = DATA();
  data.events.push({ ...data.events[0], id: '2027-01-15-bass-nacht' });
  const { payload } = normalizeSubmission(goodNew(), ctx);
  assert.equal(applyEntry(data, payload, TODAY).event.id, '2027-01-15-bass-nacht-2');
});

test('an edit changes only what differs from the current file and keeps the field order', () => {
  const data = DATA();
  const entry = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', fields: { price: '20 €', address: '', lineup: 'A' }, note: 'Preis falsch' }, { ...ctx, events: data.events }).payload;
  const r = applyEntry(data, entry, TODAY);
  assert.deepEqual(r.changes, ['address', 'price', 'priceNote']);
  assert.deepEqual(Object.keys(r.event), ['id', 'name', 'start', 'city', 'venue', 'genres', 'lineup', 'price', 'sourceName', 'sourceUrl', 'lastChecked']);
  assert.equal(r.event.price, 20);
  const text = prText(entry, r);
  assert.match(text.title, /^Korrektur: Later · MTW · 16\.01\.$/);
  assert.match(text.body, /\| Price \| 15 \| 20 \|/);
  assert.match(text.body, /Preis falsch/);
});

test('an edit that moves the date moves the event; a new link renames the source', () => {
  const data = DATA();
  const entry = normalizeSubmission({ kind: 'edit', id: '2027-01-15-early', fields: { date: '2027-01-17', startTime: '22:00', endTime: '', sourceUrl: 'https://www.facebook.com/events/1' }, note: 'verschoben' }, { ...ctx, events: data.events }).payload;
  const r = applyEntry(data, entry, TODAY);
  assert.deepEqual(r.data.events.map((e) => e.id), ['2027-01-15-same-time', '2027-01-16-later', '2027-01-15-early']);
  assert.equal(r.event.sourceName, 'Haus Mainusch auf Facebook');
  assert.ok(r.changes.includes('sourceName'));
});

test('an edit that is already in the file is skipped; a removal removes', () => {
  const data = DATA();
  const same = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', fields: { price: 'VVK 15 € / AK 18 €' }, note: 'x' }, { ...ctx, events: data.events }).payload;
  assert.ok(applyEntry(data, same, TODAY).skip);
  const rm = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', remove: true, note: 'abgesagt' }, { ...ctx, events: data.events }).payload;
  const r = applyEntry(data, rm, TODAY);
  assert.equal(r.removed, true);
  assert.equal(r.data.events.length, 2);
  assert.match(prText(rm, r).title, /^Korrektur \(entfernen\): Later/);
  const gone = { ...rm, id: 'not-there' };
  assert.ok(applyEntry(data, gone, TODAY).skip);
});

test('the pull request text escapes markdown and mentions', () => {
  const raw = goodNew();
  raw.fields.name = 'Rave | @everyone <img src=x> *bold*';
  raw.note = 'Hi @david\n[click](https://evil.example)';
  const { payload } = normalizeSubmission(raw, ctx);
  const r = applyEntry(DATA(), payload, TODAY);
  const { body, title, label } = prText(payload, r);
  assert.equal(label, 'einreichung');
  assert.ok(title.startsWith('Neues Event: Rave | @everyone'));
  assert.ok(!body.includes('@everyone'), 'no raw mention');
  assert.ok(!/(^|[^\\])<img/.test(body), 'no raw html');
  assert.ok(body.includes('\\[click\\]'), 'no links from the note');
  assert.equal(mdEsc('a_b'), 'a\\_b');
});

test('source names', () => {
  assert.equal(guessSourceName('https://www.instagram.com/p/x', 'Club', ''), 'Club auf Instagram');
  assert.equal(guessSourceName('https://club.de/x', 'Club', 'Crew'), 'Club');
});

test('insertSorted keeps equal starts in their order', () => {
  const list = [{ start: '2027-01-01T23:00', id: 'a' }, { start: '2027-01-01T23:00', id: 'b' }];
  insertSorted(list, { start: '2027-01-01T23:00', id: 'c' });
  insertSorted(list, { start: '2027-01-01', id: 'd' });
  assert.deepEqual(list.map((e) => e.id), ['d', 'a', 'b', 'c']);
});

// ---------- Rebuilding on a newer main ----------

test('rebaseEvents redoes a pull request on a changed main', () => {
  const base = DATA();
  const { payload } = normalizeSubmission(goodNew(), ctx);
  const head = applyEntry(base, payload, TODAY).data;
  // the maintainer fixed the description by hand on the branch
  head.events.find((e) => e.id === '2027-01-15-bass-nacht').description = 'Neu geschrieben.';
  // meanwhile main removed one event and changed another
  const main = DATA();
  main.events.splice(0, 1);
  main.events[0].price = 12;
  main.updated = '2026-12-14';
  const r = rebaseEvents(base, head, main);
  assert.deepEqual(r.problems, []);
  assert.equal(r.applied, 1);
  assert.deepEqual(r.data.events.map((e) => e.id), ['2027-01-15-same-time', '2027-01-15-bass-nacht', '2027-01-16-later']);
  assert.equal(r.data.events[1].description, 'Neu geschrieben.');
  assert.equal(r.data.events[0].price, 12, 'keeps the change from main');
  assert.equal(r.data.updated, '2026-12-14');
});

test('rebaseEvents applies field changes on top of main and reports gone events', () => {
  const base = DATA();
  const head = DATA();
  head.events[2].price = 20;
  const main = DATA();
  main.events[2].lineup = ['A', 'B'];
  let r = rebaseEvents(base, head, main);
  assert.equal(r.data.events[2].price, 20);
  assert.deepEqual(r.data.events[2].lineup, ['A', 'B']);
  main.events.splice(2, 1);
  r = rebaseEvents(base, head, main);
  assert.equal(r.applied, 0);
  assert.equal(r.problems.length, 1);
});

// ---------- The Worker itself ----------

function fakeFetch(log, { turnstile = { success: true, hostname: 'bassgeht.de' }, dispatch = 204, openPulls = [] } = {}) {
  return async (url, init = {}) => {
    url = String(url);
    log.push({ url, init });
    if (url.includes('turnstile')) return new Response(JSON.stringify(turnstile));
    if (url.endsWith('/data/events.json')) return new Response(JSON.stringify(DATA()));
    if (url.includes('/pulls?')) return new Response(JSON.stringify(openPulls));
    if (url.endsWith('/dispatches')) return new Response(null, { status: dispatch });
    return new Response('not found', { status: 404 });
  };
}
const ENV = { GITHUB_TOKEN: 'ghp_test', TURNSTILE_SECRET: 'secret' };
const post = (body, origin = 'https://bassgeht.de', ip = '203.0.113.' + Math.floor(Math.random() * 250)) => new Request('https://w.example/', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body)
});

test('Worker: a good entry is sent to GitHub as repository_dispatch', async () => {
  const log = [];
  globalThis.fetch = fakeFetch(log);
  const entry = goodNew();
  entry.fields.date = '2027-03-01';
  const r = await worker.fetch(post({ ...entry, token: 'tok', website: '' }), ENV);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://bassgeht.de');
  const d = log.find((x) => x.url.endsWith('/dispatches'));
  assert.ok(d, 'dispatch sent');
  const body = JSON.parse(d.init.body);
  assert.equal(body.event_type, 'event-form');
  assert.equal(body.client_payload.fields.name, 'Bass Nacht');
  assert.ok(Object.keys(body.client_payload).length <= 10, 'GitHub allows at most 10 top-level keys');
  assert.ok(!('token' in body.client_payload) && !('website' in body.client_payload));
  assert.ok(!JSON.stringify(body).includes('203.0.113'), 'no IP address is passed on');
});

test('Worker: honeypot, origin, captcha, field errors, rate limit, busy', async () => {
  const log = [];
  globalThis.fetch = fakeFetch(log);
  let r = await worker.fetch(post({ ...goodNew(), token: 'tok', website: 'http://spam' }), ENV);
  assert.equal(r.status, 200, 'bots are told it worked');
  assert.ok(!log.some((x) => x.url.endsWith('/dispatches')), 'but nothing is sent');

  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }, 'https://evil.example'), ENV);
  assert.equal(r.status, 403);

  globalThis.fetch = fakeFetch(log, { turnstile: { success: false } });
  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }), ENV);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'captcha');

  globalThis.fetch = fakeFetch(log, { turnstile: { success: true, hostname: 'evil.example' } });
  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }), ENV);
  assert.equal(r.status, 403, 'a token from another site is refused');

  globalThis.fetch = fakeFetch(log);
  const bad = goodNew();
  bad.fields.sourceUrl = 'https://ra.co/events/1';
  r = await worker.fetch(post({ ...bad, token: 'tok' }), ENV);
  assert.equal(r.status, 422);
  assert.deepEqual((await r.json()).fields, { sourceUrl: 'third-party' });

  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await worker.fetch(post({ ...goodNew(), token: 'tok' }, undefined, '198.51.100.7'), ENV)).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);

  const own = { full_name: 'RaveRheinMain/bassgeht' };
  globalThis.fetch = fakeFetch(log, { openPulls: Array.from({ length: 25 }, () => ({ head: { ref: 'submit/x', repo: own } })) });
  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }), ENV);
  assert.equal(r.status, 503);

  // pull requests from other people's copies (forks) can't block the form
  const fork = { full_name: 'someone/bassgeht' };
  globalThis.fetch = fakeFetch(log, { openPulls: Array.from({ length: 25 }, () => ({ head: { ref: 'submit/x', repo: fork } })) });
  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }), ENV);
  assert.equal(r.status, 200, 'forks do not count');

  // a failed spam check does not use up the visitor's entries
  globalThis.fetch = fakeFetch(log, { turnstile: { success: false } });
  for (let i = 0; i < 6; i++) await worker.fetch(post({ ...goodNew(), token: 'tok' }, undefined, '198.51.100.9'), ENV);
  globalThis.fetch = fakeFetch(log);
  r = await worker.fetch(post({ ...goodNew(), token: 'tok' }, undefined, '198.51.100.9'), ENV);
  assert.equal(r.status, 200);

  r = await worker.fetch(new Request('https://w.example/', { method: 'OPTIONS', headers: { Origin: 'https://bassgeht.de' } }), ENV);
  assert.equal(r.status, 204);
  r = await worker.fetch(new Request('https://w.example/'), {});
  assert.deepEqual(await r.json(), { service: 'bassgeht event form', ready: false, githubToken: 'MISSING', turnstileSecret: 'MISSING', repo: 'RaveRheinMain/bassgeht', allowedOrigins: ['https://bassgeht.de', 'https://www.bassgeht.de'] });
});

test('Worker: Cloudflare accepts only request handlers as exports', async () => {
  const mod = await import('../../worker/bassgeht-submit.mjs');
  assert.deepEqual(Object.keys(mod), ['default']);
});

test('Worker: an edit of an event that is gone is refused', async () => {
  globalThis.fetch = fakeFetch([]);
  const r = await worker.fetch(post({ kind: 'edit', id: 'not-there', remove: true, note: 'x', token: 'tok' }), ENV);
  assert.equal(r.status, 422);
  assert.deepEqual((await r.json()).fields, { form: 'gone' });
});

test('genres from the form are marked for the daily check', () => {
  const data = DATA();
  const edit = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', fields: { genres: ['techno', 'house'] }, note: 'x' }, { ...ctx, events: data.events }).payload;
  const r = applyEntry(data, edit, TODAY);
  assert.deepEqual(r.event.genres, ['techno', 'house']);
  assert.equal(r.event.genresFromForm, true);
  assert.deepEqual(Object.keys(r.event).slice(Object.keys(r.event).indexOf('genres'), Object.keys(r.event).indexOf('genres') + 2), ['genres', 'genresFromForm']);
  assert.ok(!r.changes.includes('genresFromForm'));
  const other = normalizeSubmission({ kind: 'edit', id: '2027-01-16-later', fields: { lineup: 'B' }, note: 'x' }, { ...ctx, events: data.events }).payload;
  assert.equal(applyEntry(data, other, TODAY).event.genresFromForm, undefined);
});

// Everything the form accepts must also pass tools/check-events.mjs, which the workflow runs
// before it opens the pull request. Otherwise the entry would be lost.
test('every price and genre spelling the form accepts passes check-events', () => {
  const prices = ['12', '12 €', '12,50 €', 'frei', 'VVK 10 € / AK 12 €', '8 € / ab 0 Uhr 10 €', 'frei bis 0 Uhr',
    'kostenlos bis 23 Uhr', 'Spende', 'Hutkasse', 'AK 10', 'VVK 10', 'TBA', 'ab 10 €', '13–19 €', 'ausverkauft', '10 Euro', '10€ VVK'];
  const genres = ['Deephouse', 'Techhouse', 'Afrohouse', 'Hard House', "D'n'B", 'Drumandbass', 'UKGarage', 'Dub Step',
    'Hard Core', 'Melodictechno', 'Break Beat', 'Drum & Bass', 'Psy Trance', 'Hard Techno', 'Dubstep'];
  const tries = prices.map((price) => ({ price, newGenre: '' })).concat(genres.map((newGenre) => ({ price: '10 €', newGenre })));
  tries.forEach(({ price, newGenre }) => {
    const raw = goodNew();
    Object.assign(raw.fields, { price, newGenre, genres: ['techno'] });
    const { errors, payload } = normalizeSubmission(raw, ctx);
    assert.deepEqual(errors, {}, `form refused ${price} / ${newGenre}`);
    const r = applyEntry(DATA(), payload, TODAY);
    assert.deepEqual(checkEvents(r.data), [], `check-events refused price "${price}", genre "${newGenre}"`);
  });
});

test('prices without an amount in euros are unknown', () => {
  ['Spende', 'Hutkasse', 'AK 10', 'TBA', '15-20', '15 - 20 VVK'].forEach((t) => assert.deepEqual(parsePrice(t), { price: null, priceNote: null }, t));
  assert.deepEqual(parsePrice('kostenlos bis 23 Uhr'), { price: 0, priceNote: 'kostenlos bis 23 Uhr' });
});
