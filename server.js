/* Bellavie Nails: statische site plus eigen boekingssysteem, powered by Mettafel.
   Geen dependencies. Vervangt Salonized.

   Routes:
     GET  /...                                  statische bestanden
     GET  /api/diensten                         de behandelingen (uit _bouw/diensten.json)
     GET  /api/agenda?van=&tot=&wie=            bezette blokken per dag per medewerker (zonder persoonsgegevens)
     POST /api/boeking                          nieuwe afspraak (status: wacht op aanbetaling)
     POST /api/betaling                         (demo) aanbetaling afronden: {id} -> status bevestigd
     POST /api/wachtlijst                       inschrijving wachtlijst
     POST /api/aanvraag                         contactformulier
     GET  /api/<soort>?token=                   lijst voor beheer
     POST /api/<soort>/<id>/status              status wijzigen
     GET  /beheer?token=                        beheerpagina met dagagenda per medewerker

   Omgeving: PORT, BEHEER_TOKEN (verplicht in productie), MELDING_URL (optioneel webhook).
   Betalen is nu een demo-flow. Echte iDEAL: koppel Mollie of Stripe in apiBetaling en verwerk de webhook. */

'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const INSTELLINGEN = {
  bedrijf: 'Bellavie Nails',
  poort: Number(process.env.PORT) || 8142,
  root: __dirname,
  beheerToken: process.env.BEHEER_TOKEN || 'bellavie',
  meldingUrl: process.env.MELDING_URL || '',
  maxBody: 512 * 1024,
  aanbetaling: 0.5,                     /* 50% van de behandeling, zoals in de voorwaarden */
  agenda: {
    stap: 15,
    vooruit: 90,
    minUrenVooraf: 24,
    gesloten: [],                       /* vakantie: [['2026-12-24', '2027-01-02']] */
    medewerkers: [
      { id: 'hayat', naam: 'Hayat', rol: 'Eigenaar en nagelstyliste', tijden: { 1: ['11:00', '20:00'], 2: ['11:00', '20:00'], 3: ['11:00', '20:00'], 5: ['11:00', '20:00'] } },
      { id: 'collega', naam: 'Collega van Hayat', rol: 'Nagelstyliste', tijden: { 1: ['11:00', '20:00'], 2: ['11:00', '20:00'], 3: ['11:00', '20:00'], 5: ['11:00', '20:00'] } },
    ],
  },
  soorten: {
    boeking:   { prefix: 'BV', verplicht: ['naam', 'telefoon', 'email', 'wie', 'datum', 'tijd', 'diensten'], statussen: ['wacht op aanbetaling', 'bevestigd', 'afgerond', 'geannuleerd', 'no-show'] },
    wachtlijst:{ prefix: 'W',  verplicht: ['naam', 'telefoon', 'email', 'datum'], statussen: ['open', 'benaderd', 'ingepland', 'vervallen'] },
    aanvraag:  { prefix: 'V',  verplicht: ['naam', 'telefoon'], statussen: ['nieuw', 'beantwoord', 'afgerond'] },
  },
};

/* ---------- diensten ---------- */
const DIENSTEN = JSON.parse(fs.readFileSync(path.join(INSTELLINGEN.root, '_bouw', 'diensten.json'), 'utf8'));
const dienstMap = {};
for (const c of DIENSTEN.categorieen) for (const d of c.diensten) dienstMap[d.id] = { ...d, categorie: c.naam };

