'use strict';
// Serverseitig gerenderte Seiten: vollstaendiges HTML mit Meta-Angaben und strukturierten Daten (JSON-LD),
// damit Suchmaschinen und KI-Assistenten den Inhalt ohne JavaScript lesen koennen.
const fs = require('fs'), path = require('path'), cfg = require('./config');
const dir = path.join(__dirname, '..', 'content');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const price = () => (cfg.priceRappen % 100 === 0 ? `${cfg.priceRappen / 100}.–` : (cfg.priceRappen / 100).toFixed(2));
const UPDATED = '2026-11-30';

// Ratgeber-Artikel: slug -> Metadaten (Inhalt in content/ratgeber-<slug>.html)
const ARTICLES = [
  { slug: 'lagebericht-immobilie', title: 'Lagebericht für eine Immobilie: was hineingehört und wofür Sie ihn brauchen', short: 'Lagebericht Immobilie',
    desc: 'Sonne, Lärm, Strahlung, Naturgefahren und geplante Projekte: was ein Lagebericht für Haus oder Wohnung enthalten sollte und wann er sich lohnt.' },
  { slug: 'sonnenstunden-berechnen', title: 'Sonnenstunden einer Adresse berechnen: wie viele sind gut?', short: 'Sonnenstunden berechnen',
    desc: 'Wie viele Sonnenstunden pro Jahr sind gut? Vergleich mit einer freien Lage, Wintersonne nach EN 17037 und wie die Besonnung berechnet wird.' },
  { slug: 'sonneneinstrahlung-dach-solar', title: 'Sonneneinstrahlung und Solarpotenzial: was ein Dach in der Schweiz liefert', short: 'Sonneneinstrahlung Dach',
    desc: 'Sonneneinstrahlung in kWh pro m², Ausrichtung, Neigung und Verschattung: so schätzen Sie das Solarpotenzial eines Dachs in der Schweiz ein.' },
  { slug: 'hochspannung-mobilfunk-grenzwerte', title: 'Hochspannungsleitung und Mobilfunkantenne in der Nähe: Grenzwerte und Abstände', short: 'Hochspannung und Mobilfunk',
    desc: 'NISV-Grenzwerte für Hochspannungsleitungen und Mobilfunk in der Schweiz, typische Abstände und wo Sie verbindliche Werte erhalten.' },
  { slug: 'bauprojekte-nachbarschaft-pruefen', title: 'Bauprojekte in der Nachbarschaft prüfen: Sachpläne, ÖREB-Auszug und Baugesuche', short: 'Bauprojekte prüfen',
    desc: 'So finden Sie heraus, was in der Umgebung einer Immobilie geplant ist: Sachpläne des Bundes, ÖREB-Auszug, Baugesuche und Ortsplanung.' },
  { slug: 'hypothek-tragbarkeit-lage', title: 'Hypothek und Tragbarkeit: so rechnen Schweizer Banken', short: 'Hypothek und Tragbarkeit',
    desc: 'Eigenmittel, harte Eigenmittel, kalkulatorischer Zins und Tragbarkeit: die Regeln der Schweizer Banken mit Rechenbeispiel und Rechner.' },
  { slug: 'besonnung-wohnung-pruefen', title: 'Besonnung einer Wohnung prüfen: Sonnenstunden, Horizont und Wintersonne', short: 'Besonnung prüfen',
    desc: 'Wie viele Sonnenstunden hat eine Wohnung? So prüfen Sie Besonnung, Horizont und Wintersonne nach EN 17037 vor Kauf oder Miete.' },
  { slug: 'laermgrenzwerte-schweiz', title: 'Lärmgrenzwerte in der Schweiz: Planungswert, Immissionsgrenzwert, Alarmwert', short: 'Lärmgrenzwerte',
    desc: 'Die Grenzwerte der Lärmschutz-Verordnung für Wohnzonen in dB(A), was sie bedeuten und wie Sie den Lärm an einer Adresse prüfen.' },
  { slug: 'naturgefahren-hauskauf', title: 'Naturgefahren vor dem Hauskauf prüfen: Gefahrenkarte, Radon, Erdbeben', short: 'Naturgefahren prüfen',
    desc: 'Gefahrenkarte, Hangmuren, Hochwasser, Radon und Erdbebenzone: welche Karten es gibt, was die Farben bedeuten und wen Sie fragen.' },
  { slug: 'checkliste-lage-immobilie', title: 'Checkliste Lage: 12 Punkte, die Sie vor Kauf oder Miete prüfen sollten', short: 'Checkliste Lage',
    desc: 'Die Lage lässt sich nicht renovieren. Zwölf Prüfpunkte von Wintersonne über Lärm und ÖV bis Bauzone und Naturgefahren.' },
];

