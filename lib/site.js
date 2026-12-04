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

const I = require('./i18n'), { LANGS, META, UI, prefix, fill } = I;
const B0 = () => cfg.brand;
const tx = (l, k) => fill(UI[l][k] ?? UI.de[k], { B: esc(cfg.brand), P: price() });
const artOf = (a, l) => l === 'de' ? { short: a.short, title: a.title, desc: a.desc } : (([short, title, desc]) => ({ short, title, desc }))(I.ART_T[a.slug][l]);
const toolOf = (t, l) => (([short, title, desc]) => ({ short, title, desc }))(I.TOOLS_T[t.path][l]);
const faqOf = l => l === 'de' ? FAQ : I.FAQ_T[l].map(([q, a]) => [fill(q, { B: cfg.brand, P: price() }), fill(a, { B: cfg.brand, P: price() })]);

// Cache-Busting: Browser halten /styles.css und /app.js 7 Tage; die Version im Link erzwingt nach jedem Deploy die neue Datei
const ASSET_V = require('crypto').createHash('sha1').update(['styles.css', 'app.js'].map(f => { try { return fs.readFileSync(path.join(__dirname, '..', 'public', f)); } catch { return ''; } }).join('')).digest('hex').slice(0, 10);
// single: Seite gibt es nur auf Deutsch (keine Sprachumschaltung, keine hreflang-Verweise)
function layout({ lang = 'de', pathname, title, desc, body, schema = [], noindex = false, ogType = 'website', single = false }) {
  const L = prefix(lang), M = META[lang], url = cfg.baseUrl + L + pathname, B = esc(cfg.brand), t = k => tx(lang, k);
  const org = { '@type': 'Organization', '@id': `${cfg.baseUrl}/#org`, name: cfg.brand, url: cfg.baseUrl, logo: `${cfg.baseUrl}/img/icon.svg`, email: cfg.supportEmail };
  const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'WebSite', '@id': `${cfg.baseUrl}/#site`, url: cfg.baseUrl, name: cfg.brand, inLanguage: LANGS.map(x => META[x].html), publisher: { '@id': `${cfg.baseUrl}/#org` } }, ...schema] };
  const alt = noindex || single ? '' : LANGS.map(x => `<link rel="alternate" hreflang="${META[x].html.slice(0, 2)}" href="${esc(cfg.baseUrl + prefix(x) + pathname)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(cfg.baseUrl + pathname)}">`;
  const sw = single ? '' : `<nav class="lang" aria-label="${esc(t('language'))}">${LANGS.map(x => `<a href="${prefix(x)}${pathname === '/' && x !== 'de' ? '/' : pathname}" hreflang="${x}" lang="${x}"${x === lang ? ' aria-current="true"' : ''}>${x.toUpperCase()}</a>`).join('')}</nav>`;
  return `<!doctype html>
<html lang="${M.html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(url)}">`}${alt}
<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="${B}"><meta property="og:locale" content="${M.og}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${cfg.baseUrl}/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0e5a63">
<link rel="stylesheet" href="/styles.css?v=${ASSET_V}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">${t('skip')}</a>
<header class="top">
  <a class="logo" href="${L}/" aria-label="${B} ${t('home')}"><img src="/img/icon.svg" alt="" width="30" height="30"><span>${B.toLowerCase()}</span></a>
  <nav aria-label="${t('navMain')}"><a href="${L}/tools">${t('tools')}</a><a href="${L}/ratgeber">${t('knowledge')}</a><a href="${L}/firmen">${t('business')}</a><a href="${L}/methodik">${t('method')}</a><a class="btn small" href="${L}/#bestellen">${t('order')}</a></nav>
  ${sw}
</header>
<main id="main">
${body}
</main>
<footer>
  <div><a class="logo" href="${L}/"><img src="/img/icon.svg" alt="" width="24" height="24"><span>${B.toLowerCase()}</span></a><p>${t('tagline')}<br>© ${new Date().getFullYear()} ${esc(cfg.company)}</p>${sw}</div>
  <nav aria-label="${t('tools')}"><b>${t('tools')}</b>${TOOLS.map(x => `<a href="${L}${x.path}">${esc(toolOf(x, lang).short)}</a>`).join('')}</nav>
  <nav aria-label="${t('knowledge')}"><b>${t('knowledge')}</b>${ARTICLES.map(a => `<a href="${L}/ratgeber/${a.slug}">${esc(artOf(a, lang).short)}</a>`).join('')}<a href="${L}/gemeinden">${esc(require('./gemeinden').T[lang].crumbs.replace(/^./, c => c.toUpperCase()))}</a></nav>
  <nav aria-label="${t('legal')}"><b>${B}</b><a href="${L}/methodik">${t('methodFull')}</a><a href="/nachbarschaft">Nachbarschaft und Baualarm</a><a href="/steigerungen">Steigerungen</a><a href="${L}/agb">${t('terms')}</a><a href="${L}/datenschutz">${t('privacy')}</a><a href="${L}/impressum">${t('imprint')}</a><a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a></nav>
  <p class="small">${t('geoNote')} ${t('footNote')}</p>