/* ---------- opslag ---------- */
const dataMap = path.join(INSTELLINGEN.root, '_data');
fs.mkdirSync(dataMap, { recursive: true });
function lees(soort) { try { return JSON.parse(fs.readFileSync(path.join(dataMap, soort + '.json'), 'utf8')); } catch { return []; } }
function schrijf(soort, lijst) {
  const f = path.join(dataMap, soort + '.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify(lijst, null, 2));
  fs.renameSync(f + '.tmp', f);
}
function nieuwNummer(soort, lijst) {
  const jaar = new Date().getFullYear();
  const n = lijst.filter((x) => x.id && x.id.includes('-' + jaar + '-')).length + 1;
  return `${INSTELLINGEN.soorten[soort].prefix}-${jaar}-${String(n).padStart(4, '0')}`;
}

/* ---------- hulpjes ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const ontsmet = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 1000);
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function tokenOk(req) { const u = new URL(req.url, 'http://x'); const t = u.searchParams.get('token') || req.headers['x-beheer-token'] || ''; return t && t === INSTELLINGEN.beheerToken; }
function leesBody(req) {
  return new Promise((ok, fout) => {
    const delen = []; let grootte = 0;
    req.on('data', (d) => { grootte += d.length; if (grootte > INSTELLINGEN.maxBody) { fout(new Error('te groot')); req.destroy(); } else delen.push(d); });
    req.on('end', () => ok(Buffer.concat(delen)));
    req.on('error', fout);
  });
}
async function leesJson(req) { try { return JSON.parse((await leesBody(req)).toString('utf8') || '{}'); } catch { return null; } }
async function meld(soort, item) {
  if (!INSTELLINGEN.meldingUrl || typeof fetch !== 'function') return;
  try { await fetch(INSTELLINGEN.meldingUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bedrijf: INSTELLINGEN.bedrijf, soort, item }) }); }
  catch (e) { console.error('Melding mislukt:', e.message); }
}

/* ---------- agenda ---------- */
const minuten = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const isoDag = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const geldigeDatum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00').getTime());
const medewerker = (id) => INSTELLINGEN.agenda.medewerkers.find((m) => m.id === id);

function bezet(datum, wie, lijst) {
  return lijst
    .filter((b) => b.datum === datum && b.wie === wie && b.status !== 'geannuleerd')
    .map((b) => ({ van: minuten(b.tijd), tot: minuten(b.tijd) + Number(b.duur || 60) }));
}
function dagInfo(datum, wie, lijst) {
  const a = INSTELLINGEN.agenda;
  const m = medewerker(wie);
  const d = new Date(datum + 'T00:00:00');
  const dicht = (a.gesloten || []).some(([v, t]) => datum >= v && datum <= t);
  const uren = m && m.tijden[d.getDay()];
  const werkdag = !!uren && !dicht;
  return { datum, wie, werkdag, gesloten: dicht, open: uren ? uren[0] : null, dicht: uren ? uren[1] : null, bezet: werkdag ? bezet(datum, wie, lijst) : [] };
}
function pastBlok(datum, tijd, duur, wie, lijst) {
  const a = INSTELLINGEN.agenda;
  const info = dagInfo(datum, wie, lijst);
  if (!medewerker(wie)) return 'Onbekende medewerker.';
  if (info.gesloten) return 'De salon is die dag gesloten.';
  if (!info.werkdag) return 'Die dag werkt ' + medewerker(wie).naam + ' niet.';
  const van = minuten(tijd), tot = van + duur;
  if (van < minuten(info.open) || tot > minuten(info.dicht)) return 'Die tijd valt buiten de openingstijden.';
  if ((van - minuten(info.open)) % a.stap !== 0) return 'Kies een tijd op het kwartier.';
  const startMs = new Date(datum + 'T' + tijd + ':00').getTime();
  if (startMs - Date.now() < a.minUrenVooraf * 3600000) return 'Die tijd is te dichtbij. Kies een later moment of stuur een berichtje.';
  if (startMs - Date.now() > a.vooruit * 86400000) return 'Zo ver vooruit kun je nog niet boeken.';
  if (info.bezet.some((b) => van < b.tot && tot > b.van)) return 'Die tijd is inmiddels bezet. Kies een andere tijd of zet je op de wachtlijst.';
  return null;
}

/* de gekozen diensten (array van {id, aantal}) omzetten in regels, duur en prijs */
function bereken(keuzes) {
  if (!Array.isArray(keuzes) || !keuzes.length) return null;
  const regels = []; let duur = 0, prijs = 0, basis = 0;
  for (const k of keuzes) {
    const d = dienstMap[k.id];
    if (!d) continue;
    const aantal = d.soort === 'pernagel' ? Math.min(10, Math.max(1, Number(k.aantal) || 1)) : 1;
    if (d.soort === 'basis') basis++;
    regels.push({ id: d.id, naam: d.naam, aantal, duur: d.duur * aantal, prijs: Math.round(d.prijs * aantal * 100) / 100 });
    duur += d.duur * aantal; prijs += d.prijs * aantal;
  }
  if (!regels.length) return null;
  prijs = Math.round(prijs * 100) / 100;
  return { regels, duur, prijs, basis, aanbetaling: Math.round(prijs * INSTELLINGEN.aanbetaling * 100) / 100 };
}

/* ---------- API ---------- */
function apiDiensten(req, res) { json(res, 200, { ok: true, ...DIENSTEN, aanbetaling: INSTELLINGEN.aanbetaling, medewerkers: INSTELLINGEN.agenda.medewerkers.map((m) => ({ id: m.id, naam: m.naam, rol: m.rol })) }); }

function apiAgenda(req, res) {
  const u = new URL(req.url, 'http://x');
  const van = u.searchParams.get('van'), tot = u.searchParams.get('tot'), wie = u.searchParams.get('wie') || 'hayat';
  if (!geldigeDatum(van) || !geldigeDatum(tot)) return json(res, 400, { ok: false, fout: 'Ongeldige datum.' });
  if (!medewerker(wie)) return json(res, 400, { ok: false, fout: 'Onbekende medewerker.' });
  const lijst = lees('boeking');
  const dagen = []; const d = new Date(van + 'T00:00:00'); const eind = new Date(tot + 'T00:00:00'); let teller = 0;
  while (d <= eind && teller++ < 120) { dagen.push(dagInfo(isoDag(d), wie, lijst)); d.setDate(d.getDate() + 1); }
  json(res, 200, { ok: true, agenda: { stap: INSTELLINGEN.agenda.stap, vooruit: INSTELLINGEN.agenda.vooruit, minUrenVooraf: INSTELLINGEN.agenda.minUrenVooraf }, dagen });
}

async function apiNieuw(req, res, soort) {
  const cfg = INSTELLINGEN.soorten[soort];
  if (!cfg) return json(res, 404, { ok: false, fout: 'Onbekende soort' });
  const velden = await leesJson(req);
  if (!velden) return json(res, 400, { ok: false, fout: 'Ongeldige inhoud.' });
  const item = { id: null, soort, status: cfg.statussen[0], ontvangen: new Date().toISOString() };
  for (const [k, v] of Object.entries(velden)) item[k] = typeof v === 'string' ? ontsmet(v) : v;
  const mist = cfg.verplicht.filter((v) => !item[v] || (Array.isArray(item[v]) && !item[v].length));
  if (mist.length) return json(res, 400, { ok: false, fout: 'Ontbrekend: ' + mist.join(', '), mist });
  if (item.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.email)) return json(res, 400, { ok: false, fout: 'Controleer je e-mailadres.' });

  if (soort === 'boeking') {
    const b = bereken(item.diensten);
    if (!b) return json(res, 400, { ok: false, fout: 'Kies minimaal één behandeling.' });
    if (!b.basis) return json(res, 400, { ok: false, fout: 'Kies eerst een basisbehandeling (set, opvullen, gelpolish, manicure, verwijderen of reparatie).' });
    if (!geldigeDatum(item.datum) || !/^\d{2}:\d{2}$/.test(item.tijd)) return json(res, 400, { ok: false, fout: 'Ongeldige datum of tijd.' });
    if (!item.akkoord) return json(res, 400, { ok: false, fout: 'Ga akkoord met de algemene voorwaarden.' });
    const probleem = pastBlok(item.datum, item.tijd, b.duur, item.wie, lees('boeking'));
    if (probleem) return json(res, 409, { ok: false, fout: probleem });
    Object.assign(item, { regels: b.regels, duur: b.duur, prijs: b.prijs, aanbetaling: b.aanbetaling, wieNaam: medewerker(item.wie).naam });
    delete item.diensten;
  }
  if (soort === 'wachtlijst') {
    if (!geldigeDatum(item.datum)) return json(res, 400, { ok: false, fout: 'Ongeldige datum.' });
    const b = bereken(item.diensten); if (b) { item.regels = b.regels; item.duur = b.duur; item.prijs = b.prijs; delete item.diensten; }
    if (item.wie && medewerker(item.wie)) item.wieNaam = medewerker(item.wie).naam;
  }
  const lijst = lees(soort);
  item.id = nieuwNummer(soort, lijst);
  lijst.unshift(item); schrijf(soort, lijst);
  if (soort !== 'boeking') meld(soort, item);
  console.log(`[${INSTELLINGEN.bedrijf}] nieuwe ${soort} ${item.id} van ${item.naam || '?'} (${item.datum || ''} ${item.tijd || ''})`);
  json(res, 201, { ok: true, id: item.id, status: item.status, item: { datum: item.datum, tijd: item.tijd, duur: item.duur, prijs: item.prijs, aanbetaling: item.aanbetaling, wieNaam: item.wieNaam, regels: item.regels } });
}

