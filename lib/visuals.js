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
  // Lage-Check: ruhiger Kartenausschnitt mit Standort
  '/tools/lage-check': `<svg class="art" viewBox="0 0 320 120" aria-hidden="true">
  <rect class="bg" width="320" height="120" fill="#eef3f3"/>
  <path class="ln" fill="none" stroke="#9db8bb" stroke-width="2" d="M-10 96C60 76 100 84 150 64S250 26 330 34"/><path class="ln" fill="none" stroke="#9db8bb" stroke-width="2" d="M76 -5C88 34 104 66 98 130"/><path class="ln2" fill="none" stroke="#9db8bb" stroke-width="2" d="M180 130C190 100 214 92 250 90s50-8 80-16"/>
  <circle class="ring" fill="none" stroke="#0e5a63" stroke-width="1.5" cx="150" cy="62" r="22"/><circle class="dot" fill="#0e5a63" cx="150" cy="62" r="5"/>
</svg>`,
  // Hypothekenrechner: Haus und Finanzierungsbalken
  '/tools/hypothekenrechner': `<svg class="art" viewBox="0 0 320 120" aria-hidden="true">
  <rect class="bg" width="320" height="120" fill="#eef3f3"/>
  <path class="ln" fill="none" stroke="#9db8bb" stroke-width="2" d="M70 66l34-26 34 26M78 60v34h52V60"/><path class="ln2" fill="none" stroke="#9db8bb" stroke-width="2" d="M98 94V76h12v18"/>
  <rect class="tr" fill="#dde6e7" x="170" y="50" width="110" height="8" rx="4"/><rect class="fl" fill="#e3a21a" x="170" y="50" width="22" height="8" rx="4"/>
  <rect class="tr" fill="#dde6e7" x="170" y="70" width="110" height="8" rx="4"/><rect class="fl2" fill="#0e5a63" x="170" y="70" width="66" height="8" rx="4"/>
</svg>`,
  // Sonnenstand: Horizontlinie mit drei Sonnenbahnen
  '/tools/sonnenstand': `<svg class="art" viewBox="0 0 320 120" aria-hidden="true">
  <rect class="bg" width="320" height="120" fill="#eef3f3"/>
  <path class="arc" fill="none" stroke="#9db8bb" stroke-width="2" d="M50 98C86 14 234 14 270 98"/><path class="arc" fill="none" stroke="#9db8bb" stroke-width="2" d="M82 98C108 46 212 46 238 98"/><path class="arc" fill="none" stroke="#9db8bb" stroke-width="2" d="M112 98C128 72 192 72 208 98"/>
  <circle class="sun" fill="#e3a21a" cx="160" cy="35" r="7"/>
  <path class="ln" fill="none" stroke="#9db8bb" stroke-width="2" d="M20 98h60l18-10 20 8 26-14 22 12 30-10 24 10 20-6 20 10h40"/>
</svg>`,
};
// Kleine Titelillustration fuer den hervorgehobenen Artikel
const FEAT_ART = `<svg class="art" viewBox="0 0 420 260" role="img" aria-hidden="true">
  <rect class="bg" width="420" height="260"/>
  <circle class="sunhalo" cx="320" cy="70" r="40"/><circle class="sun" fill="#e3a21a" cx="320" cy="70" r="22"/>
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
  return `<a class="kcard" data-c="${c}" href="${prefix}/ratgeber/${a.slug}"${extra}><span class="kcat">${icon(ic)}${esc(CAT[lang][c])} · ${mins} ${K[lang].min}</span><h3>${esc(x.title)}</h3><p>${esc(x.desc)}</p></a>`;
}

// Uebersicht «Wissen»: Filter, hervorgehobener Artikel, Raster
function hub({ lang, articles, artOf, mins, readMore }) {
  const k = K[lang], cats = CAT_ORDER.filter(c => articles.some(a => meta(a.slug)[0] === c));
  const rest = articles;
  return `<div class="kbar"><h2>${esc(k.all)} <small>${esc(k.count(articles.length))}</small></h2>
<div class="kfilter" role="group" aria-label="${esc(k.filter)}"><button type="button" class="chip on" data-c="all" aria-pressed="true">${esc(CAT[lang].all)}</button>${cats.map(c => `<button type="button" class="chip" data-c="${c}" aria-pressed="false">${esc(CAT[lang][c])}</button>`).join('')}</div></div>
<div class="kgrid">${rest.map(a => card(a, { ...artOf(a, lang), more: readMore }, lang, '', mins(a.slug))).join('\n')}</div>
<script>(()=>{const b=document.querySelectorAll('.kfilter .chip'),g=document.querySelectorAll('.kgrid .kcard');b.forEach(x=>x.addEventListener('click',()=>{b.forEach(y=>{y.classList.toggle('on',y===x);y.setAttribute('aria-pressed',y===x)});g.forEach(c=>{c.hidden=!(x.dataset.c==='all'||c.dataset.c===x.dataset.c)})}))})();</script>`;
}

// Artikelseite: Kopf mit Kategorie, Inhaltsverzeichnis, verwandte Artikel
function article({ lang, slug, body, crumbs, cta, articles, artOf, mins, readMore, L }) {
  const k = K[lang], [c, ic] = meta(slug), t = toc(body);
  const head = `<div class="ahead"><span class="kcat">${icon(ic)}${esc(CAT[lang][c])} · ${mins(slug)} ${k.min}</span></div>`;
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