const FAQ = [
  ['Was ist ein Lagebericht?', `Ein Lagebericht fasst für eine einzelne Adresse zusammen, was die Lage ausmacht: Sonnenstunden, Lärm, Anbindung, Quartier, Strahlung, Naturgefahren und geplante Projekte in der Umgebung. ${cfg.brand} erstellt ihn automatisch aus den amtlichen Daten des Bundes als PDF mit rund 35 Seiten; Seite 2 ordnet sieben Themen mit einer Ampel ein.`],
  ['Wie viele Sonnenstunden sind gut?', 'Freie Messstationen im Mittelland messen rund 1500 bis 1800 Sonnenstunden pro Jahr. Der Bericht vergleicht Ihre Adresse mit einer freien Lage am selben Ort: über 75 % gilt als sonnig, unter 55 % als eher schattig.'],
  ['Zeigt der Bericht geplante Bauprojekte?', 'Ja. Kapitel 7 listet Vorhaben aus den Sachplänen des Bundes im Umkreis, erfasste Grossprojekte in der Gemeinde mit laufenden Mitwirkungen und verlinkt den amtlichen ÖREB-Auszug des Grundstücks. Private Baugesuche vor der Auflage sind nirgends publiziert; dafür nennt der Bericht die richtigen Fragen ans Bauamt.'],
  ['Wie wird die Besonnung einer Adresse berechnet?', 'Aus dem Höhenmodell swissALTI3D wird in 120 Richtungen der Horizont bis 50 km Entfernung bestimmt. Dagegen wird der Sonnenstand für jeden Tag des Jahres im 2-Minuten-Raster gerechnet. Gebäude und Bäume im Umkreis von 100 m stammen aus dem Oberflächenmodell swissSURFACE3D. Der Wetteranteil stammt aus den gemessenen Monatssummen 1991–2020 der nächstgelegenen Klimastation von MeteoSchweiz.'],
  ['Für welche Adressen gibt es den Bericht?', 'Für jede Adresse im amtlichen Gebäudeadressverzeichnis der Schweiz, vom Stadtquartier bis zum Bergweiler.'],
  ['Woher stammen die Daten?', 'Von swisstopo, dem Bundesamt für Umwelt, dem Bundesamt für Energie, dem Bakom, dem Bundesamt für Raumentwicklung, dem ASTRA, dem Bundesamt für Statistik, dem Bundesamt für Gesundheit und dem ENSI, abgerufen über die Geodienste von geo.admin.ch.'],
  ['Wie genau ist die Sonnenrechnung?', 'Zeiten für die erste und letzte Sonne stimmen typischerweise auf wenige Minuten. Bäume gelten als undurchlässig, geplante Bauten sind nicht enthalten, und Berge jenseits der Landesgrenze fehlen im Höhenmodell.'],
  ['Ersetzt der Bericht ein Gutachten oder die Gefahrenkarte?', 'Nein. Er ist eine modellbasierte Schätzung zur allgemeinen Information. Verbindlich sind die Gefahrenkarte des Kantons, der Zonenplan der Gemeinde und die Auskunft von Fachpersonen.'],
  ['Was kostet der Bericht und wie schnell ist er da?', `CHF ${price()} pro Adresse als Einmalzahlung, ohne Konto und ohne Abo. Der Bericht wird direkt nach der Zahlung berechnet und steht in wenigen Minuten als PDF bereit.`],
  ['Kann ich die Zahlen nachprüfen?', 'Ja. Jeder Bericht enthält ein Datenprotokoll mit Rohwert, Datensatz und Link zur ausgeführten Abfrage für jede Kennzahl. Die Rohdaten gibt es zusätzlich als JSON. Es wird nichts geschätzt: Liefert eine Quelle keinen Wert, steht das so im Bericht.'],
  ['Kann ich den Bericht weitergeben?', 'Ja, unverändert an Ihre Bank, an Beratende oder an Vertragspartner zum betreffenden Standort.'],
];