/* demo-betaling: markeert de boeking als bevestigd. Bij een echte koppeling: hier de betaling aanmaken en in de webhook bevestigen. */
async function apiBetaling(req, res) {
  const body = await leesJson(req);
  if (!body || !body.id) return json(res, 400, { ok: false, fout: 'Geen boeking.' });
  const lijst = lees('boeking');
  const item = lijst.find((x) => x.id === body.id);
  if (!item) return json(res, 404, { ok: false, fout: 'Boeking niet gevonden.' });
  if (item.status === 'wacht op aanbetaling') {
    item.status = 'bevestigd';
    item.betaling = { wijze: ontsmet(body.wijze || 'iDEAL'), bank: ontsmet(body.bank || ''), bedrag: item.aanbetaling, demo: true, betaald: new Date().toISOString() };
    schrijf('boeking', lijst);
    meld('boeking', item);
  }
  json(res, 200, { ok: true, id: item.id, status: item.status, betaling: item.betaling });
}

function apiLijst(req, res, soort) {
  if (!tokenOk(req)) return json(res, 401, { ok: false, fout: 'Geen toegang.' });
  if (!INSTELLINGEN.soorten[soort]) return json(res, 404, { ok: false });
  json(res, 200, { ok: true, items: lees(soort), statussen: INSTELLINGEN.soorten[soort].statussen });
}
async function apiStatus(req, res, soort, id) {
  if (!tokenOk(req)) return json(res, 401, { ok: false, fout: 'Geen toegang.' });
  const cfg = INSTELLINGEN.soorten[soort]; if (!cfg) return json(res, 404, { ok: false });
  const body = (await leesJson(req)) || {};
  if (!cfg.statussen.includes(body.status)) return json(res, 400, { ok: false, fout: 'Onbekende status.' });
  const lijst = lees(soort); const item = lijst.find((x) => x.id === id);
  if (!item) return json(res, 404, { ok: false, fout: 'Niet gevonden.' });
  item.status = body.status; item.bijgewerkt = new Date().toISOString(); schrijf(soort, lijst);
  json(res, 200, { ok: true, item });
}

