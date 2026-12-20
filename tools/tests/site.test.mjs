// Browser tests of the event list, with the test data in fixtures/events.json
// and the clock fixed at Wednesday 10.03.2027, 18:00 (Berlin).
// Run with:  cd tools/tests && npm test   (see README → Checks)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setUp, tearDown, openPage, shownIds, PHONE, DESKTOP } from './browser.mjs';

before(setUp);
after(tearDown);

const UPCOMING = [
  '2027-03-10-mittwoch',
  '2027-03-12-bass-freitag',
  '2027-03-13-samstag-ohne-zeit',
  '2027-03-18-naechste-woche',
  '2027-04-03-april-house'
];

const param = (page, name) => new URL(page.url()).searchParams.get(name);
const detailOpen = (page) => page.$eval('#detail', (d) => d.open);
// closing also goes back in the history, which updates the address a moment later
const waitClosed = (page) => page.waitForFunction(() => !document.getElementById('detail').open && !new URL(location.href).searchParams.has('event'));

// The search waits 150 ms after the last key before it filters
async function search(page, text) {
  await page.fill('#search', text);
  await page.waitForFunction((q) => new URL(location.href).searchParams.get('q') === q, text);
}

test('the list shows the upcoming events in order, without the one that is over', async () => {
  const { page, errors, foreign, close } = await openPage();
  assert.deepEqual(await shownIds(page), UPCOMING);
  const groups = await page.$$eval('.group-title', (hs) => hs.map((h) => h.firstChild.textContent.trim()));
  assert.deepEqual(groups, ['Heute', 'Dieses Wochenende', 'Nächste Woche', 'April 2027']);
  assert.equal(await page.textContent('#result-count'), '5 Events');
  assert.equal(await page.textContent('#updated'), 'Daten zuletzt aktualisiert: 10.03.2027');
  assert.deepEqual(errors, []);
  assert.deepEqual(foreign, [], 'the page must not load anything from other sites');
  await close();
});

test('flyers show time, price and genres', async () => {
  const { page, close } = await openPage();
  const flyer = (id) => page.locator('.flyer', { has: page.locator(`[data-event="${id}"]`) });
  assert.equal(await flyer('2027-03-10-mittwoch').locator('.flyer-time').textContent(), '22:00 – 05:00');
  assert.equal(await flyer('2027-03-10-mittwoch').locator('.flyer-price').textContent(), '12,50 €');
  assert.equal(await flyer('2027-03-12-bass-freitag').locator('.flyer-price').textContent(), 'VVK 10 € / AK 12 €');
  assert.equal(await flyer('2027-03-13-samstag-ohne-zeit').locator('.flyer-time').textContent(), 'Uhrzeit unbekannt');
  assert.equal(await flyer('2027-03-13-samstag-ohne-zeit').locator('.flyer-price').textContent(), 'Frei');
  assert.equal(await flyer('2027-04-03-april-house').locator('.flyer-price').count(), 0, 'unknown price: no price on the flyer');
  assert.deepEqual(await flyer('2027-03-12-bass-freitag').locator('.sticker').allTextContents(), ['Drum & Bass', 'Bass']);
  await close();
});

test('genre filter on a phone: fewer flyers, the address remembers it, reset brings all back', async () => {
  const { page, errors, close } = await openPage('', { viewport: PHONE });
  await page.click('#filter-toggle');
  await page.click('[data-genre="dnb"]');
  assert.deepEqual(await shownIds(page), ['2027-03-12-bass-freitag']);
  assert.equal(param(page, 'genre'), 'dnb');
  assert.equal(await page.textContent('#filter-badge'), '1');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-genre')), 'dnb', 'focus stays on the chip');
  await page.click('#reset');
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.equal(param(page, 'genre'), null);
  assert.deepEqual(errors, []);
  await close();
});

test('city and club filters', async () => {
  const { page, close } = await openPage('', { viewport: DESKTOP });
  await page.click('[data-city="Frankfurt"]');
  assert.deepEqual(await shownIds(page), ['2027-03-10-mittwoch', '2027-03-18-naechste-woche']);
  assert.equal(param(page, 'city'), 'frankfurt');
  await page.selectOption('#venue-select', 'frankfurt-tanzhaus-west');
  assert.deepEqual(await shownIds(page), ['2027-03-18-naechste-woche']);
  assert.equal(param(page, 'club'), 'frankfurt-tanzhaus-west');
  await close();
});