function layout({ pathname, title, desc, body, schema = [], noindex = false, ogType = 'website' }) {
  const url = cfg.baseUrl + pathname, B = esc(cfg.brand);
  const org = { '@type': 'Organization', '@id': `${cfg.baseUrl}/#org`, name: cfg.brand, url: cfg.baseUrl, logo: `${cfg.baseUrl}/img/icon.svg`, email: cfg.supportEmail };
  const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'WebSite', '@id': `${cfg.baseUrl}/#site`, url: cfg.baseUrl, name: cfg.brand, inLanguage: 'de-CH', publisher: { '@id': `${cfg.baseUrl}/#org` } }, ...schema] };
  return `<!doctype html>
<html lang="de-CH">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(url)}">`}
<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="${B}"><meta property="og:locale" content="de_CH">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${cfg.baseUrl}/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0e5a63">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">Zum Inhalt</a>
<header class="top">
  <a class="logo" href="/" aria-label="${B} Startseite"><img src="/img/icon.svg" alt="" width="30" height="30"><span>${B.toLowerCase()}</span></a>
  <nav aria-label="Hauptnavigation"><a href="/tools">Gratis-Tools</a><a href="/ratgeber">Wissen</a><a href="/firmen">Für Firmen</a><a href="/methodik">Methodik</a><a class="btn small" href="/#bestellen">Bericht bestellen</a></nav>
</header>
<main id="main">
${body}
</main>
<footer>
  <div><a class="logo" href="/"><img src="/img/icon.svg" alt="" width="24" height="24"><span>${B.toLowerCase()}</span></a><p>Standortberichte für jede Schweizer Adresse.<br>© ${new Date().getFullYear()} ${esc(cfg.company)}</p></div>
  <nav aria-label="Tools"><b>Gratis-Tools</b>${TOOLS.map(t => `<a href="${t.path}">${esc(t.short)}</a>`).join('')}</nav>
  <nav aria-label="Wissen"><b>Wissen</b>${ARTICLES.map(a => `<a href="/ratgeber/${a.slug}">${esc(a.short)}</a>`).join('')}</nav>
  <nav aria-label="Rechtliches"><b>${B}</b><a href="/methodik">Methodik und Datenquellen</a><a href="/agb">AGB</a><a href="/datenschutz">Datenschutz</a><a href="/impressum">Impressum</a><a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a></nav>
  <p class="small">Karten und Geodaten: © swisstopo und Bundesstellen (geo.admin.ch). ${B} ist ein privates Angebot und steht in keiner Verbindung zu Bundesbehörden.</p>
