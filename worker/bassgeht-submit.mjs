/* ==========================================================
   bassgeht Rhein-Main – helper for the event form
   A Cloudflare Worker: the site has no server of its own, so the
   "Event melden" and "Fehler melden" forms send their entries here.

   What it does with each entry:
     1. accepts it only from bassgeht.de (CORS),
     2. drops bots: hidden honeypot field, Cloudflare Turnstile,
        a per-visitor rate limit and a cap on open form entries,
     3. checks every field (same rules as the site, see below),
     4. hands the cleaned entry to GitHub as a "repository_dispatch".
        The workflow .github/workflows/event-form.yml then writes it
        into data/events.json on a new branch and opens a pull request.
   Nothing goes live until the site owner merges that pull request.

   The Worker stores nothing and logs no IP addresses. The rate limit
   keeps a visitor's IP address in memory for at most one hour.

   Setup (once, in the Cloudflare dashboard): paste this whole file
   into a new Worker and add two secrets:
     GITHUB_TOKEN      fine-grained token, only RaveRheinMain/bassgeht,
                       permission "Contents: Read and write"
     TURNSTILE_SECRET  secret key of the Turnstile widget for bassgeht.de
   Optional variables (the defaults below fit the live site):
     GITHUB_REPO, SITE_URL, ALLOWED_ORIGINS, MAX_OPEN
   See the README, section "Event form".

   The same file is also loaded by the site (assets/form.js) and by the
   workflow (tools/submissions), so every entry is checked with exactly
   the same rules in all three places (see "rules" at the end).
   Plain JavaScript, no libraries, no build step.
   ========================================================== */

// ---------- Settings ----------

const DEFAULTS = {
  GITHUB_REPO: 'RaveRheinMain/bassgeht',
  SITE_URL: 'https://bassgeht.de',
  ALLOWED_ORIGINS: 'https://bassgeht.de,https://www.bassgeht.de',
  MAX_OPEN: '25' // open form pull requests at the same time; more are refused until some are merged or closed
};

// The regions and their cities. Must match REGIONS in assets/app.js (same cities; the order
// there is the order of the filters). Mainz-Kastel, -Kostheim and -Amöneburg count as Wiesbaden.
// The form and tools/check-events.mjs accept every city here, also of a region the site doesn't show yet.
const REGIONS = {
  'rhein-main': ['Frankfurt', 'Offenbach', 'Mainz', 'Wiesbaden', 'Darmstadt', 'Hanau'],
  'rhein-neckar': ['Mannheim', 'Heidelberg', 'Ludwigshafen']
};
const CITIES = Object.values(REGIONS).flat();

// Genres the form offers. More can come from the "genres" section of data/events.json.
const BASE_GENRES = ['techno', 'house', 'dnb', 'hardtechno', 'trance', 'bass', 'other'];
const MAX_GENRES = 4;
// A visitor may suggest one genre the form does not offer yet ("Dubstep", "UK Garage").
// Other spellings of the same genre are turned into one id, so the filter doesn't show
// "Drum & Bass" twice. tools/check-events.mjs uses this same list.
const GENRE_ALIASES = {
  'drum-and-bass': 'dnb', 'drum-bass': 'dnb', 'drum-n-bass': 'dnb', 'drumnbass': 'dnb', 'drumandbass': 'dnb',
  'd-b': 'dnb', 'dn-b': 'dnb', 'drum-n-b': 'dnb', 'd-n-b': 'dnb',
  'hard-techno': 'hardtechno', 'psy-trance': 'psytrance', 'psy': 'psytrance', 'hard-core': 'hardcore',
  'hard-house': 'hardhouse', 'techhouse': 'tech-house', 'deephouse': 'deep-house', 'ukgarage': 'uk-garage',
  'afrohouse': 'afro-house', 'melodictechno': 'melodic-techno', 'break-beat': 'breakbeat', 'dub-step': 'dubstep',
  'sonstiges': 'other', 'andere': 'other'
};
// letters, numbers, spaces and & ' + / - only: no dots, so no web addresses
const GENRE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} &'’+\/-]*$/u;

