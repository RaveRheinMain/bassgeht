/* ==========================================================
   bassgeht – App
   Loads data/events.json, shows the events as flyers and
   handles filters, language and the detail view.
   You normally never need to change this file: new events
   go into data/events.json.

   Plain JavaScript, no libraries and no build step.
   The filters live in the URL (?genre=techno&city=mainz …),
   so every view can be shared as a link.

   Regions: the site covers more than one region (Rhein-Main,
   Rhein-Neckar). Every event belongs to the region of its city
   (REGIONS below); the page shows one region at a time, or all.

   After changing this file, raise the ?v= tag in index.html
   so phones load the new version.
   ========================================================== */
(function () {
  'use strict';

  // ---------- Settings ----------

  // Known genres: name and flyer colour. Keep the ids in sync with
  // BASE_GENRES in worker/bassgeht-submit.mjs. A genre that is not in this list
  // still works: it gets a filter chip as soon as one event uses it, a name
  // made from its id ("dubstep" -> "Dubstep") and a colour from SPARE_COLOURS.
  // Names and colours can also be set in data/events.json under "genres".
  var GENRE_INFO = {
    techno:     { de: 'Techno',      en: 'Techno',      color: '#e4ff1a' }, // acid yellow
    house:      { de: 'House',       en: 'House',       color: '#ff4fa8' }, // hot pink
    dnb:        { de: 'Drum & Bass', en: 'Drum & Bass', color: '#3dff6e' }, // toxic green
    hardtechno: { de: 'Hardtechno',  en: 'Hardtechno',  color: '#ff6a3d' }, // warning orange
    trance:     { de: 'Trance',      en: 'Trance',      color: '#b98cff' }, // UV purple
    bass:       { de: 'Bass',        en: 'Bass',        color: '#29e6ff' }, // cyan
    other:      { de: 'Sonstiges',   en: 'Other',       color: '#ece6d6' }  // photocopy paper
  };
  // bright colours that keep black text readable, used for new genres without a colour of their own.
  // A genre always gets the same one (picked by its id), skipping colours other genres already have.
  var SPARE_COLOURS = ['#ffd23f', '#7cffcb', '#ff9de2', '#a0ff3d', '#ffb347', '#8fd3ff', '#ff7e7e', '#d4ff8a', '#f5a3ff', '#5ef2d6',
    '#ffe08a', '#c2f0ff', '#ffc2a8', '#d9b8ff', '#b8ffd9', '#fff0b3', '#ffb8d1', '#e6ff9e'];
  // The regions and their cities, in the usual order of the city filters (a city only
  // gets a filter once it has events). The first five cities of a region are also its
  // tagline and tape when no events could be loaded. Keep the cities in sync with
  // REGIONS in worker/bassgeht-submit.mjs (the form and tools/check-events.mjs use that one).
  // visible: false keeps a region out of the switch while it is being filled; it can still
  // be previewed with ?region=<id>. The first region is the default.
  var REGIONS = [
    { id: 'rhein-main', name: 'Rhein-Main', visible: true,
      cities: ['Frankfurt', 'Mainz', 'Wiesbaden', 'Darmstadt', 'Offenbach', 'Hanau'] },
    { id: 'rhein-neckar', name: 'Rhein-Neckar', visible: true,
      cities: ['Mannheim', 'Heidelberg', 'Ludwigshafen'] }
  ];
  var ALL_REGIONS = 'alle'; // ?region=alle shows every region at once
  var CITIES = [].concat.apply([], REGIONS.map(function (r) { return r.cities; }));
  var DEFAULT_LENGTH_HOURS = 8; // used when an event has no end time
  var NO_TIME_START_HOUR = 22;  // an event with only a date counts as starting at 22:00
  // The moving tape repeats the city list until half of it is wider than a 2560 px screen
  // (it loops at half its length), and moves at the same speed whatever its length.
  var TAPE_MIN_CHARS = 448;     // about 11.5 px per character at the tape's 12 px font: half of it covers 2576 px
  var TAPE_SECONDS_PER_CHAR = 40 / 448; // Rhein-Main's tape: 448 characters in 40 s, as in style.css
  var DATA_URL = 'data/events.json';
  var LINEUP_MAX_CHARS = 64;  // flyer line-up: roughly three lines on a phone
  var LINEUP_MAX_ARTISTS = 6;

  // ---------- Texts in German and English ----------

  var TEXT = {
    de: {
      skip: 'Zu den Events springen',
      tagline: function (cities) { return 'Raves & Clubnächte in ' + cities; },
      region: 'Region',
      allRegions: 'Beide',
      langButton: 'EN',
      langLabel: 'Switch to English',
      filterTitle: 'Filter',
      filterButton: 'Filter',
      showResults: function (n) { return n === 1 ? '1 Event zeigen' : n + ' Events zeigen'; },
      searchLabel: 'Suche',
      searchPlaceholder: 'Suche',
      genre: 'Genre',
      city: 'Stadt',
      when: 'Wann',
      venue: 'Club',
      allVenues: 'Alle Clubs & Locations',
      from: 'Von',
      to: 'Bis',
      datePlaceholder: 'TT.MM.',
      whenAll: 'Alle',
      whenToday: 'Heute',
      whenWeekend: 'Wochenende',
      whenWeek: '7 Tage',
      whenRange: 'Zeitraum',
      reset: 'Filter zurücksetzen',
      results: function (n) { return n === 1 ? '1 Event' : n + ' Events'; },
      none: 'Nix gefunden. Probier weniger Filter.',
      loading: 'Lade Events …',
      loadError: 'Die Events konnten nicht geladen werden. Bitte lade die Seite neu.',
      groupToday: 'Heute',
      groupTomorrow: 'Morgen',
      groupWeekend: 'Dieses Wochenende',
      groupThisWeek: 'Diese Woche',
      groupNextWeek: 'Nächste Woche',
      free: 'Frei',
      priceUnknown: 'unbekannt',
      lineup: 'Line-up',
      more: function (n) { return '+' + n + ' mehr'; },
      venueLabel: 'Ort',
      priceLabel: 'Eintritt',
      genreLabel: 'Genre',
      secret: 'Location wird noch bekanntgegeben',
      map: 'Karte',
      tickets: 'Tickets',
      sourceLink: 'Zur Quelle',
      close: 'Schließen',
      foundAt: function (name, date) { return 'Gefunden bei ' + name + (date ? ', zuletzt geprüft am ' + date : '') + '.'; },
      footer1: 'Alle Angaben ohne Gewähr. Jedes Event verlinkt auf die Quelle, wo wir es gefunden haben. Bitte checkt vor dem Losgehen die Infos beim Veranstalter.',
      feedbackText: 'Event fehlt oder stimmt was nicht?',
      feedbackLink: 'Schreib uns',
      fabLabel: 'Event melden',
      editButton: 'Fehler melden',
      imprint: 'Impressum',
      privacy: 'Datenschutz',
      updated: function (d) { return 'Daten zuletzt aktualisiert: ' + d; },
      openEnd: 'open end',
      timeUnknown: 'Uhrzeit unbekannt',
      locale: 'de-DE',
      days: ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA'],
      daysLong: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
    },
    en: {
      skip: 'Skip to events',
      tagline: function (cities) { return 'Raves & club nights in ' + cities; },
      region: 'Region',
      allRegions: 'Both',
      langButton: 'DE',
      langLabel: 'Auf Deutsch umschalten',
      filterTitle: 'Filters',
      filterButton: 'Filter',
      showResults: function (n) { return n === 1 ? 'Show 1 event' : 'Show ' + n + ' events'; },
      searchLabel: 'Search',
      searchPlaceholder: 'Search',
      genre: 'Genre',
      city: 'City',
      when: 'When',
      venue: 'Club',
      allVenues: 'All clubs & locations',
      from: 'From',
      to: 'To',
      datePlaceholder: 'DD.MM.',
      whenAll: 'All',
      whenToday: 'Today',
      whenWeekend: 'Weekend',
      whenWeek: '7 days',
      whenRange: 'Dates',
      reset: 'Reset filters',
      results: function (n) { return n === 1 ? '1 event' : n + ' events'; },
      none: 'Nothing found. Try fewer filters.',
      loading: 'Loading events …',
      loadError: 'The events could not be loaded. Please reload the page.',
      groupToday: 'Today',
      groupTomorrow: 'Tomorrow',
      groupWeekend: 'This weekend',
      groupThisWeek: 'This week',
      groupNextWeek: 'Next week',
      free: 'Free',
      priceUnknown: 'unknown',
      lineup: 'Line-up',
      more: function (n) { return '+' + n + ' more'; },
      venueLabel: 'Venue',
      priceLabel: 'Entry',
      genreLabel: 'Genre',
      secret: 'Location to be announced',
      map: 'Map',
      tickets: 'Tickets',
      sourceLink: 'Original source',
      close: 'Close',
      foundAt: function (name, date) { return 'Found at ' + name + (date ? ', last checked on ' + date : '') + '.'; },
      footer1: 'All information without guarantee. Every event links to the source where we found it. Please check the details with the organiser before you go.',
      feedbackText: 'Event missing or something wrong?',
      feedbackLink: 'Write to us',
      fabLabel: 'Submit an event',
      editButton: 'Suggest a fix',
      imprint: 'Legal notice (Impressum)',
      privacy: 'Privacy',
      updated: function (d) { return 'Data last updated: ' + d; },
      openEnd: 'open end',
      timeUnknown: 'Time unknown',
      locale: 'en-GB',
      days: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
      daysLong: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    }
  };

  // ---------- State ----------
  // Everything the page shows follows from `state`. It is read from the URL
  // on start and written back to the URL after every change (see writeURL).

  var events = [];      // all upcoming events (past ones removed)
  var genreList = [];   // genres that upcoming events use, in filter order
  var meta = {};        // "updated" date etc. from events.json
  var state = defaultState();
  var detailOpenedByUs = false; // true when opening the detail view added a history entry
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cities = [];      // cities of upcoming events, in filter order (set once the events are loaded)
  var range = null;     // [from, until) of the "Wann" filter, worked out once per redraw
  var monthFormat = {}; // one date formatter per language, for the month headings
  var loaded = false;   // the events are in; until then the list keeps showing "Lade Events …"

  function defaultState() {
    return {
      lang: 'de',
      region: REGIONS[0].id,
      genres: [],
      cities: [],
      venue: '',
      when: 'all',
      from: '',
      to: '',
      q: '',
      event: ''
    };
  }

  // text in the chosen language (falls back to German)
  function t(key) {
    var v = TEXT[state.lang][key];
    return v === undefined ? TEXT.de[key] : v;
  }

  // ---------- Small helpers ----------

  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function slug(s) {
    return String(s).toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  // for the search: lower case, without accents ("NØAH" -> "noah", "Düx" -> "dux")
  function fold(s) {
    return String(s).toLowerCase()
      .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/đ/g, 'd')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // "2026-12-12T23:00" -> local Date (times in the data file are German local time)
  function parseLocal(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  }

  // "Now" as German local time. Event times in the data file are German local time and are
  // read as if they were the visitor's local time, so "now" has to be German time too,
  // or a visitor abroad would see the wrong "Heute".
  var berlinParts = (function () {
    try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); }
    catch (err) { return null; }
  })();
  function now() {
    var d = new Date();
    if (!berlinParts) return d;
    var p = {};
    berlinParts.formatToParts(d).forEach(function (x) { p[x.type] = +x.value; });
    return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dm(d) { return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.'; }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dowMon0(d) { return (d.getDay() + 6) % 7; } // Monday = 0 … Sunday = 6

  // small stable number from a text, used for the flyer tilt and spare colours
  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  // name and colour of a genre: events.json "genres" first, then GENRE_INFO
  function genreInfo(g) {
    var extra = (meta.genres && meta.genres[g]) || {};
    var base = GENRE_INFO[g] || {};
    return {
      de: extra.de || base.de,
      en: extra.en || base.en,
      color: [extra.color, base.color].filter(function (c) { return /^#[0-9a-f]{6}$/i.test(c || ''); })[0]
    };
  }

  function genreName(g) {
    var info = genreInfo(g);
    var name = info[state.lang] || info.de || info.en;
    if (name) return name;
    // "deep-house" -> "Deep House"
    return g.split('-').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }

  // A genre without a colour of its own gets a spare colour picked by its id, so it keeps it
  // from day to day, and never one that a genre with its own colour has.
  function genreColor(g) {
    var info = genreInfo(g);
    if (info.color) return info.color;
    var taken = Object.keys(GENRE_INFO).concat(Object.keys(meta.genres || {}))
      .map(function (x) { return (genreInfo(x).color || '').toLowerCase(); });
    var free = SPARE_COLOURS.filter(function (c) { return taken.indexOf(c) === -1; });
    var list = free.length ? free : SPARE_COLOURS;
    return list[hash(g) % list.length];
  }

  function cssColor(g) { return '--c:' + genreColor(g); }

  function priceText(e, inDetail) {
    if (e.priceNote) return e.priceNote;
    if (e.price === 0) return t('free');
    if (typeof e.price === 'number') {
      var amount = e.price % 1 ? e.price.toFixed(2) : String(e.price); // 12.5 -> "12,50 €"
      return (state.lang === 'de' ? amount.replace('.', ',') : amount) + ' €';
    }
    return inDetail ? t('priceUnknown') : ''; // the flyer shows no price when we don't know it
  }

  // "Robert Johnson, Nordring 131, Offenbach"
  function address(e) {
    return [e.venue, e.address, e.city].filter(Boolean).join(', ');
  }

  function timeText(e) {
    if (e._noTime) return t('timeUnknown');
    if (!e.end) return hm(e._start) + ' – ' + t('openEnd');
    return hm(e._start) + ' – ' + hm(e._end);
  }

  // ---------- Regions ----------

  function regionById(id) {
    return REGIONS.filter(function (r) { return r.id === id; })[0];
  }

  // the region a city belongs to (a city in no region counts as the first one, so it still shows)
  function regionOf(city) {
    return REGIONS.filter(function (r) { return r.cities.indexOf(city) !== -1; })[0] || REGIONS[0];
  }

  function inRegion(city) {
    return state.region === ALL_REGIONS || regionOf(city).id === state.region;
  }

  // the regions the switch offers: the visible ones, or all of them while one that is not
  // visible yet is being previewed (?region=rhein-neckar or ?region=alle)
  function shownRegions() {
    var visible = REGIONS.filter(function (r) { return r.visible; });
    var current = regionById(state.region);
    if (state.region === ALL_REGIONS && visible.length < 2) return REGIONS;
    if (current && !current.visible) return REGIONS;
    return visible;
  }

  // the switch only shows when there is more than one region to choose from
  function switchShown() { return shownRegions().length > 1; }

  // "Rhein-Main", or "Rhein-Main & Rhein-Neckar" when all regions are shown
  function regionName() {
    var r = regionById(state.region);
    return r ? r.name : cityList(shownRegions().map(function (x) { return x.name; }));
  }

  // ---------- Loading ----------

  function loadData() {
    return fetch(DATA_URL, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  // Adds the computed fields every event needs (they start with "_"),
  // drops past events, sorts by start and builds the genre filter order.
  function prepare(data) {
    meta = data || {};
    loaded = true;
    var current = now();
    var list = (meta.events || []).map(function (e) {
      var ev = Object.assign({}, e);
      ev._start = parseLocal(e.start);
      // "start" without a time (only "2027-01-22"): the club has not said when it starts.
      // Sort it into the evening and keep it visible until the next morning.
      ev._noTime = /^\d{4}-\d{2}-\d{2}$/.test(e.start || '');
      // Clock times, not hours added up, so the two nights the clocks change give the same
      // times as tools/lib/event-time.mjs.
      var s = ev._start;
      if (ev._noTime && s) ev._start = s = new Date(s.getFullYear(), s.getMonth(), s.getDate(), NO_TIME_START_HOUR);
      ev._end = parseLocal(e.end) ||
        (s && new Date(s.getFullYear(), s.getMonth(), s.getDate(), s.getHours() + DEFAULT_LENGTH_HOURS, s.getMinutes()));
      ev.genres = (e.genres || []).map(function (g) { return slug(g); }).filter(Boolean)
        .filter(function (g, i, all) { return all.indexOf(g) === i; });
      if (!ev.genres.length) ev.genres = ['other'];
      ev.lineup = e.lineup || [];
      ev._venueId = slug(e.city + '-' + e.venue);
      ev._search = fold([e.name, e.venue, e.city, ev.lineup.join(' '), e.promoter || ''].concat(ev.genres.map(function (g) {
        var info = genreInfo(g);
        return [g, info.de || '', info.en || ''].join(' ');
      })).join(' '));
      return ev;
    }).filter(function (e) {
      return e._start && e._end > current; // past events disappear automatically
    });
    list.sort(function (a, b) { return a._start - b._start || a.name.localeCompare(b.name); });
    events = list;
    cities = [];
    events.forEach(function (e) { if (cities.indexOf(e.city) === -1) cities.push(e.city); });
    cities.sort(function (a, b) {
      var ia = CITIES.indexOf(a), ib = CITIES.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });

    // filter chips: known genres in their usual order, then new ones A–Z, "other" last
    var known = Object.keys(GENRE_INFO);
    var used = [];
    events.forEach(function (e) { e.genres.forEach(function (g) { if (used.indexOf(g) === -1) used.push(g); }); });
    genreList = used.sort(function (a, b) {
      if (a === 'other') return 1;
      if (b === 'other') return -1;
      var ia = known.indexOf(a), ib = known.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return genreName(a).localeCompare(genreName(b));
    });
  }

  // ---------- URL <-> state ----------
  // ?lang=en  &region=rhein-neckar|alle  &genre=techno,house  &city=mainz  &club=<venue id>
  // &when=today|weekend|week|range  &from=YYYY-MM-DD  &to=YYYY-MM-DD  &q=<search>  &event=<id>

  function readURL() {
    var p = new URLSearchParams(location.search);
    var s = defaultState();
    var stored = null;
    try { stored = localStorage.getItem('lang'); } catch (err) { /* private mode */ }
    s.lang = p.get('lang') === 'en' || (!p.get('lang') && stored === 'en') ? 'en' : 'de';
    // region: from the link, else the one picked last on this device (if it is in the switch)
    var storedRegion = null;
    try { storedRegion = localStorage.getItem('region'); } catch (err) { /* private mode */ }
    var visible = REGIONS.filter(function (r) { return r.visible; });
    var linked = p.get('region');
    if (linked && (linked === ALL_REGIONS || regionById(linked))) s.region = linked;
    else if (storedRegion && visible.length > 1 &&
             (storedRegion === ALL_REGIONS || visible.some(function (r) { return r.id === storedRegion; }))) s.region = storedRegion;
    state = s; // allCities() below depends on the region
    s.genres = (p.get('genre') || '').split(',').filter(function (g) { return genreList.indexOf(g) !== -1; });
    s.cities = (p.get('city') || '').split(',').filter(Boolean).map(function (c) {
      return allCities().filter(function (x) { return slug(x) === c; })[0];
    }).filter(Boolean);
    s.venue = p.get('club') || '';
    // a shared link to a club that has no upcoming events: show all clubs instead of nothing
    if (events.length && !events.some(function (e) { return e._venueId === s.venue; })) s.venue = '';
    s.when = ['all', 'today', 'weekend', 'week', 'range'].indexOf(p.get('when')) !== -1 ? p.get('when') : 'all';
    s.from = /^\d{4}-\d{2}-\d{2}$/.test(p.get('from') || '') ? p.get('from') : '';
    s.to = /^\d{4}-\d{2}-\d{2}$/.test(p.get('to') || '') ? p.get('to') : '';
    s.q = p.get('q') || '';
    s.event = p.get('event') || '';
    state = s;
  }

  function buildURL(withEvent) {
    var p = new URLSearchParams();
    if (state.lang === 'en') p.set('lang', 'en');
    // always in the link once there is a switch, so a shared link shows the same region
    if (state.region !== REGIONS[0].id || switchShown()) p.set('region', state.region);
    if (state.genres.length) p.set('genre', state.genres.join(','));
    if (state.cities.length) p.set('city', state.cities.map(slug).join(','));
    if (state.venue) p.set('club', state.venue);
    if (state.when !== 'all') p.set('when', state.when);
    if (state.when === 'range' && state.from) p.set('from', state.from);
    if (state.when === 'range' && state.to) p.set('to', state.to);
    if (state.q) p.set('q', state.q);
    if (withEvent) p.set('event', withEvent);
    var qs = p.toString();
    return location.pathname + (qs ? '?' + qs : '');
  }

  function writeURL() {
    try { history.replaceState(null, '', buildURL(state.event)); } catch (err) { /* e.g. sandboxed preview */ }
  }

  // ---------- Filtering ----------

  // cities of the chosen region that upcoming events take place in: the usual order first,
  // then new ones A–Z. Like the genres, a city without events gets no filter button.
  function allCities() { return cities.filter(inRegion); }

  // [from, until) of the "Wann" filter; until may be null (open). null = no time filter.
  function whenRange() {
    var today = startOfDay(now());
    switch (state.when) {
      case 'today':
        return [today, addDays(today, 1)];
      case 'weekend': {
        var dow = dowMon0(today);           // Mon 0 … Sun 6
        var fri = addDays(today, 4 - dow);  // Friday of this week
        return [fri, addDays(fri, 3)];      // Fri 00:00 until Mon 00:00
      }
      case 'week':
        return [today, addDays(today, 7)];
      case 'range': {
        var a = state.from ? parseLocal(state.from) : today;
        var b = state.to ? addDays(parseLocal(state.to), 1) : null;
        return [a, b];
      }
      default:
        return null;
    }
  }

  // Does an event pass all filters? `ignore` skips some of them, e.g.
  // { genre: true } to count how many events each genre chip would show.
  function matches(e, ignore) {
    ignore = ignore || {};
    if (!inRegion(e.city)) return false; // the region is not a filter: other regions never count
    if (!ignore.genre && state.genres.length &&
        !e.genres.some(function (g) { return state.genres.indexOf(g) !== -1; })) return false;
    if (!ignore.city && state.cities.length && state.cities.indexOf(e.city) === -1) return false;
    if (!ignore.venue && state.venue && e._venueId !== state.venue) return false;
    if (!ignore.when && range) {
      var a = range[0], b = range[1], current = range[2];
      var startsInside = e._start >= a && (!b || e._start < b);
      // an event that started earlier only counts if it is running right now
      var runningAtStart = e._start < a && a <= current && e._end > current;
      if (!startsInside && !runningAtStart) return false;
    }
    if (!ignore.q && state.q) {
      var words = fold(state.q).split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) {
        if (e._search.indexOf(words[i]) === -1) return false;
      }
    }
    return true;
  }

  // ---------- Grouping ("Heute", "Dieses Wochenende", …) ----------

  // heading an event is listed under: today, tomorrow, this weekend,
  // this week, next week, then one heading per month
  function groupOf(e) {
    var today = startOfDay(now());
    var day = startOfDay(e._start);
    if (day <= today) return { key: 'today', title: t('groupToday'), sub: dayLabel(today) };
    var nextMonday = addDays(today, 7 - dowMon0(today));
    var diff = Math.round((day - today) / 864e5);
    if (day < nextMonday) {
      if (dowMon0(day) >= 4) return { key: 'weekend', title: t('groupWeekend') };
      if (diff === 1) return { key: 'tomorrow', title: t('groupTomorrow'), sub: dayLabel(day) };
      return { key: 'thisweek', title: t('groupThisWeek') };
    }
    if (day < addDays(nextMonday, 7)) return { key: 'nextweek', title: t('groupNextWeek') };
    var fmt = monthFormat[state.lang] || (monthFormat[state.lang] = new Intl.DateTimeFormat(t('locale'), { month: 'long', year: 'numeric' }));
    var month = fmt.format(day);
    return { key: 'm' + day.getFullYear() + '-' + day.getMonth(), title: month };
  }

  function dayLabel(d) { return t('daysLong')[d.getDay()] + ', ' + dm(d); }

  // ---------- Rendering ----------

  // redraws everything after a change of the state
  function render() {
    flushSearch();
    document.documentElement.lang = state.lang;
    applyStaticTexts();
    refresh();
  }

  // redraws filters and flyers (not the fixed texts, so typing in the search box is not disturbed)
  function refresh() {
    var r = whenRange();
    range = r ? [r[0], r[1], now()] : null;
    renderFilters();
    if (loaded) renderList(); // before that, a tap on a region or the language keeps "Lade Events …"
    writeURL();
  }

  // the search box waits a moment after typing; a click on a filter meanwhile takes the text along
  var typing = null;
  function flushSearch() {
    if (typing === null) return;
    clearTimeout(typing);
    typing = null;
    state.q = $('search').value.trim();
  }

  // fixed texts of the page (data-i18n), tape, tagline and links in the chosen language
  function applyStaticTexts() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = t(el.getAttribute('data-i18n'));
      if (typeof v === 'string') el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
    });
    document.querySelectorAll('[data-i18n-label]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label')));
    });
    // the tagline and the moving tape list the cities that have events
    var shown = allCities();
    if (!shown.length) {
      var r = regionById(state.region);
      shown = r ? r.cities.slice(0, 5) : REGIONS.map(function (x) { return x.cities[0]; });
    }
    var unit = shown.map(function (c) { return c.toUpperCase() + ' ✶ '; }).join('');
    var copies = Math.ceil(TAPE_MIN_CHARS / unit.length);
    copies += copies % 2; // an even number, so the loop at half the length is seamless
    var tape = document.querySelector('[data-tape]');
    var tapeText = new Array(copies + 1).join(unit);
    if (tape.textContent !== tapeText) {
      tape.textContent = tapeText;
      tape.style.animationDuration = (tapeText.length * TAPE_SECONDS_PER_CHAR).toFixed(1) + 's';
    }
    $('tagline').textContent = t('tagline')(cityList(shown));
    renderRegions();
    var lt = $('lang-toggle');
    lt.textContent = t('langButton');
    lt.setAttribute('aria-label', t('langButton') + ' – ' + t('langLabel'));
    lt.lang = state.lang === 'de' ? 'en' : 'de'; // the button speaks the other language
    $('updated').textContent = meta.updated ? t('updated')(formatDate(parseLocal(meta.updated))) : '';
    $('search').value = state.q;
    // the Impressum and privacy pages open in the language chosen here
    document.querySelectorAll('[data-legal]').forEach(function (a) {
      a.href = a.getAttribute('data-legal') + (state.lang === 'en' ? '?lang=en' : '');
    });
  }

  // the region sticker under the logo, or the switch when there is more than one region
  function renderRegions() {
    var name = regionName();
    document.title = 'bassgeht ' + name;
    $('region-name').textContent = nbHyphen(name);
    var box = $('region-switch');
    var on = switchShown();
    $('region-name').hidden = on;
    box.hidden = !on;
    box.setAttribute('aria-label', t('region'));
    if (!on) { box.innerHTML = ''; return; }
    var options = shownRegions().map(function (r) { return [r.id, r.name]; }).concat([[ALL_REGIONS, t('allRegions')]]);
    box.innerHTML = options.map(function (o) {
      return '<button type="button" class="region-chip" aria-pressed="' + (state.region === o[0]) + '" data-region="' + esc(o[0]) + '">' +
        esc(nbHyphen(o[1])) + '</button>';
    }).join('');
  }

  // "Rhein-Main" with a hyphen that never breaks the line (as in the page's own sticker)
  function nbHyphen(s) { return s.replace(/-/g, '\u2011'); }

  // ['Frankfurt', 'Mainz', 'Hanau'] -> "Frankfurt, Mainz & Hanau"
  function cityList(cities) {
    if (cities.length < 2) return cities.join('');
    return cities.slice(0, -1).join(', ') + ' & ' + cities[cities.length - 1];
  }

  // DD.MM.YYYY, like every date on the page
  function formatDate(d) {
    return dm(d) + d.getFullYear();
  }

  // a filter button; n is the number of events it would show (left out for "Wann")
  function chip(label, pressed, attrs, n) {
    return '<button type="button" class="chip" aria-pressed="' + pressed + '" ' + attrs + '>' +
      esc(label) + (n !== undefined ? ' <span class="count">' + n + '</span>' : '') + '</button>';
  }

  // Every filter adapts to the others: an option only shows up when picking it
  // would still find events with the other filters kept. Options that are
  // already picked always stay visible, so they can be switched off again.
  function renderFilters() {
    $('genre-chips').innerHTML = genreList.map(function (g) {
      var n = count({ genre: true }, function (e) { return e.genres.indexOf(g) !== -1; });
      var on = state.genres.indexOf(g) !== -1;
      return n || on ? chip(genreName(g), on, 'data-genre="' + esc(g) + '" style="' + cssColor(g) + '"', n) : '';
    }).join('');

    $('city-chips').innerHTML = allCities().map(function (c) {
      var n = count({ city: true }, function (e) { return e.city === c; });
      var on = state.cities.indexOf(c) !== -1;
      return n || on ? chip(c, on, 'data-city="' + esc(c) + '"', n) : '';
    }).join('');

    var whens = [['all', 'whenAll'], ['today', 'whenToday'], ['weekend', 'whenWeekend'], ['week', 'whenWeek'], ['range', 'whenRange']];
    $('when-chips').innerHTML = whens.map(function (w) {
      return chip(t(w[1]), state.when === w[0], 'data-when="' + w[0] + '"');
    }).join('');

    $('range-row').hidden = state.when !== 'range';
    $('date-from').value = state.from;
    $('date-to').value = state.to;
    showDate('date-from', state.from);
    showDate('date-to', state.to);
    $('date-from').min = isoDate(now());
    $('date-to').min = state.from || isoDate(now());

    renderVenues();
  }

  // how many events match the filters (minus the ignored one) and the extra test
  function count(ignore, test) {
    return events.filter(function (e) { return matches(e, ignore) && test(e); }).length;
  }

  // shows a picked date as DD.MM. (like everywhere else on the page)
  function showDate(id, value) {
    var box = $(id + '-shown');
    var d = parseLocal(value);
    box.textContent = d ? dm(d) + (d.getFullYear() !== now().getFullYear() ? d.getFullYear() : '') : t('datePlaceholder');
    box.classList.toggle('is-empty', !d);
    $(id).setAttribute('aria-label', t(id === 'date-from' ? 'from' : 'to') + (d ? ': ' + dm(d) + d.getFullYear() : ''));
  }

  function openPicker(input) {
    try { if (input.showPicker) input.showPicker(); } catch (err) { /* the browser opens its own picker */ }
  }

  // club dropdown, grouped by city: only clubs with events for the other filters
  function renderVenues() {
    var byCity = {};
    events.forEach(function (e) {
      if (e._venueId !== state.venue && !matches(e, { venue: true })) return;
      byCity[e.city] = byCity[e.city] || {};
      byCity[e.city][e._venueId] = e.venue;
    });

    var html = '<option value="">' + esc(t('allVenues')) + '</option>';
    allCities().forEach(function (c) {
      if (!byCity[c]) return;
      var ids = Object.keys(byCity[c]).sort(function (a, b) { return byCity[c][a].localeCompare(byCity[c][b]); });
      html += '<optgroup label="' + esc(c) + '">' + ids.map(function (id) {
        return '<option value="' + esc(id) + '">' + esc(byCity[c][id]) + '</option>';
      }).join('') + '</optgroup>';
    });
    var sel = $('venue-select');
    sel.innerHTML = html;
    sel.value = state.venue;
  }

  // the flyers, grouped under headings, plus result count and filter badge
  function renderList() {
    var box = $('events');
    box.setAttribute('aria-busy', 'false');
    var list = events.filter(function (e) { return matches(e); });

    $('result-count').textContent = t('results')(list.length);
    $('show-results').textContent = t('showResults')(list.length);
    var active = state.genres.length + state.cities.length + (state.venue ? 1 : 0) + (state.when !== 'all' ? 1 : 0);
    $('filter-badge').textContent = active;
    $('filter-badge').hidden = !active;
    $('reset').hidden = !active && !state.q;

    if (!list.length) {
      box.innerHTML = '<div class="empty"><p>' + esc(t('none')) + '</p></div>';
      return;
    }

    var html = '';
    var current = null;
    list.forEach(function (e) {
      var g = groupOf(e);
      if (!current || current.key !== g.key) {
        if (current) html += '</div></section>';
        current = g;
        html += '<section class="group"><h2 class="group-title">' + esc(g.title) +
          (g.sub ? ' <small>' + esc(g.sub) + '</small>' : '') + '</h2><div class="grid">';
      }
      html += card(e);
    });
    html += '</div></section>';
    box.innerHTML = html;
  }

  // Short line-up for the flyer: as many artists as fit in about three lines,
  // the rest becomes "+8 mehr". The detail view shows the full list.
  function lineupHtml(artists) {
    var shown = [];
    var chars = 0;
    for (var i = 0; i < artists.length && shown.length < LINEUP_MAX_ARTISTS; i++) {
      chars += artists[i].length + 3;
      if (shown.length && chars > LINEUP_MAX_CHARS) break;
      shown.push(artists[i]);
    }
    if (artists.length - shown.length === 1) shown.push(artists[artists.length - 1]); // "+1 mehr" would hide a name for nothing
    var html = shown.map(function (a) {
      return '<span class="artist' + (a.length > 22 ? ' long' : '') + '">' + esc(a) + '</span>';
    }).join('&nbsp;<span aria-hidden="true">✶</span> ');
    var rest = artists.length - shown.length;
    if (rest) html += '<span class="more">' + esc(t('more')(rest)) + '</span>';
    return html;
  }

  // one flyer; the event name is a real link (?event=<id>) so it also works in a new tab
  function card(e) {
    var tilt = ((hash(e.id) % 50) - 25) / 10; // between -2.5 and 2.5 degrees
    var main = e.genres[0];
    var lineup = lineupHtml(e.lineup);

    return '<article class="flyer" style="--tilt:' + tilt + 'deg;' + cssColor(main) + '">' +
      '<div class="flyer-top">' +
        '<p class="flyer-date"><span class="dow">' + t('days')[e._start.getDay()] + '</span>' + dm(e._start) + '</p>' +
        '<p class="flyer-time">' + timeText(e) + '</p>' +
      '</div>' +
      '<h3 class="flyer-name"><a href="' + esc(buildURL(e.id)) + '" data-event="' + esc(e.id) + '">' + esc(e.name) + '</a></h3>' +
      (lineup ? '<p class="flyer-lineup">' + lineup + '</p>' : '') +
      '<div class="flyer-foot">' +
        '<p class="flyer-venue">' + esc(e.venue) + '<span>' + esc(e.city) + '</span></p>' +
        (priceText(e) ? '<p class="flyer-price">' + esc(priceText(e)) + '</p>' : '') +
      '</div>' +
      '<ul class="genres" aria-label="' + esc(t('genreLabel')) + '">' + e.genres.map(function (g) {
        return '<li class="sticker" style="' + cssColor(g) + '">' + esc(genreName(g)) + '</li>';
      }).join('') + '</ul>' +
    '</article>';
  }

  // ---------- Detail view ----------

  function findEvent(id) {
    return events.filter(function (e) { return e.id === id; })[0];
  }

  function renderDetail(e) {
    var dlg = $('detail');
    dlg.style.setProperty('--c', genreColor(e.genres[0]));
    var mapUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address(e));
    var where = e.secretLocation ? t('secret') + (e.locationNote ? ' (' + e.locationNote + ')' : '') : address(e);
    var source = t('foundAt')(e.sourceName || '?', e.lastChecked ? formatDate(parseLocal(e.lastChecked)) : '');

    $('detail-inner').innerHTML =
      '<button type="button" class="detail-close" id="detail-close" aria-label="' + esc(t('close')) + '">✕</button>' +
      '<p class="detail-date"><span class="dow">' + t('days')[e._start.getDay()] + '</span>' + dm(e._start) + e._start.getFullYear() + '</p>' +
      '<p class="detail-time">' + timeText(e) + '</p>' +
      '<h2 id="detail-title">' + esc(e.name) + '</h2>' +
      (e.lineup.length ? '<ul class="detail-lineup" aria-label="' + esc(t('lineup')) + '">' + e.lineup.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') +
      (e.description ? '<p class="detail-desc">' + esc(e.description) + '</p>' : '') +
      '<dl class="detail-facts">' +
        '<dt>' + esc(t('venueLabel')) + '</dt><dd>' + esc(where) + '</dd>' +
        '<dt>' + esc(t('priceLabel')) + '</dt><dd>' + esc(priceText(e, true)) + '</dd>' +
        '<dt>' + esc(t('genreLabel')) + '</dt><dd>' + e.genres.map(genreName).map(esc).join(', ') + '</dd>' +
      '</dl>' +
      '<div class="detail-actions">' +
        (https(e.sourceUrl) ? '<a class="btn" href="' + esc(e.sourceUrl) + '" target="_blank" rel="noopener">' + esc(t('sourceLink')) + ' ↗</a>' : '') +
        (https(e.ticketUrl) ? '<a class="btn" href="' + esc(e.ticketUrl) + '" target="_blank" rel="noopener">' + esc(t('tickets')) + ' ↗</a>' : '') +
        (!e.secretLocation ? '<a class="btn ghost" href="' + esc(mapUrl) + '" target="_blank" rel="noopener">' + esc(t('map')) + ' ↗</a>' : '') +
        (formOn() ? '<button type="button" class="btn ghost btn-fix" id="detail-fix"><span aria-hidden="true">✎</span> ' + esc(t('editButton')) + '</button>' : '') +
      '</div>' +
      '<p class="detail-source">' + esc(source) + '</p>';

    $('detail-close').addEventListener('click', closeDetail);
    if (formOn()) $('detail-fix').addEventListener('click', function () { window.bassgehtForm.openEdit(e.id); });
  }

  // only real web links become buttons
  function https(url) { return /^https:\/\//i.test(url || ''); }

  // the event form (assets/form.js) is set up and switched on
  function formOn() {
    return Boolean(window.bassgehtForm && window.bassgehtForm.enabled);
  }

  // A shared link to an event of another region: show that region behind it.
  // Returns true when the region changed (the list then needs a redraw).
  function followEventRegion(id) {
    var e = findEvent(id);
    if (!e || inRegion(e.city)) return false;
    state.region = regionOf(e.city).id;
    state.cities = [];
    state.venue = '';
    return true;
  }

  // push = add a history entry, so the phone's back button closes the view
  function openDetail(id, push) {
    var e = findEvent(id);
    if (!e) { state.event = ''; writeURL(); return; } // over or removed: drop it from the address
    state.event = id;
    renderDetail(e);
    var dlg = $('detail');
    dlg.classList.remove('closing');
    if (push) {
      try { history.pushState(null, '', buildURL(id)); detailOpenedByUs = true; } catch (err) { /* ignore */ }
    }
    if (!dlg.open) dlg.showModal();
    $('detail-close').focus();
  }

  // closes a dialog with a short "peel off" animation, or at once for people who asked
  // for less motion. Also used by the event form (assets/form.js).
  function closeDialog(dlg) {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    if (reducedMotion.matches) { dlg.close(); return; }
    dlg.classList.add('closing');
    var finish = function () {
      if (!dlg.classList.contains('closing')) return; // opened again in the meantime
      dlg.classList.remove('closing');
      dlg.close();
    };
    dlg.addEventListener('animationend', finish, { once: true });
    setTimeout(finish, 300); // in case the animation does not run
  }

  function closeDetail() { closeDialog($('detail')); }

  // after the dialog closed: clean up the URL and put the focus back on the flyer
  function onDetailClosed() {
    if (!state.event) return;
    var id = state.event;
    state.event = '';
    if (detailOpenedByUs) {
      detailOpenedByUs = false;
      history.back();
    } else {
      writeURL();
    }
    var link = document.querySelector('[data-event="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (link) link.focus({ preventScroll: true });
  }

  // ---------- Filter panel on phones ----------

  function setFiltersOpen(open) {
    document.querySelector('.controls').classList.toggle('is-open', open);
    $('filter-toggle').setAttribute('aria-expanded', String(open));
  }

  // ---------- Events (clicks, typing, back button) ----------

  function toggle(list, value) {
    var i = list.indexOf(value);
    if (i === -1) list.push(value); else list.splice(i, 1);
  }

  // The filter buttons are drawn new after every change. Put the keyboard focus back
  // on the new copy of the pressed button, so keyboard users don't land at the top.
  function refocus(box, attr, value) {
    var sel = '[' + attr + '="' + (window.CSS && CSS.escape ? CSS.escape(value) : value) + '"]';
    var b = $(box).querySelector(sel) || $(box).querySelector('button');
    if (b) b.focus({ preventScroll: true });
  }

  function bind() {
    $('genre-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-genre]');
      if (!b) return;
      var g = b.getAttribute('data-genre');
      toggle(state.genres, g);
      render();
      refocus('genre-chips', 'data-genre', g);
    });

    $('city-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-city]');
      if (!b) return;
      var c = b.getAttribute('data-city');
      toggle(state.cities, c);
      render();
      refocus('city-chips', 'data-city', c);
    });

    $('when-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-when]');
      if (!b) return;
      state.when = b.getAttribute('data-when');
      render();
      if (state.when === 'range') $('date-from').focus({ preventScroll: true });
      else refocus('when-chips', 'data-when', state.when);
    });

    $('date-from').addEventListener('change', function () {
      state.from = this.value;
      if (state.to && state.from && state.to < state.from) state.to = state.from;
      render();
    });
    $('date-to').addEventListener('change', function () { state.to = this.value; render(); });
    ['date-from', 'date-to'].forEach(function (id) {
      var input = $(id);
      input.addEventListener('click', function () { openPicker(input); });
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPicker(input); }
      });
    });

    $('venue-select').addEventListener('change', function () { state.venue = this.value; render(); });

    $('search').addEventListener('input', function () {
      clearTimeout(typing);
      typing = setTimeout(function () {
        typing = null;
        state.q = $('search').value.trim();
        refresh();
      }, 150);
    });

    $('reset').addEventListener('click', function () {
      var lang = state.lang, region = state.region;
      clearTimeout(typing);
      typing = null;
      state = defaultState();
      state.lang = lang;
      state.region = region;
      render();
      refocus('when-chips', 'data-when', 'all'); // the reset button itself is hidden now
    });

    $('region-switch').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-region]');
      if (!b) return;
      var id = b.getAttribute('data-region');
      if (id === state.region) return;
      state.region = id;
      // cities and clubs of the other region don't apply here
      state.cities = [];
      state.venue = '';
      try { localStorage.setItem('region', id); } catch (err) { /* ignore */ }
      render();
      refocus('region-switch', 'data-region', id);
    });

    $('lang-toggle').addEventListener('click', function () {
      state.lang = state.lang === 'de' ? 'en' : 'de';
      try { localStorage.setItem('lang', state.lang); } catch (err) { /* ignore */ }
      render();
    });

    $('events').addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-event]');
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      openDetail(a.getAttribute('data-event'), true);
    });

    $('filter-toggle').addEventListener('click', function () {
      setFiltersOpen(this.getAttribute('aria-expanded') !== 'true');
    });
    $('show-results').addEventListener('click', function () {
      setFiltersOpen(false);
      $('events').scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    });

    var dlg = $('detail');
    dlg.addEventListener('close', onDetailClosed);
    dlg.addEventListener('cancel', function (ev) { // Escape key
      ev.preventDefault();
      closeDetail();
    });
    dlg.addEventListener('click', function (ev) {
      if (ev.target === dlg) closeDetail(); // click on the dark backdrop
    });

    window.addEventListener('popstate', function () {
      if (formOn() && window.bassgehtForm.onPopState()) return; // the event form was open, or closed itself
      detailOpenedByUs = false;
      var before = buildURL('');
      readURL();
      if (state.event) followEventRegion(state.event);
      if (buildURL('') !== before) render(); // only redraw when the filters changed
      if (state.event) openDetail(state.event, false);
      else closeDetail();
    });
  }

  // ---------- For the event form (assets/form.js) ----------

  window.bassgeht = {
    lang: function () { return state.lang; },
    esc: esc,
    events: function () { return events; },
    findEvent: findEvent,
    genreName: genreName,
    genreColor: genreColor,
    // every genre the form offers: the usual ones, then those defined in events.json
    knownGenres: function () {
      var list = Object.keys(GENRE_INFO).filter(function (g) { return g !== 'other'; });
      Object.keys(meta.genres || {}).forEach(function (g) { if (list.indexOf(g) === -1) list.push(g); });
      list.push('other');
      return list;
    },
    // "SA 26.12. · 23:00 – open end"
    dayText: function (e) { return t('days')[e._start.getDay()] + ' ' + dm(e._start) + ' · ' + timeText(e); },
    legalHref: function (page) { return page + (state.lang === 'en' ? '?lang=en' : ''); },
    openPicker: openPicker,
    closeDialog: closeDialog,
    now: now,
    isoDate: isoDate,
    addDays: addDays,
    pad: pad,
    // the cities the form offers: those of the chosen region first, then the other regions in the switch
    cities: function () {
      var list = [];
      var current = regionById(state.region);
      if (current) list = current.cities.slice();
      (switchShown() ? shownRegions() : []).forEach(function (r) {
        r.cities.forEach(function (c) { if (list.indexOf(c) === -1) list.push(c); });
      });
      return list;
    }
  };

  // ---------- Start ----------

  function start() {
    readURL();
    applyStaticTexts();
    bind();
    loadData().then(function (data) {
      prepare(data);
      readURL(); // again, now that cities from the data are known
      if (state.event) followEventRegion(state.event);
      render();
      if (state.event) openDetail(state.event, false);
    }).catch(function (err) {
      console.error(err);
      $('events').setAttribute('aria-busy', 'false');
      $('events').innerHTML = '<p class="status">' + esc(t('loadError')) + '</p>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