/* ---------- beheer ---------- */
function beheerPagina(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  if (!tokenOk(req)) {
    return res.end(`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beheer Bellavie Nails</title>
<style>body{font:16px/1.5 system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#f7efea;color:#2b1d23}form{background:#fff;padding:2rem;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.08);display:grid;gap:.8rem;min-width:280px}input,button{font:inherit;padding:.7rem .9rem;border-radius:8px;border:1px solid #ccc}button{background:#8e3552;color:#fff;border:0;cursor:pointer}small{color:#5b4a50}</style>
<form><strong>Bellavie Nails: agenda</strong><input name="token" type="password" placeholder="Wachtwoord" autofocus><button>Openen</button><small>Powered by Mettafel</small></form></html>`);
  }
  const mw = INSTELLINGEN.agenda.medewerkers;
  res.end(`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agenda Bellavie Nails</title>
<style>
:root{--inkt:#2b1d23;--papier:#f7efea;--vlak:#fff;--lijn:#e8dcd6;--ok:#1d7a4a;--nieuw:#8e3552}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui;background:var(--papier);color:var(--inkt)}
header{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:1rem 1.25rem;background:var(--vlak);border-bottom:1px solid var(--lijn);position:sticky;top:0;flex-wrap:wrap}
nav button{font:inherit;padding:.5rem .9rem;border:1px solid var(--lijn);background:var(--vlak);border-radius:999px;margin-right:.4rem;cursor:pointer}nav button.actief{background:var(--inkt);color:#fff;border-color:var(--inkt)}
main{padding:1rem 1.25rem;max-width:1100px;margin:0 auto}h2{font-size:1.05rem;margin:1.4rem 0 .5rem;color:#5b4a50}
.kaart{background:var(--vlak);border:1px solid var(--lijn);border-radius:12px;padding:1rem 1.1rem;margin-bottom:.8rem;display:grid;grid-template-columns:1fr auto;gap:.6rem 1rem}
.kaart.nieuw{border-left:5px solid var(--nieuw)}.kaart h3{margin:0 0 .2rem;font-size:1.05rem}.kaart small{color:#5b4a50}
.status{display:flex;gap:.35rem;flex-wrap:wrap;justify-content:flex-end;max-width:340px}
.status button{font:inherit;font-size:.85rem;padding:.4rem .7rem;border-radius:6px;border:1px solid var(--lijn);background:var(--vlak);cursor:pointer}.status button.huidig{background:var(--ok);color:#fff;border-color:var(--ok)}
.leeg{color:#5b4a50;padding:2rem;text-align:center}.tel{font-weight:600}.slot{display:inline-block;background:#f3e6e9;border-radius:6px;padding:.1rem .5rem;margin-right:.3rem;font-size:.9rem}
ul{margin:.3rem 0 0;padding-left:1.1rem;font-size:.92rem}footer{text-align:center;color:#5b4a50;font-size:.85rem;padding:2rem}
@media(max-width:640px){.kaart{grid-template-columns:1fr}.status{justify-content:flex-start;max-width:none}}
</style>
<header><strong>Bellavie Nails · agenda</strong><nav id="tabs"></nav></header>
<main id="lijst"><p class="leeg">Laden...</p></main>
<footer>Beheer powered by Mettafel · vernieuwt elke 30 seconden</footer>
<script>
const TOKEN=new URL(location).searchParams.get('token');const SOORTEN=${JSON.stringify(Object.keys(INSTELLINGEN.soorten))};const MW=${JSON.stringify(mw.map((m) => ({ id: m.id, naam: m.naam })))};let actief='boeking';
const LABEL={boeking:'Afspraken',wachtlijst:'Wachtlijst',aanvraag:'Berichten'};
const tabs=document.getElementById('tabs');const lijst=document.getElementById('lijst');
const tekst=x=>String(x==null?'':x).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const dagNaam=iso=>new Date(iso+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'});
const wanneer=iso=>new Date(iso).toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const eind=(t,d)=>{const [h,m]=t.split(':').map(Number);const e=h*60+m+Number(d||0);return String(Math.floor(e/60)).padStart(2,'0')+':'+String(e%60).padStart(2,'0')};
const euro=n=>'€ '+Number(n||0).toFixed(2).replace('.',',');
async function laad(){const r=await fetch('/api/'+actief+'?token='+encodeURIComponent(TOKEN));const j=await r.json();if(!j.ok){lijst.innerHTML='<p class="leeg">'+tekst(j.fout)+'</p>';return}
 tabs.innerHTML=SOORTEN.map(s=>'<button class="'+(s===actief?'actief':'')+'" data-s="'+s+'">'+LABEL[s]+'</button>').join('');
 if(!j.items.length){lijst.innerHTML='<p class="leeg">Nog niets binnen.</p>';return}
 const kaart=it=>{const velden=Object.entries(it).filter(([k])=>!['id','soort','status','ontvangen','bijgewerkt','naam','telefoon','datum','tijd','duur','prijs','aanbetaling','regels','wie','wieNaam','betaling','akkoord','diensten'].includes(k)&&it[k]);
  return '<article class="kaart '+(it.status===j.statussen[0]?'nieuw':'')+'"><div><h3>'+tekst(it.id)+' · '+tekst(it.naam)+' <span class="tel">'+tekst(it.telefoon)+'</span></h3>'
   +(it.tijd?'<div><span class="slot">'+tekst(it.tijd)+' tot '+eind(it.tijd,it.duur)+'</span> bij '+tekst(it.wieNaam||it.wie)+' · '+euro(it.prijs)+(it.aanbetaling?' (aanbetaling '+euro(it.aanbetaling)+(it.betaling?', betaald':', open')+')':'')+'</div>':(it.datum?'<div><span class="slot">gewenst: '+dagNaam(it.datum)+(it.voorkeur?' · '+tekst(it.voorkeur):'')+'</span>'+(it.wieNaam?' bij '+tekst(it.wieNaam):'')+'</div>':''))
   +(it.regels?'<ul>'+it.regels.map(r=>'<li>'+(r.aantal>1?r.aantal+'× ':'')+tekst(r.naam)+' <small>'+euro(r.prijs)+'</small></li>').join('')+'</ul>':'')
   +'<small>binnengekomen '+wanneer(it.ontvangen)+'</small>'+velden.map(([k,v])=>'<div><small>'+tekst(k)+':</small> '+tekst(v)+'</div>').join('')+'</div><div class="status">'
   +j.statussen.map(s=>'<button class="'+(s===it.status?'huidig':'')+'" data-id="'+it.id+'" data-status="'+s+'">'+s+'</button>').join('')+'</div></article>'};
 if(actief==='boeking'){const vandaag=new Date().toISOString().slice(0,10);const komend=j.items.filter(i=>i.datum>=vandaag&&!['geannuleerd','afgerond','no-show'].includes(i.status)).sort((a,b)=>(a.datum+a.tijd).localeCompare(b.datum+b.tijd));const rest=j.items.filter(i=>!komend.includes(i));
  let html='';let dag='';komend.forEach(it=>{if(it.datum!==dag){dag=it.datum;html+='<h2>'+dagNaam(dag)+'</h2>'}html+=kaart(it)});if(rest.length){html+='<h2>Afgerond, geannuleerd of no-show</h2>'+rest.map(kaart).join('')}lijst.innerHTML=html||'<p class="leeg">Nog geen afspraken.</p>'}
 else lijst.innerHTML=j.items.map(kaart).join('')}
tabs.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;actief=b.dataset.s;laad()});
lijst.addEventListener('click',async e=>{const b=e.target.closest('button[data-status]');if(!b)return;await fetch('/api/'+actief+'/'+b.dataset.id+'/status?token='+encodeURIComponent(TOKEN),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:b.dataset.status})});laad()});
laad();setInterval(laad,30000);
</script></html>`);
}

