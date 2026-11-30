'use strict';
// Gestaltung der Wissens- und Tool-Seiten: Kategorien, Icons, Illustrationen, Inhaltsverzeichnis.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Kategorie und Icon je Artikel
const ART_META = {
  'lagebericht-immobilie': ['overview', 'i-house'],
  'checkliste-lage-immobilie': ['overview', 'i-check'],
  'sonnenstunden-berechnen': ['sun', 'i-sun'],
  'besonnung-wohnung-pruefen': ['sun', 'i-compass'],
  'sonneneinstrahlung-dach-solar': ['sun', 'i-sun'],
  'laermgrenzwerte-schweiz': ['noise', 'i-noise'],
  'hochspannung-mobilfunk-grenzwerte': ['radiation', 'i-radio'],
  'naturgefahren-hauskauf': ['hazards', 'i-hazard'],
  'bauprojekte-nachbarschaft-pruefen': ['projects', 'i-crane'],
  'hypothek-tragbarkeit-lage': ['finance', 'i-calc'],
};
const CAT_ORDER = ['overview', 'sun', 'noise', 'radiation', 'hazards', 'projects', 'finance'];
const CAT = {
  de: { all: 'Alle Themen', overview: 'Überblick', sun: 'Sonne und Licht', noise: 'Lärm', radiation: 'Strahlung', hazards: 'Naturgefahren', projects: 'Bauprojekte', finance: 'Finanzierung' },
  fr: { all: 'Tous les thèmes', overview: "Vue d'ensemble", sun: 'Soleil et lumière', noise: 'Bruit', radiation: 'Rayonnement', hazards: 'Dangers naturels', projects: 'Projets de construction', finance: 'Financement' },
  it: { all: 'Tutti i temi', overview: 'Panoramica', sun: 'Sole e luce', noise: 'Rumore', radiation: 'Radiazioni', hazards: 'Pericoli naturali', projects: 'Progetti edilizi', finance: 'Finanziamento' },
  en: { all: 'All topics', overview: 'Overview', sun: 'Sun and light', noise: 'Noise', radiation: 'Radiation', hazards: 'Natural hazards', projects: 'Building projects', finance: 'Financing' },
};
const K = {
  de: { min: 'Min. Lesezeit', toc: 'Inhalt', related: 'Weitere Artikel', featured: 'Zum Einstieg', filter: 'Nach Thema filtern', all: 'Alle Artikel', back: 'Zurück zur Übersicht', count: n => `${n} Artikel` },
  fr: { min: 'min de lecture', toc: 'Sommaire', related: 'Autres articles', featured: 'Pour commencer', filter: 'Filtrer par thème', all: 'Tous les articles', back: "Retour à l'aperçu", count: n => `${n} articles` },
  it: { min: 'min di lettura', toc: 'Indice', related: 'Altri articoli', featured: 'Per iniziare', filter: 'Filtra per tema', all: 'Tutti gli articoli', back: 'Torna alla panoramica', count: n => `${n} articoli` },
  en: { min: 'min read', toc: 'Contents', related: 'More articles', featured: 'Start here', filter: 'Filter by topic', all: 'All articles', back: 'Back to overview', count: n => `${n} articles` },
};
const FEATURED = 'checkliste-lage-immobilie';

