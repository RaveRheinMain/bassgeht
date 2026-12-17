/* ==========================================================
   bassgeht Rhein-Main – Event form
   "Event melden" (the round + button, bottom right) and
   "Fehler melden" (the ✎ button in an opened event).

   The entries go to a small helper (a Cloudflare Worker, see
   worker/bassgeht-submit.mjs), which turns each one into a pull
   request on GitHub. Nothing goes live without a merge.

   Turned on by two values in index.html:
     <meta name="bassgeht-form-endpoint" content="https://…workers.dev">
     <meta name="bassgeht-turnstile-sitekey" content="0x…">
   While one of them is empty, the buttons do not show.

   Privacy: Cloudflare Turnstile (the spam check) is only loaded
   when someone presses "Abschicken". Entries are kept in memory
   only (closing the form keeps what was typed until the page is
   reloaded), nothing is stored in the browser.

   Dates and times show as DD.MM.YYYY and 24-hour HH:MM in every
   browser language, but are sent as YYYY-MM-DD and HH:MM.

   The fields are checked with the same rules as the Worker:
   this file loads worker/bassgeht-submit.mjs when the form opens.
   Needs assets/app.js (window.bassgeht). Plain JavaScript.
   ========================================================== */
(function () {
  'use strict';

  var app = window.bassgeht;
  var metaValue = function (name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content').trim() : '';
  };
  var ENDPOINT = metaValue('bassgeht-form-endpoint');
  var SITEKEY = metaValue('bassgeht-turnstile-sitekey');
  var CONTACT = 'bassgeht@protonmail.com';
  var RULES_URL = 'worker/bassgeht-submit.mjs?v=2026-12-17-regions';
  var enabled = Boolean(app && /^(https:\/\/|http:\/\/localhost[:/])[^\s]+$/.test(ENDPOINT) && SITEKEY); // http only for local tests

  // what app.js and the page need to know
  window.bassgehtForm = {
    enabled: enabled,
    openNew: function () { if (enabled) open({ kind: 'new' }); },
    openEdit: function (id) { if (enabled) open({ kind: 'edit', id: id }); },
    onPopState: function () { return enabled ? onPopState() : false; }
  };
  if (!enabled) return;

  // ---------- Texts in German and English ----------

  var TEXT = {
    de: {
      newKicker: '+ Neues Event',
      newTitle: 'Event melden',
      newIntro: 'Eine Party fehlt? Trag sie ein. Wir checken die Angaben bei der Quelle und schalten sie dann frei.',
      editKicker: '✎ Fehler melden',
      editTitle: 'Was stimmt nicht?',
      editIntro: 'Ändere einfach die falschen Angaben. Wir prüfen das bei der Quelle und korrigieren das Event.',
      required: 'Pflichtfeld',
      groupWhat: 'Was', groupWhen: 'Wann', groupWhere: 'Wo', groupSound: 'Sound', groupInfo: 'Infos', groupSource: 'Quelle', groupNote: 'Noch was?',
      name: 'Name des Events',
      date: 'Datum', startTime: 'Beginn', endTime: 'Ende',
      datePlaceholder: 'TT.MM.JJJJ', timePlaceholder: 'HH:MM', pickDate: 'Kalender öffnen',
      timeHint: 'Uhrzeit leer lassen, wenn sie noch nicht feststeht.',
      city: 'Stadt',
      venue: 'Club / Location',
      venueHint: 'Bei Open Airs der Ort, z. B. „Rheinufer Mainz-Kastel“.',
      address: 'Adresse',
      genres: 'Genre',
      genresHint: 'Bis zu 4. Das erste bestimmt die Flyer-Farbe.',
      newGenre: 'Genre fehlt?',
      newGenreHint: 'Trag es hier ein, z. B. Dubstep. Höchstens eins, wir schauen es uns an.',
      lineup: 'Line-up',
      lineupHint: 'Ein Name pro Zeile.',
      price: 'Eintritt',
      priceHint: 'z. B. „12 €“, „frei“ oder „VVK 10 € / AK 12 €“. Leer lassen, wenn unbekannt.',
      promoter: 'Veranstalter / Crew',
      description: 'Kurzbeschreibung',
      descriptionHint: 'Ein, zwei Sätze in eigenen Worten.',
      sourceUrl: 'Link zur Ankündigung',
      sourceHint: 'Website, Instagram- oder Facebook-Post des Clubs oder Veranstalters. Keine Links zu RA, Xceed & Co.',
      ticketUrl: 'Ticket-Link',
      ticketHint: 'Nur der eigene Ticketshop des Clubs oder Veranstalters.',
      noteNew: 'Nachricht an uns',
      noteNewHint: 'Optional. Alles, was wir sonst noch wissen sollten.',
      noteEdit: 'Was ist falsch?',
      noteEditHint: 'Kurz erklären, gern mit Link, wo die richtige Info steht.',
      remove: 'Das Event fällt aus oder gehört nicht auf die Seite.',
      publicTitle: 'Bitte beachten',
      publicText: 'Wir prüfen jede Einsendung öffentlich auf GitHub. Alles, was du hier einträgst, ist dort für alle sichtbar. Bitte keine Namen, Telefonnummern oder E-Mail-Adressen eintragen.',
      captchaText: 'Beim Absenden prüft Cloudflare Turnstile, ob ein Mensch schickt.',
      privacyLink: 'Datenschutz',
      submitNew: 'Abschicken',
      submitEdit: 'Korrektur schicken',
      sending: 'Wird geschickt …',
      checking: 'Spamschutz …',
      doneTitle: 'Danke!',
      doneNew: 'Ist angekommen. Sobald wir das Event bei der Quelle gecheckt haben, steht es auf der Seite.',
      doneEdit: 'Ist angekommen. Sobald wir das gecheckt haben, ist das Event korrigiert.',
      doneNewButton: 'Zurück zu den Events',
      doneEditButton: 'Zurück zum Event',
      another: 'Noch ein Event melden',
      close: 'Schließen',
      errors: {
        required: 'Bitte ausfüllen.',
        'required-city': 'Bitte eine Stadt wählen.',
        'required-genres': 'Bitte mindestens ein Genre wählen.',
        invalid: 'Das sieht nicht richtig aus.',
        'invalid-date': 'Bitte als TT.MM.JJJJ eingeben, z. B. 16.01.2027.',
        'invalid-startTime': 'Bitte als HH:MM eingeben, z. B. 23:00.',
        'invalid-endTime': 'Bitte als HH:MM eingeben, z. B. 06:00.',
        'invalid-city': 'Bitte eine der Städte wählen.',
        'invalid-newGenre': 'Bitte nur den Namen eines Genres, z. B. Dubstep (ohne Punkte und Links).',
        past: 'Das Datum liegt in der Vergangenheit.',
        'too-far': 'Bitte nur Events in den nächsten 12 Monaten.',
        'too-long': 'Das ist zu lang.',
        'too-many-genres': 'Höchstens 4 Genres.',
        'too-many-lineup': 'Höchstens 40 Namen.',
        'third-party': 'Bitte den Link vom Club oder Veranstalter selbst (Website, Instagram oder Facebook), nicht von RA, Xceed & Co.',
        https: 'Der Link muss mit https:// anfangen.',
        url: 'Das ist kein gültiger Link.',
        'no-links': 'Bitte hier keine Links.',
        'end-without-start': 'Ein Ende geht nur mit Beginn.',
        nothing: 'Du hast noch nichts geändert. Ändere die falschen Angaben oder hak an, dass das Event ausfällt.',
        gone: 'Dieses Event steht nicht mehr auf der Seite.',
        check: 'Bitte schau dir die markierten Felder an.',
        rate: 'Zu viele Einsendungen in kurzer Zeit. Probier es in einer Stunde nochmal.',
        busy: 'Gerade warten schon sehr viele Einsendungen auf uns. Probier es später nochmal.',
        captcha: 'Der Spamschutz hat nicht geklappt. Bitte nochmal auf den Button drücken.',
        failed: 'Das hat leider nicht geklappt. Probier es später nochmal oder schreib uns: ' + CONTACT
      }
    },
    en: {
      newKicker: '+ New event',
      newTitle: 'Submit an event',
      newIntro: 'A party is missing? Add it here. We check the details with the source and then put it online.',
      editKicker: '✎ Suggest a fix',
      editTitle: 'What\'s wrong?',
      editIntro: 'Just change what is wrong. We check it with the source and fix the event.',
      required: 'required',
      groupWhat: 'What', groupWhen: 'When', groupWhere: 'Where', groupSound: 'Sound', groupInfo: 'Info', groupSource: 'Source', groupNote: 'Anything else?',
      name: 'Event name',
      date: 'Date', startTime: 'Start', endTime: 'End',
      datePlaceholder: 'DD.MM.YYYY', timePlaceholder: 'HH:MM', pickDate: 'Open calendar',
      timeHint: 'Leave the time empty if it is not known yet.',
      city: 'City',
      venue: 'Club / location',
      venueHint: 'For open airs the place, e.g. "Rheinufer Mainz-Kastel".',
      address: 'Address',
      genres: 'Genre',
      genresHint: 'Up to 4. The first one sets the flyer colour.',
      newGenre: 'Genre missing?',
      newGenreHint: 'Type it here, e.g. Dubstep. One at most, we\'ll have a look.',
      lineup: 'Line-up',
      lineupHint: 'One name per line.',
      price: 'Entry',
      priceHint: 'e.g. "12 €", "free" or "VVK 10 € / AK 12 €". Leave empty if unknown.',
      promoter: 'Organizer / crew',
      description: 'Short description',
      descriptionHint: 'One or two sentences in your own words.',
      sourceUrl: 'Link to the announcement',
      sourceHint: 'The club\'s or organizer\'s website, Instagram or Facebook post. No links to RA, Xceed etc.',
      ticketUrl: 'Ticket link',
      ticketHint: 'Only the club\'s or organizer\'s own ticket shop.',
      noteNew: 'Message to us',
      noteNewHint: 'Optional. Anything else we should know.',
      noteEdit: 'What is wrong?',
      noteEditHint: 'Explain briefly, ideally with a link to the correct info.',
      remove: 'The event is cancelled or does not belong on this site.',
      publicTitle: 'Please note',
      publicText: 'We review every entry publicly on GitHub. Everything you enter here is visible to anyone there. Please do not enter names, phone numbers or email addresses.',
      captchaText: 'When you send, Cloudflare Turnstile checks that a human is sending.',
      privacyLink: 'Privacy',
      submitNew: 'Send',
      submitEdit: 'Send correction',
      sending: 'Sending …',
      checking: 'Spam check …',
      doneTitle: 'Thanks!',
      doneNew: 'Got it. As soon as we have checked the event with its source, it will be on the site.',
      doneEdit: 'Got it. As soon as we have checked it, the event will be fixed.',
      doneNewButton: 'Back to the events',
      doneEditButton: 'Back to the event',
      another: 'Submit another event',
      close: 'Close',
      errors: {
        required: 'Please fill this in.',
        'required-city': 'Please pick a city.',
        'required-genres': 'Please pick at least one genre.',
        invalid: 'That does not look right.',
        'invalid-date': 'Please write it as DD.MM.YYYY, e.g. 16.01.2027.',
        'invalid-startTime': 'Please write it as HH:MM, e.g. 23:00.',
        'invalid-endTime': 'Please write it as HH:MM, e.g. 06:00.',
        'invalid-city': 'Please pick one of the cities.',
        'invalid-newGenre': 'Just the name of one genre, e.g. Dubstep (no dots or links).',
        past: 'That date is in the past.',
        'too-far': 'Only events in the next 12 months, please.',
        'too-long': 'That is too long.',
        'too-many-genres': 'At most 4 genres.',
        'too-many-lineup': 'At most 40 names.',
        'third-party': 'Please use the club\'s or organizer\'s own link (website, Instagram or Facebook), not RA, Xceed etc.',
        https: 'The link must start with https://.',
        url: 'That is not a valid link.',
        'no-links': 'No links here, please.',
        'end-without-start': 'An end time needs a start time.',
        nothing: 'You have not changed anything yet. Change what is wrong, or tick that the event is cancelled.',
        gone: 'This event is no longer on the site.',
        check: 'Please look at the marked fields.',
        rate: 'Too many entries in a short time. Please try again in an hour.',
        busy: 'A lot of entries are already waiting for us. Please try again later.',
        captcha: 'The spam check did not work. Please press the button again.',
        failed: 'Sorry, that did not work. Please try again later or write to us: ' + CONTACT
      }
    }
  };

  var LIMITS = { name: 120, venue: 80, address: 120, promoter: 80, price: 60, newGenre: 30, description: 400, note: 1000, sourceUrl: 500, ticketUrl: 500 };
  var FIELDS = ['name', 'date', 'startTime', 'endTime', 'city', 'venue', 'address', 'genres', 'newGenre', 'lineup', 'price', 'sourceUrl', 'ticketUrl', 'promoter', 'description'];

  // ---------- State ----------

  var current = null;   // the open form: { kind, id, values, original, errors, formError, status }
  var drafts = {};      // what was typed, per form ("new" or "edit:<id>"), kept until the page reloads
  var rules = null;     // worker/bassgeht-submit.mjs once loaded (same checks as the Worker)
  var openedByUs = false;   // opening the form added a history entry
  var expectBack = false;   // we called history.back() ourselves
  var dlg, inner;

  var $ = function (id) { return document.getElementById(id); };
  var lang = function () { return app.lang(); };
  function t(key) {
    var v = TEXT[lang()][key];
    return v === undefined ? TEXT.de[key] : v;
  }
  var esc = app.esc;

  function loadRules() {
    if (rules) return Promise.resolve(rules);
    return import(new URL(RULES_URL, document.baseURI).href).then(function (m) {
      rules = m.default.rules;
      return rules;
    }).catch(function () { return null; }); // the Worker checks everything anyway
  }

  // ---------- Values of an event as the form shows them ----------

  var pad = app.pad, isoDate = app.isoDate, addDays = app.addDays;

  // Dates and times always show German style, DD.MM.YYYY and 24-hour HH:MM, whatever
  // language the browser has. Inside the form (and to the Worker) they stay
  // YYYY-MM-DD and HH:MM, as before. Text that can't be read is kept as typed,
  // so the check marks it.
  function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || ''); }
  function showDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? m[3] + '.' + m[2] + '.' + m[1] : (iso || '');
  }
  // "16.01.2027", "16.1.27", "16/01/2027", "16012027", "16.1." (next 16 January), "2027-01-16"
  function readDay(text) {
    var s = String(text || '').trim();
    if (!s) return '';
    var d, mo, y;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else {
      m = /^(\d{1,2})[.\/,\- ]\s*(\d{1,2})(?:[.\/,\- ]\s*(\d{2}|\d{4})?)?\.?$/.exec(s) ||
        /^(\d{2})(\d{2})(\d{2}|\d{4})?$/.exec(s);
      if (!m) return s;
      d = +m[1]; mo = +m[2];
      var today = app.now();
      today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (m[3]) y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      else y = new Date(today.getFullYear(), mo - 1, d) < today ? today.getFullYear() + 1 : today.getFullYear();
    }
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return s;
    return isoDate(dt);
  }
  // "23:00", "23.00", "23", "2300", "9:30", "23 Uhr"; 24:00 is midnight
  function readTime(text) {
    var s = String(text || '').trim().replace(/\s*(uhr|h)$/i, '');
    if (!s) return '';
    var m = /^(\d{1,2})(?:[:.,h ]?(\d{2}))?$/.exec(s);
    if (!m) return s;
    var h = +m[1], min = m[2] ? +m[2] : 0;
    if (h === 24 && min === 0) h = 0;
    if (h > 23 || min > 59) return s;
    return pad(h) + ':' + pad(min);
  }

  function priceText(e) {
    if (e.priceNote) return e.priceNote;
    if (e.price === 0) return lang() === 'en' ? 'free' : 'frei';
    if (typeof e.price === 'number') return String(e.price).replace('.', ',') + ' €';
    return '';
  }

  function valuesOf(e) {
    var noTime = isDay(e.start);
    return {
      name: e.name || '',
      date: (e.start || '').slice(0, 10),
      startTime: noTime ? '' : (e.start || '').slice(11, 16),
      endTime: e.end && !noTime ? e.end.slice(11, 16) : '',
      city: e.city || '',
      venue: e.venue || '',
      address: e.address || '',
      genres: (e.genres || []).slice(),
      newGenre: '',
      lineup: (e.lineup || []).join('\n'),
      price: priceText(e),
      sourceUrl: e.sourceUrl || '',
      ticketUrl: e.ticketUrl || '',
      promoter: e.promoter || '',
      description: e.description || ''
    };
  }

  function emptyValues() {
    var v = {};
    FIELDS.forEach(function (k) { v[k] = k === 'genres' ? [] : ''; });
    return v;
  }

  // ---------- Building the form ----------

  function errorText(field, code) {
    var e = t('errors');
    return e[code + '-' + field] || e[code] || e.invalid;
  }

  // label, input, hint and error line of one field
  function field(key, input, opts) {
    opts = opts || {};
    var err = current.errors[key];
    var hint = opts.hint ? '<p class="form-hint" id="h-' + key + '">' + esc(t(opts.hint)) + '</p>' : '';
    return '<div class="form-field' + (opts.cls ? ' ' + opts.cls : '') + '">' +
      '<label for="f-' + key + '">' + esc(t(opts.label || key)) + (opts.required ? ' <abbr class="req" title="' + esc(t('required')) + '">*</abbr>' : '') + '</label>' +
      input +
      (err ? '<p class="field-error" id="e-' + key + '">' + esc(errorText(key, err)) + '</p>' : '') +
      hint +
    '</div>';
  }

  function describedBy(key, hasHint) {
    var ids = [];
    if (current.errors[key]) ids.push('e-' + key);
    if (hasHint) ids.push('h-' + key);
    return (ids.length ? ' aria-describedby="' + ids.join(' ') + '"' : '') + (current.errors[key] ? ' aria-invalid="true"' : '');
  }

  function textInput(key, type, opts) {
    opts = opts || {};
    var v = current.values[key] || '';
    if (opts.show) v = opts.show(v);
    return '<input type="' + type + '" id="f-' + key + '" name="' + key + '" value="' + esc(v) + '"' +
      (LIMITS[key] ? ' maxlength="' + LIMITS[key] + '"' : '') +
      (opts.required ? ' required' : '') +
      (opts.attrs || '') +
      describedBy(key, Boolean(opts.hint)) + '>';
  }

  function timeAttrs() {
    return ' inputmode="numeric" autocomplete="off" maxlength="9" placeholder="' + esc(t('timePlaceholder')) + '"';
  }

  // a text field for DD.MM.YYYY, and next to it a calendar button: the browser's own
  // date field, invisible on top of the icon, so tapping it opens the usual picker
  function dateInput(minDate, maxDate) {
    var iso = isDay(current.values.date) ? current.values.date : '';
    return '<div class="date-input">' +
      textInput('date', 'text', { required: true, show: showDay,
        attrs: ' inputmode="numeric" autocomplete="off" maxlength="12" placeholder="' + esc(t('datePlaceholder')) + '"' }) +
      '<span class="date-pick" title="' + esc(t('pickDate')) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v3M17 2v3M3 9h18M4 5h16v16H4z" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' +
        '<input type="date" class="date-native" tabindex="-1" aria-hidden="true" value="' + iso + '" min="' + minDate + '" max="' + maxDate + '">' +
      '</span>' +
    '</div>';
  }

  function textArea(key, rows, opts) {
    opts = opts || {};
    return '<textarea id="f-' + key + '" name="' + key + '" rows="' + rows + '"' +
      (LIMITS[key] ? ' maxlength="' + LIMITS[key] + '"' : '') +
      (opts.required ? ' required' : '') +
      describedBy(key, Boolean(opts.hint)) + '>' + esc(current.values[key] || '') + '</textarea>';
  }

  function group(titleKey, n, html) {
    return '<fieldset class="form-group"><legend><span class="form-num">' + n + '</span>' + esc(t(titleKey)) + '</legend>' + html + '</fieldset>';
  }

  // the genres the site knows: the usual ones first, then the ones from events.json
  function genreChoices() {
    var list = app.knownGenres();
    (current.values.genres || []).forEach(function (g) { if (list.indexOf(g) === -1) list.push(g); });
    return list;
  }

  function chipGroup(key, type, options, labelFn, colorFn) {
    var err = current.errors[key];
    var chosen = key === 'genres' ? current.values.genres : [current.values[key]];
    return '<div class="form-field">' +
      '<span class="form-label" id="l-' + key + '">' + esc(t(key)) + ' <abbr class="req" title="' + esc(t('required')) + '">*</abbr></span>' +
      '<div class="chips form-chips" role="' + (type === 'radio' ? 'radiogroup' : 'group') + '" aria-labelledby="l-' + key + '"' +
        describedBy(key, key === 'genres') + '>' +
        options.map(function (o, i) {
          return '<label class="chip" style="--c:' + esc(colorFn(o)) + '">' +
            '<input type="' + type + '" name="' + key + '" value="' + esc(o) + '"' + (chosen.indexOf(o) !== -1 ? ' checked' : '') +
            (i === 0 ? ' id="f-' + key + '"' : '') + '>' + esc(labelFn(o)) + '</label>';
        }).join('') +
      '</div>' +
      (err ? '<p class="field-error" id="e-' + key + '">' + esc(errorText(key, err)) + '</p>' : '') +
      (key === 'genres' ? '<p class="form-hint" id="h-genres">' + esc(t('genresHint')) + '</p>' : '') +
    '</div>';
  }

  // the cities of the region on screen first, then those of the other regions; a city an
  // event already has stays offered (e.g. when fixing an event of a region not shown yet)
  function cityChoices() {
    var list = app.cities();
    var chosen = current.values.city;
    if (chosen && list.indexOf(chosen) === -1) list.push(chosen);
    return list;
  }

  function venueOptions() {
    var city = current.values.city;
    var seen = {};
    app.events().forEach(function (e) {
      if (!city || e.city === city) seen[e.venue] = true;
    });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b); })
      .map(function (v) { return '<option value="' + esc(v) + '">'; }).join('');
  }

  function render() {
    var c = current;
    var isEdit = c.kind === 'edit';

    if (c.status === 'done') {
      inner.innerHTML =
        '<button type="button" class="detail-close" data-close aria-label="' + esc(t('close')) + '">✕</button>' +
        '<div class="form-done">' +
          '<p class="done-sticker" id="form-title" tabindex="-1">' + esc(t('doneTitle')) + '</p>' +
          '<p>' + esc(t(isEdit ? 'doneEdit' : 'doneNew')) + '</p>' +
          '<p class="form-done-actions">' +
            '<button type="button" class="form-submit" data-close>' + esc(t(isEdit ? 'doneEditButton' : 'doneNewButton')) + '</button>' +
            (isEdit ? '' : '<button type="button" class="reset" data-another>' + esc(t('another')) + '</button>') +
          '</p>' +
        '</div>';
      return;
    }

    var e = isEdit ? app.findEvent(c.id) : null;
    var today = app.now();
    var minDate = isoDate(addDays(today, isEdit ? -1 : 0));
    var maxDate = isoDate(addDays(today, 365));
    var removing = isEdit && c.values.remove;

    var html =
      '<button type="button" class="detail-close" data-close aria-label="' + esc(t('close')) + '">✕</button>' +
      '<p class="form-kicker">' + esc(t(isEdit ? 'editKicker' : 'newKicker')) + '</p>' +
      '<h2 id="form-title">' + esc(isEdit ? t('editTitle') : t('newTitle')) + '</h2>' +
      (isEdit && e ? '<p class="form-about"><strong>' + esc(e.name) + '</strong> · ' + esc(app.dayText(e)) + ' · ' + esc(e.venue) + '</p>' : '') +
      '<p class="form-intro">' + esc(t(isEdit ? 'editIntro' : 'newIntro')) + '</p>' +
      '<form id="event-form" novalidate>';

    if (isEdit) {
      html += '<div class="form-group form-group-first">' +
        field('note', textArea('note', 3, { required: true, hint: true }), { label: 'noteEdit', required: true, hint: 'noteEditHint' }) +
        '<label class="form-check"><input type="checkbox" name="remove"' + (removing ? ' checked' : '') + '> <span>' + esc(t('remove')) + '</span></label>' +
      '</div>';
    }

    html += '<div class="form-fields"' + (removing ? ' hidden' : '') + '>' +
      group('groupWhat', '01',
        field('name', textInput('name', 'text', { required: true }), { required: true })
      ) +
      group('groupWhen', '02',
        '<div class="form-row form-row-when">' +
          field('date', dateInput(minDate, maxDate), { required: true, cls: 'f-date' }) +
          field('startTime', textInput('startTime', 'text', { show: String, attrs: timeAttrs() })) +
          field('endTime', textInput('endTime', 'text', { show: String, attrs: timeAttrs() })) +
        '</div>' +
        '<p class="form-hint">' + esc(t('timeHint')) + '</p>'
      ) +
      group('groupWhere', '03',
        chipGroup('city', 'radio', cityChoices(), function (c) { return c; }, function () { return 'var(--acid)'; }) +
        field('venue', textInput('venue', 'text', { required: true, hint: true, attrs: ' list="venue-list" autocomplete="off"' }), { required: true, hint: 'venueHint' }) +
        '<datalist id="venue-list">' + venueOptions() + '</datalist>' +
        field('address', textInput('address', 'text', { attrs: ' autocomplete="off"' }))
      ) +
      group('groupSound', '04',
        chipGroup('genres', 'checkbox', genreChoices(), app.genreName, app.genreColor) +
        field('newGenre', textInput('newGenre', 'text', { hint: true, attrs: ' autocomplete="off"' }), { hint: 'newGenreHint' }) +
        field('lineup', textArea('lineup', 4, { hint: true }), { hint: 'lineupHint' })
      ) +
      group('groupInfo', '05',
        field('price', textInput('price', 'text', { hint: true }), { hint: 'priceHint' }) +
        field('promoter', textInput('promoter', 'text')) +
        field('description', textArea('description', 3, { hint: true }), { hint: 'descriptionHint' })
      ) +
      group('groupSource', '06',
        field('sourceUrl', textInput('sourceUrl', 'url', { required: true, hint: true, attrs: ' inputmode="url" autocomplete="off" placeholder="https://"' }), { required: true, hint: 'sourceHint' }) +
        field('ticketUrl', textInput('ticketUrl', 'url', { hint: true, attrs: ' inputmode="url" autocomplete="off" placeholder="https://"' }), { hint: 'ticketHint' })
      ) +
      (isEdit ? '' : group('groupNote', '07', field('note', textArea('note', 3, { hint: true }), { label: 'noteNew', hint: 'noteNewHint' }))) +
    '</div>';

    // a field only bots fill in; people never see it
    html += '<div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>';

    html += '<div class="form-public">' +
        '<p><strong>' + esc(t('publicTitle')) + ':</strong> ' + esc(t('publicText')) + '</p>' +
        '<p>' + esc(t('captchaText')) + ' <a href="' + esc(app.legalHref('datenschutz.html')) + '" target="_blank" rel="noopener">' + esc(t('privacyLink')) + ' ↗</a></p>' +
      '</div>' +
      '<p class="form-status" id="form-status" role="status" aria-live="polite">' + (c.formError ? esc(errorText('form', c.formError)) : '') + '</p>' +
      '<button type="submit" class="form-submit"' + (c.status === 'sending' ? ' disabled' : '') + '>' +
        esc(c.status === 'sending' ? t(c.step === 'captcha' ? 'checking' : 'sending') : t(isEdit ? 'submitEdit' : 'submitNew') + ' ✶') +
      '</button>' +
    '</form>';

    inner.innerHTML = html;
    $('form-status').classList.toggle('is-error', Boolean(c.formError));
  }

  // ---------- Reading the form ----------

  function readForm() {
    var form = $('event-form');
    if (!form) return;
    var v = current.values;
    FIELDS.concat(['note']).forEach(function (k) {
      if (k === 'genres') {
        // keep the order in which they were picked: the first genre sets the flyer colour
        var checked = Array.prototype.map.call(form.querySelectorAll('input[name="genres"]:checked'), function (i) { return i.value; });
        v.genres = (v.genres || []).filter(function (g) { return checked.indexOf(g) !== -1; })
          .concat(checked.filter(function (g) { return (v.genres || []).indexOf(g) === -1; }));
      } else if (k === 'city') {
        var c = form.querySelector('input[name="city"]:checked');
        v.city = c ? c.value : '';
      } else if (k === 'date' && form.elements.date) {
        v.date = readDay(form.elements.date.value);
      } else if ((k === 'startTime' || k === 'endTime') && form.elements[k]) {
        v[k] = readTime(form.elements[k].value);
      } else if (form.elements[k]) {
        v[k] = form.elements[k].value;
      }
    });
    if (form.elements.remove) v.remove = form.elements.remove.checked;
  }

  // what goes to the Worker. For an edit: only the fields that differ from the event.
  function buildEntry() {
    var c = current;
    var v = c.values;
    var entry = { kind: c.kind, fields: {}, note: v.note || '', lang: lang() };
    if (c.kind === 'new') {
      FIELDS.forEach(function (k) { entry.fields[k] = v[k]; });
      return entry;
    }
    entry.id = c.id;
    entry.remove = Boolean(v.remove);
    if (entry.remove) return entry;
    var cleaned = function (values) {
      if (!rules) return values;
      return rules.normalizeSubmission({ kind: 'new', fields: values }, { today: '2000-01-01' }).payload.fields;
    };
    var now = cleaned(pick(v));
    var before = cleaned(pick(c.original));
    FIELDS.forEach(function (k) {
      if (JSON.stringify(now[k]) !== JSON.stringify(before[k])) entry.fields[k] = v[k];
    });
    // a suggested genre goes with the list of genres
    if ('genres' in entry.fields || 'newGenre' in entry.fields) {
      entry.fields.genres = v.genres;
      entry.fields.newGenre = v.newGenre;
    }
    // date and times belong together
    if (['date', 'startTime', 'endTime'].some(function (k) { return k in entry.fields; })) {
      ['date', 'startTime', 'endTime'].forEach(function (k) { entry.fields[k] = v[k]; });
    }
    return entry;
  }

  function pick(values) {
    var out = {};
    FIELDS.forEach(function (k) { out[k] = values[k]; });
    return out;
  }

  // the Worker's own checks, run here first so mistakes show at once
  function check(entry) {
    if (!rules) return {};
    var events = app.events();
    return rules.normalizeSubmission(entry, {
      events: events.length ? events : null,
      genres: app.knownGenres()
    }).errors;
  }

  // ---------- Sending ----------

  var ts = { loading: null, widget: null, pending: null };

  // Cloudflare Turnstile, loaded only now that someone sends something
  function loadTurnstile() {
    if (ts.loading) return ts.loading;
    ts.loading = new Promise(function (resolve, reject) {
      window.bassgehtTurnstileReady = function () { resolve(window.turnstile); };
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=bassgehtTurnstileReady';
      s.async = true;
      s.onerror = function () { ts.loading = null; reject(new Error('failed')); };
      document.head.appendChild(s);
    });
    return ts.loading;
  }

  function settle(ok, value) {
    var p = ts.pending;
    ts.pending = null;
    if (p) { if (ok) p.resolve(value); else p.reject(new Error(value)); }
  }

  function getToken() {
    return loadTurnstile().then(function (turnstile) {
      return new Promise(function (resolve, reject) {
        ts.pending = { resolve: resolve, reject: reject };
        // every token works only once: a fresh check for every send
        if (ts.widget !== null) {
          try { turnstile.remove(ts.widget); } catch (err) { /* already gone */ }
          ts.widget = null;
        }
        ts.widget = turnstile.render('#ts-box', {
          sitekey: SITEKEY,
          action: 'submit',
          appearance: 'interaction-only',
          theme: 'light',
          language: lang(),
          callback: function (token) { settle(true, token); },
          'error-callback': function () { settle(false, 'captcha'); return true; },
          'expired-callback': function () { /* a new one is fetched on the next send */ },
          'timeout-callback': function () { settle(false, 'captcha'); },
          // a visible check is needed (rare): show it
          'before-interactive-callback': function () { $('ts-box').scrollIntoView({ block: 'nearest' }); }
        });
      });
    });
  }

  // gives up after a while, so the button never stays on "Wird geschickt …"
  var WAIT_MS = 30000;
  function withTimeout(promise, code, onTimeout) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { if (onTimeout) onTimeout(); reject(new Error(code)); }, WAIT_MS);
      promise.then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }

  function submit() {
    readForm();
    var c = current;
    var form = $('event-form');
    var honeypot = form && form.elements.website ? form.elements.website.value : '';
    var entry = buildEntry();
    var errors = check(entry);
    if (Object.keys(errors).length) {
      showErrors(errors);
      return;
    }
    c.errors = {};
    c.formError = '';
    c.status = 'sending';
    c.step = 'captcha';
    render();

    withTimeout(getToken(), 'captcha', function () { settle(false, 'captcha'); }).then(function (token) {
      c.step = 'send';
      render();
      entry.token = token;
      entry.website = honeypot;
      var stop = window.AbortController ? new AbortController() : null;
      return withTimeout(fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
        signal: stop ? stop.signal : undefined
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (body) { return { status: r.status, body: body }; });
      }), 'failed', function () { if (stop) stop.abort(); });
    }).then(function (res) {
      if (current !== c) return; // the visitor switched to another form meanwhile
      if (res.status === 200 && res.body.ok) {
        c.status = 'done';
        delete drafts[draftKey(c)];
        render();
        var title = $('form-title');
        if (title) title.focus();
        return;
      }
      c.status = 'idle';
      if (res.status === 422 && res.body.fields) { showErrors(res.body.fields); return; }
      c.formError = ['rate', 'busy', 'captcha'].indexOf(res.body.error) !== -1 ? res.body.error : 'failed';
      render();
      focusStatus();
    }).catch(function (err) {
      if (current !== c) return;
      c.status = 'idle';
      c.formError = err && err.message === 'captcha' ? 'captcha' : 'failed';
      render();
      focusStatus();
    });
  }

  function showErrors(errors) {
    var c = current;
    c.status = 'idle';
    c.errors = {};
    Object.keys(errors).forEach(function (k) { if (k !== 'form') c.errors[k] = errors[k]; });
    c.formError = errors.form || (Object.keys(c.errors).length ? 'check' : '');
    render();
    var first = FIELDS.concat(['note']).filter(function (k) { return c.errors[k]; })[0];
    var el = first && $('f-' + first);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'center', behavior: 'auto' });
    } else {
      focusStatus();
    }
  }

  // moves the focus to the message under the form, so screen readers read it out
  function focusStatus() {
    var s = $('form-status');
    if (!s) return;
    s.setAttribute('tabindex', '-1');
    s.focus({ preventScroll: true });
    s.scrollIntoView({ block: 'center' });
  }

  // ---------- Opening and closing ----------

  function draftKey(c) { return c.kind === 'new' ? 'new' : 'edit:' + c.id; }

  function open(spec) {
    var key = spec.kind === 'new' ? 'new' : 'edit:' + spec.id;
    if (!drafts[key]) {
      var e = spec.kind === 'edit' ? app.findEvent(spec.id) : null;
      if (spec.kind === 'edit' && !e) return;
      var original = e ? valuesOf(e) : emptyValues();
      var values = JSON.parse(JSON.stringify(original));
      values.note = '';
      values.remove = false;
      drafts[key] = { kind: spec.kind, id: spec.id || '', values: values, original: original, errors: {}, formError: '', status: 'idle' };
    }
    current = drafts[key];
    if (current.status === 'sending') current.status = 'idle';
    loadRules();
    render();
    dlg.classList.remove('closing');
    if (!dlg.open) {
      try { history.pushState({ bassgehtForm: true }, '', location.href); openedByUs = true; } catch (err) { openedByUs = false; }
      dlg.showModal();
    }
    // focus the title, not the first field: on phones the keyboard would cover half the form at once
    var title = $('form-title');
    if (title) { title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true }); }
    dlg.scrollTop = 0;
  }

  // closes with the same "peel off" as the event view
  function close() {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    readForm();
    app.closeDialog(dlg);
  }

  function onClosed() {
    if (current && current.status === 'done') {
      // start fresh next time
      delete drafts[draftKey(current)];
    }
    current = null;
    if (openedByUs) {
      openedByUs = false;
      expectBack = true;
      history.back();
    }
    // back to where the visitor came from: the event, or the + button
    var target = document.querySelector('#detail[open] .detail-close') || $('fab');
    if (target) target.focus({ preventScroll: true });
  }

  // called by app.js first on every "back": true = handled here
  function onPopState() {
    if (expectBack) { expectBack = false; return true; }
    if (dlg && dlg.open) { openedByUs = false; close(); return true; }
    return false;
  }

  // ---------- Start ----------

  function start() {
    dlg = $('form-sheet');
    inner = $('form-inner');
    var fab = $('fab');
    if (!dlg || !inner || !fab) return;
    fab.hidden = false;
    document.body.classList.add('has-form');
    fab.addEventListener('click', function () { open({ kind: 'new' }); });

    dlg.addEventListener('close', onClosed);
    dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });
    dlg.addEventListener('click', function (ev) {
      if (ev.target === dlg) { close(); return; }
      if (ev.target.closest('[data-close]')) { close(); return; }
      if (ev.target.closest('[data-another]')) {
        delete drafts.new;
        open({ kind: 'new' });
        return;
      }
      if (ev.target.classList.contains('date-native')) app.openPicker(ev.target);
    });
    dlg.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (current && current.status !== 'sending') submit();
    });
    dlg.addEventListener('change', function (ev) {
      if (!current) return;
      var name = ev.target.name;
      var form = $('event-form');
      if (ev.target.classList.contains('date-native')) {
        // picked in the calendar: show it as DD.MM.YYYY in the text field
        if (!ev.target.value) return;
        form.elements.date.value = showDay(ev.target.value);
        clearError(form.elements.date);
        readForm();
        return;
      }
      readForm();
      if (name === 'date') {
        ev.target.value = showDay(current.values.date);
        var native = form.querySelector('.date-native');
        if (native) native.value = isDay(current.values.date) ? current.values.date : '';
      }
      if (name === 'startTime' || name === 'endTime') ev.target.value = current.values[name];
      if (name === 'remove') {
        var box = dlg.querySelector('.form-fields');
        if (box) box.hidden = current.values.remove;
      }
      if (name === 'city') {
        var list = $('venue-list');
        if (list) list.innerHTML = venueOptions();
      }
      if (name === 'venue') fillAddress();
    });
    dlg.addEventListener('input', function (ev) {
      if (!current) return;
      if (ev.target.name === 'venue') fillAddress();
      addSeparator(ev);
      clearError(ev.target);
    });

    // bassgeht.de/#event-melden opens the form directly (a link to share with clubs and crews)
    if (location.hash === '#event-melden') {
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch (err) { /* ignore */ }
      setTimeout(function () { open({ kind: 'new' }); }, 0);
    }
  }

  // a field that was marked as wrong: take the mark away once it is edited
  function clearError(el) {
    var key = el.name;
    if (!key || !current.errors[key]) return;
    delete current.errors[key];
    var err = $('e-' + key);
    if (err) err.remove();
    el.removeAttribute('aria-invalid');
    var group = el.closest('[aria-invalid]');
    if (group) group.removeAttribute('aria-invalid');
  }

  // phone number pads have no "." or ":": add them while typing (16 → 16. → 16.01.)
  function addSeparator(ev) {
    var el = ev.target, name = el.name;
    if (name !== 'date' && name !== 'startTime' && name !== 'endTime') return;
    if (!/^insert/.test(ev.inputType || '') || el.selectionStart !== el.value.length) return;
    var v = el.value;
    // "16." + "." typed by hand: keep one
    if (/[.:\/,\- ]{2}$/.test(v)) { el.value = v.slice(0, -1); return; }
    if (name === 'date' && (/^\d{2}$/.test(v) || /^\d{1,2}\.\d{2}$/.test(v))) el.value = v + '.';
    else if (name !== 'date' && /^\d{2}$/.test(v) && +v <= 24) el.value = v + ':';
  }

  // a known venue: fill in its address (only if the address is still empty)
  function fillAddress() {
    var form = $('event-form');
    if (!form || !current) return;
    var venue = form.elements.venue.value.trim().toLowerCase();
    var addr = form.elements.address;
    if (!venue || addr.value.trim()) return;
    var known = app.events().filter(function (e) {
      return e.venue.toLowerCase() === venue && e.address && (!current.values.city || e.city === current.values.city);
    })[0];
    if (known) {
      addr.value = known.address;
      current.values.address = known.address;
      if (!current.values.city) {
        var radio = form.querySelector('input[name="city"][value="' + (window.CSS && CSS.escape ? CSS.escape(known.city) : known.city) + '"]');
        if (radio) { radio.checked = true; current.values.city = known.city; }
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
