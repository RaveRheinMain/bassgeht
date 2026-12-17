# Research run (every third day)

Goal: find **new** raves and club nights from today until about **10 weeks ahead**, including **one-off events** (outdoor raves, open airs, collective pop-ups) that no club programme lists, grow the list of **clubs, crews and their socials**, and refresh the details of events you come across. Past events were already removed before you started.

## 1. Know what is there

- Read `data/sources.json`: `searches`, `calendars`, `clubs`, `crews` and `locations` (and use `artists` when you set genres). Each source has a `url`, `howToRead`, `notes`, `status` and `lastChecked`; crews can also have `instagram`, `facebook`, `website` and `visit`. The `notes` contain what earlier runs learned. Follow them.
- Do not read the sites in `retiredCalendars`.
- Run `node tools/update/upcoming.mjs 70` to see which events are already on the site. You do not need to read all of `data/events.json`.

How to read pages, for every step below:

- Use `WebFetch` first; for `howToRead: browser` pages (or when `WebFetch` returns no programme) use the Playwright browser tools and read the page text. Close tabs when done.
- **Instagram:** single posts and reels (`instagram.com/<name>/p/…`, `…/reel/…`) usually open in the Playwright browser without a login: close the sign-up pop-up and read the caption. To find the posts, open the account's profile page first. If it shows the feed (often behind a login pop-up), do **not** click a post there (that opens it in a pop-up that asks for a login). Instead take the post links from the page snapshot (the `href` of each grid tile, `/p/…` or `/reel/…`) and open each one by its own address, like "open in new tab": then the full post loads without a login. Read only the newest posts, up to about 12. If the profile page sends you to the login page instead, find post links with `WebSearch` (the account name plus "rave", "open air" or the month). Never sign in or create an account. Facebook pages and events are often readable in the browser (`WebFetch` is blocked there): close the login pop-up, then click **"See more"** under the text and read all of it, since line-up, music and prices are often only in the hidden part.
- Skip sources with `status` `no-own-link` or `nothing-found` unless their `lastChecked` is more than 30 days ago.

## 2. Clubs

For every club with an own page (`status` `ok`, `not-read` or `not-checked`):

- Open its programme or events page once. Note every night up to 10 weeks ahead that meets the rules in CLAUDE.md. Open a night's own page only when you need details the programme does not show (time, price, line-up).
- Add nights that are not on the site yet. For nights already there, update what changed and set `lastChecked`.
- For every night you add, set the genres as described under "Genres" in CLAUDE.md: the source's own words first, otherwise the line-up artists (the `artists` list, then their own profiles). A night whose page names no music but whose line-up clearly plays electronic music belongs on the site (rule 2).
- For every night you add or touch, set the price strictly by rule 6 in CLAUDE.md (exact amount from the own page, else `null`) and add `ticketUrl` when the own page links a ticket shop.
- Update the club's `lastChecked` (today), `status`, and `notes` if you learned something useful for the next run.

## 3. Crews with their own channel (`"visit": true`)

Open only the crews with `"visit": true`. Crews with `"visit": false` play at clubs you read in step 2 or show up on RA/Xceed in step 4, so do not open them one by one.

- Read their own channel: website or ticket shop first, then Facebook, then Instagram posts (see "How to read pages").
- Add their nights up to 10 weeks ahead that meet the rules, including one-off events (outdoor raves, pop-ups).
- Update `lastChecked`, `status` and `notes` as for clubs.

## 4. Calendars: what the clubs and crews missed

Read the calendars in `calendars` (for Rhein-Main: Resident Advisor Frankfurt and Rheinland-Pfalz, Xceed Frankfurt and Mainz; for Rhein-Neckar: Resident Advisor Mannheim and Techno Airlines Mannheim and Heidelberg). Follow their notes (for example RA: one week at a time with `?startDate=…&endDate=…`). For each night you do not have yet, look for it on the venue's or organizer's **own** page. Add it only if you find it there, and link that own page. Nights you find only on third-party sites stay out; list the bigger ones in the notes in one line each.

## 5. One-off events and their locations

Club programmes miss these. Collectives announce them on Instagram or Facebook, often only one or two weeks ahead, sometimes on the day itself.

- Run the searches in `searches.oneOffs` (`WebSearch`), replacing `<Monat>` with the current and next month.
- Check every entry in `locations` (one-off places with their own website or socials, for example an open-air spot or pop-up venue) for future events.
- A one-off event found on a third-party site goes on the site only after you find it on the organizer's own website, Facebook or Instagram (rule 3 in CLAUDE.md). If you can tell who the organizer is but cannot read their own page, leave the event out and list it in the notes with date, place and organizer, so the owner can check it.
- When a one-off event takes place at a location that has its own website or socials, add the location to `locations`: `name`, `type` `"location"`, `cities`, `url` (its own website, else Instagram, else Facebook), `instagram` / `facebook` / `website` where found, `howToRead`, `notes` (what kind of place, which crews used it, address if known), `status`, `lastChecked`. Places without own channels (a riverbank, a park) are not added; their organizers are tracked as crews.

## 6. Grow the club and crew lists

The goal is a complete list of the area's clubs, crews and collectives, each with its own socials, built up over several runs.

- Run the searches in `searches.newCrews`, and look at the organizers named on RA/Xceed and in the club programmes you read today. Give Rhein-Neckar (Mannheim, Heidelberg, Ludwigshafen), Hanau, drum & bass and psytrance extra attention; the site is still thin there. Rhein-Neckar is new: for its clubs and crews with `status` `not-checked`, find the own page or Instagram first and fill in `url`, `howToRead` and `notes`, so later runs can read them directly.
- For every crew or collective that runs electronic nights in the area and is not in `crews` yet: search once for its own channels, **Instagram first**, then Facebook and website. Add it to `crews` with `url` (Instagram if found, else Facebook, else website, else the RA/Xceed page as a last resort), `instagram` / `facebook` / `website` for each one found, `cities`, `howToRead`, `notes` (music, where they play, where they announce), `status`, `lastChecked`, and `"oneOffs": true` if they run their own outdoor raves or pop-ups.
- Set `"visit": true` if the crew announces nights on its own channel that the club pages may miss (own parties, changing venues, one-offs). Set `"visit": false` if it only plays regular nights at clubs that are already in `clubs`.
- Existing crews without `instagram`: look up their Instagram for up to 5 of them per run and fill it in.
- A new club or venue with regular electronic nights goes into `clubs` in the same format as the existing entries.
- Add their nights if they meet the rules.

## 7. Finish

- Set `updated` in `data/events.json` and in `data/sources.json` to today's date.
- Finish as described in CLAUDE.md (run the check, write `.update/notes.md`). In the notes, also say how many sources you read and which ones failed, which clubs, crews and locations you added, and one-off events you found but could not confirm on the organizer's own page.

Work efficiently: one visit per page where you can, no repeated reading of the same page, and no long detours.
