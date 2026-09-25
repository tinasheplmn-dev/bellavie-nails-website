/* Bellavie Nails: site-eigen gedrag bovenop motion.js.
   - live openstatus-chip (fail-open: zonder script staat de vaste regel)
   - film afspelen met eigen knop
   - contactformulier naar /api/aanvraag, terugval op WhatsApp
   - vandaag markeren in de openingstijden, jaartal in de footer */
(function () {
  'use strict';
  var TIJDEN = { 1: [660, 1200], 2: [660, 1200], 3: [660, 1200], 5: [660, 1200] };
  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var tijd = function (m) { return Math.floor(m / 60) + '.' + String(m % 60).padStart(2, '0'); };

  function openstatus() {
    var chip = document.querySelector('[data-openstatus]');
    var tekst = document.querySelector('[data-openstatus-tekst]');
    if (!chip || !tekst) return;
    var nu = new Date(), dag = nu.getDay(), min = nu.getHours() * 60 + nu.getMinutes();
    var stip = chip.querySelector('.stip');
    var vandaag = TIJDEN[dag];
    if (vandaag && min >= vandaag[0] && min < vandaag[1]) { tekst.textContent = 'Nu open, tot ' + tijd(vandaag[1]) + ' uur'; return; }
    if (vandaag && min < vandaag[0]) { tekst.textContent = 'Vandaag open vanaf ' + tijd(vandaag[0]) + ' uur'; if (stip) stip.classList.add('dicht'); return; }
    for (var i = 1; i <= 7; i++) {
      var d = (dag + i) % 7;
      if (TIJDEN[d]) {
        tekst.textContent = (i === 1 ? 'Morgen' : DAGEN[d].charAt(0).toUpperCase() + DAGEN[d].slice(1)) + ' weer open vanaf ' + tijd(TIJDEN[d][0]) + ' uur';
        if (stip) stip.classList.add('dicht');
        return;
      }
    }
  }

  function film() {
    var kader = document.querySelector('.film-kader');
    var video = document.querySelector('[data-film]');
    var knop = document.querySelector('[data-speel]');
    if (!kader || !video || !knop) return;
    knop.addEventListener('click', function () { video.play(); });
    video.addEventListener('play', function () { kader.classList.add('speelt'); });
    video.addEventListener('pause', function () { if (video.currentTime < video.duration - .5) kader.classList.remove('speelt'); });
    video.addEventListener('ended', function () { kader.classList.remove('speelt'); });
  }

  function contact() {
    var form = document.querySelector('[data-contactform]');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fouten = 0;
      form.querySelectorAll('[required]').forEach(function (veld) {
        var wrap = veld.closest('.veld'); var ok = veld.value.trim().length > 1;
        wrap.classList.toggle('mis', !ok); var f = wrap.querySelector('.fout'); if (f) f.hidden = ok; if (!ok) fouten++;
      });
      if (fouten) return;
      var data = {}; new FormData(form).forEach(function (v, k) { data[k] = v; });
      var knop = form.querySelector('button[type="submit"]'); knop.disabled = true;
      fetch('/api/aanvraag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j.ok) throw new Error(j.fout);
          form.querySelector('[data-contact-ok]').hidden = false;
          form.querySelectorAll('input, textarea').forEach(function (v) { v.value = ''; });
          knop.disabled = false;
        })
        .catch(function () {
          knop.disabled = false;
          window.open('https://wa.me/31635627714?text=' + encodeURIComponent('Hoi Hayat, ' + (data.bericht || '') + ' (' + data.naam + ', ' + data.telefoon + ')'), '_blank', 'noopener');
        });
    });
  }

  var rij = document.querySelector('[data-tijden-tabel] [data-dag="' + new Date().getDay() + '"]');
  if (rij) rij.classList.add('vandaag');
  document.querySelectorAll('[data-jaar]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  openstatus(); film(); contact();
})();
