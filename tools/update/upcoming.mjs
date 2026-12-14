// Lists the events of the next N days, grouped by the page that announces them (sourceUrl),
// so the daily check opens every source page only once.
// Run it with:  node tools/update/upcoming.mjs 10
// With --daily (the daily check): events more than 7 days ahead that were checked yesterday
// or today are marked SKIP, so the second week is checked every second day.
import { readFileSync } from 'node:fs';
import { berlinDate } from '../lib/event-time.mjs';

const args = process.argv.slice(2);
const daily = args.includes('--daily');
const days = Number(args.find((a) => /^\d+$/.test(a)) || 10);
const DAILY_DAYS = 7; // checked every day; later events every second day
const data = JSON.parse(readFileSync(new URL('../../data/events.json', import.meta.url), 'utf8'));
let sources = {};
try {
  sources = JSON.parse(readFileSync(new URL('../../data/sources.json', import.meta.url), 'utf8'));
} catch {
  // no source list: the output simply has no reading hints
}

const today = berlinDate();
const last = berlinDate(new Date(Date.now() + days * 864e5));
const weekEnd = berlinDate(new Date(Date.now() + DAILY_DAYS * 864e5));
const yesterday = berlinDate(new Date(Date.now() - 864e5));
// second week, checked yesterday or today: not again today
const skip = (e) => daily && (e.start || '').slice(0, 10) > weekEnd && (e.lastChecked || '') >= yesterday;

// how to read each host, from sources.json
const hint = {};
for (const list of ['clubs', 'crews', 'calendars']) {
  for (const s of sources[list] || []) {
    try { hint[new URL(s.url).host.replace(/^www\./, '')] = s.howToRead; } catch { /* entry without a valid url */ }
  }
}

// events of the window, grouped by source page
const groups = new Map();
for (const e of data.events || []) {
  const day = (e.start || '').slice(0, 10);
  if (day < today || day > last) continue;
  const key = e.sourceUrl || '(no sourceUrl)';
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(e);
}

let n = 0;
let skipped = 0;
let pages = 0;
console.log(`Events from ${today} to ${last} (Berlin), grouped by source page:\n`);
for (const [url, list] of [...groups.entries()].sort((a, b) => a[1][0].start.localeCompare(b[1][0].start))) {
  let host = '';
  try { host = new URL(url).host.replace(/^www\./, ''); } catch { /* "(no sourceUrl)" */ }
  const allSkipped = list.every(skip);
  if (!allSkipped) pages++;
  console.log(`## ${url}${hint[host] ? `   (howToRead: ${hint[host]})` : ''}${allSkipped ? '   SKIP: nothing to check here today' : ''}`);
  for (const e of list) {
    if (skip(e)) skipped++; else n++;
    const price = e.priceNote ? `"${e.priceNote}"` : (e.price === null || e.price === undefined ? 'unknown' : `${e.price} €`);
    console.log(`- ${skip(e) ? 'SKIP ' : ''}${e.id} | ${e.start}${e.end ? ' – ' + e.end : ''} | ${e.name} | ${e.venue}, ${e.city} | ${(e.genres || []).join(', ')} | price ${price} | lineup: ${(e.lineup || []).join(', ') || '–'} | lastChecked ${e.lastChecked || '–'}`);
  }
  console.log('');
}
console.log(`${n} events to check on ${pages} source pages.` +
  (skipped ? ` ${skipped} events more than ${DAILY_DAYS} days ahead were checked yesterday or today (SKIP).` : ''));