test('on a desktop the filters are open without the Filter button', async () => {
  const { page, close } = await openPage('', { viewport: DESKTOP });
  assert.equal(await page.isVisible('#filter-toggle'), false);
  assert.equal(await page.isVisible('[data-genre="techno"]'), true);
  await close();
});

test('search ignores accents and finds genre names', async () => {
  const { page, close } = await openPage();
  await search(page, 'noah');
  assert.deepEqual(await shownIds(page), ['2027-03-10-mittwoch']);
  await search(page, 'drum');
  assert.deepEqual(await shownIds(page), ['2027-03-12-bass-freitag']);
  await search(page, 'mainusch rolla');
  assert.deepEqual(await shownIds(page), ['2027-03-12-bass-freitag']);
  await search(page, 'gibtsnicht');
  assert.deepEqual(await shownIds(page), []);
  assert.match(await page.textContent('#events'), /Nix gefunden/);
  await close();
});

test('"Wann" filters from a shared link', async () => {
  const cases = { today: ['2027-03-10-mittwoch'], weekend: ['2027-03-12-bass-freitag', '2027-03-13-samstag-ohne-zeit'], week: UPCOMING.slice(0, 3) };
  for (const [when, ids] of Object.entries(cases)) {
    const { page, close } = await openPage('?when=' + when);
    assert.deepEqual(await shownIds(page), ids, 'when=' + when);
    await close();
  }
  const { page, close } = await openPage('?when=range&from=2027-03-13&to=2027-03-18');
  assert.deepEqual(await shownIds(page), ['2027-03-13-samstag-ohne-zeit', '2027-03-18-naechste-woche']);
  await close();
});

test('an event opens, shows its details, and the back button closes it', async () => {
  const { page, errors, close } = await openPage();
  await page.click('[data-event="2027-03-10-mittwoch"]');
  assert.equal(await detailOpen(page), true);
  assert.equal(param(page, 'event'), '2027-03-10-mittwoch');
  assert.equal(await page.textContent('#detail-title'), 'Mittwochsmesse');
  assert.deepEqual(await page.locator('.detail-lineup li').allTextContents(), ['NØAH', 'Zweite DJ']);
  assert.match(await page.textContent('.detail-facts'), /Robert Johnson, Nordring 131, Frankfurt/);
  assert.match(await page.textContent('.detail-facts'), /12,50 €/);
  assert.deepEqual(await page.locator('.detail-actions a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), [
    'https://example.org/mittwoch',
    'https://example.org/tickets',
    'https://www.google.com/maps/search/?api=1&query=Robert%20Johnson%2C%20Nordring%20131%2C%20Frankfurt'
  ]);
  assert.match(await page.textContent('.detail-source'), /zuletzt geprüft am 10\.03\.2027/);
  await page.goBack();
  await waitClosed(page);
  assert.equal(param(page, 'event'), null);
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.deepEqual(errors, []);
  await close();
});

test('Escape and the close button close an event', async () => {
  const { page, close } = await openPage();
  await page.click('[data-event="2027-03-12-bass-freitag"]');
  await page.keyboard.press('Escape');
  await waitClosed(page);
  assert.equal(param(page, 'event'), null);
  await page.click('[data-event="2027-03-12-bass-freitag"]');
  await page.click('#detail-close');
  await waitClosed(page);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-event')), '2027-03-12-bass-freitag', 'focus returns to the flyer');
  await close();
});

test('a shared link to an event opens it; one to an event that is over shows the list', async () => {
  let { page, close } = await openPage('?event=2027-03-18-naechste-woche');
  assert.equal(await detailOpen(page), true);
  assert.equal(await page.textContent('#detail-title'), 'Nächste Woche Hart');
  await close();

  ({ page, close } = await openPage('?event=2027-03-09-over&club=gibts-nicht'));
  assert.equal(await detailOpen(page), false);
  assert.equal(param(page, 'event'), null);
  assert.deepEqual(await shownIds(page), UPCOMING, 'an unknown club shows all clubs');
  await close();
});

