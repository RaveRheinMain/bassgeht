// Checks data/events.json for mistakes before it goes live.
// Run it with:  node tools/check-events.mjs
// The daily update workflow runs it after every update (see .github/workflows/daily-update.yml),
// the form workflow before every pull request, and Claude before finishing (see CLAUDE.md).
//
// The genre and price rules come from the event form's Worker (worker/bassgeht-submit.mjs),
// so the form can never accept something this check refuses.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../worker/bassgeht-submit.mjs';

// Genres with a built-in name and colour (GENRE_INFO in assets/app.js). There is no fixed list:
// other genres are fine (for example "dubstep") and get their own filter automatically. This check
// only lists genres that are neither here nor in the "genres" section, so a typo like "tecno" is easy to spot.
// GENRE_ALIASES: other spellings of the same genre ("drum-and-bass" is "dnb"), see CLAUDE.md, "Genres".
const { BASE_GENRES: KNOWN_GENRES, GENRE_ID, MAX_GENRES, GENRE_ALIASES, NOT_EXACT_PRICE, CITIES, THIRD_PARTY_HOSTS } = worker.rules;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// "https://de.ra.co/events/1" -> "de.ra.co" ('' when it is no link)
function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch (err) { return ''; }
}

// Returns the list of problems (empty when the file is fine). Genres that are neither known
// nor in "genres" are added to newGenres.
export function checkEvents(data, newGenres = new Set()) {
  const problems = [];
  const ids = new Set();

  // ---------- The file as a whole ----------

  if (data.genres !== undefined && (typeof data.genres !== 'object' || Array.isArray(data.genres))) {
    problems.push('"genres" must be an object like { "dubstep": { "de": "Dubstep", "en": "Dubstep", "color": "#ffd23f" } }');
  }
  Object.entries((data.genres && typeof data.genres === 'object') ? data.genres : {}).forEach(([g, info]) => {
    if (!GENRE_ID.test(g)) problems.push(`genres: "${g}" must be lowercase letters, numbers and -`);
    if (GENRE_ALIASES[g]) problems.push(`genres: "${g}" is another spelling of "${GENRE_ALIASES[g]}"`);
    if (info && info.color && !/^#[0-9a-fA-F]{6}$/.test(info.color)) problems.push(`genres: colour of "${g}" must look like #ffd23f`);
  });
  if (!Array.isArray(data.events)) problems.push('"events" must be a list');
  if (data.updated && !DATE.test(data.updated)) problems.push('"updated" must look like 2026-12-31');

  // ---------- Each event ----------

  (data.events || []).forEach((e, i) => {
    const where = `event #${i + 1} (${e.id || e.name || 'no id'})`;
    const need = (key) => { if (e[key] === undefined || e[key] === '') problems.push(`${where}: "${key}" is missing`); };
    ['id', 'name', 'start', 'city', 'venue', 'genres'].forEach(need);
    // every city belongs to a region (REGIONS in worker/bassgeht-submit.mjs); a district goes into venue or address
    if (e.city && !CITIES.includes(e.city)) problems.push(`${where}: city "${e.city}" is not one of ${CITIES.join(', ')} (a district goes into "venue" or "address")`);
    if (e.id && ids.has(e.id)) problems.push(`${where}: id is used twice`);
    if (e.id) ids.add(e.id);
    if (e.id && !/^[a-z0-9-]+$/.test(e.id)) problems.push(`${where}: id may only use a-z, 0-9 and -`);
    if (e.start && !DATE_TIME.test(e.start) && !DATE.test(e.start)) problems.push(`${where}: "start" must look like 2026-12-31T23:00 (or just 2026-12-31 if the time is not known yet)`);
    if (e.end && !DATE_TIME.test(e.end)) problems.push(`${where}: "end" must look like 2027-01-01T06:00`);
    if (e.start && e.end && e.end <= e.start) problems.push(`${where}: "end" is before "start"`);
    if (e.genres && (!Array.isArray(e.genres) || !e.genres.length)) problems.push(`${where}: "genres" must be a list with at least one genre`);
    if (Array.isArray(e.genres) && e.genres.length > MAX_GENRES) problems.push(`${where}: at most ${MAX_GENRES} genres, the main one first`);
    if (Array.isArray(e.genres) && new Set(e.genres).size !== e.genres.length) problems.push(`${where}: a genre is listed twice`);
    (Array.isArray(e.genres) ? e.genres : []).forEach((g) => {
      if (typeof g !== 'string' || !GENRE_ID.test(g)) {
        problems.push(`${where}: genre "${g}" must be lowercase letters, numbers and - (like "deep-house")`);
      } else if (GENRE_ALIASES[g]) {
        problems.push(`${where}: genre "${g}" is another spelling of "${GENRE_ALIASES[g]}", use "${GENRE_ALIASES[g]}"`);
      } else if (!KNOWN_GENRES.includes(g) && !(data.genres && data.genres[g])) {
        newGenres.add(g);
      }
    });
    if (e.lineup && !Array.isArray(e.lineup)) problems.push(`${where}: "lineup" must be a list`);
    if (e.genresFromForm !== undefined && e.genresFromForm !== true) problems.push(`${where}: "genresFromForm" must be true or left out`);
    if (e.price !== undefined && e.price !== null && typeof e.price !== 'number') problems.push(`${where}: "price" must be a number or null`);
    // Only exact prices (rule 6 in CLAUDE.md). Sold out, "ab 10 €" and ranges mean: price unknown.
    if (e.priceNote !== undefined && e.priceNote !== null) {
      const note = String(e.priceNote);
      const notExact = 'is not an exact price: set "price" to null and remove "priceNote" (rule 6 in CLAUDE.md)';
      if (NOT_EXACT_PRICE.soldOut.test(note)) problems.push(`${where}: "priceNote" "${note}" says sold out. There is no sold-out label: set "price" to null and remove "priceNote"`);
      else if (NOT_EXACT_PRICE.from.test(note)) problems.push(`${where}: "priceNote" "${note}" ${notExact}`);
      else if (NOT_EXACT_PRICE.range.test(note)) problems.push(`${where}: "priceNote" "${note}" is a price range and ${notExact}`);
      if (e.price === null || e.price === undefined) problems.push(`${where}: "priceNote" is set but "price" is null. Unknown prices have no "priceNote"`);
    }
    ['ticketUrl', 'sourceUrl'].forEach((k) => {
      if (e[k] && !/^https:\/\//.test(e[k])) problems.push(`${where}: "${k}" must start with https://`);
    });
    // rule 4 in CLAUDE.md: the source is the club's or organizer's own page, never a third-party calendar.
    // (ticketUrl is left alone: a club's own page sometimes links a big ticket shop such as Eventim.)
    const host = hostOf(e.sourceUrl);
    if (host && THIRD_PARTY_HOSTS.some((h) => host === h || host.endsWith('.' + h))) {
      problems.push(`${where}: "sourceUrl" is on ${host}, a third-party site. Use the club's or organizer's own page (rule 4 in CLAUDE.md)`);
    }
    if (e.lastChecked && !DATE.test(e.lastChecked)) problems.push(`${where}: "lastChecked" must look like 2026-12-31`);
  });

  return problems;
}

// ---------- Run as a script ----------

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = new URL('../data/events.json', import.meta.url);
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    console.error('✖ data/events.json is not valid JSON:\n  ' + err.message);
    process.exit(1);
  }
  const newGenres = new Set(); // genres that are neither known nor defined in "genres"
  const problems = checkEvents(data, newGenres);
  if (problems.length) {
    console.error(`✖ Found ${problems.length} problem(s) in data/events.json:`);
    problems.forEach((p) => console.error('  - ' + p));
    process.exit(1);
  }
  if (newGenres.size) {
    console.log(`ℹ New genres (they get their own filter automatically): ${[...newGenres].join(', ')}`);
  }
  console.log(`✔ data/events.json looks good (${data.events.length} events).`);
}
