// Shared setup for the browser tests: a local server for the repository, and a page that
// records errors and every request that would leave this computer (and blocks it).
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { startServer } from './server.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const FIXTURE = readFileSync(new URL('./fixtures/events.json', import.meta.url), 'utf8');

export const PHONE = { width: 390, height: 844 };
export const DESKTOP = { width: 1280, height: 900 };
// Wednesday 10.03.2027, 18:00 in Berlin: the moment the test data is written for
export const FIXED_NOW = new Date('2027-03-10T17:00:00Z');

let server = null;
let browser = null;

export async function setUp() {
  server = await startServer(ROOT);
  // In GitHub Actions the workflow installs Playwright's Chromium. On a computer without it,
  // PW_CHANNEL=chrome uses the installed Google Chrome instead.
  browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
}

export async function tearDown() {
  if (browser) await browser.close();
  if (server) await server.close();
}

// Opens `path` (for example "index.html?genre=dnb").
// fixture: true serves tools/tests/fixtures/events.json and fixes the clock at FIXED_NOW;
// false uses the real data/events.json and the real clock.
// ready: what to wait for before the test starts (the drawn list by default).
// Returns the page, the errors it logged and the requests to other hosts (all blocked).
export async function openPage(path = '', { viewport = PHONE, fixture = true, ready = '#events[aria-busy="false"]' } = {}) {
  const context = await browser.newContext({ viewport, timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await context.newPage();
  const errors = [];
  const foreign = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'localhost') { foreign.push(url.href); return route.abort(); }
    if (fixture && url.pathname === '/data/events.json') {
      return route.fulfill({ contentType: 'application/json', body: FIXTURE });
    }
    return route.continue();
  });
  if (fixture) await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(server.url + path);
  await page.waitForSelector(ready);
  return { page, errors, foreign, close: () => context.close() };
}

// Ids of the events on the page, in order
export function shownIds(page) {
  return page.$$eval('#events [data-event]', (as) => as.map((a) => a.getAttribute('data-event')));
}