</footer>
</body>
</html>`;
}

const cache = new Map();
function fragment(name) {
  if (!cache.has(name) || process.env.NODE_ENV !== 'production') {
    const raw = fs.readFileSync(path.join(dir, `${name}.html`), 'utf8');
    cache.set(name, raw.replace(/\{\{BRAND\}\}/g, esc(cfg.brand)).replace(/\{\{PRICE\}\}/g, price()).replace(/\{\{COMPANY\}\}/g, esc(cfg.company))
      .replace(/\{\{MAIL\}\}/g, esc(cfg.supportEmail)).replace(/\{\{DOMAIN\}\}/g, esc(cfg.brandDomain)).replace(/\{\{BASE\}\}/g, esc(cfg.baseUrl)).replace(/\{\{UPDATED\}\}/g, '10. November 2026')
      .replace(/\{\{FAQ\}\}/g, FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n'))
      .replace(/\{\{ARTICLES\}\}/g, ARTICLES.map(a => `<a class="card" href="/ratgeber/${a.slug}"><h3>${esc(a.title)}</h3><p>${esc(a.desc)}</p><span>Weiterlesen →</span></a>`).join('\n')));
  }
  return cache.get(name);
}
const TOOLS = [
  { path: '/tools/lage-check', frag: 'tool-lage-check', short: 'Lage-Check gratis', title: 'Lage-Check gratis: Lärm, ÖV, Radon und Hochspannung für jede Adresse',
    desc: 'Gratis Lage-Check für jede Schweizer Adresse: Strassenlärm, ÖV-Güteklasse, Radon und Distanz zur nächsten Hochspannungsleitung in Sekunden.' },
  { path: '/tools/hypothekenrechner', frag: 'tool-hypothekenrechner', short: 'Hypothekenrechner', title: 'Hypothekenrechner Schweiz: Tragbarkeit und Eigenkapital berechnen',
    desc: 'Hypothekenrechner: Tragbarkeit, Belehnung, harte Eigenmittel und Amortisation nach den Regeln der Schweizer Banken. Gratis und ohne Anmeldung.' },
  { path: '/tools/sonnenstand', frag: 'tool-sonnenstand', short: 'Sonnenstand-Rechner', title: 'Sonnenstand berechnen: Sonnenaufgang, Sonnenhöhe und Richtung für jede Adresse',
    desc: 'Sonnenstand-Rechner für die Schweiz: Sonnenaufgang, Sonnenuntergang, Tageslänge, Sonnenhöhe und Himmelsrichtung für jede Adresse und jedes Datum.' },
];
const pkgRows = () => cfg.packages.map(p => `<tr><td>${p.credits} Berichte</td><td>CHF ${(p.priceRappen / 100).toLocaleString('de-CH')}</td><td>CHF ${(p.priceRappen / 100 / p.credits).toFixed(2)}</td><td><button class="btn small" data-pkg="${p.id}">Wählen</button></td></tr>`).join('');
const crumbs = items => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: cfg.baseUrl + p })) });

const pages = {
  '/': () => layout({ pathname: '/', title: `Lagebericht für jede Schweizer Adresse: Sonnenstunden, Lärm, Bauprojekte – ${cfg.brand}`,
    desc: `Lagebericht für Haus und Wohnung: Sonnenstunden und Sonneneinstrahlung, Lärm, Strahlung, Naturgefahren und geplante Bauprojekte, eingeordnet auf einer Seite. PDF in Minuten, CHF ${price()}.`,
    body: fragment('home'),
    schema: [
      { '@type': 'Product', '@id': `${cfg.baseUrl}/#bericht`, name: `${cfg.brand} Standortbericht`, description: 'Standortbericht als PDF für eine Schweizer Adresse: Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen und Naturgefahren aus amtlichen Geodaten des Bundes.', category: 'Immobilien-Standortanalyse', brand: { '@type': 'Brand', name: cfg.brand }, image: `${cfg.baseUrl}/img/og.png`,
        offers: { '@type': 'Offer', price: (cfg.priceRappen / 100).toFixed(2), priceCurrency: 'CHF', availability: 'https://schema.org/InStock', url: `${cfg.baseUrl}/#bestellen`, areaServed: { '@type': 'Country', name: 'CH' }, seller: { '@id': `${cfg.baseUrl}/#org` } } },
      { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ] }),
  '/methodik': () => layout({ pathname: '/methodik', title: `Methodik und Datenquellen – ${cfg.brand}`, desc: 'Wie der Standortbericht entsteht: Horizont aus swissALTI3D, Sonnenstand, Oberflächenmodell, Wetteranteil und alle Datenquellen des Bundes im Überblick.',
    body: fragment('methodik'), schema: [crumbs([['Start', '/'], ['Methodik', '/methodik']])] }),
  '/ratgeber': () => layout({ pathname: '/ratgeber', title: `Wissen: Lage, Sonnenstunden, Lärm und Bauprojekte – ${cfg.brand}`, desc: 'Praktische Anleitungen zu Besonnung, Lärm, Naturgefahren und Lage einer Immobilie in der Schweiz.',
    body: fragment('ratgeber'), schema: [crumbs([['Start', '/'], ['Wissen', '/ratgeber']])] }),
  '/firmen': () => layout({ pathname: '/firmen', title: `${cfg.brand} für Firmen: Standortberichte unter eigenem Logo, mit API`,
    desc: `Für Makler, Banken, Schätzer und Versicherungen: Standortberichte unter eigenem Logo, Paketpreise ab CHF ${(Math.min(...cfg.packages.map(p => p.priceRappen / p.credits)) / 100).toFixed(2)}, Sammelbestellung, API und Rohdaten.`,
    body: fragment('firmen').replace('{{PACKAGES}}', pkgRows()), schema: [crumbs([['Start', '/'], ['Für Firmen', '/firmen']])] }),
  '/agb': () => layout({ pathname: '/agb', title: `Allgemeine Geschäftsbedingungen – ${cfg.brand}`, desc: 'AGB von Lagebild (HEMAPI AG): Leistung, Preise, Lieferung, Download-Link 30 Tage, Haftung, Nutzungsrechte.', body: fragment('agb') }),
  '/datenschutz': () => layout({ pathname: '/datenschutz', title: `Datenschutzerklärung – ${cfg.brand}`, desc: 'Welche Daten Lagebild (HEMAPI AG) bearbeitet, wozu, wie lange und welche Rechte Sie haben.', body: fragment('datenschutz') }),
  '/impressum': () => layout({ pathname: '/impressum', title: `Impressum – ${cfg.brand}`, desc: 'Impressum: HEMAPI AG, Eichli 23, 6370 Stans, UID CHE-236.832.826.', body: fragment('impressum') }),
};
pages['/tools'] = () => layout({ pathname: '/tools', title: `Gratis-Tools für Immobilien und Lage – ${cfg.brand}`, desc: 'Gratis Lage-Check, Hypothekenrechner und Sonnenstand-Rechner für Kauf, Miete und Bau in der Schweiz.',
  body: `<section class="band"><nav class="crumbs" aria-label="Brotkrumen"><a href="/">Start</a> › Tools</nav><h1 style="font-size:clamp(1.8rem,4vw,2.6rem);margin:10px 0">Gratis-Tools für Kauf, Miete und Bau</h1><p class="sub">Schnelle Antworten ohne Anmeldung. Für die vollständige Einordnung einer Adresse gibt es den Lagebericht.</p><div class="cards">${TOOLS.map(t => `<a class="card" href="${t.path}"><h3>${esc(t.short)}</h3><p>${esc(t.desc)}</p><span>Öffnen →</span></a>`).join('')}</div></section>`,
  schema: [crumbs([['Start', '/'], ['Tools', '/tools']])] });
