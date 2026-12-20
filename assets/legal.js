/* ==========================================================
   bassgeht – Impressum and privacy pages
   Only the DE/EN switch. Every text is in the HTML twice,
   marked data-l="de" and data-l="en"; style.css hides the
   language that is not chosen. Without JavaScript the page
   simply stays German.
   ========================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var btn = document.getElementById('lang-toggle');

  function chosenLang() {
    var p = new URLSearchParams(location.search).get('lang');
    if (p === 'en' || p === 'de') return p;
    var stored = null;
    try { stored = localStorage.getItem('lang'); } catch (err) { /* private mode */ }
    return stored === 'en' ? 'en' : 'de';
  }

  function apply(lang) {
    root.lang = lang;
    var title = root.getAttribute('data-title-' + lang);
    if (title) document.title = title;
    btn.textContent = lang === 'de' ? 'EN' : 'DE';
    btn.setAttribute('aria-label', lang === 'de' ? 'Switch to English' : 'Auf Deutsch umschalten');
    // links back to the calendar or to the other legal page keep the language
    document.querySelectorAll('[data-keep-lang]').forEach(function (a) {
      a.href = a.getAttribute('data-keep-lang') + (lang === 'en' ? '?lang=en' : '');
    });
    history.replaceState(null, '', location.pathname + (lang === 'en' ? '?lang=en' : '') + location.hash);
  }

  btn.hidden = false;
  apply(chosenLang());

  btn.addEventListener('click', function () {
    var lang = root.lang === 'de' ? 'en' : 'de';
    try { localStorage.setItem('lang', lang); } catch (err) { /* ignore */ }
    apply(lang);
  });
})();
