/* Boekingssysteem Bellavie Nails, powered by Mettafel.
   Stappen: behandelingen (basis plus extra's, per nagel met aantal), medewerker, dag en tijd (of wachtlijst),
   gegevens, aanbetaling (demo), bevestiging. Fail-open: zonder script staat er een WhatsApp-knop. */
(function () {
  'use strict';
  var wortel = document.querySelector('[data-boeken]');
  if (!wortel || typeof fetch !== 'function') return;

  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  var $ = function (s, r) { return (r || wortel).querySelector(s); };
  var toMin = function (t) { var p = t.split(':'); return Number(p[0]) * 60 + Number(p[1]); };
  var iso24 = function (m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  var mooi = function (m) { return Math.floor(m / 60) + '.' + String(m % 60).padStart(2, '0'); };
  var euro = function (n) { return '€ ' + Number(n).toFixed(2).replace('.', ','); };
  var isoDag = function (d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  var mooiDatum = function (iso) { var d = new Date(iso + 'T00:00:00'); return DAGEN[d.getDay()] + ' ' + d.getDate() + ' ' + MAANDEN[d.getMonth()]; };
  var duurTekst = function (m) { return m >= 60 ? Math.floor(m / 60) + ' u' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; };

  var staat = { cats: [], dienst: {}, keuzes: {}, wie: 'hayat', datum: null, tijd: null, wachtlijst: false, agenda: null, dagen: {}, maand: new Date(), boekingId: null, aanbetalingPct: .5, tab: null };
  staat.maand.setDate(1);

  var elTabs = $('[data-tabs]'), elLijst = $('[data-dienstlijst]'), elKalender = $('[data-kalender]'), elTijdblok = $('[data-tijdblok]'), elTijden = $('[data-tijden]');
  var elWacht = $('[data-wachtlijst]'), elWachtAan = $('[data-wachtlijst-aan]'), elSamen = $('[data-samenvatting]'), form = $('[data-boekform]'), melding = $('[data-melding]');
  var elBetaal = $('[data-betaal]');

  function toon(tekst) { melding.textContent = tekst; melding.hidden = !tekst; if (tekst) melding.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

  /* ---------- stap 1: behandelingen ---------- */
  function laadDiensten() {
    return fetch('/api/diensten').then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error();
      staat.cats = j.categorieen; staat.aanbetalingPct = j.aanbetaling || .5;
      j.categorieen.forEach(function (c) { c.diensten.forEach(function (d) { staat.dienst[d.id] = d; }); });
      staat.tab = j.categorieen[0].id;
      var vooraf = new URLSearchParams(location.search).get('dienst');
      if (vooraf && staat.dienst[vooraf]) { staat.keuzes[vooraf] = 1; staat.tab = j.categorieen.find(function (c) { return c.diensten.some(function (d) { return d.id === vooraf; }); }).id; }
      tekenTabs(); tekenLijst();
    }).catch(function () { toon('De behandelingen konden niet laden. Stuur een WhatsApp naar 06 35627714, dan plant Hayat het in.'); });
  }
  function aantalIn(cat) { return cat.diensten.filter(function (d) { return staat.keuzes[d.id]; }).length; }
  function tekenTabs() {
    elTabs.innerHTML = staat.cats.map(function (c) {
      var n = aantalIn(c);
      return '<button type="button" role="tab" data-tab="' + c.id + '" class="' + (c.id === staat.tab ? 'actief' : '') + '" aria-selected="' + (c.id === staat.tab) + '">' + c.naam + (n ? '<span class="n">' + n + '</span>' : '') + '</button>';
    }).join('');
  }
  function tekenLijst() {
    var cat = staat.cats.find(function (c) { return c.id === staat.tab; });
    if (!cat) return;
    var html = '<p class="hint">' + (cat.intro || '') + '</p>';
    html += cat.diensten.map(function (d) {
      var aan = !!staat.keuzes[d.id];
      var soort = d.soort === 'basis' ? 'basis' : d.soort === 'pernagel' ? 'per nagel' : 'extra';
      var input = '<input type="checkbox" data-dienst="' + d.id + '"' + (aan ? ' checked' : '') + ' aria-label="' + d.naam + '">';
      var teller = d.soort === 'pernagel' && aan ? '<span class="teller"><button type="button" data-min="' + d.id + '" aria-label="Eén nagel minder">−</button><output>' + staat.keuzes[d.id] + ' nagel' + (staat.keuzes[d.id] > 1 ? 's' : '') + '</output><button type="button" data-plus="' + d.id + '" aria-label="Eén nagel meer">+</button></span>' : '';
      return '<label class="kies ' + (aan ? 'aan' : '') + '">' + input + '<span><span class="naam">' + d.naam + '</span> <small class="dim">· ' + soort + '</small></span><span class="rechts"><b>' + euro(d.prijs) + '</b><small>' + d.duur + ' min' + (d.soort === 'pernagel' ? ' per nagel' : '') + '</small></span>' + (d.omschrijving ? '<span class="om">' + d.omschrijving + '</span>' : '') + teller + '</label>';
    }).join('');
    elLijst.innerHTML = html;
  }
  elTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b) return; staat.tab = b.dataset.tab; tekenTabs(); tekenLijst(); });
  elLijst.addEventListener('change', function (e) {
    var inp = e.target.closest('[data-dienst]'); if (!inp) return;
    var d = staat.dienst[inp.dataset.dienst];
    if (inp.checked) {
      /* één basisbehandeling tegelijk, behalve verwijderen erbij */
      if (d.soort === 'basis' && d.id.indexOf('verwijderen') === -1) {
        Object.keys(staat.keuzes).forEach(function (id) { var x = staat.dienst[id]; if (x.soort === 'basis' && x.id.indexOf('verwijderen') === -1) delete staat.keuzes[id]; });
      }
      staat.keuzes[d.id] = 1;
    } else delete staat.keuzes[d.id];
    staat.tijd = null; tekenTabs(); tekenLijst(); tekenKalender(); tekenTijden(); herteken();
  });
  elLijst.addEventListener('click', function (e) {
    var plus = e.target.closest('[data-plus]'), min = e.target.closest('[data-min]');
    if (plus) { e.preventDefault(); staat.keuzes[plus.dataset.plus] = Math.min(10, (staat.keuzes[plus.dataset.plus] || 1) + 1); staat.tijd = null; tekenLijst(); tekenKalender(); tekenTijden(); herteken(); }
    if (min) { e.preventDefault(); var id = min.dataset.min; staat.keuzes[id] = Math.max(1, (staat.keuzes[id] || 1) - 1); staat.tijd = null; tekenLijst(); tekenKalender(); tekenTijden(); herteken(); }
  });

  function totalen() {
    var duur = 0, prijs = 0, basis = 0, regels = [];
    Object.keys(staat.keuzes).forEach(function (id) {
      var d = staat.dienst[id], n = staat.keuzes[id];
      if (d.soort === 'basis') basis++;
      duur += d.duur * n; prijs += d.prijs * n;
      regels.push({ naam: d.naam, aantal: n, prijs: d.prijs * n });
    });
    return { duur: duur, prijs: Math.round(prijs * 100) / 100, basis: basis, regels: regels, aanbetaling: Math.round(prijs * staat.aanbetalingPct * 100) / 100 };
  }

  /* ---------- stap 2: medewerker ---------- */
  $('[data-wie-keuze]').addEventListener('change', function (e) { if (e.target.name === 'wie') { staat.wie = e.target.value; staat.tijd = null; staat.dagen = {}; laadMaand().then(function () { tekenKalender(); tekenTijden(); herteken(); }); } });

  /* ---------- stap 3: agenda ---------- */
  function laadMaand() {
    var m = staat.maand;
    var van = new Date(m.getFullYear(), m.getMonth(), 1), tot = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    return fetch('/api/agenda?van=' + isoDag(van) + '&tot=' + isoDag(tot) + '&wie=' + staat.wie).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error();
      staat.agenda = j.agenda; j.dagen.forEach(function (d) { staat.dagen[d.datum] = d; });
    }).catch(function () { toon('De agenda is even niet bereikbaar. App 06 35627714, dan plannen we het samen in.'); });
  }
  function vrijeTijden(dag) {
    var t = totalen();
    if (!dag || !dag.werkdag || !t.duur || !staat.agenda) return [];
    var start = toMin(dag.open), eind = toMin(dag.dicht), nu = Date.now(), uit = [];
    for (var m = start; m + t.duur <= eind; m += staat.agenda.stap) {
      var ms = new Date(dag.datum + 'T' + iso24(m) + ':00').getTime();
      if (ms - nu < staat.agenda.minUrenVooraf * 3600000 || ms - nu > staat.agenda.vooruit * 86400000) continue;
      if (dag.bezet.every(function (b) { return m >= b.tot || m + t.duur <= b.van; })) uit.push(m);
    }
    return uit;
  }
  function tekenKalender() {
    var m = staat.maand, jaar = m.getFullYear(), maand = m.getMonth();
    var vandaag = new Date(); vandaag.setHours(0, 0, 0, 0);
    var offset = (new Date(jaar, maand, 1).getDay() + 6) % 7, aantal = new Date(jaar, maand + 1, 0).getDate();
    var heeftDienst = totalen().duur > 0;
    var html = '<div class="maandkop"><button type="button" data-vorige aria-label="Vorige maand"' + (maand === vandaag.getMonth() && jaar === vandaag.getFullYear() ? ' disabled' : '') + '><svg class="ico" style="rotate:180deg"><use href="assets/iconen.svg#i-pijl"/></svg></button><h3>' + MAANDEN[maand] + ' ' + jaar + '</h3><button type="button" data-volgende aria-label="Volgende maand"><svg class="ico"><use href="assets/iconen.svg#i-pijl"/></svg></button></div>';
    html += '<div class="dagnamen"><span>ma</span><span>di</span><span>wo</span><span>do</span><span>vr</span><span>za</span><span>zo</span></div><div class="dagen">';
    for (var i = 0; i < offset; i++) html += '<span class="dag leeg"></span>';
    for (var d = 1; d <= aantal; d++) {
      var datum = isoDag(new Date(jaar, maand, d)), info = staat.dagen[datum], klas = 'dag', label = '', uit = false;
      if (new Date(jaar, maand, d) < vandaag || !info || !info.werkdag) { klas += ' dicht'; label = 'gesloten'; uit = true; }
      else if (!heeftDienst) { klas += ' vol'; label = 'kies eerst een behandeling'; uit = true; }
      else if (vrijeTijden(info).length) { klas += ' vrij'; label = 'vrije plekken'; }
      else { klas += ' vol'; label = 'vol, wachtlijst mogelijk'; }
      if (datum === staat.datum) klas += ' gekozen';
      html += '<button type="button" class="' + klas + '" data-datum="' + datum + '" aria-label="' + DAGEN[new Date(jaar, maand, d).getDay()] + ' ' + d + ' ' + MAANDEN[maand] + ', ' + label + '"' + (uit ? ' disabled' : '') + '>' + d + '</button>';
    }
    html += '</div><div class="legenda"><span><i style="background:var(--cta)"></i> vrije plekken</span><span><i style="background:var(--papier-2);box-shadow:0 0 0 1px var(--lijn)"></i> vol (wachtlijst mogelijk)</span><span><i style="box-shadow:0 0 0 1px var(--lijn)"></i> gesloten</span></div>';
    if (!heeftDienst) html += '<p class="hint">Kies eerst een behandeling, dan zie je op welke dagen die nog past.</p>';
    elKalender.innerHTML = html;
  }
  elKalender.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-vorige')) { staat.maand.setMonth(staat.maand.getMonth() - 1); laadMaand().then(tekenKalender); return; }
    if (b.hasAttribute('data-volgende')) { staat.maand.setMonth(staat.maand.getMonth() + 1); laadMaand().then(tekenKalender); return; }
    if (b.dataset.datum && !b.disabled) {
      staat.datum = b.dataset.datum; staat.tijd = null; staat.wachtlijst = false; elWachtAan.checked = false;
      tekenKalender(); tekenTijden(); herteken();
      elTijdblok.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  function tekenTijden() {
    if (!staat.datum) { elTijdblok.hidden = true; elWacht.hidden = true; return; }
    var dag = staat.dagen[staat.datum], tijden = vrijeTijden(dag), t = totalen();
    elTijdblok.hidden = false;
    $('[data-tijd-kop]').textContent = tijden.length ? 'Kies een begintijd op ' + mooiDatum(staat.datum) : mooiDatum(staat.datum) + ' is vol';
    elTijden.innerHTML = tijden.length ? tijden.map(function (m) {
      return '<button type="button" data-tijd="' + iso24(m) + '" class="' + (iso24(m) === staat.tijd ? 'gekozen' : '') + '" aria-label="Begin ' + mooi(m) + ', klaar om ' + mooi(m + t.duur) + '">' + mooi(m) + '</button>';
    }).join('') : '<p class="geen">Op deze dag is er geen plek meer voor deze behandeling bij ' + (staat.wie === 'hayat' ? 'Hayat' : 'de collega van Hayat') + '. Kies een andere dag of medewerker, of zet je op de wachtlijst.</p>';
    elWacht.hidden = false;
    $('h3', elWacht).textContent = tijden.length ? 'Liever een tijd die bezet is? Zet je op de wachtlijst' : 'Zet je op de wachtlijst voor ' + mooiDatum(staat.datum);
  }
  elTijden.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tijd]'); if (!b) return;
    staat.tijd = b.dataset.tijd; staat.wachtlijst = false; elWachtAan.checked = false;
    tekenTijden(); herteken();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  elWachtAan.addEventListener('change', function () { staat.wachtlijst = elWachtAan.checked; if (staat.wachtlijst) { staat.tijd = null; tekenTijden(); } herteken(); });

  /* ---------- samenvatting ---------- */
  function herteken() {
    var t = totalen();
    $('[data-s-regels]', elSamen).innerHTML = t.regels.length ? t.regels.map(function (r) { return '<li><span>' + (r.aantal > 1 ? r.aantal + '× ' : '') + r.naam + '</span><span>' + euro(r.prijs) + '</span></li>'; }).join('') : '<li class="leeg">Nog geen behandeling gekozen</li>';
    $('[data-s-wie]', elSamen).textContent = staat.wie === 'hayat' ? 'Hayat' : 'Collega van Hayat';
    $('[data-s-wanneer]', elSamen).textContent = staat.wachtlijst && staat.datum ? 'Wachtlijst ' + mooiDatum(staat.datum) : staat.datum && staat.tijd ? mooiDatum(staat.datum) + ', ' + mooi(toMin(staat.tijd)) + ' uur' : staat.datum ? mooiDatum(staat.datum) + ', kies een tijd' : 'Kies een dag en tijd';
    $('[data-s-duur]', elSamen).textContent = duurTekst(t.duur);
    $('[data-s-totaal]', elSamen).textContent = euro(t.prijs);
    $('[data-s-aanbetaling]', elSamen).textContent = euro(t.aanbetaling);
    var knop = $('[data-s-knop]', elSamen);
    var klaar = t.basis > 0 && staat.datum && (staat.tijd || staat.wachtlijst);
    knop.disabled = !klaar;
    knop.textContent = !t.regels.length ? 'Kies eerst een behandeling' : !t.basis ? 'Kies ook een basisbehandeling' : !staat.datum ? 'Kies een dag' : !(staat.tijd || staat.wachtlijst) ? 'Kies een tijd of de wachtlijst' : staat.wachtlijst ? 'Zet me op de wachtlijst' : 'Vul je gegevens in';
    $('[data-verstuur]').textContent = staat.wachtlijst ? 'Zet me op de wachtlijst' : 'Naar de aanbetaling';
    $('[data-betaal-bedrag]').textContent = euro(t.aanbetaling);
    var akkoordRij = $('[data-akkoord]').closest('label'); akkoordRij.style.display = staat.wachtlijst ? 'none' : '';
  }
  $('[data-s-knop]', elSamen).addEventListener('click', function () { form.scrollIntoView({ behavior: 'smooth' }); var n = form.querySelector('input[name="naam"]'); if (n) n.focus(); });

  /* ---------- stap 4: gegevens ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault(); toon('');
    var fouten = 0;
    form.querySelectorAll('input[required]:not([type="checkbox"])').forEach(function (veld) {
      var wrap = veld.closest('.veld');
      var ok = veld.value.trim().length > 1 && (veld.type !== 'email' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(veld.value));
      wrap.classList.toggle('mis', !ok); var f = wrap.querySelector('.fout'); if (f) f.hidden = ok; if (!ok) fouten++;
    });
    var akkoord = $('[data-akkoord]');
    if (!staat.wachtlijst && !akkoord.checked) { $('[data-akkoord-fout]').hidden = false; fouten++; } else $('[data-akkoord-fout]').hidden = true;
    if (fouten) return;
    var t = totalen();
    if (!t.basis || !staat.datum || !(staat.tijd || staat.wachtlijst)) { toon('Kies eerst een behandeling, een dag en een tijd (of de wachtlijst).'); return; }
    var data = { wie: staat.wie, datum: staat.datum, diensten: Object.keys(staat.keuzes).map(function (id) { return { id: id, aantal: staat.keuzes[id] }; }) };
    new FormData(form).forEach(function (v, k) { data[k] = v; });
    var knop = $('[data-verstuur]'); knop.disabled = true; knop.textContent = 'Even geduld...';
    if (staat.wachtlijst) {
      var vk = wortel.querySelector('input[name="voorkeur"]:checked'); data.voorkeur = vk ? vk.value : 'maakt niet uit';
      fetch('/api/wachtlijst', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.ok) throw new Error(j.fout); toonBevestiging(j, true); })
        .catch(function (err) { toon(err.message || 'Er ging iets mis. Probeer het nog eens of app ons.'); knop.disabled = false; herteken(); });
      return;
    }
    data.tijd = staat.tijd; data.akkoord = 'ja';
    fetch('/api/boeking', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { throw new Error(j.fout || 'Er ging iets mis.'); }
        staat.boekingId = j.id; staat.boeking = j.item;
        knop.disabled = false; herteken();
        elBetaal.hidden = false; elBetaal.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (err) {
        toon(err.message); knop.disabled = false; herteken();
        if (/bezet/.test(err.message)) laadMaand().then(function () { tekenKalender(); tekenTijden(); });
      });
  });

  /* ---------- stap 5: aanbetaling (demo) ---------- */
  $('[data-betaal-knop]').addEventListener('click', function () {
    if (!staat.boekingId) return;
    var bank = wortel.querySelector('input[name="bank"]:checked');
    var knop = $('[data-betaal-knop]'); knop.disabled = true; $('[data-betaal-bezig]').hidden = false;
    setTimeout(function () {
      fetch('/api/betaling', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: staat.boekingId, wijze: 'iDEAL', bank: bank ? bank.value : '' }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.ok) throw new Error(j.fout); toonBevestiging({ id: staat.boekingId, item: staat.boeking }, false); })
        .catch(function (err) { toon(err.message || 'De betaling lukte niet. Probeer het nog eens.'); knop.disabled = false; $('[data-betaal-bezig]').hidden = true; });
    }, 1800);
  });

  function toonBevestiging(j, wachtlijst) {
    var bev = $('[data-bevestiging]'), t = totalen();
    $('[data-b-titel]', bev).textContent = wachtlijst ? 'Je staat op de wachtlijst' : 'Je afspraak staat vast';
    $('[data-b-intro]', bev).textContent = wachtlijst
      ? 'Nummer ' + j.id + '. Komt er op ' + mooiDatum(staat.datum) + ' een plek vrij, dan mail en app ' + (staat.wie === 'hayat' ? 'Hayat' : 'de salon') + ' je als eerste. Je betaalt pas zodra de afspraak echt staat.'
      : 'Nummer ' + j.id + '. Je aanbetaling van ' + euro(t.aanbetaling) + ' is ontvangen. Je krijgt een bevestiging per mail met een link om te verplaatsen (gratis tot 24 uur vooraf).';
    $('[data-b-wanneer]', bev).textContent = wachtlijst ? 'Wachtlijst ' + mooiDatum(staat.datum) : mooiDatum(staat.datum) + ', ' + mooi(toMin(staat.tijd)) + ' tot ' + mooi(toMin(staat.tijd) + t.duur) + ' uur';
    $('[data-b-wie]', bev).textContent = 'Bij ' + (staat.wie === 'hayat' ? 'Hayat' : 'de collega van Hayat') + ', Regenboog 113 in Elst';
    $('[data-b-regels]', bev).textContent = t.regels.map(function (r) { return (r.aantal > 1 ? r.aantal + '× ' : '') + r.naam; }).join(', ');
    $('[data-b-bedrag]', bev).textContent = 'Totaal ' + euro(t.prijs) + (wachtlijst ? '' : ', nog te betalen in de salon: ' + euro(t.prijs - t.aanbetaling));
    var a = $('[data-b-ics]', bev);
    if (wachtlijst) a.hidden = true;
    else {
      var stamp = function (iso, m) { return iso.replace(/-/g, '') + 'T' + iso24(m).replace(':', '') + '00'; };
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bellavie Nails//Boeken//NL', 'BEGIN:VEVENT', 'UID:' + j.id + '@bellavienails.nl',
        'DTSTART;TZID=Europe/Amsterdam:' + stamp(staat.datum, toMin(staat.tijd)), 'DTEND;TZID=Europe/Amsterdam:' + stamp(staat.datum, toMin(staat.tijd) + t.duur),
        'SUMMARY:Bellavie Nails: ' + t.regels[0].naam, 'LOCATION:Regenboog 113\\, 6661 PM Elst', 'DESCRIPTION:Afspraak ' + j.id + '. Verplaatsen kan gratis tot 24 uur vooraf.', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); a.download = 'bellavie-' + staat.datum + '.ics';
    }
    $('[data-boek-stappen]').hidden = true; bev.hidden = false; bev.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- start ---------- */
  laadDiensten().then(laadMaand).then(function () { tekenKalender(); herteken(); });
})();
