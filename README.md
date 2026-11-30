# Lagebild (Arbeitsname) – Standortbericht für Schweizer Adressen

Website, die nach Zahlung einen Standortbericht (PDF, ca. 30 Seiten) für jede Schweizer Adresse erstellt:
Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen, Gefahren. Zahlung über Stripe Checkout.

## Ablauf

1. Kunde tippt Adresse (amtliches Verzeichnis via geo.admin.ch Search), wählt Stockwerk, optional E-Mail.
2. `POST /api/checkout` legt die Bestellung an und leitet auf Stripe Checkout.
3. Stripe meldet die Zahlung per Webhook (`/api/stripe/webhook`); zusätzlich prüft die Statusseite die Session direkt bei Stripe.
4. Der Server rechnet den Bericht (Horizont, Sonnenbahnen, Sachdaten, Karten), erzeugt das PDF und stellt es unter `/bericht/<id>` bereit; optional Versand per E-Mail.

Ohne bestätigte Zahlung wird kein Bericht berechnet und kein PDF ausgeliefert.

## Start

```bash
cp .env.example .env        # Werte eintragen
docker compose up -d --build
```

Lokal ohne Internet und ohne Stripe (Testdaten Obbürgen, Karten als Platzhalter):

```bash
npm install && npm run dev   # http://localhost:3000
```

## Stripe einrichten

1. Im Stripe-Dashboard API-Schlüssel kopieren → `STRIPE_SECRET_KEY` (zuerst `sk_test_…`).
2. Webhook-Endpunkt `https://<domain>/api/stripe/webhook` anlegen, Ereignisse
   `checkout.session.completed` und `checkout.session.async_payment_succeeded` → Signing Secret in `STRIPE_WEBHOOK_SECRET`.
3. Zahlungsarten (Karte, TWINT) im Dashboard aktivieren; der Checkout zeigt sie automatisch.
4. Lokal testen: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, Testkarte `4242 4242 4242 4242`.
5. Preis: `PRICE_RAPPEN`. MwSt. je nach Pflicht über Stripe Tax oder im Preis inbegriffen ausweisen.

## Vor dem Livegang

- `npm run check-layers` – prüft alle Layer-IDs und Dienste gegen geo.admin.ch.
- `npm run sample -- "Bundesplatz 3 Bern"` – erzeugt `sample.pdf` mit echten Daten. Kontrollieren, dann als
  `public/muster.pdf` ablegen (das mitgelieferte Muster stammt aus dem Offline-Modus, ohne Karten).
- `npm run probe -- "Adresse"` – zeigt Rohantworten aller Sachabfragen. Erscheint eine Kennzahl als «n. v.»,
  den Attributnamen in `lib/analyze.js` (Listen in `pickNum`/`pickStr`) ergänzen.
- `content/rechtliches.html` (AGB, Datenschutz, Impressum) juristisch prüfen und ergänzen.
- Marke, Firma, Preis, Absender in `.env`.

## Geodaten des Bundes (docs.geo.admin.ch)

| Zweck | Dienst |
|---|---|
| Adresssuche | `api3.geo.admin.ch/rest/services/ech/SearchServer` |
| Geländehorizont | `…/rest/services/profile.json` (swissALTI3D), 120 Azimute × 2 Profile |
| Standorthöhe | `…/rest/services/height` |
| Sachdaten | `…/rest/services/ech/MapServer/identify`, Rasterebenen via WMS `GetFeatureInfo` |
| Karten, Legenden | `wms.geo.admin.ch` `GetMap` / `GetLegendGraphic` |
| Nahe Objekte | STAC v1 `data.geo.admin.ch`, swissSURFACE3D Raster und swissALTI3D als COG (Fensterzugriff) |

Nutzungsbedingungen BGDI: kostenlos unter Fair Use, Quellenangabe «© Daten: swisstopo». Der Server rechnet Berichte
nacheinander und mit `GEO_CONCURRENCY=6`. Bei absehbar hohem Volumen vorab `info@geo.admin.ch` kontaktieren und die
Nutzungsbedingungen der einzelnen Datensätze (geocat.ch) für die kommerzielle Verwendung prüfen.

## Echte Daten und Nachvollziehbarkeit

Grundsatz: Kein Wert wird geschätzt oder ergänzt. Liefert eine Quelle nichts, steht im Bericht «kein Wert» bzw. «nicht geladen».

- **Datenprotokoll im Bericht** (letzte Seiten): je Kennzahl Rohwert, Datensatz, Abfrageart, Abrufzeit und Link zur
  ausgeführten Abfrage. **Rohdaten als JSON**: `/api/order/<id>/data` bzw. `sample.data.json` (alle Werte und alle Abfrage-URLs).
- **Wetter**: `lib/weather.js` lädt die NBCN-Stationsliste und die Monatsreihe der nächstgelegenen Station von
  data.geo.admin.ch (MeteoSchweiz Open Data) und bildet die Norm 1991–2020 aus den gemessenen Monatssummen (`shs000m0`).
  Die früheren Näherungswerte sind entfernt.
- **Sachdaten**: Attributnamen am 10./11.11.2026 gegen die Live-Dienste geprüft. Rasterebenen (Lärm, 4G/5G, Kabel/Glasfaser,
  Erdbebenzone, Lawinen, Hangmuren, Aquaprotect, Oberflächenabfluss) beantworten `identify` mit HTTP 400 und werden über
  WMS `GetFeatureInfo` an der Rasterzelle des Adresspunkts gelesen; `geo.query()` schaltet automatisch um.
- **Tageswerte** werden ungeglättet gezeigt; Sonnenstand für das Jahr 2027 (fest, damit Berichte vergleichbar sind).

### Offline-Betrieb (`MOCK_GEO=1`)

