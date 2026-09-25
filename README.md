# Bellavie Nails, Elst: website en boekingssysteem

Nieuwe site voor Bellavie Nails (Hayat), Regenboog 113, Elst (Gelderland). Vervangt de Salonized-boekingspagina (de belangrijkste reden voor de nieuwe site: van Salonized af). Gebouwd op 24 september 2026 met de website-bouwen skill. Dossier en onderzoek: `_bouw/dossier.md`, transcriptie van de aangeleverde screenshots: `websites/klant-content/bellavie/transcriptie.md`.

## Het concept

**Kernbelofte:** nagels die drie tot vier weken perfect blijven, gezet door iemand die de tijd voor je neemt. Elke behandeling inclusief Russian manicure, online te boeken bij Hayat of haar collega.

**Het ene idee: de nagel als kader.** Elk beeld op de site staat in een amandelvormig kader met een glanzende champagne-naar-blush rand (`.nagel.rand`). De glans in die rand verschuift met de scrollpositie (`--scroll` uit motion.js), alsof je je hand in het licht draait: dat is het ene scroll-gekoppelde signatuur-effect. De film van Hayat staat in de hero in zo'n kader, de veertien cases zijn veertien nagels, de foto's van de salon ook.

**Huisstijl**
- Blush-wit `#fdfaf8` als achtergrond, `#f7efea` als tweede vlak, diep warm bruinzwart `#2b1d23` als inkt en voor de slotband.
- Champagne-goud `#c9a98a` uit het bestaande merk (de Salonized-knop was `#d3c9b8`), alleen als lijn, rand en icoonkleur; de tekstveilige variant `#7a5a3e` voor labels.
- Dieproze-rood `#8e3552` als knopkleur (de kleur van de rode set op de foto's), witte tekst 8:1.
- Lettertypen: Bodoni Moda (koppen, met cursief accentwoord in roze-rood) en Jost (body). Beide zelf gehost, beide nieuw in het archief.
- Eigen iconenset in `assets/iconen.svg`, met de vlinder uit het BN-monogram als bullet-teken.
- Woordmerk: "Bellavie Nails" in Bodoni met de vlinder; het BN-logo van Salonized staat in `assets/img/logo-bn.png` (600 px) voor social en later gebruik.

## Pagina's (one-pager plus boekpagina)

| Bestand | Doel |
|---|---|
| `index.html` | Alles op één pagina: hero met film, feiten, drie USP-kaarten, behandelingen en prijzen (inklapbaar per categorie), zo werkt Hayat (film met afspeelknop en vier stappen), veertien cases met reviews, over Hayat, veelgestelde vragen (met FAQ-structured data), bezoek met kaart en vragenformulier, slotband |
| `boeken.html` | Het boekingssysteem (behandelingen, medewerker, dag en tijd of wachtlijst, gegevens, aanbetaling, bevestiging) plus de volledige algemene voorwaarden |

## Het boekingssysteem (powered by Mettafel)

`server.js` is een Node-server zonder dependencies die de site serveert én de agenda draait. Alles staat in `_data/` (boekingen, wachtlijst, berichten).

- **Behandelingen** komen uit `_bouw/diensten.json` (alle 27 regels van Salonized, met duur, prijs, soort). Eén basisbehandeling per afspraak (set, opvullen, gelpolish, manicure, verwijderen of reparatie), extra's erbovenop, per-nagel-items met aantal (1 tot 10). Duur en prijs tellen live op.
- **Twee medewerkers** met een eigen agenda: Hayat en "Collega van Hayat" (naam nog in te vullen bovenin `server.js`, `INSTELLINGEN.agenda.medewerkers`). Openingstijden per dag per medewerker; nu beiden maandag, dinsdag, woensdag en vrijdag 11.00-20.00 uur.
- **Dag en tijd:** de kalender toont per medewerker alleen dagen waarop de gekozen behandeling nog past; tijden per kwartier binnen de openingstijden, minimaal 24 uur vooraf, maximaal 90 dagen vooruit. Overlap wordt door de server geweigerd (getest).
- **Wachtlijst:** bij elke gekozen dag (vol of niet) kan de klant kiezen voor de wachtlijst, met dagdeel. Dat is een bewuste keuze via een vinkje, nooit automatisch. Inschrijvingen staan onder het tabblad Wachtlijst in beheer.
- **Aanbetaling 50%** (uit de voorwaarden): de boeking krijgt status "wacht op aanbetaling", daarna kiest de klant een bank in een iDEAL-scherm en wordt de boeking "bevestigd". **Dit is nu een demo:** `POST /api/betaling` markeert de boeking als betaald zonder echte transactie, en de pagina zegt dat ook ("Testomgeving: er wordt niets afgeschreven"). Voor livegang: Mollie of Stripe koppelen in `apiBetaling` en de webhook de status laten zetten.
- **Bevestiging** met afspraaknummer, samenvatting en een agenda-bestand (.ics).
- **Beheer:** `/beheer?token=...` toont de komende afspraken per dag met medewerker, regels, aanbetaling en statusknoppen (wacht op aanbetaling, bevestigd, afgerond, geannuleerd, no-show), plus tabbladen voor wachtlijst en berichten. Standaardwachtwoord `bellavie`; zet in productie `BEHEER_TOKEN`.
- **Melding** bij een bevestigde boeking, wachtlijst-inschrijving of bericht via `MELDING_URL` (webhook).
- Fail-open: zonder JavaScript staat er een WhatsApp-knop met een voorgevuld bericht.

Getest op 24 september 2026: boeking BIAB plus 3× nail art plus french bij Hayat, 28 september 14.00 uur, aanbetaling € 32,25 via de demo-iDEAL, status bevestigd in beheer; overlap op dezelfde tijd bij Hayat geweigerd, bij de collega toegestaan; wachtlijst-inschrijving voor 29 september. Testdata is verwijderd.

## Lokaal draaien

```bash
node server.js
```

Draait op http://localhost:8142 (of `PORT`). In de Claude-app: preview `bellavie` in `.claude/launch.json`.

## Uitrollen

Node-host nodig (Railway, Render, Fly of een VPS) vanwege het boekingssysteem. Omgevingsvariabelen: `PORT`, `BEHEER_TOKEN`, optioneel `MELDING_URL`. `_data/` op een persistente schijf. Domein: bellavienails.nl bestaat nog niet en is te registreren; de site gebruikt dat als canonical.

Overstap van Salonized: laat Salonized doorlopen tot de eigen agenda draait, zet bestaande afspraken over (handmatig in beheer of via een import in `_data/boeking.json`), verander de link in de Instagram-bio en op het Google-profiel naar de nieuwe site, en zeg daarna pas op.

## Beeld en film

- 14 casefoto's van Hayat (aangeleverd, 1137 tot 1179 px), als webp op 900 breed in `assets/img/case-*.webp`.
- De film (80 seconden, verticaal) twee keer verwerkt: `assets/hero-loop.mp4` (14 seconden, 1,9 MB) als loop in de hero, en `assets/bellavie-film.mp4` (volledig, 480 px, 4,3 MB) met afspeelknop in de sectie "Zo werkt Hayat". **Beide bestanden hebben geen audiospoor** en de video-elementen staan op `muted`, dus er komt nergens geluid uit de site. De volledige film laadt pas bij klik (`preload="none"`), dus hij weegt niet mee in de laadtijd; de keuring markeert hem toch als te groot, dat is een bewuste afwijking.
- Twee stills uit de film voor de salon en Hayat aan het werk (`salon-film-720.webp`, `hayat-werk-720.webp`). De salonstill komt uit het allereerste beeld van de film, bijgesneden zodat de titel uit de film en het CapCut-watermerk buiten beeld vallen.
- Stockbeeld van Pexels (gratis licentie) alleen als sfeer: een hand met beige manicure bij parels en crèmekleurige stof, naast de behandelingen. Bronnen: `_bouw/stock-manifest.md`.
- OG-beeld `assets/img/og.jpg`, gerenderd uit `_bouw/og.html`.

## Reviews

De opdracht vroeg om fictieve reviews omdat er weinig echte zouden zijn. Dat bleek niet nodig: op Salonized staan 30 reviews (5,0) en op Google 10 (4,6). Op de site staan veertien echte reviews met naam zoals op Salonized en Google (Aliss en Karolina Krol via Google, de rest via Salonized), licht gepolijst in spelling. De foto's bij de reviews zijn werk van Hayat, niet per se de nagels van die reviewer; het bijschrift benoemt de behandeling op de foto. Er staan dus geen verzonnen reviews op de site.

## Wijzigingen na de eerste oplevering (24 september 2026)

- Beide video's opnieuw gecodeerd zonder audiospoor, plus `muted` op het video-element.
- De salonfoto in de sectie over Hayat vervangen door een beeld zonder de tekst uit de film en zonder watermerk.
- De sfeerfoto naast de behandelingen (een roze flesje op lichtblauw) vervangen door een beeld in crème, blush en champagne dat bij de site past.
- De uitgelichte review in de donkere kaart had veel lege ruimte onder de tekst. De foto in die kaart rekt nu mee met de hoogte van de kaart (absoluut gepositioneerd, `object-fit: cover`), waardoor de kaart gevuld is.
- Contrast opnieuw gemeten op beide pagina's: geen enkele tekst onder de lat. Footerlinks en de link in het akkoordvinkje zijn nu minimaal 24 pixels hoog.

## Keuring en controle

`node ~/.claude/skills/website-bouwen/scripts/keuring.mjs .`: één fout die bewust blijft staan (de volledige film van 4,8 MB, laadt alleen bij klik). In de browser gemeten op 1440 en 390: geen horizontale scroll, contrast van alle tekst minimaal 7:1, hero-bullets één regel op mobiel, reveals fail-open.

## Open punten (bevestigen of aanleveren)

1. **Naam en foto van de tweede medewerker.** Nu "Collega van Hayat" met een letter als avatar. Naam invullen in `server.js` (medewerkers) en in `boeken.html` (stap 2).
2. **Betaalkoppeling:** demo-iDEAL vervangen door Mollie of Stripe (webhook zet de status).
3. **Bevestigingsmail en verplaatslink:** de site belooft een mail met verplaatslink; dat vraagt een mail-API (Postmark, Resend) in `server.js`. Tot die tijd bevestigt Hayat per WhatsApp.
4. **Portretfoto van Hayat** voor de over-sectie (de film bevat alleen een scheve selfie; nu staat er een still van haar handen aan het werk).
5. **Openingstijden per medewerker** bevestigen; nu beiden 11.00-20.00 op ma, di, wo en vr.
6. **Achternaam, opleiding en startjaar** van Hayat voor de over-sectie (KvK-inschrijving mei 2023 komt van één bron, oozo.nl).
7. **Tarieven** bevestigen vóór livegang (overgenomen van Salonized op 24 september 2026).
8. **Domein** registreren (bellavienails.nl of een variant) en de Instagram-bio en het Google-profiel omzetten.
9. De aangeleverde screenshots noemen betalen via betaalverzoek of QR; de voorwaarden zeggen contant of pin. Op de site staat nu: contant, pin, betaalverzoek of QR. Bevestigen.