// Third-party calendars and ticket resellers. The site only links the club's or
// organizer's own pages (rule 3 and 4 in CLAUDE.md), so the form refuses these.
// Matches the host and all its subdomains.
const THIRD_PARTY_HOSTS = [
  'ra.co', 'residentadvisor.net', 'xceed.me', 'regioactive.de', 'mvp.de', 'rausgegangen.de',
  'dropthebass.co', 'dropthebass.de', 'technoairlines.com', 'technoairlines.de',
  'eventfinder.de', 'eventfinder.com', 'partyamt.de', 'allevents.in', 'eventim.de'
];

// Longest allowed text per field (characters)
const LIMITS = {
  name: 120, venue: 80, address: 120, promoter: 80, price: 60,
  description: 400, note: 1000, url: 500, artist: 80, artists: 40, genre: 30
};

// The fields of the form. Text fields hold a string, genres a list of ids,
// lineup a list of names (or one text with one name per line).
const FORM_FIELDS = ['name', 'date', 'startTime', 'endTime', 'city', 'venue', 'address', 'genres', 'newGenre',
  'lineup', 'price', 'sourceUrl', 'ticketUrl', 'promoter', 'description'];
const SINGLE_LINE = ['name', 'venue', 'address', 'promoter', 'price']; // may not contain links
const MULTI_LINE = ['description']; // keeps its line breaks
const REQUIRED = ['name', 'date', 'city', 'venue', 'genres', 'sourceUrl'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EVENT_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const GENRE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_DAYS_AHEAD = 400;

// ---------- Small helpers (also used by the workflow scripts) ----------

// Today's date in Germany as "YYYY-MM-DD"
function berlinDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(date);
}

