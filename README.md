# bassgeht

**All upcoming raves and club nights in two regions, on one page, in the style of a wall of 90s rave flyers: Rhein-Main (Frankfurt, Offenbach, Mainz, Wiesbaden, Darmstadt and Hanau) and Rhein-Neckar (Mannheim, Heidelberg and Ludwigshafen).**

👉 **[bassgeht.de](https://bassgeht.de/)**

![bassgeht on a desktop and on a phone](docs/screenshot.jpg)

## Features

- **Every night as a flyer**, grouped by *Heute*, *Morgen*, *Dieses Wochenende*, *Nächste Woche* and by month.
- **Two regions:** Rhein-Main and Rhein-Neckar, switched with the stickers under the logo, or both at once with *Beide*. The choice is remembered on the device.
- **Filters** for genre, city, date (today, weekend, 7 days or a date range) and club, plus a free-text search for names, clubs and DJs. Every filter shows how many events it would find and hides options that would find nothing.
- **Shareable links:** the filters and the open event live in the address bar, so any view can be sent to friends.
- **Detail view** with the full line-up, entry price, a map link and a link to the club's or organizer's own page.
- **Event form:** visitors can send a missing event with the round **+ Event** sticker, or a correction with **✎ Fehler melden** in any event. Each entry arrives as a pull request; nothing goes live without a merge. See [Event form](#event-form).
- **German and English**, remembered on the device.
- **Built for phones first:** the filters fold away behind one button, and the back button closes an open event.
- **Private by design:** no cookies, no tracking, no ads, and the fonts are served from this repository, so no visitor data goes to Google.
- **No build step and no server:** plain HTML, CSS and JavaScript, served as they are by GitHub Pages.

## Where the events come from

Every event comes from the club or the organizer themselves, and links back to that page.

- **Only nights the venue or organizer announces on their own website, Instagram or Facebook page.** Third-party calendars (Resident Advisor, Xceed, regioactive, rausgegangen and similar) are only used to *find* nights. A night that is only listed there stays out.
- **`sourceUrl`** always points to the club's or organizer's own page, never to a third-party site. **`ticketUrl`** is only their own ticket shop.
- **Electronic music only:** techno, house, drum & bass, trance, psytrance, hardtechno, bass, hardcore and similar. No charts, 80s/90s, Ü30, schlager or concerts, and no fetish or play parties.
- **Nothing is invented.** Times, prices and line-ups come from the source page. An unknown price or start time is shown as unknown.

The full rules are in [`CLAUDE.md`](CLAUDE.md). The clubs, crews and calendars that are checked, with notes on how to read each one, are in [`data/sources.json`](data/sources.json). Its `artists` list remembers the genres of line-up artists that were looked up on their own profiles, so the runs don't look them up again for 6 months.

## How the data stays up to date

All events live in one file, [`data/events.json`](data/events.json). Past events disappear from the page on their own, and a GitHub workflow keeps the file current:

Every morning at about 5:17 (German time), [`.github/workflows/daily-update.yml`](.github/workflows/daily-update.yml):

1. **Removes past events** with `tools/cleanup-past-events.mjs`. This needs no AI.
2. **Lets Claude check or research**, following the rules in `CLAUDE.md` (Opus 5.5, medium effort for the daily check, high effort for research):
   - **Daily check** ([`tools/update/check.md`](tools/update/check.md)): re-reads the source pages of the next 14 days (the next 7 days every day, days 8 to 14 every second day) and rechecks every shown detail of those events (name, times, place, genres, line-up, organizer, price, links, description) and cancellations.
   - **Research, every third day** ([`tools/update/research.md`](tools/update/research.md)): goes through every club, the crews with their own channels, RA and Xceed, and searches for one-off events (outdoor raves, pop-ups). Adds new nights up to about 10 weeks ahead and grows the list of clubs, crews (with their Instagram) and one-off locations in `data/sources.json`.
3. **Checks the file** with `tools/check-events.mjs`.
4. **Opens one pull request**, "Event update ‹date›", listing what is new, changed and removed, plus Claude's notes.

For safety the workflow has two jobs. The first runs Claude with a **read-only** GitHub key, and Claude may only change `data/` (scripts, site and workflows are blocked). Only the two data files and Claude's notes are handed to the second job, which never runs Claude; it checks the files and opens the pull request. So even a web page that tricks Claude can't change the site.

If the open pull request can't be combined with the live site any more (usually because you merged a form entry for the same events), the run starts fresh from the live site and says so at the top of the pull request.

**Nothing goes live until the pull request is merged by hand.** If it is not merged, the next morning's run adds to the same pull request. If it is closed without merging, the changes are dropped and the next run starts fresh.

To start a run by hand: **Actions → Daily event update → Run workflow**, then pick `check`, `research` or `cleanup-only`.

<details>
<summary><b>One-time setup of the workflow</b></summary>

- Repository secret **`CLAUDE_CODE_OAUTH_TOKEN`**, made with `claude setup-token` (valid for one year). Without it, only past events are removed.
- **Settings → Actions → General → Workflow permissions:** "Read and write permissions" and "Allow GitHub Actions to create and approve pull requests".

</details>

## Adding or changing an event by hand

Open `data/events.json` on GitHub, click the pencil icon and copy an existing event block. One event looks like this:

```json
{
  "id": "2027-02-06-beispiel-rave",
  "name": "Beispiel Rave",
  "start": "2027-02-06T23:00",
  "end": "2027-02-07T06:00",
  "city": "Mainz",
  "venue": "Haus Mainusch",
  "address": "Beispielstraße 1",
  "genres": ["techno", "dnb"],
  "lineup": ["Artist One", "Artist Two"],
  "price": 10,
  "priceNote": "VVK 10 € / AK 12 €",
  "description": "Ein oder zwei kurze Sätze auf Deutsch.",
  "ticketUrl": "https://…",
  "sourceName": "Haus Mainusch",
  "sourceUrl": "https://haus-mainusch.de/…",
  "lastChecked": "2027-01-20"
}
```

| Field | What goes in |
| --- | --- |
| `id` | Unique, lowercase `a-z`, `0-9` and `-`, date first. |
| `start`, `end` | German local time as `YYYY-MM-DDTHH:MM`. `end` is optional. Without a known start time, write only the date (`2027-01-22`); the site then shows "Uhrzeit unbekannt". |
| `city`, `venue`, `address` | `address` (street) is optional and used for the map link. |
| `genres` | One to four genre ids. The first one sets the flyer colour. They come from the night's own page; if it names no music, from the line-up artists' own profiles (SoundCloud, RA artist page, Instagram, website). There is no fixed list: see [New genres](#new-genres). |
| `genresFromForm` | Set to `true` by the form workflow when a visitor chose the genres. The daily check changes those genres only when the source clearly contradicts them. |
| `lineup` | A list of artists, may be empty. |
| `price`, `priceNote` | `price` is a number in euros, `0` for free, or `null` if unknown. Only exact prices from the source count: "ab 10 €", ranges, open ticket phases and sold-out nights are `null`. `priceNote` is shown instead, written like `8 € / ab 0 Uhr 10 €`, `VVK 10 € / AK 12 €` or `frei bis 0 Uhr`. There is no sold-out label. |
| `description` | Optional. One or two short sentences in German, in your own words, about the night itself (music, concept, guests). Not about missing details: the site shows an unknown time or price by itself. |
| `sourceName`, `sourceUrl` | The club's or organizer's own page for the night (see the rules above). |
| `ticketUrl` | Optional, only the club's or organizer's own ticket shop. |
| `promoter` | Optional, who runs the night. |
| `secretLocation`, `locationNote` | Optional. `true` hides the map link; add a note like "Adresse per Telegram". |
| `lastChecked` | The date the details were last checked on the source. |

Keep the events sorted by `start`. When you save, run `node tools/check-events.mjs` (or let the next daily run do it); it points out typos and missing fields.

### New genres

The genre filter is built from the events: a genre gets its own button as soon as one upcoming event uses it, and disappears when none does. So for a Dubstep night, simply write `"genres": ["dubstep"]`.

Use one id per genre: `node tools/check-events.mjs` refuses other spellings of genres in use (`drum-and-bass` instead of `dnb`, `hard-techno` instead of `hardtechno` and so on, see `GENRE_ALIASES` in `worker/bassgeht-submit.mjs`).

A new genre gets a name made from its id (`deep-house` becomes "Deep House") and a spare colour. The spare colour is picked from the id, so it stays the same from day to day, and is never one that another genre has as its own; two new genres can still end up with the same one. To choose them yourself, add it to the `genres` section at the top of `events.json`:

```json
"genres": {
  "dubstep": { "de": "Dubstep", "en": "Dubstep", "color": "#ffd23f" }
}
```

Pick light, bright colours so the black text on the flyers stays readable.

## Event form

Visitors can send a missing night with the round **+ Event** sticker (bottom right), and a correction or cancellation with **✎ Fehler melden** in any opened event. Every entry arrives as a **pull request** against `data/events.json`. Nothing goes live until it is merged by hand, just like the daily update.

```
visitor's browser ──► Cloudflare Worker ──► GitHub "repository_dispatch" ──► workflow "Event form" ──► pull request
 (assets/form.js)     (worker/bassgeht-      (needs a token with             (.github/workflows/         "Neues Event: …"
                       submit.mjs)            Contents: write)                event-form.yml)             "Korrektur: …"
```

- **The form** (`assets/form.js`) checks the fields as you type them, with the same rules as the Worker. A link to a third-party calendar (RA, Xceed and similar, see `THIRD_PARTY_HOSTS`) is refused: only the club's or organizer's own page counts, as in `CLAUDE.md`. `bassgeht.de/#event-melden` opens the form directly, handy to send to clubs and crews.
- **The Worker** (`worker/bassgeht-submit.mjs`, a free Cloudflare Worker) keeps the GitHub token away from the browser. It only accepts entries from bassgeht.de, checks a hidden honeypot field, Cloudflare Turnstile (an invisible spam check), a soft limit of 5 entries per visitor per hour (counted in the memory of one Cloudflare server, so Turnstile is the real protection) and at most 25 open form pull requests (only branches of this repository count), checks every field again, and passes the cleaned entry to GitHub. It stores nothing and passes on no IP address.
- **The workflow** (`.github/workflows/event-form.yml`) writes the entry into `data/events.json` on a branch `submit/…`, runs `tools/check-events.mjs` and opens the pull request with a summary (if the check finds a problem, the pull request is opened as a draft with the problem at the top, so no entry is lost), warnings (for example "there is already an event at this club that day") and a checklist. New events get the label `einreichung`, corrections `korrektur`. You can fix anything in the pull request before merging (**Files changed → ⋯ → Edit file**), or close it to drop the entry.
- **New genres:** both forms have a field "Genre fehlt?" for one genre the list doesn't have yet, such as Dubstep (up to 30 characters, letters, numbers, spaces and `& ' + / -` only, no links). Other spellings of a known genre ("Drum & Bass") count as that genre. A really new one ends the pull request title with "· neues Genre: Dubstep", is marked in the text, and is added to `"genres"` in `data/events.json` with its name and no colour; the site then gives it its own filter with a spare colour. Add `"color"` there for a fixed one.
- **Keeping them mergeable:** after every change of `data/events.json` on main and once a day, the same workflow rebuilds form pull requests that no longer merge (event by event, keeping your edits) and closes those whose event is over.
- **Privacy:** Turnstile is only loaded when someone presses "Abschicken". The form tells visitors that entries are public on GitHub. Section 6 of `datenschutz.html` describes all of it.

<details>
<summary><b>One-time setup (about 20 minutes)</b></summary>

1. **Turnstile:** free Cloudflare account → **Turnstile** → **Add widget**: region **Rest of World**, hostname `bassgeht.de`, widget mode **Managed**. Note the **site key** and the **secret key**.
2. **GitHub token:** github.com → Settings → Developer settings → **Fine-grained tokens** → Generate new token. Resource owner: the owner of this repository. Repository access: **Only select repositories** → `bassgeht`. Repository permissions: **Contents: Read and write** (nothing else). Expiration: up to one year; set a reminder to renew it.
3. **Worker:** Cloudflare → **Workers & Pages** → **Create application** → **Create Worker**, name it `bassgeht-form` → **Deploy** → **Edit code**, replace everything with `worker/bassgeht-submit.mjs` → **Deploy**.
4. **Worker settings:** Settings → **Variables and Secrets** → add `GITHUB_TOKEN` and `TURNSTILE_SECRET`, both as type **Secret**. Settings → **Observability** → turn **Workers Logs** off (they would keep visitors' IP addresses).
5. **Check it:** open https://bassgeht-form.bassgeht.workers.dev. It should say `"ready": true`.
6. **Switch the form on:** `index.html` holds the Worker's address in `bassgeht-form-endpoint` and the Turnstile site key in `bassgeht-turnstile-sitekey` (both are set). If either is empty, the form buttons do not show.

The workflow needs **Settings → Actions → General → Workflow permissions** set to "Read and write" with "Allow GitHub Actions to create and approve pull requests", which the daily update already needs.

Optional Worker variables: `GITHUB_REPO`, `SITE_URL`, `ALLOWED_ORIGINS` (comma-separated), `MAX_OPEN`. To deploy from the command line instead: `cd worker && npx wrangler deploy` (see `worker/wrangler.toml`).

</details>

**After changing the rules** (cities, genres, limits, blocked sites) in `worker/bassgeht-submit.mjs`, paste the file into the Worker again and raise the `?v=` tag of `RULES_URL` in `assets/form.js`. Tests: `node tools/submissions/test.mjs`.

## Project structure

```
├── index.html                The event list
├── impressum.html            Impressum (legal notice), German and English
├── datenschutz.html          Privacy policy, German and English
├── CLAUDE.md                 Rules for the automatic updates (which events belong on the site)
├── .nojekyll                 Tells GitHub Pages to serve the files as they are (no Jekyll)
├── LICENSE                   MIT License for the code
├── assets/
│   ├── app.js                Loads the events, draws the flyers, filters, language, detail view
│   ├── form.js               The event form ("+ Event" and "Fehler melden")
│   ├── legal.js              Language switch of the Impressum and privacy pages
│   ├── style.css             The whole look, for all three pages
│   └── fonts/                Anton, Rubik Mono One and Space Mono, with their licenses
├── data/
│   ├── events.json           All events (the only file that changes day to day)
│   └── sources.json          Clubs, crews, calendars, one-off locations, search terms and looked-up artists
├── tools/
│   ├── check-events.mjs      Checks events.json for mistakes
│   ├── check-version-tags.mjs  Checks that changed scripts and styles got a new ?v= tag
│   ├── cleanup-past-events.mjs  Removes events that are over
│   ├── lib/event-time.mjs    Shared time rules ("when is an event over?")
│   ├── tests/                Browser tests of the site (see Checks), with their own test data
│   ├── submissions/          The event form's side on GitHub: open-pr.mjs, refresh.mjs, lib.mjs, github.mjs, test.mjs
│   └── update/               Instructions and helpers for the daily update
│       ├── check.md          Task of the daily check
│       ├── research.md       Task of the research run
│       ├── upcoming.mjs      Lists the next days' events by source page
│       ├── summarize-changes.mjs  Writes the pull request text
│       └── mcp.json          Browser for Claude (Playwright)
├── worker/
│   ├── bassgeht-submit.mjs   The Cloudflare Worker behind the event form (and its field rules)
│   └── wrangler.toml         Only for deploying it from the command line
├── docs/screenshot.jpg       The picture at the top of this page
├── docs/og-image.html       Source of assets/og-image.jpg, the preview image for shared links
├── docs/superpowers/         Designs and plans of larger changes
└── .github/
    ├── dependabot.yml        Monthly update pull requests for the Actions and the test tool
    └── workflows/
        ├── checks.yml        Runs all checks and tests on every change
        ├── daily-update.yml  The daily update
        └── event-form.yml    Turns form entries into pull requests and keeps them mergeable
```

## Working on the site

**Run it locally.** Opening `index.html` straight from the disk does not load the events (browsers block that). From the repository folder, start any static server and open the address it prints:

```
npx serve .
```

**After changing `assets/app.js`, `assets/form.js`, `assets/style.css` or `assets/legal.js`,** raise the version tag after `?v=` in `index.html`, `impressum.html` and `datenschutz.html` (for example `?v=2026-12-11-8` → `?v=2027-01-05-1`). Otherwise phones may keep the old file from their cache next to the new page. The same goes for `worker/bassgeht-submit.mjs` and the `?v=` of `RULES_URL` in `assets/form.js`. The [checks](#checks) remind you if a tag was forgotten.

**Regions.** The site can show more than one region: `REGIONS` at the top of `assets/app.js` lists each region with its cities (Rhein-Main and Rhein-Neckar for now). Every event belongs to the region of its `city`, so events need no extra field. Visitors pick the region with the stickers under the logo (or "Beide" for all of them); the choice is in the link (`?region=rhein-neckar`) and remembered on the device. Both regions are visible. A new region can start with `visible: false`: it is then left out of the switch while its events are being collected, and only shows with a link like `bassgeht.de/?region=<id>`. While only one region is visible the page looks like a one-region site. The cities must also be in `REGIONS` in `worker/bassgeht-submit.mjs`: the form and `tools/check-events.mjs` refuse any other city (after changing it, paste the Worker again, see [Event form](#event-form)).

**Genre colours and names** are in `GENRE_INFO` at the top of `assets/app.js`. If you add one there, add its id to `BASE_GENRES` in `worker/bassgeht-submit.mjs` too (the form and `tools/check-events.mjs` both use that list).

## Checks

Every pull request and every push to `main` (merges, uploads and edits with the pencil icon on GitHub) runs the workflow **Checks** ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)). A green tick means all of it passed. A red cross means something is wrong: open it to see the step and the reason, and GitHub also sends an email.

| Step | What it checks |
| --- | --- |
| Check the events file | `node tools/check-events.mjs` |
| Test the event form | `node tools/submissions/test.mjs`: the Worker's field rules and the form workflow |
| Check the ?v= tags | `node tools/check-version-tags.mjs`: every changed script or style is loaded with a new `?v=` tag |
| Test the site in the browser | `tools/tests/`: the real pages in Chromium, on a phone-size and a desktop-size screen. The list, the filters, search, an opened event and the back button, shared links, English, the event form, Impressum and Datenschutz. It also checks that the page loads nothing from other sites, and that every upcoming event in `data/events.json` shows. |

The browser tests use their own small events file (`tools/tests/fixtures/events.json`) with the clock set to Wednesday 10.03.2027, 18:00, so they give the same result on every day.

Pull requests from the daily update and the event form don't start Checks (GitHub doesn't let one workflow start another with its own key). They check `events.json` themselves, and Checks runs again after you merge.

**Run the checks on your computer** (needs [Node.js](https://nodejs.org) 22):

```
node tools/check-events.mjs
node tools/submissions/test.mjs
node tools/check-version-tags.mjs
cd tools/tests
npm ci
npx playwright install chromium
npm test
```

## Impressum and privacy

- [Impressum](https://bassgeht.de/impressum.html) · [Datenschutz](https://bassgeht.de/datenschutz.html)
- The name, address and email of the Impressum are in `impressum.html`: once in the contact box near the top and the name once more under "§ 18 Abs. 2 MStV".
- `datenschutz.html` says the site has no cookies, no tracking and no embedded third-party content, and describes the event form (Cloudflare Worker, Turnstile, public pull requests) in section 6. If analytics, an embedded map or ads are ever added, or the form changes how it handles data, that page has to be updated first.
- These texts are a good-faith starting point, not legal advice.

## License

- **Code:** [MIT License](LICENSE). Use it, change it, build your own city's calendar with it; just keep the copyright notice.
- **Event data** (`data/`): not covered by the MIT License. The events are compiled from public announcements by the clubs and organizers, and their names, line-ups and details belong to them. Every event links to its source.
- **Fonts:** Anton, Rubik Mono One and Space Mono keep their [SIL Open Font License 1.1](assets/fonts/) (license files included).
