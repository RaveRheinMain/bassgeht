# Daily check (the light run)

Goal: keep every detail of the events of the **next 14 days** correct, with as little reading as possible, plus a short look for one-off events (step 6). You do **not** search for new clubs or browse calendars today. A full research run happens every third day.

Past events were already removed by `tools/cleanup-past-events.mjs` before you started.

1. Run `node tools/update/upcoming.mjs 14`. It lists the events of the next 14 days, grouped by the page that announces them (`sourceUrl`), with a hint how to read that site.
2. Open each listed source page **once**:
   - Try `WebFetch` first. If the page comes back empty or without the programme (sites built with JavaScript, marked `howToRead: browser`), open it with the Playwright browser tools and read the page text (snapshot). Close the browser tab when done.
   - For the club programme pages that list many nights, read only the part that covers the next 14 days.
3. **Recheck every event fully.** Everything the site shows comes from `data/events.json`, so for each event in the list compare **every shown field** with the source and fix what differs, also when you think nothing changed. If the programme page does not show a detail (price, line-up, music, ticket link), open that night's own page on the same site once.
   - **When and where:** `name`, `start`, `end`, `city`, `venue`, `address`, `secretLocation` / `locationNote`. A new date moves the event: change `start` and `end`, keep the `id` as it is, and keep the list sorted by `start`.
   - **Line-up and organizer:** `lineup` (add, remove and correct names exactly as the source writes them), `promoter`.
   - **Genres:** follow the section "Genres" in CLAUDE.md. Compare `genres` with the music the source names for **this** night (genre words, a floor's description). If the source names none, work them out from the artists in this night's line-up and their own profiles (SoundCloud, RA artist page, Instagram bio, own website); look only at line-up artists you have not looked up in an earlier run's notes, and at most about 10 artists per run. Fix wrong or missing genres and put the main one first. **Never copy genres from earlier nights of the same series, from other events, or from third-party event listings.** New genre ids are fine, but no near-duplicates of ids in use, and add a new one to the `genres` section of `data/events.json`. If neither the source nor the line-up tells you the music, keep the genres and say so in the notes. Events with `"genresFromForm": true`: change only when the source clearly contradicts them, then remove `genresFromForm`. Write every genre change in `.update/notes.md` (event, old → new, why: the source's words or the artists and their profile pages).
   - **Price:** check it against rule 6 in CLAUDE.md every time: an exact amount stays, anything else (no price, "ab …", a range, open ticket phases, sold out) becomes `price: null` without `priceNote`.
   - **Links:** `ticketUrl` (add it when the source links a ticket shop for the night, fix it when the link changed, remove it when it is dead or points to another night), `sourceUrl` / `sourceName` (switch to the night's own page when one exists now).
   - **Description:** it is in our own words, so rewrite it only when a fact in it no longer matches the source (music, guests, place, time, an anniversary). Then write one or two new short German sentences in your own words.
   - Set `lastChecked` to today on every event you could confirm.
4. Removing:
   - Remove an event only when the source clearly says it is cancelled or postponed ("abgesagt", "fällt aus", "verschoben"), or when the venue's own programme shows a different event on that date. Say why in the notes.
   - If you simply cannot find the event anymore, or the page cannot be read, **keep it** and list it in the notes ("not found on the source anymore" / "could not read the page").
5. If a page you opened anyway shows a night in the next 14 days that is not on the site yet and clearly meets the rules in CLAUDE.md, add it. Do not go looking for more club nights.
6. **One-off events, short check.** Outdoor raves and collective pop-ups are often announced only days ahead, so the research run every third day can miss them. Do at most 3 `WebSearch` searches for one-off events in the next 14 days, picked from `searches.oneOffs` and the crews with `"oneOffs": true` in `data/sources.json`. Add what you find under the same rules as the research run (step 5 in `tools/update/research.md`): only when the organizer's own page announces it; otherwise list it in the notes.
7. Do not change `data/sources.json` in the daily check, except `lastChecked` and `status` of a source whose page you read (use `ok` or `not-read`).
8. Finish as described in CLAUDE.md (run the check, write `.update/notes.md`).

Keep it short: you should not need more than one visit per source page.
