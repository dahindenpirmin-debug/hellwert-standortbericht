'use strict';
// Gemeinsames Erscheinungsbild der Zusatzberichte (Nachbarschaftsbericht, Bieterdossier): Titelseite, Seitenrahmen,
// Luftbilder des Bundes (SWISSIMAGE, swisstopo) mit Markierungen und der Link auf map.geo.admin.ch.
const cfg = require('./config'), geo = require('./geo');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SWISSIMAGE = 'ch.swisstopo.swissimage';

// Luftbild als Bildadresse (JPEG vom WMS des Bundes) und Link auf die Karte des Bundes mit Luftbild und Markierung
const aerialUrl = (E, N, widthM, wPx = 1200, hPx = 800) => geo.wmsUrl(SWISSIMAGE, E, N, widthM, wPx, hPx, false);
const mapLink = (E, N, z = 11) => `https://map.geo.admin.ch/#/map?lang=de&center=${Math.round(E)},${Math.round(N)}&z=${z}&bgLayer=${SWISSIMAGE}&topic=ech&crosshair=marker`;
const mapShort = 'map.geo.admin.ch';

// Luftbild mit Ueberlagerung. marks: [{E,N,label,color,r}], rings: Radien in Metern um die Mitte, pin: Mitte markieren
function aerial({ E, N, widthM, wPx = 1200, hPx = 800, marks = [], rings = [], pin = true, cls = '', link = true, z }) {
  const k = wPx / widthM, X = e => (wPx / 2 + (e - E) * k).toFixed(1), Y = n => (hPx / 2 - (n - N) * k).toFixed(1), f = Math.max(1, wPx / 600);
  const sc = [20, 50, 100, 200, 500, 1000].find(m => m * k >= wPx * 0.12) || 1000;
  const svg = `<svg viewBox="0 0 ${wPx} ${hPx}" preserveAspectRatio="none" aria-hidden="true">
${rings.map(r => `<circle cx="${wPx / 2}" cy="${hPx / 2}" r="${(r * k).toFixed(1)}" fill="none" stroke="#fff" stroke-width="${2 * f}" stroke-dasharray="${8 * f} ${7 * f}" opacity=".9"/><text x="${(wPx / 2 + r * k * 0.71 + 5 * f).toFixed(1)}" y="${(hPx / 2 - r * k * 0.71 - 4 * f).toFixed(1)}" font-size="${13 * f}" font-weight="700" fill="#fff" stroke="#16222b" stroke-width="${3 * f}" paint-order="stroke">${r} m</text>`).join('')}
${marks.map(m => { const r = (m.r || 11) * f; return `<circle cx="${X(m.E)}" cy="${Y(m.N)}" r="${r}" fill="${m.color || '#c8553d'}" stroke="#fff" stroke-width="${2.5 * f}"/>${m.label != null ? `<text x="${X(m.E)}" y="${(+Y(m.N) + 4.5 * f).toFixed(1)}" text-anchor="middle" font-size="${12 * f}" font-weight="700" fill="#fff">${esc(m.label)}</text>` : ''}`; }).join('')}
${pin ? `<circle cx="${wPx / 2}" cy="${hPx / 2}" r="${13 * f}" fill="#0e5a63" stroke="#fff" stroke-width="${3 * f}"/><circle cx="${wPx / 2}" cy="${hPx / 2}" r="${4 * f}" fill="#fff"/>` : ''}
<g transform="translate(${14 * f},${hPx - 14 * f})"><rect x="0" y="${-5 * f}" width="${(sc * k).toFixed(1)}" height="${5 * f}" fill="#fff" stroke="#16222b" stroke-width="${f}"/><text x="${(sc * k + 6 * f).toFixed(1)}" y="0" font-size="${12 * f}" font-weight="700" fill="#fff" stroke="#16222b" stroke-width="${3 * f}" paint-order="stroke">${sc} m</text></g></svg>`;
  return `<div class="aerial ${cls}" style="aspect-ratio:${wPx}/${hPx}"><img src="${esc(aerialUrl(E, N, widthM, wPx, hPx))}" alt="Luftbild" loading="lazy">${svg}<span class="cr">Luftbild © swisstopo</span></div>${link ? `<div class="maplink"><a href="${esc(mapLink(E, N, z))}" rel="noopener">Auf ${mapShort} öffnen</a></div>` : ''}`;
}
// Stile fuer Luftbilder: in Berichten und auf den Webseiten gleich
const AERIAL_CSS = `.aerial{position:relative;overflow:hidden;background:#e6eaee;border-radius:6px;width:100%}.aerial img,.aerial svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.aerial .cr{position:absolute;right:4px;bottom:3px;font-size:7pt;color:#16222b;background:rgba(255,255,255,.78);padding:0 4px;border-radius:2px}.maplink{font-size:8.5pt;margin-top:3px}.maplink a{color:#0e5a63}`;

