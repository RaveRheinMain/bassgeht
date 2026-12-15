// Writes the pull request text: what changed in data/events.json (and data/sources.json)
// compared with the live site (the main branch).
// Run it with:  node tools/update/summarize-changes.mjs <old-events.json> <old-sources.json> <notes.md> <previous-pr-body.md> <run-line>
// Every argument may point to a missing file. The text goes to stdout.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { berlinNow, endOf } from '../lib/event-time.mjs';
import { mdEsc as esc } from '../submissions/lib.mjs';

const [oldEventsPath, oldSourcesPath, notesPath, prevBodyPath, runLine = ''] = process.argv.slice(2);
const read = (p) => (p && existsSync(p) ? readFileSync(p, 'utf8') : '');
const json = (p, fallback) => { try { return JSON.parse(read(p)); } catch { return fallback; } };

const before = json(oldEventsPath, { events: [] }).events || [];
const after = JSON.parse(readFileSync(new URL('../../data/events.json', import.meta.url), 'utf8')).events || [];
const srcBefore = json(oldSourcesPath, {});
const srcAfter = json(fileURLToPath(new URL('../../data/sources.json', import.meta.url)), {});

const now = berlinNow();

// ---------- Formatting for GitHub markdown ----------

// esc (mdEsc): keeps names like "SVN_K" or "*Star*" from turning into italics on GitHub,
// and "@name" on a club page from pinging someone
// "2027-01-15T23:00" -> "15.01. 23:00"
const fmtDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(s || '');
  return m ? `${m[3]}.${m[2]}.${m[4] ? ' ' + m[4] : ''}` : s;
};
const price = (e) => e.priceNote || (e.price === 0 ? 'free' : typeof e.price === 'number' ? `${e.price} €` : 'unknown');
const link = (e) => (e.sourceUrl ? `[${esc(e.sourceName || 'source')}](<${e.sourceUrl}>)` : 'no link');
const line = (e) => `**${fmtDate(e.start)}** ${esc(e.name)} · ${esc(e.venue)}, ${esc(e.city)} · ${esc((e.genres || []).join(', '))} · ${esc(price(e))} · ${link(e)}`;

// ---------- What changed ----------

const oldById = new Map(before.map((e) => [e.id, e]));
const newById = new Map(after.map((e) => [e.id, e]));
const added = after.filter((e) => !oldById.has(e.id));
const removed = before.filter((e) => !newById.has(e.id));
// removed because they are over (the cleanup script) or for another reason (Claude, see the notes)
const past = removed.filter((e) => endOf(e) <= now);
const dropped = removed.filter((e) => endOf(e) > now);

// the fields compared for "changed", with the label used in the list
const FIELDS = { name: 'name', start: 'start', end: 'end', venue: 'club', city: 'city', address: 'address', genres: 'genres',
  lineup: 'line-up', price: 'price', priceNote: 'price text', ticketUrl: 'tickets', sourceUrl: 'link', sourceName: 'link name',
  description: 'description', promoter: 'organizer' };
const show = (k, v) => {
  if (v === undefined || v === null || v === '') return '–';
  if (Array.isArray(v)) return v.length ? esc(v.join(', ')) : '–';
  if (k === 'start' || k === 'end') return fmtDate(v);
  if (k === 'ticketUrl' || k === 'sourceUrl') return String(v);
  const s = String(v);
  return esc(s.length > 80 ? s.slice(0, 77) + '…' : s);
};
// "- Genres <event id>: <why>" lines from the notes (format in CLAUDE.md), shown next to the
// genre change and taken out of the notes so they don't appear twice.
const GENRE_LINE = /^\s*[-*]\s*Genres\s+([a-z0-9-]+)\s*:\s*(.+)$/i;
// Reasons from earlier runs of the same open pull request are kept in a hidden comment of its text.
const WHY_MARK = /<!-- genre-why (.*?) -->/;
const genreWhy = new Map();
try {
  const m = WHY_MARK.exec(read(prevBodyPath));
  if (m) Object.entries(JSON.parse(m[1])).forEach(([id, w]) => genreWhy.set(id, w));
} catch { /* no or broken comment: only today's reasons */ }
const notesRaw = read(notesPath);
const notesRest = notesRaw.split('\n').filter((l) => {
  const m = GENRE_LINE.exec(l);
  if (m) genreWhy.set(m[1], m[2].trim());
  return !m;
}).join('\n');
const why = (e) => (genreWhy.has(e.id) ? ` — ${esc(genreWhy.get(e.id))}` : ' — _no reason in the notes_');

const changed = [];
for (const e of after) {
  const o = oldById.get(e.id);
  if (!o) continue;
  const diffs = Object.keys(FIELDS).filter((k) => JSON.stringify(o[k] ?? null) !== JSON.stringify(e[k] ?? null));
  if (diffs.length) changed.push({ e, o, diffs });
}