</footer>
</body>
</html>`;
}

const cache = new Map();
// Interne Links in uebersetzten Seiten auf die Sprachversion umbiegen (Dateien, API, Firmenportal bleiben)
const relink = (html, lang) => lang === 'de' ? html : html.replace(/href="\/(?!(?:api|img|firma|admin|muster\.pdf|styles\.css|app\.js|fr\/|it\/|en\/)\b)/g, `href="/${lang}/`)
  .replace(/'\/bericht\/'/g, `'/${lang}/bericht/'`).replace(/'de-CH'/g, `'${META[lang].locale}'`);
function fragment(name, lang = 'de') {
  const key = `${lang}:${name}`;
  if (!cache.has(key) || process.env.NODE_ENV !== 'production') {
    const f = path.join(dir, ...(lang === 'de' ? [] : [lang]), `${name}.html`);
    const raw = fs.readFileSync(fs.existsSync(f) ? f : path.join(dir, `${name}.html`), 'utf8');
    const L = prefix(lang);
    cache.set(key, relink(raw.replace(/\{\{BRAND\}\}/g, esc(cfg.brand)).replace(/\{\{PRICE\}\}/g, price()).replace(/\{\{COMPANY\}\}/g, esc(cfg.company))
      .replace(/\{\{MAIL\}\}/g, esc(cfg.supportEmail)).replace(/\{\{DOMAIN\}\}/g, esc(cfg.brandDomain)).replace(/\{\{BASE\}\}/g, esc(cfg.baseUrl)).replace(/\{\{UPDATED\}\}/g, '10. November 2026')
      .replace(/\{\{FAQ\}\}/g, faqOf(lang).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n'))
      .replace(/(?:<div class="cards">)?\{\{ARTICLES\}\}(?:<\/div>)?/g, () => V.hub({ lang, articles: ARTICLES, artOf, mins: slug => mins(slug, lang), readMore: tx(lang, 'readMore') })), lang));
  }
  return cache.get(key);
}
const V = require('./visuals');
const mins = (slug, lang) => V.readMin(fragment(`ratgeber-${slug}`, lang));
const TOOLS = [
  { path: '/tools/lage-check', frag: 'tool-lage-check' },
  { path: '/tools/hypothekenrechner', frag: 'tool-hypothekenrechner' },
  { path: '/tools/sonnenstand', frag: 'tool-sonnenstand' },
].map(t => ({ ...t, ...toolOf(t, 'de') }));
const pkgRows = lang => cfg.packages.map(p => `<tr><td>${p.credits} ${tx(lang, 'reports')}</td><td>CHF ${(p.priceRappen / 100).toLocaleString('de-CH')}</td><td>CHF ${(p.priceRappen / 100 / p.credits).toFixed(2)}</td><td><button class="btn small" data-pkg="${p.id}">${tx(lang, 'choose')}</button></td></tr>`).join('');
const crumbs = (lang, items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: cfg.baseUrl + prefix(lang) + p })) });

