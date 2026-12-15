// Shared code of the event form workflow (.github/workflows/event-form.yml):
// puts a form entry into data/events.json, writes the pull request text,
// and rebuilds a form pull request on top of a newer data/events.json.
// The entry itself is checked with the same rules as the Worker
// (worker/bassgeht-submit.mjs), which this file imports.
import worker from '../../worker/bassgeht-submit.mjs';

const { formToEvent, slug, checkNewGenre } = worker.rules;

// ---------- Reading and writing data/events.json ----------

const clone = (x) => JSON.parse(JSON.stringify(x));

// Same format as the other scripts: 2 spaces, newline at the end
export const stringify = (data) => JSON.stringify(data, null, 2) + '\n';

// Puts an event at its place in the list (sorted by "start" as plain text, like the
// other scripts), after all events that start at the same time, so nothing else moves.
export function insertSorted(events, e) {
  let i = events.length;
  while (i > 0 && events[i - 1].start > e.start) i--;
  events.splice(i, 0, e);
}

// The order of the fields in an event, as in the README example
const ORDER = ['id', 'name', 'start', 'end', 'city', 'venue', 'address', 'secretLocation', 'locationNote', 'genres', 'genresFromForm', 'lineup',
  'price', 'priceNote', 'promoter', 'description', 'ticketUrl', 'sourceName', 'sourceUrl', 'lastChecked'];
function ordered(e) {
  const out = {};
  ORDER.forEach((k) => { if (e[k] !== undefined) out[k] = e[k]; });
  Object.keys(e).forEach((k) => { if (out[k] === undefined) out[k] = e[k]; });
  return out;
}

// "Robert Johnson auf Instagram" etc. A guess: the PR asks to check it.
export function guessSourceName(url, venue, promoter) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch (err) { /* empty */ }
  const who = promoter || venue;
  if (/(^|\.)instagram\.com$/.test(host)) return who + ' auf Instagram';
  if (/(^|\.)(facebook\.com|fb\.me|fb\.com)$/.test(host)) return who + ' auf Facebook';
  return venue;
}

// A genre suggested in the form ("Dubstep"): adds it to "genres" in the events file
// (name only: the site gives it a spare colour). Returns { id, name } or null.
function addNewGenre(out, fields) {
  if (!fields.newGenre) return null;
  const g = checkNewGenre(fields.newGenre, []);
  if (!g.id || (out.genres && out.genres[g.id])) return null;
  const genres = { ...(out.genres || {}), [g.id]: { de: g.name, en: g.name } };
  if (out.genres) { out.genres = genres; return g; }
  // keep "events" last in the file
  const events = out.events;
  delete out.events;
  out.genres = genres;
  out.events = events;
  return g;
}
const newGenreWarning = (g) => `**New genre: ${mdEsc(g.name)}** (\`${g.id}\`). Merging adds it to \`"genres"\` at the top of data/events.json, and the site shows it as its own filter. It gets a spare colour; add \`"color": "#rrggbb"\` there for a fixed one, and fix the spelling there if needed. If it is really one of the existing genres, use that one in the event instead and delete the new entry.`;

// "Club Name" and "club-name!" are the same venue
const sameVenue = (a, b) => slug(a || '') === slug(b || '');
const dayOf = (start) => String(start || '').slice(0, 10);

// ---------- Applying an entry ----------

