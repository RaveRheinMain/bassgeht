# Daily check (the light run)

Goal: keep the events of the **next 14 days** correct, with as little reading as possible, plus a short look for one-off events (step 6). You do **not** search for new clubs or browse calendars today. A full research run happens every third day.

Past events were already removed by `tools/cleanup-past-events.mjs` before you started.

1. Run `node tools/update/upcoming.mjs 14`. It lists the events of the next 14 days, grouped by the page that announces them (`sourceUrl`), with a hint how to read that site.
2. Open each listed source page **once**:
   - Try `WebFetch` first. If the page comes back empty or without the programme (sites built with JavaScript, marked `howToRead: browser`), open it with the Playwright browser tools and read the page text (snapshot). Close the browser tab when done.
   - For the club programme pages that list many nights, read only the part that covers the next 14 days.
3. For each event on that page, compare with the source and update what changed: date, start/end time, name, line-up, price/priceNote and ticketUrl. **Check the price of every event against rule 6 in CLAUDE.md, also when nothing else changed**: an exact amount stays, anything else (no price, "ab …", a range, open ticket phases, sold out) becomes `price: null` without `priceNote`. Add `ticketUrl` when the source links a ticket shop for the night and the event has none. Set `lastChecked` to today on every event you could confirm.
4. Removing:
   - Remove an event only when the source clearly says it is cancelled or postponed ("abgesagt", "fällt aus", "verschoben"), or when the venue's own programme shows a different event on that date. Say why in the notes.
   - If you simply cannot find the event anymore, or the page cannot be read, **keep it** and list it in the notes ("not found on the source anymore" / "could not read the page").
5. If a page you opened anyway shows a night in the next 14 days that is not on the site yet and clearly meets the rules in CLAUDE.md, add it. Do not go looking for more club nights.
6. **One-off events, short check.** Outdoor raves and collective pop-ups are often announced only days ahead, so the research run every third day can miss them. Do at most 3 `WebSearch` searches for one-off events in the next 14 days, picked from `searches.oneOffs` and the crews with `"oneOffs": true` in `data/sources.json`. Add what you find under the same rules as the research run (step 5 in `tools/update/research.md`): only when the organizer's own page announces it; otherwise list it in the notes.
7. Do not change `data/sources.json` in the daily check, except `lastChecked` and `status` of a source whose page you read (use `ok` or `not-read`).
8. Finish as described in CLAUDE.md (run the check, write `.update/notes.md`).

Keep it short: you should not need more than one visit per source page.