test('English: texts switch and the choice is remembered', async () => {
  const { page, close } = await openPage();
  await page.click('#lang-toggle');
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  assert.equal(param(page, 'lang'), 'en');
  assert.equal(await page.textContent('#updated'), 'Data last updated: 10.03.2027');
  assert.equal(await page.locator('.group-title').first().evaluate((h) => h.firstChild.textContent.trim()), 'Today');
  await page.goto(page.url().split('?')[0]);
  await page.waitForSelector('#events[aria-busy="false"]');
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  await close();
});

// ---------- Regions ----------
// Rhein-Main and Rhein-Neckar are both in the switch (REGIONS in assets/app.js), and
// Rhein-Main opens first. A region with visible: false (as Rhein-Neckar was before its
// launch) stays out of the switch and only shows with ?region=<id>.

const NECKAR = ['2027-03-12-zimmer-freitag', '2027-03-20-klub-samstag'];
const regionChips = (page) => page.$$eval('#region-switch [data-region]', (bs) => bs.map((b) => b.getAttribute('data-region') + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));

// the same page with Rhein-Neckar not visible, as while a new region is being filled
async function openWithNeckarHidden(query = '', options = {}) {
  const opened = await openPage(query, options);
  await opened.page.route('**/assets/app.js*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace("name: 'Rhein-Neckar', visible: true", "name: 'Rhein-Neckar', visible: false");
    await route.fulfill({ response: res, body });
  });
  await opened.page.reload();
  await opened.page.waitForSelector('#events[aria-busy="false"]');
  return opened;
}

test('the page opens on Rhein-Main, with the switch to Rhein-Neckar and both', async () => {
  const { page, errors, close } = await openPage('', { viewport: DESKTOP });
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.deepEqual(await regionChips(page), ['rhein-main*', 'rhein-neckar', 'alle']);
  assert.equal(await page.isVisible('#region-name'), false, 'the switch replaces the single sticker');
  assert.equal(await page.title(), 'bassgeht Rhein-Main');
  assert.equal(param(page, 'region'), 'rhein-main', 'with a switch on screen, links name the region');
  assert.equal(await page.locator('[data-city="Mannheim"]').count(), 0, 'no city chip of the other region');
  assert.doesNotMatch(await page.textContent('#tagline'), /Mannheim/);
  // Rhein-Neckar: its own events, cities, tagline and title
  await page.click('[data-region="rhein-neckar"]');
  assert.deepEqual(await shownIds(page), NECKAR);
  assert.equal(await page.title(), 'bassgeht Rhein-Neckar');
  assert.equal(await page.textContent('#tagline'), 'Raves & Clubnächte in Mannheim & Heidelberg');
  await page.click('[data-city="Heidelberg"]');
  assert.deepEqual(await shownIds(page), ['2027-03-20-klub-samstag']);
  // "Beide" shows both regions
  await page.click('[data-region="alle"]');
  assert.deepEqual(await shownIds(page), [...UPCOMING, ...NECKAR].sort());
  assert.equal(param(page, 'region'), 'alle');
  assert.deepEqual(await regionChips(page), ['rhein-main', 'rhein-neckar', 'alle*']);
  // back to Rhein-Main: the city of the other region is dropped
  await page.click('[data-region="rhein-neckar"]');
  await page.click('[data-city="Heidelberg"]');
  await page.click('[data-region="rhein-main"]');
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.equal(param(page, 'city'), null);
  assert.deepEqual(errors, []);
  await close();
});

test('the chosen region is remembered on the device', async () => {
  const { page, close } = await openPage('', { viewport: DESKTOP });
  await page.click('[data-region="rhein-neckar"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('region')), 'rhein-neckar');
  await page.goto(page.url().split('?')[0]);
  await page.waitForSelector('#events[aria-busy="false"]');
  assert.deepEqual(await shownIds(page), NECKAR, 'the remembered region opens');
  assert.deepEqual(await regionChips(page), ['rhein-main', 'rhein-neckar*', 'alle']);
  await close();
});

test('the smiley and the logo stay put when the region changes', async () => {
  // The tagline is one to three lines long depending on the region; nothing above it may move.
  for (const width of [520, 760, 1280]) {
    const { page, close } = await openPage('', { viewport: { width, height: 800 } });
    const where = () => page.evaluate(() => ['.smiley', '.logo', '#lang-toggle'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)).join(' '));
    const first = await where();
    for (const region of ['rhein-neckar', 'alle', 'rhein-main']) {
      await page.click(`[data-region="${region}"]`);
      assert.equal(await where(), first, `${width}px wide, ${region}: smiley, logo and EN button stay where they were`);
    }
    await close();
  }
});