`lib/mock.js` enthält ausschliesslich aufgezeichnete Antworten der echten Dienste für Widenrain 21, Obbürgen:
Sachdaten aller Ebenen, Horizonttabelle aus 41 Höhenprofilen (10°-Raster, bezogen auf Geländehöhe) und die Monatsreihe
1991–2020 der Station Luzern. Nicht aufgezeichnet und deshalb im Offline-Bericht als «nicht geladen» ausgewiesen:
Kartenbilder, Oberflächenmodell (nahe Objekte), Distanzbänder des Panoramas. Der Live-Betrieb rechnet mit 240 Profilen im
3°-Raster inklusive Augenhöhe und Erdkrümmung; die Zeiten weichen deshalb um einige Minuten vom Offline-Bericht ab.

### Noch nicht gegen die Live-Dienste gelaufen

Der Code selbst konnte in der Entwicklungsumgebung nicht ins Netz. Einzeln von Hand geprüft sind die Abfragen und
Antwortformate; als Ganzes ungetestet sind: 240 Profilabfragen am Stück, STAC/COG-Zugriff auf swissSURFACE3D,
CSV-Download der NBCN-Reihen durch den Server, Kartenbilder im PDF. `npm run check-layers`, `npm run probe` und
`npm run sample` zeigen das auf dem Server in wenigen Minuten.

## Marke, SEO und KI-Sichtbarkeit

- Name, Domain, Preis: `.env`. Logo: `public/img/logo.svg`, `logo-dark.svg`, `icon.svg`. `npm run assets` erzeugt
  `og.png` und die Beispielgrafik neu (nach Namensänderung ausführen und den Schriftzug in den Logo-SVG anpassen).
- Alle Seiten werden serverseitig gerendert (`lib/site.js`, Inhalte in `content/`): Title, Description, Canonical,
  Open Graph, JSON-LD (Organization, WebSite, Product mit Offer, FAQPage, Article, BreadcrumbList).
- `/sitemap.xml`, `/robots.txt` (KI-Crawler ausdrücklich zugelassen, `/api` und `/bericht` gesperrt), `/llms.txt`.
- Inhalte: `/methodik` und vier Ratgeber-Artikel. Neue Artikel: Eintrag in `ARTICLES` und Datei `content/ratgeber-<slug>.html`.
- Nach dem Livegang: Domain in der Google Search Console und bei Bing Webmaster Tools anmelden, Sitemap einreichen.
- Musterbericht: mit einer öffentlichen Adresse erzeugen (z.B. `npm run sample -- "Bundesplatz 3 Bern"`), nicht mit
  einer privaten Wohnadresse.

## Aufbau

```
server.js            Express, Stripe Checkout, Webhook, Status, Download
lib/geo.js           Client geo.admin.ch (Suche, Profil, Identify, WMS)
lib/horizon.js       Geländehorizont mit Distanzbändern
lib/surface.js       Gebäude/Bäume bis 100 m aus dem Oberflächenmodell
lib/sun.js           Sonnenstand (NOAA), Tages- und Jahresauswertung
lib/weather.js       Wetteranteil (relative Sonnenscheindauer)
lib/analyze.js       alle Kennzahlen eines Standorts
lib/charts.js        SVG-Grafiken
lib/report.js        Bericht als HTML;  lib/pdf.js  PDF via Chromium
lib/orders.js        Bestellungen als JSON-Dateien in DATA_DIR
lib/mock.js          Offline-Testdaten (MOCK_GEO=1)
lib/site.js          Seiten, Meta-Angaben, JSON-LD, Sitemap, robots.txt, llms.txt
content/             Seiteninhalte (Start, Methodik, Ratgeber, Rechtliches, Status)
public/              Styles, Skript, Logo, Bilder, Musterbericht
```

## Bekannte Grenzen

- Fernhorizont nur innerhalb des Schweizer Höhenmodells (Grenzlagen: ausländische Berge fehlen).
- Gipfelnamen im Panorama und die Sichtbarkeitskarte sind nicht enthalten.
- Bestellungen liegen als Dateien auf der Platte: ein Server, ein Volume. Für mehrere Instanzen eine Datenbank und
  eine Job-Queue einsetzen. Aufbewahrungsfrist der PDFs selbst regeln (Cronjob auf `data/orders`).

## Erweiterungen (30.11.2026)

- **Marke Lagebild**: Logo in `public/img/` (logo.svg, logo-dark.svg, icon.svg), Marke über `BRAND_NAME`/`BRAND_DOMAIN`.
- **Auf einen Blick**: Seite 2 fasst die Adresse in sieben Themen mit Ampel (unauffällig / beachten / prüfen) und nächsten Schritten zusammen; alle Kennzahlen stehen im Anhang.
- **Kapitel 7 Planungen und Projekte** (`lib/projects.js`): Sachpläne und Projektierungszonen des Bundes im Umkreis, ÖREB-Kataster (E-GRID, Link zum amtlichen PDF-Auszug), gepflegte Grossprojekte in `content/projekte.json` (Treffer über den Gemeindenamen, mit Quelle, Prüfdatum und Mitwirkungsfrist). Die Liste regelmässig ergänzen.
- **Firmenkunden** (`/firmen`, `/firma/<token>`, `lib/accounts.js`): Pakete (`PACKAGES`), White-Label (Logo, Kontaktzeile, Referenz), Sammelbestellung, Portfolio, Rechnung über Stripe, API `/api/v1/reports` mit Bearer-Token.
- `PDF_PROXY`: nur hinter einem ausgehenden Proxy nötig, damit Chromium die Karten lädt.
- `node scripts/render.js <daten.json> <out.pdf> [--projects] [--no-wl]` rendert einen Bericht aus gespeicherten Rohdaten neu.