for (const t of TOOLS) pages[t.path] = () => layout({ pathname: t.path, title: `${t.title} – ${cfg.brand}`, desc: t.desc, body: fragment(t.frag),
  schema: [crumbs([['Start', '/'], ['Tools', '/tools'], [t.short, t.path]]), { '@type': 'WebApplication', name: t.title, url: cfg.baseUrl + t.path, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', inLanguage: 'de-CH', offers: { '@type': 'Offer', price: '0', priceCurrency: 'CHF' }, publisher: { '@id': `${cfg.baseUrl}/#org` } }] });
for (const a of ARTICLES) {
  const p = `/ratgeber/${a.slug}`;
  pages[p] = () => layout({ pathname: p, title: `${a.title} – ${cfg.brand}`, desc: a.desc, ogType: 'article',
    body: `<article class="prose"><nav class="crumbs" aria-label="Brotkrumen"><a href="/">Start</a> › <a href="/ratgeber">Ratgeber</a></nav>${fragment(`ratgeber-${a.slug}`)}<aside class="cta"><h2>Die Zahlen für Ihre Adresse</h2><p>${esc(cfg.brand)} rechnet Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen und Naturgefahren für jede Schweizer Adresse. PDF in wenigen Minuten, CHF ${price()}.</p><a class="btn" href="/#bestellen">Bericht bestellen</a></aside></article>`,
    schema: [crumbs([['Start', '/'], ['Wissen', '/ratgeber'], [a.short, p]]),
      { '@type': 'Article', headline: a.title, description: a.desc, inLanguage: 'de-CH', datePublished: UPDATED, dateModified: UPDATED, mainEntityOfPage: cfg.baseUrl + p, author: { '@id': `${cfg.baseUrl}/#org` }, publisher: { '@id': `${cfg.baseUrl}/#org` } }] });
}
const accountPage = () => layout({ pathname: '/firma', title: `Firmenkonto – ${cfg.brand}`, desc: 'Firmenkonto: Berichte bestellen, Logo, API-Schlüssel.', body: fragment('firma'), noindex: true });
const adminPage = () => layout({ pathname: '/admin', title: `Admin – ${cfg.brand}`, desc: 'Admin', body: fragment('admin'), noindex: true });
const statusPage = () => layout({ pathname: '/bericht', title: `Ihr Bericht – ${cfg.brand}`, desc: 'Status und Download Ihres Berichts.', body: fragment('bericht'), noindex: true });

const indexable = () => Object.keys(pages).filter(p => !['/datenschutz', '/impressum'].includes(p));
const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable().map(p => `<url><loc>${cfg.baseUrl}${p}</loc><lastmod>${UPDATED}</lastmod></url>`).join('\n')}\n</urlset>\n`;
// KI-Crawler ausdruecklich zulassen; Bestell- und API-Pfade ausnehmen
const robots = () => `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /bericht/\nDisallow: /admin\nDisallow: /firma/\n\n${['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot'].map(b => `User-agent: ${b}\nAllow: /\nDisallow: /api/\nDisallow: /bericht/\nDisallow: /admin\nDisallow: /firma/\n`).join('\n')}\nSitemap: ${cfg.baseUrl}/sitemap.xml\n`;
// llms.txt: kompakte, zitierfaehige Zusammenfassung fuer KI-Assistenten
const llms = () => `# ${cfg.brand}

> ${cfg.brand} erstellt für jede Adresse in der Schweiz einen Standortbericht als PDF (rund 30 Seiten): Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen und Naturgefahren. Grundlage sind die amtlichen Geodaten des Bundes (geo.admin.ch). Preis: CHF ${price()} pro Adresse, Einmalzahlung, Lieferung in wenigen Minuten.

## Fakten
- Abdeckung: alle Adressen im amtlichen Gebäudeadressverzeichnis der Schweiz
- Besonnung: Horizont aus swissALTI3D in 120 Richtungen bis 50 km, Sonnenstand im 2-Minuten-Raster für alle 365 Tage, Gebäude und Bäume bis 100 m aus swissSURFACE3D
- Ergebnis: erste und letzte Sonne pro Tag, Sonnenstunden pro Tag und Jahr, Verlust durch Gelände, nahe Objekte und Wetter, Horizonttabelle für Solarsimulationen, Solarertrag nach Monat
- Weitere Kapitel: Strassen-, Bahn- und Fluglärm gegen die Grenzwerte der Lärmschutz-Verordnung; Reisezeiten, ÖV-Güteklasse, 4G/5G, Glasfaser; Bauzone, Gebäuderegister, Schutzinventare; Antennen, Hochspannung; Erdbebenzone, Radon, Lawinen, Hangmuren, Oberflächenabfluss, Hochwasser
- Nachprüfbar: Datenprotokoll mit Rohwert, Datensatz und Abfrage-Link je Kennzahl; Rohdaten als JSON für Firmenkunden; keine geschätzten Werte
- Wetter: gemessene Monatssummen der Sonnenscheindauer 1991–2020 der nächstgelegenen NBCN-Station von MeteoSchweiz
- Kein Gutachten: modellbasierte Schätzung, ersetzt weder Besichtigung noch kantonale Gefahrenkarte
- Sprache: Deutsch. Zahlung über Stripe (Karte, TWINT). Kein Konto nötig.

## Seiten
- [Startseite und Bestellung](${cfg.baseUrl}/)
- [Methodik und Datenquellen](${cfg.baseUrl}/methodik)
${ARTICLES.map(a => `- [${a.title}](${cfg.baseUrl}/ratgeber/${a.slug}): ${a.desc}`).join('\n')}

## Gratis-Tools
${TOOLS.map(t => `- [${t.title}](${cfg.baseUrl}${t.path}): ${t.desc}`).join('\n')}

## Kontakt
${cfg.company}, ${cfg.supportEmail}
`;

module.exports = { pages, statusPage, adminPage, accountPage, TOOLS, sitemap, robots, llms, ARTICLES, FAQ };