test('the header looks the same before and after the script runs', async () => {
  // index.html already holds the switch, the tape and the tagline of Rhein-Main, so the
  // first paint shows no single "Rhein-Main" sticker and nothing moves when app.js has run.
  const header = (page) => page.evaluate(() => ['.tape', '.smiley', '.logo', '#region-switch', '#tagline']
    .map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return `${s} ${Math.round(r.top)} ${Math.round(r.height)}`; }).join(' | '));
  const { page, close } = await openPage('', { viewport: DESKTOP });
  const after = await header(page);
  await page.route('**/assets/*.js*', (route) => route.abort());
  await page.reload({ waitUntil: 'load' });
  assert.equal(await page.isVisible('#region-name'), false, 'no single region sticker');
  assert.deepEqual(await regionChips(page), ['rhein-main*', 'rhein-neckar', 'alle']);
  assert.equal(await header(page), after);
  await close();
});

test('a region that is not visible stays out of the switch, and ?region= previews it', async () => {
  let { page, errors, close } = await openWithNeckarHidden('', { viewport: DESKTOP });
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.equal(await page.isVisible('#region-switch'), false);
  assert.equal(await page.textContent('#region-name'), 'Rhein\u2011Main');
  assert.equal(await page.locator('#venue-select option[value="mannheim-das-zimmer"]').count(), 0);
  assert.equal(param(page, 'region'), null, 'links stay as on a one-region site');
  await close();

  ({ page, errors, close } = await openWithNeckarHidden('?region=rhein-neckar', { viewport: DESKTOP }));
  assert.deepEqual(await shownIds(page), NECKAR);
  assert.deepEqual(await regionChips(page), ['rhein-main', 'rhein-neckar*', 'alle']);
  // back to Rhein-Main: the plain one-region page again, without a switch
  await page.click('[data-region="rhein-main"]');
  assert.deepEqual(await shownIds(page), UPCOMING);
  assert.equal(param(page, 'region'), null);
  assert.equal(await page.isVisible('#region-switch'), false);
  assert.deepEqual(errors, []);
  await close();
});

test('a remembered region that is not visible is not used', async () => {
  const { page, close } = await openWithNeckarHidden();
  await page.evaluate(() => localStorage.setItem('region', 'rhein-neckar'));
  await page.reload();
  await page.waitForSelector('#events[aria-busy="false"]');
  assert.deepEqual(await shownIds(page), UPCOMING);
  await close();
});

test('the region stickers keep clear of the logo at every screen width', async () => {
  // The logo's letters and their pink shadow reach about 3 px below the logo's box,
  // so 6 px between the box and the highest sticker leaves a visible gap.
  for (const width of [320, 390, 519, 520, 600, 759, 760, 1024, 1280, 1920]) {
    const { page, close } = await openPage('?region=rhein-neckar', { viewport: { width, height: 800 } });
    const { gap, hitsLang } = await page.evaluate(() => {
      const logo = document.querySelector('.logo').getBoundingClientRect();
      const lang = document.getElementById('lang-toggle').getBoundingClientRect();
      const chips = [...document.querySelectorAll('.region-chip')].map((b) => b.getBoundingClientRect());
      return {
        gap: Math.min(...chips.map((c) => c.top)) - logo.bottom,
        hitsLang: chips.some((c) => c.right > lang.left && c.left < lang.right && c.bottom > lang.top && c.top < lang.bottom)
      };
    });
    assert.ok(gap >= 6, `${width}px wide: the stickers are ${gap.toFixed(1)} px below the logo's box`);
    assert.equal(hitsLang, false, `${width}px wide: a sticker covers the language button`);
    await close();
  }
});