const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="/img/icons.svg#${id}"/></svg>`;
const words = html => String(html).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const readMin = html => Math.max(2, Math.round(words(html) / 200));
const meta = slug => ART_META[slug] || ['overview', 'i-house'];

// Ueberschriften h2 mit Ankern versehen und Inhaltsverzeichnis bilden
function toc(html) {
  const items = [], used = new Set();
  const out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (m, inner) => {
    let id = inner.replace(/<[^>]+>/g, '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'abschnitt';
    while (used.has(id)) id += '-2'; used.add(id); items.push([id, inner.replace(/<[^>]+>/g, '')]);
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, items };
}

// ---- Illustrationen (inline SVG, Farben ueber CSS-Variablen, funktioniert im Dunkelmodus) ----
const ART = {
  // Lage-Check: Kartenausschnitt mit Standort und vier Kennzahlen
  '/tools/lage-check': `<svg class="art" viewBox="0 0 320 150" role="img" aria-hidden="true">
  <rect class="bg" width="320" height="150"/>
  <g class="grid"><path d="M0 38H320M0 76H320M0 114H320M64 0V150M128 0V150M192 0V150M256 0V150"/></g>
  <path class="road" d="M-10 120C60 96 96 104 150 78S250 30 330 40"/><path class="road2" d="M70 -5C84 40 104 80 98 160"/>
  <path class="water" d="M220 150c10-22 34-30 60-28s34-10 50-14v42z"/>
  <circle class="pulse" cx="150" cy="78" r="26"/><circle class="pulse2" cx="150" cy="78" r="14"/>
  <path class="pin" d="M150 50c-11 0-19 8-19 18 0 14 19 30 19 30s19-16 19-30c0-10-8-18-19-18z"/><circle class="pinc" cx="150" cy="68" r="6.5"/>
  <g class="chip"><rect x="14" y="12" width="58" height="34" rx="9"/><use href="/img/icons.svg#i-noise" x="21" y="19" width="20" height="20"/><rect class="bar" x="45" y="24" width="20" height="4" rx="2"/><rect class="bar2" x="45" y="31" width="13" height="4" rx="2"/></g>
  <g class="chip"><rect x="248" y="12" width="58" height="34" rx="9"/><use href="/img/icons.svg#i-transit" x="255" y="19" width="20" height="20"/><rect class="bar" x="279" y="24" width="20" height="4" rx="2"/><rect class="bar2" x="279" y="31" width="13" height="4" rx="2"/></g>
  <g class="chip"><rect x="14" y="104" width="58" height="34" rx="9"/><use href="/img/icons.svg#i-hazard" x="21" y="111" width="20" height="20"/><rect class="bar" x="45" y="116" width="20" height="4" rx="2"/><rect class="bar2" x="45" y="123" width="13" height="4" rx="2"/></g>
  <g class="chip"><rect x="248" y="104" width="58" height="34" rx="9"/><use href="/img/icons.svg#i-radio" x="255" y="111" width="20" height="20"/><rect class="bar" x="279" y="116" width="20" height="4" rx="2"/><rect class="bar2" x="279" y="123" width="13" height="4" rx="2"/></g>
</svg>`,
  // Hypothekenrechner: Haus, Finanzierungsbalken und Tragbarkeits-Anzeige
  '/tools/hypothekenrechner': `<svg class="art" viewBox="0 0 320 150" role="img" aria-hidden="true">
  <rect class="bg" width="320" height="150"/>
  <path class="hill" d="M0 128c50-14 90-10 140-4s110 6 180-10v36H0z"/>
  <g class="house"><path class="roof" d="M34 74l42-34 42 34"/><rect class="wall" x="44" y="72" width="64" height="52" rx="3"/><rect class="door" x="68" y="96" width="16" height="28" rx="2"/><rect class="win" x="52" y="82" width="12" height="10" rx="1.5"/><rect class="win" x="88" y="82" width="12" height="10" rx="1.5"/></g>
  <g transform="translate(142 30)">
    <rect class="track" width="160" height="16" rx="8"/><rect class="seg1" width="32" height="16" rx="8"/><rect class="seg2" x="32" width="107" height="16"/><rect class="seg3" x="139" width="21" height="16" rx="0"/>
    <rect class="track" y="34" width="160" height="10" rx="5"/><rect class="seg2" y="34" width="96" height="10" rx="5"/>
    <rect class="track" y="56" width="160" height="10" rx="5"/><rect class="seg1" y="56" width="58" height="10" rx="5"/>
  </g>
  <g transform="translate(232 120)"><path class="gtrack" d="M-34 0a34 34 0 0 1 68 0"/><path class="gval" d="M-34 0a34 34 0 0 1 21-31.4"/><circle class="gdot" cx="-13" cy="-31.4" r="4"/></g>
  <text class="pct" x="232" y="116" text-anchor="middle">≤ ⅓</text>
