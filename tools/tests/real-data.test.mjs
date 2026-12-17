// Browser test with the real data/events.json and the real clock:
// every event that is not over yet shows as a flyer, and nothing goes wrong on the way.
// Run with:  cd tools/tests && npm test   (see README → Checks)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { endOf, berlinNow } from '../lib/event-time.mjs';
import { setUp, tearDown, openPage, shownIds, DESKTOP } from './browser.mjs';

// "YYYY-MM-DDTHH:MM" -> minutes, only to compare two such times
const minutes = (s) => Date.parse(s + ':00Z') / 60000;

before(setUp);
after(tearDown);

test('every upcoming event in data/events.json shows as a flyer', async () => {
  const data = JSON.parse(readFileSync(new URL('../../data/events.json', import.meta.url), 'utf8'));
  const { page, errors, foreign, close } = await openPage('?region=alle', { viewport: DESKTOP, fixture: false });
  const now = berlinNow();
  // an event that ends within a minute or two of now may be counted either way: leave it out of the comparison
  const borderline = new Set(data.events.filter((e) => Math.abs(minutes(endOf(e)) - minutes(now)) <= 2).map((e) => e.id));
  const upcoming = data.events.filter((e) => endOf(e) > now && !borderline.has(e.id)).map((e) => e.id);
  const shown = (await shownIds(page)).filter((id) => !borderline.has(id));
  assert.deepEqual([...shown].sort(), [...upcoming].sort());
  assert.deepEqual(errors, []);
  assert.deepEqual(foreign, [], 'the page must not load anything from other sites');
  await close();
});