test('the logo keeps clear of the language button on small phones', async () => {
  for (const width of [320, 340, 360, 375, 390]) {
    const { page, close } = await openPage('', { viewport: { width, height: 700 } });
    const gap = await page.evaluate(() => {
      const letters = [...document.querySelectorAll('.logo span')].map((s) => s.getBoundingClientRect().right);
      return document.getElementById('lang-toggle').getBoundingClientRect().left - Math.max(...letters);
    });
    assert.ok(gap >= 6, `${width}px wide: the logo ends ${gap.toFixed(1)} px before the EN button`);
    await close();
  }
});

test('the moving tape never runs out of cities, in every region', async () => {
  // it loops at half its length, so half of it has to cover a 2560 px screen
  for (const region of ['rhein-main', 'rhein-neckar', 'alle']) {
    const { page, close } = await openPage(`?region=${region}`, { viewport: DESKTOP });
    const half = await page.$eval('.tape-text', (t) => t.getBoundingClientRect().width / 2);
    assert.ok(half >= 2560, `${region}: half the tape is only ${Math.round(half)} px`);
    await close();
  }
});

test('"Wann" is the first filter', async () => {
  const { page, close } = await openPage();
  await page.click('#filter-toggle');
  const labels = await page.$$eval('#filter-body .filter-label', (ls) => ls.map((l) => l.id || l.getAttribute('for')));
  assert.deepEqual(labels, ['when-label', 'genre-label', 'city-label', 'venue-select']);
  await close();
});

test('a shared link to an event of the other region shows that region', async () => {
  const { page, close } = await openPage('?event=2027-03-12-zimmer-freitag');
  assert.equal(await detailOpen(page), true);
  assert.equal(await page.textContent('#detail-title'), 'Zimmer Freitag');
  assert.equal(param(page, 'region'), 'rhein-neckar');
  await page.click('#detail-close');
  await waitClosed(page);
  assert.deepEqual(await shownIds(page), NECKAR);
  await close();
});

test('the form offers the cities of the region on screen first', async () => {
  let { page, close } = await openPage();
  await page.click('#fab');
  await page.waitForSelector('#form-sheet[open] .form-submit');
  let cities = await page.$$eval('#form-sheet input[name="city"]', (is) => is.map((i) => i.value));
  assert.deepEqual(cities.slice(0, 6), ['Frankfurt', 'Mainz', 'Wiesbaden', 'Darmstadt', 'Offenbach', 'Hanau']);
  assert.ok(cities.includes('Mannheim'));
  await close();

  ({ page, close } = await openPage('?region=rhein-neckar'));
  await page.click('#fab');
  await page.waitForSelector('#form-sheet[open] .form-submit');
  cities = await page.$$eval('#form-sheet input[name="city"]', (is) => is.map((i) => i.value));
  assert.deepEqual(cities.slice(0, 3), ['Mannheim', 'Heidelberg', 'Ludwigshafen']);
  assert.ok(cities.includes('Frankfurt'));
  await close();
});

test('the event form opens, refuses an empty entry and sends nothing', async () => {
  const { page, errors, foreign, close } = await openPage();
  await page.click('#fab');
  await page.waitForSelector('#form-sheet[open] .form-submit');
  await page.click('.form-submit');
  await page.waitForSelector('#form-sheet [aria-invalid="true"]');
  assert.ok(await page.locator('#form-sheet [aria-invalid="true"]').count() >= 3, 'name, date and the other required fields are marked');
  assert.deepEqual(foreign, [], 'nothing went to the Worker or to Cloudflare');
  assert.deepEqual(errors, []);
  await close();
});

test('"Fehler melden" in an event opens the form with its details', async () => {
  const { page, close } = await openPage('?event=2027-03-12-bass-freitag');
  await page.click('#detail-fix');
  await page.waitForSelector('#form-sheet[open] .form-submit');
  assert.ok(await page.locator('#form-sheet input[value="Bass Freitag"]').count() === 1, 'the name is filled in');
  await close();
});

test('Impressum and Datenschutz load without errors, in both languages', async () => {
  for (const path of ['impressum.html', 'datenschutz.html', 'impressum.html?lang=en', 'datenschutz.html?lang=en']) {
    const { page, errors, foreign, close } = await openPage(path, { ready: 'main' });
    assert.equal(await page.getAttribute('html', 'lang'), path.endsWith('en') ? 'en' : 'de', path);
    assert.deepEqual(errors, [], path);
    assert.deepEqual(foreign, [], path);
    await close();
  }
});