// sources.json: new or changed entries (by name)
const srcList = (s) => ['calendars', 'clubs', 'crews', 'locations'].flatMap((k) => (s[k] || []).map((x) => ({ ...x, _list: k })));
const srcOld = new Map(srcList(srcBefore).map((s) => [s.name, s]));
const srcNew = srcList(srcAfter).filter((s) => !srcOld.has(s.name));
// artists whose genres were looked up (the "artists" list)
const artistKey = (a) => String(a.name || '').toLowerCase();
const artistsOld = new Map((srcBefore.artists || []).map((a) => [artistKey(a), a]));
const artistsNew = (srcAfter.artists || []).filter((a) => !artistsOld.has(artistKey(a)));
const artistsUpdated = (srcAfter.artists || []).filter((a) => {
  const o = artistsOld.get(artistKey(a));
  return o && JSON.stringify(o) !== JSON.stringify(a);
});
const srcChanged = srcList(srcAfter).filter((s) => {
  const o = srcOld.get(s.name);
  return o && (o.url !== s.url || o.instagram !== s.instagram || o.status !== s.status || o.notes !== s.notes);
});

// ---------- The pull request text ----------

const out = [];
out.push(`## Changes compared with the live site`);
out.push('');
out.push(`**${added.length} new · ${changed.length} changed · ${dropped.length} removed · ${past.length} past removed**` +
  ` · ${after.length} events after merging`);
out.push('');
// genre changes and the genres of new events, each with the reason from the notes
const genreChanges = [
  ...changed.filter(({ diffs }) => diffs.includes('genres')).map(({ e, o }) => ({ e, from: (o.genres || []).join(', ') || '–' })),
  ...added.map((e) => ({ e, from: 'new' }))
].sort((a, b) => a.e.start.localeCompare(b.e.start));
if (genreChanges.length) {
  out.push(`### Genres (${genreChanges.length})`, '');
  genreChanges.forEach(({ e, from }) => out.push(`- **${fmtDate(e.start)}** ${esc(e.name)}: ${esc(from)} → **${esc((e.genres || []).join(', '))}**${why(e)}`));
  // reasons of the events still listed, for the next run (-- is escaped so the comment stays closed)
  const keep = Object.fromEntries(genreChanges.filter(({ e }) => genreWhy.has(e.id)).map(({ e }) => [e.id, genreWhy.get(e.id)]));
  out.push(`<!-- genre-why ${JSON.stringify(keep).replace(/--/g, '\\u002d\\u002d')} -->`, '');
}
if (added.length) {
  out.push(`### New events (${added.length})`, '');
  added.sort((a, b) => a.start.localeCompare(b.start)).forEach((e) => out.push(`- ${line(e)}`));
  out.push('');
}
if (changed.length) {
  out.push(`### Changed events (${changed.length})`, '');
  changed.sort((a, b) => a.e.start.localeCompare(b.e.start)).forEach(({ e, o, diffs }) => {
    out.push(`- **${fmtDate(e.start)}** ${esc(e.name)} · ${esc(e.venue)} · ${link(e)}`);
    diffs.forEach((k) => out.push(`  - ${FIELDS[k]}: ${show(k, o[k])} → ${show(k, e[k])}`));
  });
  out.push('');
}
if (dropped.length) {
  out.push(`### Removed events (${dropped.length}) — not over yet, see the notes for why`, '');
  dropped.forEach((e) => out.push(`- ${line(e)}`));
  out.push('');
}
if (past.length) {
  out.push(`<details><summary>Past events removed (${past.length})</summary>`, '');
  past.forEach((e) => out.push(`- ${fmtDate(e.start)} ${esc(e.name)} · ${esc(e.venue)}`));
  out.push('', '</details>', '');
}
if (srcNew.length || srcChanged.length || artistsNew.length || artistsUpdated.length) {
  out.push(`### Source list (data/sources.json)`, '');
  srcNew.forEach((s) => out.push(`- new: **${esc(s.name)}** (${s._list}, ${esc((s.cities || []).join(', '))}) ${s.url ? `<${s.url}>` : ''}`));
  srcChanged.forEach((s) => out.push(`- updated: ${esc(s.name)} (${esc(s.status)})`));
  const artistLine = (a) => `${esc(a.name)} (${(a.genres || []).join(', ') || 'no genre found'})`;
  if (artistsNew.length) out.push(`- artists looked up: ${artistsNew.map(artistLine).join(', ')}`);
  if (artistsUpdated.length) out.push(`- artists looked up again: ${artistsUpdated.map(artistLine).join(', ')}`);
  out.push('');
}

// Notes: today's run first, then the notes of earlier runs that are still in this pull request.
const MARK = '<!-- run-notes -->';
const prev = read(prevBodyPath);
const prevNotes = prev.includes(MARK) ? prev.slice(prev.indexOf(MARK) + MARK.length).trim() : '';
const notes = notesRest.trim();
out.push(MARK, '');
if (runLine || notes) {
  out.push(`### ${runLine || 'Notes'}`, '');
  out.push(notes || '_No notes from this run._', '');
}
if (prevNotes) out.push(prevNotes, '');
let body = out.join('\n');
if (body.length > 60000) body = body.slice(0, 60000) + '\n\n_(cut, too long for GitHub)_';
process.stdout.write(body);