// Puts a checked form entry (see normalizeSubmission) into the events file.
//   data:  parsed data/events.json (not changed)
//   entry: the cleaned payload { kind, id, fields, remove, note, lang, sentAt }
//   today: "YYYY-MM-DD" (German date)
// Returns { data, event, before, changes, warnings } or { skip: reason } when there is nothing to do.
export function applyEntry(data, entry, today) {
  const out = clone(data);
  const warnings = [];
  const newGenre = entry.remove ? null : addNewGenre(out, entry.fields || {});
  if (newGenre) warnings.push(newGenreWarning(newGenre));
  const events = out.events;

  if (entry.kind === 'new') {
    const f = formToEvent(entry.fields, 'new');
    // an id like the others: date first, then the name
    const base = (dayOf(f.start) + '-' + slug(f.name)).slice(0, 70).replace(/-+$/, '');
    let id = base;
    for (let n = 2; events.some((e) => e.id === id); n++) id = base + '-' + n;
    if (id !== base) warnings.push(`An event with the id \`${base}\` already exists, so this one got \`${id}\`.`);

    const e = ordered({
      id,
      ...f,
      // genres a visitor picked: the daily check only changes them when the source clearly says otherwise
      ...(Array.isArray(f.genres) && f.genres.length ? { genresFromForm: true } : {}),
      lineup: f.lineup || [],
      price: f.price === undefined ? null : f.price,
      sourceName: guessSourceName(f.sourceUrl, f.venue, f.promoter),
      lastChecked: today
    });
    events.filter((x) => dayOf(x.start) === dayOf(e.start) && sameVenue(x.venue, e.venue)).forEach((x) => {
      warnings.push(`Already on the site at ${x.venue} that day: **${mdEsc(x.name)}** (\`${x.id}\`). Same night?`);
    });
    events.filter((x) => x.id !== e.id && slug(x.name) === slug(e.name) && dayOf(x.start) === dayOf(e.start) && !sameVenue(x.venue, e.venue)).forEach((x) => {
      warnings.push(`An event with the same name is on the site that day at ${x.venue}: \`${x.id}\`.`);
    });
    insertSorted(events, e);
    return { data: out, event: e, before: null, changes: null, warnings, newGenre };
  }

  // an edit or a removal of an existing event
  const i = events.findIndex((e) => e.id === entry.id);
  if (i === -1) return { skip: `The event \`${entry.id}\` is no longer in data/events.json (over, or removed meanwhile).` };
  const before = events[i];

  if (entry.remove) {
    events.splice(i, 1);
    return { data: out, event: before, before, changes: null, removed: true, warnings };
  }

  const changes = formToEvent(entry.fields, 'edit');
  const after = { ...before };
  Object.keys(changes).forEach((k) => {
    if (changes[k] === null) delete after[k]; else after[k] = changes[k];
  });
  if (changes.sourceUrl && changes.sourceUrl !== before.sourceUrl) {
    after.sourceName = guessSourceName(after.sourceUrl, after.venue, after.promoter);
  }
  // only what really differs from the current file (the daily update may have changed things meanwhile)
  const diffs = Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (!diffs.length) return { skip: `The proposed changes to \`${entry.id}\` are already in data/events.json.` };

  // genres changed by a visitor: mark them, so the daily check only changes them when the source clearly says otherwise
  let e = after; // keeps the field order of the event, so the diff shows only real changes
  if (diffs.includes('genres') && Array.isArray(after.genres) && after.genres.length && !after.genresFromForm) {
    e = {};
    Object.keys(after).forEach((k) => { e[k] = after[k]; if (k === 'genres') e.genresFromForm = true; });
  }
  events.splice(i, 1);
  if (e.start === before.start) events.splice(i, 0, e); else insertSorted(events, e);
  return { data: out, event: e, before, changes: diffs, warnings, newGenre };
}

// ---------- Pull request text ----------