const pages = {};
for (const lang of LANGS) {
  const L = prefix(lang), T = UI[lang].t, m = k => T[k].map(v => fill(v, { B: cfg.brand, P: price(), MIN: (Math.min(...cfg.packages.map(p => p.priceRappen / p.credits)) / 100).toFixed(2) }));
  const st = tx(lang, 'start'), add = (p, fn) => { pages[L + p] = fn; if (lang !== 'de' && p === '/') pages[L] = fn; };
  add('/', () => { const [title, desc] = m('home'), [pn, pd] = UI[lang].product.map(v => fill(v, { B: cfg.brand }));
    return layout({ lang, pathname: '/', title, desc, body: fragment('home', lang).replace('src="/app.js"', `src="/app.js?v=${ASSET_V}"`).replace('<section id="fragen" class="faq">', () => require('./gemeinden').homeBlock(lang, L) + '<section id="fragen" class="faq">').replace(/<a class="card tool" href="((?:\/(?:fr|it|en))?(\/tools\/[a-z-]+))"><svg><use href="[^"]+"\/><\/svg>/g, (m, href, p) => `<a class="card tool" href="${href}"><div class="tart">${V.ART[p] || ''}</div>`),
      schema: [
        { '@type': 'Product', '@id': `${cfg.baseUrl}/#bericht`, name: pn, description: pd, category: 'Real estate location analysis', brand: { '@type': 'Brand', name: cfg.brand }, image: `${cfg.baseUrl}/img/og.png`,
          offers: { '@type': 'Offer', price: (cfg.priceRappen / 100).toFixed(2), priceCurrency: 'CHF', availability: 'https://schema.org/InStock', url: `${cfg.baseUrl}${L}/#bestellen`, areaServed: { '@type': 'Country', name: 'CH' }, seller: { '@id': `${cfg.baseUrl}/#org` },
            // Digitales Produkt: Zustellung sofort per Download/E-Mail, kostenlos; kein Rueckgaberecht (AGB Ziff. 6)
            shippingDetails: { '@type': 'OfferShippingDetails', shippingRate: { '@type': 'MonetaryAmount', value: '0', currency: 'CHF' }, shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'CH' },
              deliveryTime: { '@type': 'ShippingDeliveryTime', handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' }, transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' } } },
            hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'CH', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted', merchantReturnLink: `${cfg.baseUrl}${L}/agb` } } },
        { '@type': 'FAQPage', inLanguage: META[lang].html, mainEntity: faqOf(lang).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      ] }); });
  add('/methodik', () => { const [title, desc] = m('method'); return layout({ lang, pathname: '/methodik', title, desc, body: fragment('methodik', lang), schema: [crumbs(lang, [[st, '/'], [tx(lang, 'method'), '/methodik']])] }); });
  add('/ratgeber', () => { const [title, desc] = m('knowledge'); return layout({ lang, pathname: '/ratgeber', title, desc, body: fragment('ratgeber', lang), schema: [crumbs(lang, [[st, '/'], [tx(lang, 'knowledge'), '/ratgeber']])] }); });
  add('/firmen', () => { const [title, desc] = m('business'); return layout({ lang, pathname: '/firmen', title, desc, body: fragment('firmen', lang).replace('{{PACKAGES}}', pkgRows(lang)), schema: [crumbs(lang, [[st, '/'], [tx(lang, 'business'), '/firmen']])] }); });
  for (const [p, k, f] of [['/agb', 'terms', 'agb'], ['/datenschutz', 'privacy', 'datenschutz'], ['/impressum', 'imprint', 'impressum']])
    add(p, () => { const [title, desc] = m(k); return layout({ lang, pathname: p, title, desc, body: fragment(f, lang) }); });
  add('/tools', () => { const [title, desc] = m('tools');
    return layout({ lang, pathname: '/tools', title, desc,
      body: `<section class="band"><nav class="crumbs" aria-label="${tx(lang, 'crumbs')}"><a href="${L}/">${st}</a> › Tools</nav><h1 style="font-size:clamp(1.8rem,4vw,2.6rem);margin:10px 0">${tx(lang, 'toolsH1')}</h1><p class="sub">${tx(lang, 'toolsSub')}</p><div class="tcards">${TOOLS.map(t => V.toolCard(t.path, toolOf(t, lang), L + t.path, tx(lang, 'open'))).join('')}</div></section>`,
      schema: [crumbs(lang, [[st, '/'], ['Tools', '/tools']])] }); });
  for (const t of TOOLS) add(t.path, () => { const x = toolOf(t, lang);
    return layout({ lang, pathname: t.path, title: `${x.title} – ${cfg.brand}`, desc: x.desc, body: V.toolHead(fragment(t.frag, lang), t.path),
      schema: [crumbs(lang, [[st, '/'], ['Tools', '/tools'], [x.short, t.path]]), { '@type': 'WebApplication', name: x.title, url: cfg.baseUrl + L + t.path, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', inLanguage: META[lang].html, offers: { '@type': 'Offer', price: '0', priceCurrency: 'CHF' }, publisher: { '@id': `${cfg.baseUrl}/#org` } }] }); });
  for (const a of ARTICLES) { const p = `/ratgeber/${a.slug}`;
    add(p, () => { const x = artOf(a, lang);
      return layout({ lang, pathname: p, title: `${x.title} – ${cfg.brand}`, desc: x.desc, ogType: 'article',
        body: V.article({ lang, slug: a.slug, L, articles: ARTICLES, artOf, mins: sl => mins(sl, lang), readMore: tx(lang, 'readMore'), body: fragment(`ratgeber-${a.slug}`, lang),
          crumbs: `<nav class="crumbs" aria-label="${tx(lang, 'crumbs')}"><a href="${L}/">${st}</a> › <a href="${L}/ratgeber">${tx(lang, 'knowledge')}</a></nav>`,
          cta: `<aside class="cta"><h2>${tx(lang, 'ctaH')}</h2><p>${tx(lang, 'ctaP')}</p><a class="btn" href="${L}/#bestellen">${tx(lang, 'order')}</a></aside>` }),
        schema: [crumbs(lang, [[st, '/'], [tx(lang, 'knowledge'), '/ratgeber'], [x.short, p]]),
          { '@type': 'Article', headline: x.title, description: x.desc, inLanguage: META[lang].html, datePublished: UPDATED, dateModified: UPDATED, mainEntityOfPage: cfg.baseUrl + L + p, author: { '@id': `${cfg.baseUrl}/#org` }, publisher: { '@id': `${cfg.baseUrl}/#org` } }] }); }); }
}
if (cfg.partnerProgram) for (const lang of LANGS) pages[prefix(lang) + '/partner'] = () => {
  const p = require('./partner-page').page(lang, { prefix, tx, icon: V.icon, rate: cfg.partnerRate, priceRappen: cfg.priceRappen, base: cfg.baseUrl, mail: cfg.supportEmail,
    min: (Math.min(...cfg.packages.map(x => x.priceRappen / x.credits)) / 100).toFixed(2) });
  return layout({ lang, pathname: '/partner', title: p.title, desc: p.desc, body: p.body, schema: [crumbs(lang, [[tx(lang, 'start'), '/'], ['Partner', '/partner']])] });
};
const GEM = require('./gemeinden');
for (const lang of LANGS) GEM.register((p, fn) => { pages[prefix(lang) + p] = fn; }, lang, { prefix, tx, crumbs, layout, price: price(), brand: cfg.brand,
  updated: (d, l) => d ? new Date(d).toLocaleDateString(META[l].locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '' });
const accountPage = () => layout({ pathname: '/firma', title: `Firmenkonto – ${cfg.brand}`, desc: 'Firmenkonto: Berichte bestellen, Logo, API-Schlüssel.', body: fragment('firma'), noindex: true });
const adminPage = () => layout({ pathname: '/admin', title: `Admin – ${cfg.brand}`, desc: 'Admin', body: fragment('admin'), noindex: true });
const statusPage = (lang = 'de') => { const [title, desc] = UI[lang].t.status.map(v => fill(v, { B: cfg.brand })); return layout({ lang, pathname: '/bericht', title, desc, body: fragment('bericht', lang), noindex: true }); };
const notFoundPage = (lang = 'de') => pages[prefix(lang) + '/']().replace('<main id="main">', `<main id="main"><p class="banner" style="margin:16px auto;max-width:800px">${tx(lang, 'notFound')}</p>`).replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">');

const basePaths = () => Object.keys(pages).filter(p => !/^\/(fr|it|en)(\/|$)/.test(p) && !['/datenschutz', '/impressum'].includes(p));
let SM = null;
const EXTRA_URLS = ['/nachbarschaft', '/steigerungen']; // nur deutsch, siehe lib/produkte.js
const sitemap = () => SM || (SM = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${basePaths().flatMap(p => LANGS.map(l => `<url><loc>${cfg.baseUrl}${prefix(l)}${p === '/' && l !== 'de' ? '/' : p}</loc><lastmod>${UPDATED}</lastmod>${LANGS.map(x => `<xhtml:link rel="alternate" hreflang="${x}" href="${cfg.baseUrl}${prefix(x)}${p === '/' && x !== 'de' ? '/' : p}"/>`).join('')}</url>`)).join('\n')}\n${EXTRA_URLS.map(p => `<url><loc>${cfg.baseUrl}${p}</loc><lastmod>${UPDATED}</lastmod></url>`).join('\n')}\n</urlset>\n`);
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
- Sprachen: Deutsch, Französisch, Italienisch, Englisch (/fr, /it, /en). Zahlung über Stripe (Karte, TWINT). Kein Konto nötig.

## Seiten
- [Startseite und Bestellung](${cfg.baseUrl}/)
- [Methodik und Datenquellen](${cfg.baseUrl}/methodik)
- [Lage aller Schweizer Gemeinden](${cfg.baseUrl}/gemeinden): Sonnenschein, ÖV-Güteklasse, Strassenlärm, Radon und Erdbebenzone am Ortszentrum jeder Gemeinde, nach Kanton
${ARTICLES.map(a => `- [${a.title}](${cfg.baseUrl}/ratgeber/${a.slug}): ${a.desc}`).join('\n')}

## Gratis-Tools
${TOOLS.map(t => `- [${t.title}](${cfg.baseUrl}${t.path}): ${t.desc}`).join('\n')}

## Kontakt
${cfg.company}, ${cfg.supportEmail}
`;

module.exports = { layout, pages, statusPage, adminPage, accountPage, notFoundPage, TOOLS, sitemap, robots, llms, ARTICLES, FAQ };
