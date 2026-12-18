/* Demomodus voor statische hosting (bijv. GitHub Pages).
   Draait de site zonder server.js, dan beantwoordt dit script de api-aanroepen zelf,
   met dezelfde regels en antwoorden als server.js, zodat boeken, de wachtlijst en het contactformulier
   toch te proberen zijn. Gegevens blijven dan alleen in deze browser (localStorage) en
   worden nergens heen gestuurd. Met server.js erbij gaat alles gewoon naar de echte backend.
   Behandelingen, prijzen en tijden: gelijk houden met _bouw/diensten.json en INSTELLINGEN in server.js. */
(function () {
  'use strict';
  if (typeof window.fetch !== 'function') return;
  var echt = window.fetch.bind(window);
  var OPSLAG = 'bellavie-demo-';

  /* ---------- gegevens van de salon ---------- */
  var AANBETALING = 0.5;
  var AGENDA = { stap: 15, vooruit: 90, minUrenVooraf: 24, gesloten: [] };
  AGENDA.medewerkers = [
    { id: 'hayat', naam: 'Hayat', rol: 'Eigenaar en nagelstyliste', tijden: { 1: ['11:00', '20:00'], 2: ['11:00', '20:00'], 3: ['11:00', '20:00'], 5: ['11:00', '20:00'] } },
    { id: 'collega', naam: 'Collega van Hayat', rol: 'Nagelstyliste', tijden: { 1: ['11:00', '20:00'], 2: ['11:00', '20:00'], 3: ['11:00', '20:00'], 5: ['11:00', '20:00'] } }
  ];
  var SOORTEN = {
    boeking: { prefix: 'BV', status: 'wacht op aanbetaling', verplicht: ['naam', 'telefoon', 'email', 'wie', 'datum', 'tijd', 'diensten'] },
    wachtlijst: { prefix: 'W', status: 'open', verplicht: ['naam', 'telefoon', 'email', 'datum'] },
    aanvraag: { prefix: 'V', status: 'nieuw', verplicht: ['naam', 'telefoon'] }
  };
  var CATEGORIEEN = [
    { id: 'biab', naam: 'BIAB', intro: 'Builder in a bottle: een sterke, natuurlijke gel op je eigen nagel. Groeit mee, breekt niet.', diensten: [
      { id: 'biab-natural', naam: 'BIAB Natural', duur: 90, prijs: 50, soort: 'basis', omschrijving: 'Heb je nog product van een andere salon? Boek dan ook Verwijderen oud product (ander salon gezet).' }
    ] },
    { id: 'polygel', naam: 'Polygel', intro: 'Licht, sterk en te verlengen. Voor wie graag wat meer lengte wil.', diensten: [
      { id: 'polygel-nieuw', naam: 'Nieuwe set polygel', duur: 100, prijs: 55, soort: 'basis', omschrijving: 'Heb je nog product van een andere salon? Boek dan ook Verwijderen oud product (ander salon gezet).' },
      { id: 'polygel-opvullen', naam: 'Opvullen polygel', duur: 100, prijs: 50, soort: 'basis', omschrijving: 'Alleen te boeken als je polygel bij Bellavie is gezet. Kom je van een andere salon? Kies dan Nieuwe set polygel plus Verwijderen oud product (ander salon gezet).' }
    ] },
    { id: 'gelpolish', naam: 'Gelpolish', intro: 'Een kleur die weken mooi blijft, op je natuurlijke nagels of op je set.', diensten: [
      { id: 'gelpolish-natuurlijk', naam: 'Gelpolish op natuurlijke nagels', duur: 90, prijs: 35, soort: 'basis', omschrijving: 'Een langdurige kleur die tot weken mooi blijft.' },
      { id: 'gelpolish-kunst', naam: 'Gelpolish op kunstnagels', duur: 15, prijs: 15, soort: 'extra', omschrijving: 'Gelpolish op kunstnagels (BIAB of polygel) voor een kleurtje.' }
    ] },
    { id: 'manicure', naam: 'Manicure', intro: 'De Russian manicure zit in elke behandeling. Alleen een manicure? Dat kan ook.', diensten: [
      { id: 'russian-manicure', naam: 'Russian manicure', duur: 60, prijs: 30, soort: 'basis', omschrijving: 'Een verzorgde manicure waarbij de nagelriemen grondig en netjes worden behandeld met een elektrische vijl. Bij elke behandeling inbegrepen.' }
    ] },
    { id: 'french', naam: 'French', intro: 'De klassieker: natuurlijke basis met een witte of gekleurde rand.', diensten: [
      { id: 'french', naam: 'French', duur: 15, prijs: 10, soort: 'extra', omschrijving: 'Een klassieke look met een natuurlijke basis en een witte of gekleurde nagelrand. Extra bovenop een nieuwe set of opvulbeurt.' }
    ] },
    { id: 'nailart', naam: 'Nail art', intro: 'Van een enkel hartje tot 3D. Per nagel, dus je kiest zelf hoeveel.', diensten: [
      { id: 'nailart-1', naam: 'Nail art level 1, per nagel', duur: 5, prijs: 1.5, soort: 'pernagel', omschrijving: 'Basic art: dots, lijnen, hartjes.' },
      { id: 'nailart-2', naam: 'Nail art level 2, per nagel', duur: 10, prijs: 2.5, soort: 'pernagel', omschrijving: 'Creative art: bloominggel, marble designs, chrome nail art.' },
      { id: 'nailart-3', naam: 'Nail art level 3, per nagel', duur: 15, prijs: 3.5, soort: 'pernagel', omschrijving: 'Luxury art: 3D nail art, sculpting.' }
    ] },
    { id: 'extra', naam: 'Extra per nagel', intro: 'Kleine details die het afmaken.', diensten: [
      { id: 'sticker', naam: 'Sticker', duur: 1, prijs: 1, soort: 'pernagel' },
      { id: 'goldflakes', naam: 'Goldflakes', duur: 1, prijs: 1, soort: 'pernagel' },
      { id: 'droogbloemetjes', naam: 'Droogbloemetjes', duur: 1, prijs: 1.5, soort: 'pernagel' },
      { id: 'charm', naam: 'Charm', duur: 1, prijs: 2, soort: 'pernagel' },
      { id: 'glitter', naam: 'Glitter', duur: 1, prijs: 2, soort: 'pernagel' },
      { id: 'diamant', naam: 'Diamant', duur: 1, prijs: 2, soort: 'pernagel' },
      { id: 'chrome-parel', naam: 'Parel chrome, hele nagel', duur: 5, prijs: 1.5, soort: 'pernagel' },
      { id: 'chrome-kleur', naam: 'Gekleurde chrome, hele nagel', duur: 15, prijs: 2, soort: 'pernagel' },
      { id: 'nail-foil', naam: 'Nail foil', duur: 15, prijs: 1, soort: 'pernagel' }
    ] },
    { id: 'cateye', naam: 'Cateye', intro: 'Diepe glans met een magneet.', diensten: [
      { id: 'cateye', naam: 'Cateye', duur: 15, prijs: 20, soort: 'extra', omschrijving: 'Een speciale gelpolish waarbij met een magneet een diep en glanzend effect wordt gecre\u00eberd. Extra bovenop een nieuwe set of opvulbeurt (behalve bij gelpolish op natuurlijke nagels).' }
    ] },
    { id: 'babyboom', naam: 'Babyboom', intro: 'Een subtiele overloop, van nude naar wit of in kleur.', diensten: [
      { id: 'babyboom-wit', naam: 'Babyboom, nude naar wit', duur: 20, prijs: 15, soort: 'extra', omschrijving: 'Een subtiele overloop. Extra bovenop een nieuwe set of opvulbeurt.' },
      { id: 'babyboom-kleur', naam: 'Babyboom, gekleurd', duur: 30, prijs: 10, soort: 'extra', omschrijving: 'Een subtiele overloop in kleur. Extra bovenop een nieuwe set of opvulbeurt.' }
    ] },
    { id: 'verlenging', naam: 'Verlenging', intro: 'Alleen mogelijk bij kunstnagels (polygel).', diensten: [
      { id: 'verlenging-s', naam: 'Verlenging small', duur: 15, prijs: 10, soort: 'extra' },
      { id: 'verlenging-m', naam: 'Verlenging medium', duur: 10, prijs: 15, soort: 'extra' },
      { id: 'verlenging-l', naam: 'Verlenging long', duur: 15, prijs: 20, soort: 'extra' }
    ] },
    { id: 'reparatie', naam: 'Reparatie', intro: 'Een losse of beschadigde nagel netjes hersteld.', diensten: [
      { id: 'reparatie', naam: 'Reparatie, per nagel', duur: 5, prijs: 5, soort: 'pernagel', omschrijving: 'Bij 5 nagels of meer geldt dit als een nieuwe set: boek dan die behandeling.' }
    ] },
    { id: 'verwijderen', naam: 'Verwijderen', intro: 'Oud product er eerst netjes af, voordat er een nieuwe set op komt.', diensten: [
      { id: 'verwijderen-eigen', naam: 'Verwijderen oud product, door Bellavie gezet', duur: 40, prijs: 15, soort: 'basis' },
      { id: 'verwijderen-ander', naam: 'Verwijderen oud product, door andere salon gezet', duur: 30, prijs: 20, soort: 'basis' }
    ] }
  ];

  /* ---------- opslag en hulpjes ---------- */
  var geheugen = {};   /* alleen als localStorage niet mag, bijvoorbeeld in een privevenster */
  function lees(soort) {
    if (geheugen[soort]) return JSON.parse(geheugen[soort]);
    try { return JSON.parse(localStorage.getItem(OPSLAG + soort)) || []; } catch (e) { return []; }
  }
  function schrijf(soort, lijst) {
    var tekst = JSON.stringify(lijst);
    try { localStorage.setItem(OPSLAG + soort, tekst); } catch (e) { geheugen[soort] = tekst; }
  }
  function antwoord(status, data) {
    data.demo = true;
    return new Response(JSON.stringify(data), { status: status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
  function fout(status, tekst) { return antwoord(status, { ok: false, fout: tekst }); }
  function twee(n) { return String(n).padStart(2, '0'); }
  function minuten(t) { var p = String(t).split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  function ontsmet(s) { return String(s || '').replace(/[<>]/g, '').trim().slice(0, 1000); }

  /* ---------- agenda ---------- */
  function isoDag(d) { return d.getFullYear() + '-' + twee(d.getMonth() + 1) + '-' + twee(d.getDate()); }
  function geldigeDatum(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T00:00:00').getTime()); }
  function nieuwNummer(soort, lijst) {
    var jaar = new Date().getFullYear(), hoogste = 0;
    lijst.forEach(function (x) { var r = new RegExp('-' + jaar + '-(\\d+)$').exec(x.id || ''); if (r) hoogste = Math.max(hoogste, Number(r[1])); });
    return SOORTEN[soort].prefix + '-' + jaar + '-' + String(hoogste + 1).padStart(4, '0');
  }
  var DIENST = {};
  CATEGORIEEN.forEach(function (c) { c.diensten.forEach(function (d) { DIENST[d.id] = { dienst: d, groep: c.groep }; }); });
  function rond(n) { return Math.round(n * 100) / 100; }
  function medewerker(id) { return AGENDA.medewerkers.find(function (m) { return m.id === id; }); }
  function dagInfo(datum, wie, lijst) {
    var dicht = AGENDA.gesloten.some(function (p) { return datum >= p[0] && datum <= p[1]; });
    var uren = medewerker(wie).tijden[new Date(datum + 'T00:00:00').getDay()];
    var werkdag = !!uren && !dicht;
    var bezet = !werkdag ? [] : lijst.filter(function (b) { return b.datum === datum && b.wie === wie && b.status !== 'geannuleerd'; })
      .map(function (b) { return { van: minuten(b.tijd), tot: minuten(b.tijd) + Number(b.duur || 60) }; });
    return { datum: datum, wie: wie, werkdag: werkdag, gesloten: dicht, open: uren ? uren[0] : null, dicht: uren ? uren[1] : null, bezet: bezet };
  }
  function pastBlok(datum, tijd, duur, wie, lijst) {
    if (!medewerker(wie)) return 'Onbekende medewerker.';
    var info = dagInfo(datum, wie, lijst);
    if (info.gesloten) return 'De salon is die dag gesloten.';
    if (!info.werkdag) return 'Die dag werkt ' + medewerker(wie).naam + ' niet.';
    var van = minuten(tijd), tot = van + duur;
    if (van < minuten(info.open) || tot > minuten(info.dicht)) return 'Die tijd valt buiten de openingstijden.';
    if ((van - minuten(info.open)) % AGENDA.stap !== 0) return 'Kies een tijd op het kwartier.';
    var straks = new Date(datum + 'T' + tijd + ':00').getTime() - Date.now();
    if (straks < AGENDA.minUrenVooraf * 3600000) return 'Die tijd is te dichtbij. Kies een later moment of stuur een berichtje.';
    if (straks > AGENDA.vooruit * 86400000) return 'Zo ver vooruit kun je nog niet boeken.';
    if (info.bezet.some(function (b) { return van < b.tot && tot > b.van; })) return 'Die tijd is inmiddels bezet. Kies een andere tijd of zet je op de wachtlijst.';
    return null;
  }
  /* de gekozen diensten (lijst van {id, aantal}) omzetten in regels, duur en prijs */
  function bereken(keuzes) {
    if (!Array.isArray(keuzes)) return null;
    var regels = [], duur = 0, prijs = 0, basis = 0;
    keuzes.forEach(function (k) {
      var d = k && DIENST[k.id] && DIENST[k.id].dienst;
      if (!d) return;
      var aantal = d.soort === 'pernagel' ? Math.min(10, Math.max(1, Number(k.aantal) || 1)) : 1;
      if (d.soort === 'basis') basis++;
      regels.push({ id: d.id, naam: d.naam, aantal: aantal, duur: d.duur * aantal, prijs: rond(d.prijs * aantal) });
      duur += d.duur * aantal; prijs += d.prijs * aantal;
    });
    if (!regels.length) return null;
    prijs = rond(prijs);
    return { regels: regels, duur: duur, prijs: prijs, basis: basis, aanbetaling: rond(prijs * AANBETALING) };
  }

  /* ---------- antwoorden ---------- */
  function diensten() {
    return antwoord(200, { ok: true, categorieen: CATEGORIEEN, aanbetaling: AANBETALING,
      medewerkers: AGENDA.medewerkers.map(function (m) { return { id: m.id, naam: m.naam, rol: m.rol }; }) });
  }
  function agenda(q) {
    var van = q.get('van'), tot = q.get('tot'), wie = q.get('wie') || AGENDA.medewerkers[0].id;
    if (!geldigeDatum(van) || !geldigeDatum(tot)) return fout(400, 'Ongeldige datum.');
    if (!medewerker(wie)) return fout(400, 'Onbekende medewerker.');
    var lijst = lees('boeking'), dagen = [], d = new Date(van + 'T00:00:00'), eind = new Date(tot + 'T00:00:00'), teller = 0;
    while (d <= eind && teller++ < 120) { dagen.push(dagInfo(isoDag(d), wie, lijst)); d.setDate(d.getDate() + 1); }
    return antwoord(200, { ok: true, agenda: { stap: AGENDA.stap, vooruit: AGENDA.vooruit, minUrenVooraf: AGENDA.minUrenVooraf }, dagen: dagen });
  }
  function nieuw(soort, velden) {
    var item = { id: null, soort: soort, status: SOORTEN[soort].status, ontvangen: new Date().toISOString() }, b;
    Object.keys(velden).forEach(function (k) { item[k] = typeof velden[k] === 'string' ? ontsmet(velden[k]) : velden[k]; });
    var mist = SOORTEN[soort].verplicht.filter(function (v) { return !item[v] || (Array.isArray(item[v]) && !item[v].length); });
    if (mist.length) return antwoord(400, { ok: false, fout: 'Ontbrekend: ' + mist.join(', '), mist: mist });
    if (item.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.email)) return fout(400, 'Controleer je e-mailadres.');
    if (soort === 'boeking') {
      b = bereken(item.diensten);
      if (!b) return fout(400, 'Kies minimaal \u00e9\u00e9n behandeling.');
      if (!b.basis) return fout(400, 'Kies eerst een basisbehandeling (set, opvullen, gelpolish, manicure, verwijderen of reparatie).');
      if (!geldigeDatum(item.datum) || !/^\d{2}:\d{2}$/.test(item.tijd)) return fout(400, 'Ongeldige datum of tijd.');
      if (!item.akkoord) return fout(400, 'Ga akkoord met de algemene voorwaarden.');
      var probleem = pastBlok(item.datum, item.tijd, b.duur, item.wie, lees('boeking'));
      if (probleem) return fout(409, probleem);
      item.regels = b.regels; item.duur = b.duur; item.prijs = b.prijs; item.aanbetaling = b.aanbetaling; item.wieNaam = medewerker(item.wie).naam;
      delete item.diensten;
    }
    if (soort === 'wachtlijst') {
      if (!geldigeDatum(item.datum)) return fout(400, 'Ongeldige datum.');
      b = bereken(item.diensten);
      if (b) { item.regels = b.regels; item.duur = b.duur; item.prijs = b.prijs; delete item.diensten; }
      if (item.wie && medewerker(item.wie)) item.wieNaam = medewerker(item.wie).naam;
    }
    var lijst = lees(soort);
    item.id = nieuwNummer(soort, lijst);
    lijst.unshift(item); schrijf(soort, lijst);
    return antwoord(201, { ok: true, id: item.id, status: item.status, item: { datum: item.datum, tijd: item.tijd, duur: item.duur, prijs: item.prijs, aanbetaling: item.aanbetaling, wieNaam: item.wieNaam, regels: item.regels } });
  }
  function betaling(velden) {
    if (!velden.id) return fout(400, 'Geen boeking.');
    var lijst = lees('boeking'), item = lijst.find(function (x) { return x.id === velden.id; });
    if (!item) return fout(404, 'Boeking niet gevonden.');
    if (item.status === 'wacht op aanbetaling') {
      item.status = 'bevestigd';
      item.betaling = { wijze: ontsmet(velden.wijze || 'iDEAL'), bank: ontsmet(velden.bank || ''), bedrag: item.aanbetaling, demo: true, betaald: new Date().toISOString() };
      schrijf('boeking', lijst);
    }
    return antwoord(200, { ok: true, id: item.id, status: item.status, betaling: item.betaling });
  }

  function nep(pad, methode, q, velden) {
    if (pad === 'diensten' && methode === 'GET') return diensten();
    if (pad === 'agenda' && methode === 'GET') return agenda(q);
    if (pad === 'betaling' && methode === 'POST') return betaling(velden);
    if (SOORTEN[pad] && methode === 'POST') return nieuw(pad, velden);
    return antwoord(404, { ok: false, fout: 'Onbekende soort' });
  }

  /* ---------- fetch: alleen /api/ opvangen, en alleen als er geen server antwoordt ---------- */
  window.fetch = function (invoer, opties) {
    var url = typeof invoer === 'string' ? invoer : (invoer && (invoer.url || invoer.href)) || '';
    if (!/^\/?api\//.test(url.replace(location.origin, ''))) return echt(invoer, opties);
    function demo() {
      var u = new URL(url, location.href), velden = {};
      try { velden = JSON.parse((opties && opties.body) || '{}') || {}; } catch (e) { velden = {}; }
      return nep(u.pathname.replace(/^.*?\/api\//, ''), ((opties && opties.method) || 'GET').toUpperCase(), u.searchParams, velden);
    }
    return echt(invoer, opties).then(function (r) {
      var type = r.headers.get('content-type') || '';
      return type.indexOf('application/json') === -1 ? demo() : r;
    }, demo);
  };
})();