// Seitenrahmen und Titelseite fuer PDF-Berichte (A4). Die Titelseite ist randlos, die Folgeseiten tragen Fusszeile und Seitenzahl.
const css = product => `@page{size:A4;margin:17mm 16mm 19mm;@bottom-left{content:"${cfg.brand} · ${product}";font:7.5pt Arial,sans-serif;color:#8a94a0}@bottom-right{content:counter(page) " / " counter(pages);font:7.5pt Arial,sans-serif;color:#8a94a0}}
@page :first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#16222b;font-size:10pt;line-height:1.45;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cover{height:297mm;page-break-after:always;position:relative;overflow:hidden}.cover .top{background:linear-gradient(160deg,#0b3d44,#0e5a63 55%,#2a7f86);color:#fff;height:120mm;padding:18mm}
.brandrow{display:flex;align-items:center;gap:6mm}.brandrow .lw{height:10mm;width:auto}.brandrow .k{letter-spacing:3px;font-size:8pt;opacity:.85;border-left:1px solid rgba(255,255,255,.4);padding-left:6mm}
.cover h1{font-size:30pt;font-weight:300;margin:12mm 0 6mm;line-height:1.12;border-left:4px solid #f0a202;padding-left:6mm}.cover .t{letter-spacing:2px;font-size:7.5pt;opacity:.85;text-transform:uppercase}
.cover .mapwrap{margin:-36mm 18mm 0;border:2mm solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.22);background:#fff}.cover .mapwrap .aerial{border-radius:0}.cover .mapwrap .maplink{display:none}
.cover .stats{margin:8mm 18mm 0;display:grid;grid-template-columns:repeat(3,1fr);gap:6mm 8mm}.st .l{letter-spacing:1.5px;font-size:7pt;color:#8a94a0;text-transform:uppercase}.st .v{font-size:24pt;font-weight:300;line-height:1.15}.st .s{font-size:8pt;color:#8a94a0}.st.sm .v{font-size:10.5pt;font-weight:400}
.cover .purpose{position:absolute;left:18mm;right:18mm;bottom:14mm;border-top:1px solid #dfe5ea;padding-top:4mm;font-size:8pt;color:#52606c;display:flex;justify-content:space-between;gap:10mm}
h2{font-size:17pt;font-weight:300;margin:0 0 1mm;color:#16222b}h2+.sub{color:#52606c;font-size:9.5pt;margin:0 0 5mm}h3{font-size:10.5pt;margin:0 0 1.5mm}
.sec{display:flex;align-items:center;background:#e9edf1;border-left:3px solid #0e5a63;padding:1.2mm 3mm;margin:7mm 0 3mm;letter-spacing:2px;font-size:8pt;text-transform:uppercase;break-after:avoid}
.m{color:#52606c;font-size:8.8pt}.nw{white-space:nowrap}.newpage{break-before:page}
.key{background:#f3f7f7;border-left:4px solid #0e5a63;padding:4mm 5mm}.key ul,.todo ol,.flags ul{margin:1mm 0 0;padding-left:5mm}.key li,.todo li{margin:1.4mm 0}
.todo{border:1px solid #d5dbe2;padding:4mm 5mm}.flags{border:1.5px solid #c8553d;padding:3mm 5mm;margin-top:4mm}
.two{display:grid;grid-template-columns:1fr 1fr;gap:6mm;align-items:start}.wide{display:grid;grid-template-columns:1.25fr 1fr;gap:6mm;align-items:start}
table{width:100%;border-collapse:collapse;font-size:9pt}th,td{text-align:left;padding:1.6mm 1.5mm;border-bottom:1px solid #dfe5ea;vertical-align:top}th{font-size:7.5pt;color:#8a94a0;letter-spacing:1px;text-transform:uppercase;font-weight:400}tr{break-inside:avoid}
tr.sum td{font-weight:700;font-size:12pt;border-top:2px solid #0e5a63;border-bottom:0;color:#0e5a63}
.pill{color:#fff;border-radius:99px;padding:.4mm 2.4mm;font-size:8pt;font-weight:700;white-space:nowrap;display:inline-block}
.card{display:grid;grid-template-columns:62mm 1fr;gap:5mm;border:1px solid #d5dbe2;padding:3mm;margin-bottom:4mm;break-inside:avoid}.card .no{display:inline-block;min-width:6mm;height:6mm;line-height:6mm;border-radius:3mm;text-align:center;color:#fff;font-weight:700;font-size:8.5pt;margin-right:2mm}
.card .facts{display:grid;grid-template-columns:repeat(3,1fr);gap:1mm 4mm;margin:2mm 0}.card .facts div{font-size:8pt;color:#8a94a0}.card .facts b{display:block;font-size:10pt;color:#16222b;font-weight:400}
.legend span{display:inline-block;margin-right:4mm;font-size:8pt}.legend i{display:inline-block;width:2.6mm;height:2.6mm;border-radius:50%;margin-right:1.2mm}
.aerial,.todo,.key,.flags,.wide,.keep{break-inside:avoid}.foot{margin-top:7mm;border-top:1px solid #dfe5ea;padding-top:2.5mm;font-size:7.8pt;color:#52606c}a{color:#0e5a63}
${AERIAL_CSS}`;
function cover({ kicker, title, tags, image, stats = [], small = [], purpose, ref }) {
  const LOGO = require('./report').LOGO_WHITE;
  return `<section class="cover"><div class="top"><div class="brandrow">${LOGO}<div class="k">${esc(kicker)}</div></div><h1>${title}</h1><div class="t">${esc(tags)}</div></div>
<div class="mapwrap">${image}</div><div class="stats">${stats.map(s => `<div class="st"><div class="l">${esc(s.l)}</div><div class="v"${s.c ? ` style="color:${s.c}"` : ''}>${esc(s.v)}</div><div class="s">${esc(s.s || '')}</div></div>`).join('')}
${small.map(s => `<div class="st sm"><div class="l">${esc(s.l)}</div><div class="v">${esc(s.v)}</div></div>`).join('')}</div>
<div class="purpose"><span>${esc(purpose || '')}</span><span>${esc(ref || '')} · ${esc(cfg.baseUrl.replace(/^https?:\/\//, ''))}</span></div></section>`;
}
const doc = (title, product, body) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css(product)}</style></head><body>${body}</body></html>`;
module.exports = { aerial, aerialUrl, mapLink, mapShort, cover, doc, css, AERIAL_CSS, esc };