</svg>`,
  // Sonnenstand: Horizont mit Sonnenbahnen Sommer, Tag-und-Nacht-Gleiche, Winter
  '/tools/sonnenstand': `<svg class="art" viewBox="0 0 320 150" role="img" aria-hidden="true">
  <rect class="bg" width="320" height="150"/>
  <path class="arc s" d="M30 122C70 10 250 10 290 122"/><path class="arc e" d="M58 122C92 44 228 44 262 122"/><path class="arc w" d="M92 122C116 78 204 78 228 122"/>
  <circle class="sunhalo" cx="160" cy="38" r="20"/><circle class="sun" cx="160" cy="38" r="11"/>
  <path class="mtn2" d="M0 150V112l34-20 26 14 30-30 34 26 22-10 28 18 40-34 32 24 26-14 48 24V150z"/>
  <path class="mtn" d="M0 150v-22l46-12 40 8 54-14 52 12 44-10 84 18V150z"/>
  <g class="tick"><path d="M160 150v-8M30 150v-6M290 150v-6"/></g>
</svg>`,
};
// Kleine Titelillustration fuer den hervorgehobenen Artikel
const FEAT_ART = `<svg class="art" viewBox="0 0 420 260" role="img" aria-hidden="true">
  <rect class="bg" width="420" height="260"/>
  <circle class="sunhalo" cx="320" cy="70" r="40"/><circle class="sun" cx="320" cy="70" r="22"/>
  <path class="mtn2" d="M0 260V170l60-38 44 26 56-58 62 50 40-20 52 34 70-56 36 28V260z"/>
  <path class="mtn" d="M0 260v-46l80-20 70 14 90-22 90 18 90-16V260z"/>
  <g class="sheet" transform="translate(54 40) rotate(-4)"><rect width="150" height="186" rx="12"/>
    <g class="row"><rect class="box on" x="16" y="22" width="16" height="16" rx="4"/><path class="tickm" d="M20 30l4 4 7-8"/><rect class="line" x="42" y="26" width="88" height="8" rx="4"/></g>
    <g class="row"><rect class="box on" x="16" y="56" width="16" height="16" rx="4"/><path class="tickm" d="M20 64l4 4 7-8"/><rect class="line" x="42" y="60" width="70" height="8" rx="4"/></g>
    <g class="row"><rect class="box on" x="16" y="90" width="16" height="16" rx="4"/><path class="tickm" d="M20 98l4 4 7-8"/><rect class="line" x="42" y="94" width="80" height="8" rx="4"/></g>
    <g class="row"><rect class="box" x="16" y="124" width="16" height="16" rx="4"/><rect class="line" x="42" y="128" width="60" height="8" rx="4"/></g>
    <g class="row"><rect class="box" x="16" y="158" width="16" height="16" rx="4"/><rect class="line" x="42" y="162" width="76" height="8" rx="4"/></g>
  </g>
</svg>`;

function card(a, x, lang, prefix, mins, extra = '') {
  const [c, ic] = meta(a.slug);
  return `<a class="kcard k-${c}" data-c="${c}" href="${prefix}/ratgeber/${a.slug}"${extra}><span class="kic k-${c}">${icon(ic)}</span><span class="kcat">${esc(CAT[lang][c])} · ${mins} ${K[lang].min}</span><h3>${esc(x.title)}</h3><p>${esc(x.desc)}</p><span class="more">${esc(x.more)}</span></a>`;
}

// Uebersicht «Wissen»: Filter, hervorgehobener Artikel, Raster
function hub({ lang, articles, artOf, mins, readMore }) {
  const k = K[lang], cats = CAT_ORDER.filter(c => articles.some(a => meta(a.slug)[0] === c));
  const feat = articles.find(a => a.slug === FEATURED) || articles[0], fx = artOf(feat, lang), [fc] = meta(feat.slug);
  const rest = articles.filter(a => a !== feat);
  return `<a class="kfeat" href="/ratgeber/${feat.slug}"><div class="kfeat-art">${FEAT_ART}</div><div class="kfeat-txt"><span class="eyebrow">${esc(k.featured)}</span><span class="kcat">${esc(CAT[lang][fc])} · ${mins(feat.slug)} ${k.min}</span><h2>${esc(fx.title)}</h2><p>${esc(fx.desc)}</p><span class="more">${esc(readMore)}</span></div></a>