/* ---------- statisch ---------- */
function statisch(req, res, pad) {
  if (pad.startsWith('/_data') || pad.startsWith('/_bouw') || pad.includes('..') || pad === '/server.js') { res.writeHead(404); return res.end('Niet gevonden'); }
  let bestand = path.join(INSTELLINGEN.root, pad);
  if (pad === '/') bestand = path.join(INSTELLINGEN.root, 'index.html');
  else if (!path.extname(bestand) && fs.existsSync(bestand + '.html')) bestand += '.html';
  fs.stat(bestand, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<h1>Niet gevonden</h1>'); }
    const type = MIME[path.extname(bestand).toLowerCase()] || 'application/octet-stream';
    /* video met range-requests, zodat de film direct start */
    const range = req.headers.range;
    if (range && type.startsWith('video/')) {
      const [s, e] = range.replace('bytes=', '').split('-');
      const start = Number(s) || 0; const end = e ? Number(e) : Math.min(start + 2 * 1024 * 1024, st.size - 1);
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(bestand, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' });
    fs.createReadStream(bestand).pipe(res);
  });
}

http.createServer(async (req, res) => {
  const pad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (pad === '/beheer') return beheerPagina(req, res);
    if (pad === '/api/diensten' && req.method === 'GET') return apiDiensten(req, res);
    if (pad === '/api/agenda' && req.method === 'GET') return apiAgenda(req, res);
    if (pad === '/api/betaling' && req.method === 'POST') return await apiBetaling(req, res);
    const api = /^\/api\/([a-z]+)(?:\/([^/]+)\/status)?$/.exec(pad);
    if (api) {
      const [, soort, id] = api;
      if (id && req.method === 'POST') return await apiStatus(req, res, soort, id);
      if (req.method === 'POST') return await apiNieuw(req, res, soort);
      if (req.method === 'GET') return apiLijst(req, res, soort);
      return json(res, 405, { ok: false });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { ok: false });
    statisch(req, res, pad);
  } catch (e) { console.error(e); json(res, 500, { ok: false, fout: 'Er ging iets mis. Stuur ons gerust een berichtje.' }); }
}).listen(INSTELLINGEN.poort, () => {
  console.log(`${INSTELLINGEN.bedrijf}: http://localhost:${INSTELLINGEN.poort}  (beheer: /beheer?token=${INSTELLINGEN.beheerToken})`);
  if (!process.env.BEHEER_TOKEN) console.log('Let op: BEHEER_TOKEN niet gezet, standaardwachtwoord actief. Zet hem in productie.');
});