// "2027-01-31" + n days -> "2027-02-0x"
function addDays(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Same as slug() in assets/app.js: "Tanzhaus West!" -> "tanzhaus-west"
function slug(s) {
  return String(s).toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Removes control characters and extra spaces. Single-line texts lose their line breaks.
function cleanText(value, multiLine) {
  let s = String(value == null ? '' : value).normalize('NFC');
  s = s.replace(/\r\n?/g, '\n');
  // control characters, zero-width and direction marks
  s = s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, '');
  if (multiLine) {
    s = s.split('\n').map((line) => line.replace(/[ \t ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n');
  } else {
    s = s.replace(/\s+/g, ' ');
  }
  return s.trim();
}

const LINK_IN_TEXT = /(https?:\/\/|www\.)\S/i;

// Price texts that are not one exact price (rule 6 in CLAUDE.md): the price is then unknown.
// tools/check-events.mjs refuses the same texts in data/events.json.
const NOT_EXACT_PRICE = {
  soldOut: /ausverkauft|sold\s*out|restkarten/i,
  from: /\b(ab|from)\s*(€\s*)?\d+(?:[.,]\d+)?\s*(€|eur(?:o)?(?![a-z]))|\b(ab|from)\s*€/i,
  range: /\d\s*(€\s*)?[–—-]\s*(€\s*)?\d+(?:[.,]\d+)?\s*(€|eur(?:o)?(?![a-z]))/i
};

// Price text from the form -> { price, priceNote } like in data/events.json.
// "12", "12 €", "12,50 €" -> price only; "frei" -> 0;
// not an exact price ("ausverkauft", "ab 10 €", "13–19 €") -> unknown;
// a text with an amount in it ("VVK 10 € / AK 12 €") stays as priceNote, with price = the first amount;
// a text without an amount in euros ("Spende", "AK 10", "TBA") -> unknown.
function parsePrice(text) {
  const s = cleanText(text, false);
  if (!s) return { price: null, priceNote: null };
  if (Object.values(NOT_EXACT_PRICE).some((re) => re.test(s))) return { price: null, priceNote: null };
  if (/^(frei|free|kostenlos|gratis|umsonst|eintritt frei|free entry|0|0 ?€|€ ?0)$/i.test(s)) return { price: 0, priceNote: null };
  const plain = /^(?:€\s*)?(\d{1,3})(?:[.,](\d{1,2}))?\s*(?:€|eur|euro)?$/i.exec(s);
  if (plain) return { price: Number(plain[1] + (plain[2] ? '.' + plain[2] : '')), priceNote: null };
  if (/^(frei|free|eintritt frei|kostenlos|gratis)\b/i.test(s)) return { price: 0, priceNote: s };
  if (/\d\s*[–—-]\s*\d/.test(s)) return { price: null, priceNote: null }; // "15-20": a range, also without €
  const first = /(\d{1,3})(?:[.,](\d{1,2}))?\s*(?:€|eur)/i.exec(s);
  if (!first) return { price: null, priceNote: null };
  return { price: Number(first[1] + (first[2] ? '.' + first[2] : '')), priceNote: s };
}

// The price as the form shows it: the reverse of parsePrice
function priceToText(e) {
  if (e.priceNote) return e.priceNote;
  if (e.price === 0) return 'frei';
  if (typeof e.price === 'number') return String(e.price).replace('.', ',') + ' €';
  return '';
}

// Checks a link: https only, a real host name, no third-party calendar.
// Returns [cleaned link, error code or ''].
function checkUrl(value) {
  const s = cleanText(value, false);
  if (!s) return ['', ''];
  if (s.length > LIMITS.url) return [s, 'too-long'];
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s); } catch (err) { return [s, 'url'] }
  if (u.protocol !== 'https:') return [s, 'https'];
  if (u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return [s, 'url'];
  const host = u.hostname.toLowerCase();
  if (THIRD_PARTY_HOSTS.some((h) => host === h || host.endsWith('.' + h))) return [u.href, 'third-party'];
  return [u.href, ''];
}

// "Name One\nName Two" or "Name One, Name Two" -> ["Name One", "Name Two"]
function splitLineup(value) {
  let list;
  if (Array.isArray(value)) {
    list = value.map(String);
  } else {
    const text = String(value == null ? '' : value).replace(/\r\n?/g, '\n').trim();
    // one name per line; a single line is split at commas instead
    list = text.indexOf('\n') !== -1 ? text.split('\n') : text.split(/[,;]/);
  }
  return list.map((a) => cleanText(a, false).replace(/^[-–•✶*]\s*/, '')).filter(Boolean);
}

// A genre typed by the visitor. known: the genre ids the site has already.
// Returns { id, name, error }: name is '' when it is one of the known genres.
function checkNewGenre(value, known) {
  const name = cleanText(value, false);
  if (!name) return { id: '', name: '' };
  if (name.length > LIMITS.genre) return { id: '', name, error: 'too-long' };
  if (!GENRE_NAME.test(name) || !/\p{L}/u.test(name)) return { id: '', name, error: 'invalid' };
  let id = slug(name);
  id = GENRE_ALIASES[id] || id;
  if (!id || !GENRE_ID.test(id)) return { id: '', name, error: 'invalid' };
  if (known.indexOf(id) !== -1) return { id, name: '' };
  // the visitor's spelling, starting with a capital letter
  return { id, name: name.charAt(0).toUpperCase() + name.slice(1) };
}

// ---------- Checking an entry ----------

// Checks and cleans one entry of the form.
//   raw: { kind: "new" | "edit", id, fields: {…}, remove, note, lang }
//        For "edit", fields holds only what the visitor changed.
//   ctx: { events: [...] or null, genres: [extra genre ids], today: "YYYY-MM-DD", lenient: bool }
//        events: the current events, to check that an edited event still exists
//        lenient: the workflow runs a little later than the Worker, so it accepts a date one day older
//   A suggested new genre (fields.newGenre) is added to fields.genres; fields.newGenre keeps
//   its name only when the site does not know it yet.
// Returns { errors: { field: code }, payload } where payload is the cleaned entry
// (the same shape as raw) that goes to GitHub.
function normalizeSubmission(raw, ctx = {}) {
  const errors = {};
  const today = ctx.today || berlinDate();
  const genres = BASE_GENRES.concat(ctx.genres || []);
  const src = raw && typeof raw === 'object' ? raw : {};
  const kind = src.kind === 'edit' ? 'edit' : src.kind === 'new' ? 'new' : '';
  if (!kind) return { errors: { form: 'invalid' }, payload: null };

  const inFields = src.fields && typeof src.fields === 'object' && !Array.isArray(src.fields) ? src.fields : {};
  const has = (k) => Object.prototype.hasOwnProperty.call(inFields, k);
  // for a new event every field counts (missing = empty); for an edit only the changed ones
  const keys = FORM_FIELDS.filter((k) => kind === 'new' || has(k));
  const fields = {};

  let id = '';
  if (kind === 'edit') {
    id = typeof src.id === 'string' ? src.id : '';
    if (!EVENT_ID.test(id) || id.length > 160) errors.form = 'invalid';
    else if (Array.isArray(ctx.events) && !ctx.events.some((e) => e.id === id)) errors.form = 'gone';
    // date and times belong together: when one changes, all three are sent
    if (['date', 'startTime', 'endTime'].some(has) && !['date', 'startTime', 'endTime'].every(has)) errors.form = 'invalid';
    // so does a suggested genre with the list of genres
    if (has('newGenre') && !has('genres')) errors.form = 'invalid';
  }

  // the genres the site knows: the usual ones, those from "genres" in events.json and those in use
  const known = genres.slice();
  (Array.isArray(ctx.events) ? ctx.events : []).forEach((e) => {
    (Array.isArray(e.genres) ? e.genres : []).forEach((g) => { if (known.indexOf(g) === -1) known.push(g); });
  });
  let extra = { id: '', name: '' };
  if (keys.indexOf('newGenre') !== -1) {
    const v = inFields.newGenre;
    if (typeof v !== 'string' && v != null) extra = { id: '', name: '', error: 'invalid' };
    else extra = checkNewGenre(v, known);
    if (extra.error) errors.newGenre = extra.error;
    fields.newGenre = extra.name;
  }

  keys.forEach((k) => {
    const v = inFields[k];
    if (k === 'newGenre') return; // checked above
    if (k === 'genres') {
      const list = (Array.isArray(v) ? v : []).map((g) => String(g)).filter((g, i, all) => all.indexOf(g) === i);
      if (extra.id && list.indexOf(extra.id) === -1) list.push(extra.id);
      const allowed = extra.id ? known.concat(extra.id) : known;
      if (!list.length) { if (!extra.error) errors.genres = 'required'; } // a wrong typed genre is marked there
      else if (list.length > MAX_GENRES) errors.genres = 'too-many';
      else if (list.some((g) => !GENRE_ID.test(g) || allowed.indexOf(g) === -1)) errors.genres = 'invalid';
      fields.genres = list.slice(0, MAX_GENRES);
      return;
    }
    if (k === 'lineup') {
      const list = splitLineup(v);
      if (list.length > LIMITS.artists) errors.lineup = 'too-many';
      else if (list.some((a) => a.length > LIMITS.artist)) errors.lineup = 'too-long';
      else if (list.some((a) => LINK_IN_TEXT.test(a))) errors.lineup = 'no-links';
      fields.lineup = list;
      return;
    }
    if (typeof v !== 'string' && v != null) { errors[k] = 'invalid'; return; }
    if (k === 'sourceUrl' || k === 'ticketUrl') {
      const [url, err] = checkUrl(v);
      fields[k] = url;
      if (err) errors[k] = err;
      else if (!url && REQUIRED.indexOf(k) !== -1) errors[k] = 'required';
      return;
    }
    const s = cleanText(v, MULTI_LINE.indexOf(k) !== -1);
    fields[k] = s;
    if (!s) {
      if (REQUIRED.indexOf(k) !== -1) errors[k] = 'required';
      return;
    }
    if (k === 'date') {
      // a new event may not be in the past; an edited one may have started yesterday (a night runs past midnight)
      const earliest = addDays(today, ctx.lenient ? -2 : kind === 'edit' ? -1 : 0);
      if (!DATE.test(s) || isNaN(Date.parse(s + 'T00:00:00Z'))) errors.date = 'invalid';
      else if (s < earliest) errors.date = 'past';
      else if (s > addDays(today, MAX_DAYS_AHEAD)) errors.date = 'too-far';
    } else if (k === 'startTime' || k === 'endTime') {
      if (!TIME.test(s)) errors[k] = 'invalid';
    } else if (k === 'city') {
      if (CITIES.indexOf(s) === -1) errors.city = 'invalid';
    } else if (LIMITS[k] && s.length > LIMITS[k]) {
      errors[k] = 'too-long';
    } else if (SINGLE_LINE.indexOf(k) !== -1 && LINK_IN_TEXT.test(s)) {
      errors[k] = 'no-links';
    } else if (k === 'description' && (s.match(/https?:\/\//gi) || []).length > 0) {
      errors.description = 'no-links';
    }
  });
  if (fields.endTime && !fields.startTime && !errors.endTime && keys.indexOf('endTime') !== -1) errors.endTime = 'end-without-start';

  const remove = kind === 'edit' && src.remove === true;
  const note = cleanText(src.note, true);
  if (note.length > LIMITS.note) errors.note = 'too-long';
  if (kind === 'edit' && !note) errors.note = 'required';
  if (kind === 'edit' && !remove && !keys.length && !errors.form) errors.form = 'nothing';

  const lang = src.lang === 'en' ? 'en' : 'de';
  const payload = { v: 1, kind, fields, note, lang };
  if (kind === 'edit') { payload.id = id; payload.remove = remove; }
  return { errors, payload };
}

// Turns the cleaned form fields into the fields of an event in data/events.json.
// For an edit, an emptied optional field becomes null (= remove it from the event).
function formToEvent(fields, kind) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(fields, k);
  const optional = (k, v) => { if (v) out[k] = v; else if (kind === 'edit') out[k] = null; };

  ['name', 'city', 'venue'].forEach((k) => { if (has(k)) out[k] = fields[k]; });
  if (has('date')) {
    out.start = fields.date + (fields.startTime ? 'T' + fields.startTime : '');
    if (fields.startTime && fields.endTime) {
      const endDate = fields.endTime <= fields.startTime ? addDays(fields.date, 1) : fields.date;
      out.end = endDate + 'T' + fields.endTime;
    } else if (kind === 'edit') {
      out.end = null;
    }
  }
  if (has('address')) optional('address', fields.address);
  if (has('genres')) out.genres = fields.genres.slice();
  if (has('lineup')) out.lineup = fields.lineup.slice();
  if (has('price')) {
    const p = parsePrice(fields.price);
    out.price = p.price;
    if (p.priceNote) out.priceNote = p.priceNote; else if (kind === 'edit') out.priceNote = null;
  }
  if (has('promoter')) optional('promoter', fields.promoter);
  if (has('description')) optional('description', fields.description);
  if (has('ticketUrl')) optional('ticketUrl', fields.ticketUrl);
  if (has('sourceUrl')) out.sourceUrl = fields.sourceUrl;
  return out;
}

// ---------- The Worker ----------

const MAX_BODY = 32 * 1024; // bytes per entry
// Per visitor: 5 entries per hour. Kept in the memory of one Cloudflare server only, so it is a
// soft limit; the real spam protection is Turnstile.
const RATE = { limit: 5, windowMs: 60 * 60 * 1000 };
const recent = new Map(); // IP address -> times of the last entries (memory only, never stored)

function overLimit(ip) {
  if (!ip) return false;
  const now = Date.now();
  // forget old entries, so nothing is kept longer than the window
  for (const [key, times] of recent) {
    const keep = times.filter((t) => now - t < RATE.windowMs);
    if (keep.length) recent.set(key, keep); else recent.delete(key);
  }
  const times = recent.get(ip) || [];
  if (times.length >= RATE.limit) return true;
  times.push(now);
  recent.set(ip, times);
  return false;
}

function settings(env) {
  const get = (k) => (env && typeof env[k] === 'string' && env[k].trim()) || DEFAULTS[k];
  return {
    repo: get('GITHUB_REPO'),
    site: get('SITE_URL').replace(/\/+$/, ''),
    origins: get('ALLOWED_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean),
    maxOpen: Number(get('MAX_OPEN')) || 25,
    token: env && env.GITHUB_TOKEN,
    turnstileSecret: env && env.TURNSTILE_SECRET
  };
}

function github(cfg, method, path, body) {
  return fetch('https://api.github.com' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + cfg.token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'bassgeht-event-form',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

async function verifyTurnstile(cfg, token, ip) {
  const form = new FormData();
  form.append('secret', cfg.turnstileSecret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const result = await r.json().catch(() => ({}));
  if (!result.success) return false;
  // the token must come from our own page (Cloudflare's test keys report "example.com")
  const hosts = cfg.origins.map((o) => { try { return new URL(o).hostname; } catch (err) { return ''; } });
  if (result.hostname && hosts.indexOf(result.hostname) === -1 &&
      !(result.hostname === 'example.com' && /^[123]x0000/.test(cfg.turnstileSecret))) return false;
  return true;
}

// The live events, to check that an edited event still exists and which genres the site knows.
async function liveData(cfg) {
  try {
    const r = await fetch(cfg.site + '/data/events.json', { cf: { cacheTtl: 60 } });
    if (!r.ok) return null;
    const data = await r.json();
    return Array.isArray(data.events) ? data : null;
  } catch (err) {
    return null;
  }
}

async function openEntries(cfg) {
  const r = await github(cfg, 'GET', `/repos/${cfg.repo}/pulls?state=open&per_page=100`);
  if (!r.ok) return 0;
  const list = await r.json();
  // only branches of this repository: pull requests from other people's copies (forks) don't count
  return list.filter((p) => p.head && typeof p.head.ref === 'string' && p.head.ref.indexOf('submit/') === 0 &&
    p.head.repo && typeof p.head.repo.full_name === 'string' &&
    p.head.repo.full_name.toLowerCase() === cfg.repo.toLowerCase()).length;
}

const rules = {
  REGIONS, CITIES, BASE_GENRES, MAX_GENRES, GENRE_ALIASES, GENRE_ID, NOT_EXACT_PRICE, THIRD_PARTY_HOSTS, LIMITS, FORM_FIELDS,
  berlinDate, addDays, slug, parsePrice, priceToText, checkUrl, splitLineup, checkNewGenre, normalizeSubmission, formToEvent
};

// Cloudflare only allows request handlers as exports of a Worker, so the checks
// are handed out as "rules" on the default export:
//   const { normalizeSubmission } = (await import('./worker/bassgeht-submit.mjs')).default.rules;
export default {
  rules,
  async fetch(request, env) {
    const cfg = settings(env);
    const origin = request.headers.get('Origin') || '';
    const allowed = cfg.origins.indexOf(origin) !== -1;
    const cors = allowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors }
    });

    if (request.method === 'OPTIONS') {
      if (!allowed) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }
      });
    }
    // Open the Worker's address in a browser to check the setup. Shows no secrets, only whether they are set.
    if (request.method === 'GET') {
      return reply(200, {
        service: 'bassgeht event form',
        ready: Boolean(cfg.token && cfg.turnstileSecret),
        githubToken: cfg.token ? 'set' : 'MISSING',
        turnstileSecret: cfg.turnstileSecret ? 'set' : 'MISSING',
        repo: cfg.repo,
        allowedOrigins: cfg.origins
      });
    }
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
    if (!allowed) return reply(403, { ok: false, error: 'origin' });
    if (!cfg.token || !cfg.turnstileSecret) return reply(503, { ok: false, error: 'setup' });

    try {
      if (Number(request.headers.get('Content-Length')) > MAX_BODY) return reply(413, { ok: false, error: 'too-big' });
      const text = await request.text();
      if (new TextEncoder().encode(text).length > MAX_BODY) return reply(413, { ok: false, error: 'too-big' });
      let body;
      try { body = JSON.parse(text); } catch (err) { return reply(400, { ok: false, error: 'invalid' }); }
      if (!body || typeof body !== 'object') return reply(400, { ok: false, error: 'invalid' });

      // hidden field that people never see: only bots fill it in. Pretend it worked.
      if (body.website) return reply(200, { ok: true });

      const ip = request.headers.get('CF-Connecting-IP') || '';
      if (typeof body.token !== 'string' || !body.token || body.token.length > 4096) return reply(403, { ok: false, error: 'captcha' });
      if (!(await verifyTurnstile(cfg, body.token, ip))) return reply(403, { ok: false, error: 'captcha' });
      // counted only after the spam check, so a failed check doesn't use up a visitor's entries
      if (overLimit(ip)) return reply(429, { ok: false, error: 'rate' });

      const data = await liveData(cfg);
      const { errors, payload } = normalizeSubmission(body, {
        events: data ? data.events : null,
        genres: data && data.genres ? Object.keys(data.genres) : []
      });
      if (Object.keys(errors).length) return reply(422, { ok: false, error: 'fields', fields: errors });

      if ((await openEntries(cfg)) >= cfg.maxOpen) return reply(503, { ok: false, error: 'busy' });

      payload.sentAt = new Date().toISOString();
      const r = await github(cfg, 'POST', `/repos/${cfg.repo}/dispatches`, {
        event_type: 'event-form',
        client_payload: payload
      });
      if (r.status !== 204) {
        console.error('GitHub refused the entry', r.status, await r.text());
        return reply(502, { ok: false, error: 'github' });
      }
      return reply(200, { ok: true });
    } catch (err) {
      console.error(err && err.stack || err);
      return reply(500, { ok: false, error: 'server' });
    }
  }
};