<div class="kbar"><h2>${esc(k.all)} <small>${esc(k.count(articles.length))}</small></h2>
<div class="kfilter" role="group" aria-label="${esc(k.filter)}"><button type="button" class="chip on" data-c="all" aria-pressed="true">${esc(CAT[lang].all)}</button>${cats.map(c => `<button type="button" class="chip" data-c="${c}" aria-pressed="false"><span class="dot k-${c}"></span>${esc(CAT[lang][c])}</button>`).join('')}</div></div>
<div class="kgrid">${rest.map(a => card(a, { ...artOf(a, lang), more: readMore }, lang, '', mins(a.slug))).join('\n')}</div>
<script>(()=>{const b=document.querySelectorAll('.kfilter .chip'),g=document.querySelectorAll('.kgrid .kcard');b.forEach(x=>x.addEventListener('click',()=>{b.forEach(y=>{y.classList.toggle('on',y===x);y.setAttribute('aria-pressed',y===x)});g.forEach(c=>{c.hidden=!(x.dataset.c==='all'||c.dataset.c===x.dataset.c)})}))})();</script>`;
}

// Artikelseite: Kopf mit Kategorie, Inhaltsverzeichnis, verwandte Artikel
function article({ lang, slug, body, crumbs, cta, articles, artOf, mins, readMore, L }) {
  const k = K[lang], [c, ic] = meta(slug), t = toc(body);
  const head = `<div class="ahead"><span class="kic k-${c}">${icon(ic)}</span><span class="kcat">${esc(CAT[lang][c])} · ${mins(slug)} ${k.min}</span></div>`;
  const withHead = t.html.replace(/(<h1>[\s\S]*?<\/h1>)/, `${head}$1`);
  const same = articles.filter(a => a.slug !== slug && meta(a.slug)[0] === c), others = articles.filter(a => a.slug !== slug && meta(a.slug)[0] !== c);
  const rel = [...same, ...others].slice(0, 3);
  const tocHtml = t.items.length > 2 ? `<aside class="toc"><nav aria-label="${esc(k.toc)}"><b>${esc(k.toc)}</b><ol>${t.items.map(([id, s]) => `<li><a href="#${id}">${esc(s)}</a></li>`).join('')}</ol></nav></aside>` : '';
  return `<div class="artwrap${tocHtml ? '' : ' notoc'}"><article class="prose art">${crumbs}${withHead}${cta}</article>${tocHtml}</div>
<section class="band related"><div class="kbar"><h2>${esc(k.related)}</h2><a href="${L}/ratgeber">${esc(k.back)} →</a></div><div class="kgrid">${rel.map(a => card(a, { ...artOf(a, lang), more: readMore }, lang, L, mins(a.slug))).join('')}</div></section>`;
}

// Tool-Karte mit Illustration
const toolCard = (path, x, href, open) => `<a class="tcard" href="${href}"><div class="tart">${ART[path] || ''}</div><div class="tbody"><h3>${esc(x.short)}</h3><p>${esc(x.desc)}</p><span class="more">${esc(open)}</span></div></a>`;
const TOOL_ICON = { '/tools/lage-check': 'i-check', '/tools/hypothekenrechner': 'i-calc', '/tools/sonnenstand': 'i-compass' };
// Tool-Seite: Illustration neben dem Titel
const toolHead = (html, path) => html.replace(/(<h1>[\s\S]*?<\/h1>\s*<p class="lead">[\s\S]*?<\/p>)/, `<div class="thead"><div>$1</div><div class="tart">${ART[path] || ''}</div></div>`);

module.exports = { ART, TOOL_ICON, hub, article, toolCard, toolHead, readMin, icon };