// keeps names like "SVN_K" or "*Star*" from turning into formatting, and @names from pinging people
export const mdEsc = (t) => String(t == null ? '' : t)
  .replace(/([\\`*_[\]<>|~#])/g, '\\$1')
  .replace(/@/g, '@​')
  .replace(/\n+/g, ' ');

// longer text as a quote block, line breaks kept
const quote = (t) => String(t).split('\n').map((l) => '> ' + mdEsc(l)).join('\n');

const DOW = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
// "2027-01-15T23:00" -> "Fr 15.01.2027, 23:00"
function fmtWhen(start, end) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?$/.exec(start || '');
  if (!m) return String(start || '–');
  const dow = DOW[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  let s = `${dow} ${m[3]}.${m[2]}.${m[1]}`;
  s += m[4] ? `, ${m[4]}` : ', start time unknown';
  const e = /T(\d{2}:\d{2})$/.exec(end || '');
  if (m[4]) s += e ? ` – ${e[1]}` : ' – open end';
  return s;
}
const shortDay = (start) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(start || '');
  return m ? `${m[3]}.${m[2]}.` : '';
};

const price = (e) => e.priceNote || (e.price === 0 ? 'free' : typeof e.price === 'number' ? `${e.price} €` : 'unknown');
const url = (u) => (u ? `<${u}>` : '–');

const LABELS = {
  name: 'Name', start: 'Start', end: 'End', city: 'City', venue: 'Club / place', address: 'Address', genres: 'Genres',
  lineup: 'Line-up', price: 'Price', priceNote: 'Price text', promoter: 'Organizer', description: 'Description',
  ticketUrl: 'Tickets', sourceUrl: 'Source link', sourceName: 'Source name', lastChecked: 'Last checked'
};
// "techno, **dubstep (new)**"
const genreCell = (list, g) => (list || []).map((x) => (g && x === g.id ? `**${mdEsc(x)} (new)**` : mdEsc(x))).join(', ') || '–';
function cell(k, v, g) {
  if (k === 'genres' && Array.isArray(v)) return genreCell(v, g);
  if (v === undefined || v === null || v === '') return '–';
  if (Array.isArray(v)) return v.length ? mdEsc(v.join(', ')) : '–';
  if (k === 'sourceUrl' || k === 'ticketUrl') return url(v);
  if (k === 'start' || k === 'end') return fmtWhen(v).replace(/, start time unknown$/, ' (no time)');
  return mdEsc(v);
}

const FOOT = [
  '',
  '### Before you merge',
  '- [ ] The source link is the club\'s or organizer\'s **own** page (website, Instagram or Facebook) and shows this night',
  '- [ ] The music fits the rules in CLAUDE.md (electronic only, no mainstream, no play parties)',
  '- [ ] Date, time, place and price match the source',
  '',
  'You can fix anything right here before merging: **Files changed → ⋯ → Edit file**. Close the pull request to drop the entry.'
];

// Title, label and text of the pull request for an applied entry
export function prText(entry, result) {
  const e = result.event;
  const where = `${e.venue} · ${shortDay(e.start)}`;
  const sent = entry.sentAt ? new Date(entry.sentAt) : new Date();
  const sentText = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(sent);
  const out = [];
  const warnings = result.warnings.slice();
  let title;
  let label;
  let commit;
  // a price text that is not one exact amount ("Spende", "AK 10") becomes "unknown": show what was written
  const sentPrice = entry.fields && typeof entry.fields.price === 'string' ? entry.fields.price : '';
  if (sentPrice && (e.price === null || e.price === undefined) && !e.priceNote) {
    warnings.push(`The sender wrote the price as "${mdEsc(sentPrice)}". That is not one exact amount, so the price is unknown (rule 6 in CLAUDE.md). Add it by hand if the source states it.`);
  }

  if (entry.kind === 'new') {
    title = `Neues Event: ${e.name} · ${where}`;
    label = 'einreichung';
    commit = `Neues Event aus dem Formular: ${e.name} (${shortDay(e.start)})`;
    out.push(`## New event from the form on bassgeht.de`, '');
    out.push('| | |', '| --- | --- |');
    out.push(`| **Name** | ${mdEsc(e.name)} |`);
    out.push(`| **When** | ${fmtWhen(e.start, e.end)} |`);
    out.push(`| **Where** | ${mdEsc([e.venue, e.address, e.city].filter(Boolean).join(', '))} |`);
    out.push(`| **Genres** | ${genreCell(e.genres, result.newGenre)} |`);
    out.push(`| **Line-up** | ${e.lineup.length ? mdEsc(e.lineup.join(', ')) : '–'} |`);
    out.push(`| **Entry** | ${mdEsc(price(e))} |`);
    out.push(`| **Source** | ${url(e.sourceUrl)} (shown as "${mdEsc(e.sourceName)}", a guess) |`);
    out.push(`| **Tickets** | ${url(e.ticketUrl)} |`);
    out.push(`| **Organizer** | ${e.promoter ? mdEsc(e.promoter) : '–'} |`);
    out.push(`| **Description** | ${e.description ? mdEsc(e.description) : '–'} |`);
    out.push(`| **id** | \`${e.id}\` |`);
    if (e.description) warnings.push('The description must be German and in our own words, not copied from the club\'s text. Rewrite it if needed.');
  } else if (result.removed) {
    title = `Korrektur (entfernen): ${e.name} · ${where}`;
    label = 'korrektur';
    commit = `Event entfernt laut Formular: ${e.name} (${shortDay(e.start)})`;
    out.push(`## Remove an event: cancelled or does not belong here`, '');
    out.push(`Someone says **${mdEsc(e.name)}** (${fmtWhen(e.start, e.end)}, ${mdEsc(e.venue)}, ${mdEsc(e.city)}, \`${e.id}\`) is cancelled or does not belong on the site. Merging removes it.`);
    out.push('', `Current source: ${url(e.sourceUrl)}`);
  } else {
    title = `Korrektur: ${e.name} · ${where}`;
    label = 'korrektur';
    commit = `Korrektur aus dem Formular: ${e.name} (${shortDay(e.start)})`;
    out.push(`## Correction from the form on bassgeht.de`, '');
    out.push(`**${mdEsc(result.before.name)}** · ${fmtWhen(result.before.start, result.before.end)} · ${mdEsc(result.before.venue)}, ${mdEsc(result.before.city)} · \`${e.id}\``, '');
    out.push('| Field | Now on the site | Proposed |', '| --- | --- | --- |');
    result.changes.forEach((k) => {
      out.push(`| ${LABELS[k] || k} | ${cell(k, result.before[k])} | ${cell(k, e[k], result.newGenre)} |`);
    });
    out.push('', `Current source: ${url(result.before.sourceUrl)}`);
    if (result.changes.indexOf('sourceName') !== -1) warnings.push('The source name was guessed from the new link. Fix it if needed.');
  }

  if (entry.note) {
    out.push('', entry.kind === 'new' ? '**Message from the sender:**' : '**What is wrong, according to the sender:**', '', quote(entry.note));
  }
  if (warnings.length) {
    out.push('', '### ⚠️ Please check', '');
    warnings.forEach((w) => out.push('- ' + w));
  }
  out.push(...FOOT);
  if (result.newGenre) title += ` · neues Genre: ${result.newGenre.name}`;
  out.push('', `<sub>Sent with the form on ${sentText} (German time, form in ${entry.lang === 'en' ? 'English' : 'German'}). Senders stay anonymous: no name, email or IP address is passed on. Nothing goes live until this is merged.</sub>`);

  return { title: title.length > 200 ? title.slice(0, 197) + '…' : title, label, commit, body: out.join('\n') };
}

// ---------- Rebuilding on a newer events file ----------

// A form pull request changes a few events. When data/events.json changed on main in the
// same lines (for example by the daily update), git cannot merge it any more. This takes
// what the pull request changed compared with where it started (base -> head), event by
// event and field by field, and does the same on the current main.
// Returns { data, applied, problems }.
export function rebaseEvents(base, head, main) {
  const out = clone(main);
  const problems = [];
  let applied = 0;
  const byId = (list) => new Map((list || []).map((e) => [e.id, e]));
  const b = byId(base.events);
  const h = byId(head.events);

  // "genres": genre by genre, so genres added on main meanwhile stay
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(head.genres) && JSON.stringify(base.genres) !== JSON.stringify(head.genres)) {
    const bg = isObj(base.genres) ? base.genres : {};
    const genres = isObj(out.genres) ? { ...out.genres } : {};
    Object.keys({ ...bg, ...head.genres }).forEach((g) => {
      if (JSON.stringify(bg[g]) === JSON.stringify(head.genres[g])) return;
      if (head.genres[g] === undefined) delete genres[g]; else genres[g] = clone(head.genres[g]);
    });
    if (out.genres === undefined) { const ev = out.events; delete out.events; out.genres = genres; out.events = ev; } else out.genres = genres;
    applied++;
  }
  // other top-level entries ("note", …): take the pull request's version if it changed them
  Object.keys({ ...base, ...head }).forEach((k) => {
    if (k === 'events' || (k === 'genres' && isObj(head.genres))) return;
    if (JSON.stringify(base[k]) !== JSON.stringify(head[k])) {
      if (head[k] === undefined) delete out[k]; else out[k] = clone(head[k]);
      applied++;
    }
  });

  // removed by the pull request
  for (const id of b.keys()) {
    if (h.has(id)) continue;
    const i = out.events.findIndex((e) => e.id === id);
    if (i !== -1) { out.events.splice(i, 1); applied++; }
  }
  // added or changed by the pull request, in the pull request's order
  for (const [id, e] of h) {
    const old = b.get(id);
    const i = out.events.findIndex((x) => x.id === id);
    if (!old) {
      if (i !== -1) { problems.push(`\`${id}\` is on the site already.`); continue; }
      insertSorted(out.events, clone(e));
      applied++;
      continue;
    }
    const fields = Object.keys({ ...old, ...e }).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(e[k]));
    if (!fields.length) continue;
    if (i === -1) { problems.push(`\`${id}\` is no longer in data/events.json (over, or removed meanwhile).`); continue; }
    const now = { ...out.events[i] };
    fields.forEach((k) => { if (e[k] === undefined) delete now[k]; else now[k] = clone(e[k]); });
    const moved = now.start !== out.events[i].start;
    out.events.splice(i, 1);
    if (moved) insertSorted(out.events, now); else out.events.splice(i, 0, now);
    applied++;
  }
  return { data: out, applied, problems };
}

// The events a pull request adds (head compared with base)
export function addedEvents(base, head) {
  const ids = new Set((base.events || []).map((e) => e.id));
  return (head.events || []).filter((e) => !ids.has(e.id));
}
