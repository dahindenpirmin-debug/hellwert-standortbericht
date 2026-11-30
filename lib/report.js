'use strict';
// Baut den Bericht als HTML (A4, druckfertig). lib/pdf.js macht daraus ein PDF.
const cfg = require('./config'), geo = require('./geo'), L = require('./layers'), sun = require('./sun'), ch = require('./charts');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => v == null ? '–' : Math.round(v).toLocaleString('de-CH');
const { fmtTime: T, fmtDur: D, fmtDate } = sun;

const LOGO_WHITE = `<svg class="lw" viewBox="0 0 300 64" role="img" aria-label="${'Lagebild'}"><defs><clipPath id="lbw"><rect width="64" height="64" rx="14"/></clipPath></defs><g clip-path="url(#lbw)"><rect width="64" height="64" fill="#fff"/><circle cx="46" cy="18" r="7.5" fill="#f0a202"/><g fill="none" stroke="#0e5a63" stroke-linecap="round"><path d="M-4 50C8 38 18 30 30 31s22 9 38 2" stroke-width="3.2"/><path d="M-4 61C10 50 20 44 31 45s21 7 37 1" stroke-width="3.2" opacity=".5"/><path d="M-4 39C6 29 15 21 26 20" stroke-width="3.2" opacity=".5"/></g><circle cx="30" cy="31" r="5" fill="#0e5a63"/><circle cx="30" cy="31" r="2" fill="#fff"/></g><text x="80" y="45" font-family="Inter,Helvetica Neue,Arial,sans-serif" font-size="40" font-weight="700" letter-spacing="-1.2" fill="#fff">lage<tspan fill="#9fd8dc">bild</tspan></text></svg>`;
const MARK = '<svg viewBox="0 0 64 64"><defs><clipPath id="lb"><rect width="64" height="64" rx="14"/></clipPath></defs><g clip-path="url(#lb)"><rect width="64" height="64" fill="#0e5a63"/><circle cx="46" cy="18" r="7.5" fill="#f0a202"/><g fill="none" stroke="#fff" stroke-linecap="round"><path d="M-4 50C8 38 18 30 30 31s22 9 38 2" stroke-width="3.2"/><path d="M-4 61C10 50 20 44 31 45s21 7 37 1" stroke-width="3.2" opacity=".55"/><path d="M-4 39C6 29 15 21 26 20" stroke-width="3.2" opacity=".55"/></g><circle cx="30" cy="31" r="5" fill="#fff"/><circle cx="30" cy="31" r="2" fill="#0e5a63"/></g></svg>';
const CSS = `
.ic { width: 100%; height: 100% }
.icb { flex: none; width: 9mm; height: 9mm; border-radius: 2.2mm; background: #fff; border: .5mm solid #dfe5ea; padding: 1.4mm; box-sizing: border-box; display: inline-flex }
.l0 .icb { border-color: #3f8f5f } .l1 .icb { border-color: #e0a10b } .l2 .icb { border-color: #c8553d }
.pill { display: inline-block; white-space: nowrap; align-self: flex-start; font-size: 6.6pt; font-weight: 700; letter-spacing: .3px; padding: .5mm 2mm; border-radius: 3mm; color: #fff; text-transform: uppercase; margin-top: .8mm }
.l0 .pill { background: #3f8f5f } .l1 .pill { background: #d9970a } .l2 .pill { background: #c8553d }
.ctiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2.4mm; margin-top: 2.6mm }
.ctile { display: flex; gap: 2mm; align-items: flex-start; background: #fff; border-radius: 2mm; padding: 2mm 2.2mm; border-top: 1mm solid #dfe5ea }
.ctile.l0 { border-top-color: #3f8f5f } .ctile.l1 { border-top-color: #e0a10b } .ctile.l2 { border-top-color: #c8553d }
.ctile .tt { display: flex; flex-direction: column; min-width: 0 } .ctile b { font-size: 8pt; color: #1c2530; line-height: 1.2 } .ctile .kpi { font-size: 7.2pt; color: #566270; margin-top: .6mm; line-height: 1.25 }
.ctile.sum { background: #0e5a63; border-top-color: #f0a202 } .ctile.sum b { color: #fff } .ctile.sum .kpi { color: #cfe3e5 } .ctile.sum .go { font-size: 7.2pt; color: #f6cf6b; font-weight: 600; margin-top: 1.2mm }
.th .tn .icb { width: 10mm; height: 10mm } .th .tn .pill { color: #fff !important; font-size: 6.4pt !important } .th .tn .icb { color: inherit } .th .tn .cp { display: block; font-size: 7pt; color: #8a94a0; margin-top: .6mm; font-weight: 400 !important }
@page { size: A4; margin: 0 }
* { box-sizing: border-box } html { -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { margin: 0; font-family: Inter, "Helvetica Neue", Helvetica, Arial, sans-serif; color: #1c2530; font-size: 9.6pt; line-height: 1.45 }
.page { width: 210mm; height: 297mm; padding: 12mm 16mm 16mm; position: relative; page-break-after: always; overflow: hidden }
.hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid #d5dbe2; padding-bottom: 3mm; margin-bottom: 6mm }
.hdr .addr { color: #8a94a0; font-size: 8.5pt } .hdr .chap { font-size: 11pt; font-weight: 600 }
.logo { font-weight: 700; font-size: 13pt; letter-spacing: -.2px; color: #0e5a63 } .logo svg { width: 15px; height: 15px; vertical-align: -2px; margin-right: 5px }
.ftr { position: absolute; left: 16mm; right: 16mm; bottom: 8mm; display: flex; justify-content: space-between; color: #8a94a0; font-size: 7.5pt }
h1 { font-size: 24pt; margin: 0 0 1mm; letter-spacing: -.4px } .sub { color: #8a94a0; font-size: 12pt; margin-bottom: 5mm }
h2 { font-size: 11.5pt; margin: 0 0 1.5mm; padding-left: 3mm; border-left: 3px solid #0e5a63 } h3 { font-size: 9.6pt; margin: 4mm 0 1mm }
p { margin: 0 0 2mm; color: #566270 } p.you { color: #1c2530 } ul { margin: 0 0 2mm; padding-left: 5mm; color: #566270 } li { margin-bottom: 1mm }
.fig { border: 1px solid #d5dbe2; margin: 2mm 0 5mm; background: #fff } .fig svg { display: block }
.src { display: flex; justify-content: space-between; color: #8a94a0; font-size: 7pt; margin-top: -4mm; margin-bottom: 4mm } .src a { color: #8a94a0; text-decoration: none }
.map { position: relative; height: 82mm; overflow: hidden; background: #eef1f4 } .map img { position: absolute; inset: 0; width: 100%; height: 100% } .map img.ov { opacity: .72 }
.map .x { position: absolute; left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px 0 0 -13px; border: 2px solid #111; border-radius: 50%; background: rgba(255,255,255,.35) } .map .x:after { content: ""; position: absolute; left: 9px; top: 9px; width: 4px; height: 4px; background: #111; border-radius: 50% }
.map .lg { position: absolute; left: 3mm; top: 3mm; max-width: 52mm; max-height: 60mm; background: rgba(255,255,255,.93); padding: 1.5mm; border-radius: 2px; box-shadow: 0 1px 3px rgba(0,0,0,.25) } .map .lg img { position: static; width: auto; height: auto; max-width: 49mm; max-height: 56mm; display: block }
.map .cr { position: absolute; right: 2mm; bottom: 1.5mm; font-size: 6.5pt; color: #333; background: rgba(255,255,255,.75); padding: 0 1mm } .map .sc { position: absolute; left: 3mm; bottom: 2mm; font-size: 6.5pt; border-bottom: 2px solid #222; border-left: 2px solid #222; border-right: 2px solid #222; height: 2mm; text-align: center; line-height: 0; color: #222 } .map .sc span { position: relative; top: -2.2mm; background: rgba(255,255,255,.75) }
.map .ph { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #8a94a0; font-size: 8pt; background: repeating-linear-gradient(45deg,#eef1f4,#eef1f4 8px,#e6eaee 8px,#e6eaee 16px) }
.cover { padding: 0 } .cover .top { background: linear-gradient(160deg,#0b3d44,#0e5a63 55%,#2a7f86); color: #fff; height: 118mm; padding: 18mm 18mm }
.cover .k { letter-spacing: 3px; font-size: 8pt; opacity: .8 } .brandrow { display: flex; align-items: center; gap: 6mm } .brandrow .lw { height: 10mm; width: auto } .brandrow .lw + .k { border-left: 1px solid rgba(255,255,255,.4); padding-left: 6mm } .cover h1 { font-size: 32pt; font-weight: 300; margin: 12mm 0 7mm; line-height: 1.12; border-left: 4px solid #f0a202; padding-left: 6mm } .cover .t { letter-spacing: 2px; font-size: 7.5pt; opacity: .8 }
.cover .mapwrap { margin: -34mm 18mm 0; border: 2mm solid #fff; box-shadow: 0 2px 10px rgba(0,0,0,.2) } .cover .stats { margin: 8mm 18mm 0; display: grid; grid-template-columns: repeat(3,1fr); gap: 6mm 8mm }
.st .l { letter-spacing: 1.5px; font-size: 7pt; color: #8a94a0; text-transform: uppercase } .st .v { font-size: 24pt; font-weight: 300 } .st .s { font-size: 8pt; color: #8a94a0 } .st.sm .v { font-size: 10.5pt; font-weight: 400 }
.sec { display: flex; align-items: center; background: #e9edf1; border-left: 3px solid #0e5a63; padding: .8mm 3mm; margin: 2.5mm 0 1.5mm; letter-spacing: 2px; font-size: 8pt; text-transform: uppercase } .sec b { font-size: 12pt; font-weight: 300; margin-right: 5mm } .sec span { margin-left: auto; letter-spacing: 0; text-transform: none; background: #fff; border-radius: 8px; padding: 0 3mm; font-size: 7pt; color: #566270 } .sec span.w { color: #a86a00; border: 1px solid #f0a202 }
.tiles { display: grid; grid-template-columns: repeat(5,1fr); gap: 2mm } .tile { border: 1px solid #d5dbe2; border-top: 3px solid #c5ccd4; padding: 1mm 2mm; min-height: 13.5mm } .tile.w { background: #fdf3dc; border-top-color: #f0a202 } .tile.w .v { color: #a86a00 }
.tile .l { font-size: 6pt; letter-spacing: 1px; text-transform: uppercase; color: #566270 } .tile .v { font-size: 11pt; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis } .tile .s { font-size: 6.8pt; color: #8a94a0; line-height: 1.25 }
table.log { border-collapse: collapse; width: 100%; font-size: 6.9pt } table.log th { background: #c5ccd4; text-align: left; padding: .8mm 1mm } table.log td { padding: .7mm 1mm; border-bottom: 1px solid #e3e7ec; vertical-align: top } table.log a { color: #0e5a63; text-decoration: none } table.log td:nth-child(3) { font-family: ui-monospace, Menlo, monospace; font-size: 6pt; word-break: break-all }
table.d { border-collapse: collapse; width: 100%; font-size: 6.4pt; text-align: center } table.d th { background: #c5ccd4; padding: .6mm } table.d td { padding: .35mm .5mm } table.d tr:nth-child(even) td { background: #f1f3f6 } table.d td:first-child, table.d th:first-child { text-align: left; font-weight: 600 }
.cols6 { display: grid; grid-template-columns: repeat(6,1fr); gap: 3mm } .verdict { margin: 5mm 18mm 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; border-top: 1px solid #d5dbe2; padding-top: 4mm } .verdict h3 { margin: 0 0 1.5mm; font-size: 8pt; letter-spacing: 1.5px; text-transform: uppercase; color: #0e5a63 } .verdict ul { list-style: none; padding: 0; margin: 0; font-size: 8.6pt; color: #1c2530 } .verdict li { padding-left: 4.5mm; position: relative; margin-bottom: 1.2mm } .verdict li:before { content: ""; position: absolute; left: 0; top: 1.3mm; width: 2mm; height: 2mm; border-radius: 50%; background: #0e5a63 } .verdict ul.c li:before { background: #f0a202 }
.logo.wl { display: flex; align-items: center } .logo.wl img { height: 8mm; width: auto; max-width: 45mm; object-fit: contain }
.cover .top { position: relative } .wlcover { position: absolute; top: 12mm; right: 18mm; text-align: right; font-size: 7.4pt; color: rgba(255,255,255,.85); max-width: 70mm; line-height: 1.5 } .wlcover img { display: block; height: 12mm; width: auto; max-width: 55mm; object-fit: contain; background: #fff; padding: 2mm 3mm; border-radius: 1.5mm; margin: 0 0 2mm auto }
table.pj { width: 100%; border-collapse: collapse; font-size: 7.6pt; margin: 1mm 0 3mm } table.pj th { text-align: left; color: #566270; font-weight: 600; border-bottom: 1px solid #c5ccd4; padding: 1mm } table.pj td { border-bottom: 1px solid #e3e7ec; padding: 1mm; vertical-align: top } table.pj tr.w td { background: #fdf3dc }
.pcard { border: 1px solid #d5dbe2; border-left: 3px solid #f0a202; padding: 2.5mm 3.5mm; margin: 0 0 3mm } .pcard h3 { margin: 0 0 1mm } .pcard .meta { font-size: 7.6pt; color: #566270 } .pcard .open { display: inline-block; background: #fdf3dc; color: #a86a00; font-weight: 700; font-size: 7.4pt; padding: .5mm 2mm; border-radius: 1mm; margin-bottom: 1mm }
.lead2 { font-size: 10pt; line-height: 1.45; color: #1c2530; margin: 1mm 0 5mm; max-width: 165mm }
.th { display: grid; grid-template-columns: 38mm 1fr 52mm; gap: 4mm; align-items: start; padding: 3mm 0; border-bottom: 1px solid #e3e7ec }
.th .tn { display: flex; gap: 2.5mm; align-items: flex-start } .th .tn b { display: block; font-size: 9.6pt; color: #1c2530 } .th .tn span:not(.dot) { font-size: 7.6pt; font-weight: 600 }
.dot { width: 3.2mm; height: 3.2mm; border-radius: 50%; flex: none; margin-top: .9mm; display: inline-block }
.l0 .dot { background: #3f8f5f } .l1 .dot { background: #e0a10b } .l2 .dot { background: #c8553d }
.th.l0 .tn span:not(.dot) { color: #3f8f5f } .th.l1 .tn span:not(.dot) { color: #a86a00 } .th.l2 .tn span:not(.dot) { color: #b0412b }
.th .hd { font-size: 10pt; font-weight: 600; color: #1c2530; margin-bottom: .8mm } .th .tx { font-size: 8pt; color: #566270 } .th .tr { font-size: 7.6pt; color: #8a94a0; text-align: right; padding-top: .6mm }
.steps { counter-reset: s; list-style: none; padding: 0; margin: 1mm 0 0 } .steps li { counter-increment: s; position: relative; padding-left: 8mm; margin-bottom: 1.8mm; color: #1c2530; font-size: 8.6pt } .steps li::before { content: counter(s); position: absolute; left: 0; top: -.3mm; width: 5mm; height: 5mm; border-radius: 50%; background: #0e5a63; color: #fff; font-size: 7.4pt; font-weight: 700; text-align: center; line-height: 5mm }
.cvs { margin: 7mm 18mm 0; padding: 4mm 5mm; background: #f3f6f7; border-radius: 2mm } .cvs > .l { letter-spacing: 1.5px; font-size: 7pt; color: #8a94a0; text-transform: uppercase } .cvs .strip { margin-top: 2.5mm }
.strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.6mm 3mm; margin-top: 4mm } .strip .sc { display: flex; align-items: center; gap: 2mm; font-size: 8.2pt; color: #1c2530 } .strip .dot { margin-top: 0 }
.legend { font-size: 7.4pt; color: #8a94a0; margin-top: 2mm } .legend .dot { width: 2.4mm; height: 2.4mm; margin: 0 1mm 0 3mm; vertical-align: -.2mm }
.sunb { margin: 1mm 0 4mm } .sb { display: grid; grid-template-columns: 58mm 1fr 30mm; gap: 3mm; align-items: center; margin-bottom: 1.6mm; font-size: 8pt }
.sb .sl { color: #1c2530 } .sb .sn { color: #566270; font-size: 7.8pt } .st2 { position: relative; height: 5mm; background: #f0f2f4; border-radius: 1mm }
.st2 i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 1mm } .st2 i.ref { background: #c5ccd4 } .st2 i.ter { background: #f6cf6b } .st2 i.site { background: #f0a202 }
.st2 span { position: absolute; left: 2mm; top: 0; line-height: 5mm; font-size: 7.6pt; font-weight: 600; color: #1c2530 }
.scale { display: flex; gap: 3mm; flex-wrap: wrap; font-size: 7.2pt; color: #8a94a0; margin: 2mm 0 1mm } .scale b { color: #566270; font-weight: 600 }
.th { padding: 2mm 0 } .th .hd { font-size: 9.2pt !important } .th .tx { font-size: 7.6pt !important } .vg { font-size: 7pt; color: #8a94a0; margin-top: .8mm }
.scl { padding-top: .6mm } .bar2 { position: relative; display: flex; gap: .6mm; height: 2.6mm } .bar2 i { flex: 1; border-radius: .6mm; opacity: .35 } .bar2 i.on { opacity: 1 }
.bar2 i.s0 { background: #c8553d } .bar2 i.s1 { background: #e08a3c } .bar2 i.s2 { background: #e0b10b } .bar2 i.s3 { background: #8dbb6a } .bar2 i.s4 { background: #3f8f5f }
.scl.neu .bar2 i { background: #7c9aa8 } .bar2 b { position: absolute; top: -1mm; width: 1.2mm; height: 4.6mm; margin-left: -.6mm; background: #1c2530; border-radius: .4mm }
.ends { display: flex; justify-content: space-between; font-size: 6.4pt; color: #8a94a0; margin-top: .8mm } .ends strong { color: #1c2530; font-size: 7.2pt } .scl .ref { font-size: 6.8pt; color: #566270; text-align: center; margin-top: .3mm }
.note { font-size: 7.5pt; color: #8a94a0 } .legal { columns: 2; column-gap: 8mm; font-size: 7.6pt } .legal p { color: #1c2530 }
`;

function ctx(r) {
  let page = 0; const id = r.orderId || '';
  const wl = r.wl, brandBox = wl ? `<div class="logo wl">${wl.logo ? `<img src="${esc(wl.logo)}" alt="">` : ''}${wl.logo ? '' : esc(wl.name)}</div>` : `<div class="logo">${MARK}${esc(cfg.brand)}</div>`;
  const foot = wl ? `${esc(wl.name)} · erstellt mit ${esc(cfg.brand)}` : `© ${new Date().getFullYear()} ${esc(cfg.brand)}`;
  const P = (chap, body, cls = '') => `<section class="page ${cls}">${chap == null ? '' : `<div class="hdr"><div><div class="addr">${esc(r.label)} · ${esc(r.floor)}</div><div class="chap">${esc(chap)}</div></div>${brandBox}</div>`}${body}<div class="ftr"><span>${esc(id)}</span><span>${++page}</span><span>${foot}</span></div></section>`;
  return { P };
}
const fig = (svg) => `<div class="fig">${svg}</div>`;
function map(r, layer, widthM, source, o = {}) {
  const scale = widthM >= 20000 ? 5000 : widthM >= 4000 ? 500 : widthM >= 1500 ? 200 : 100, label = scale >= 1000 ? `${scale / 1000} km` : `${scale} m`;
  const inner = cfg.mockGeo
    ? `<div class="ph">Karte «${esc(layer || 'Basiskarte')}» · im Offline-Testmodus nicht geladen</div>`
    : `<img src="${esc(geo.wmsUrl(o.base || L.base, r.E, r.N, widthM, 1386, o.h || 650, false))}">${layer ? `<img class="ov" src="${esc(geo.wmsUrl(layer, r.E, r.N, widthM, 1386, o.h || 650))}">${o.noLegend ? '' : `<div class="lg"><img src="${esc(geo.legendUrl(layer))}"></div>`}` : ''}`;
  return `<div class="fig"><div class="map">${inner}<div class="x"></div><div class="sc" style="width:${(scale / widthM * 178).toFixed(1)}mm"><span>${label}</span></div><div class="cr">© Daten: swisstopo</div></div></div>`
    + `<div class="src"><span>Quelle: ${esc(source)}</span>${layer ? `<a href="${esc(geo.mapLink(layer, r.E, r.N))}">› map.geo.admin.ch</a>` : '<span></span>'}</div>`;
}
const sect = (no, title, intro, you, body) => `<h2>${no}&nbsp;&nbsp; ${esc(title)}</h2><p>${intro}</p>${you ? `<p class="you">${you}</p>` : ''}${body}`;

// ---- Kennzahlen-Kacheln mit Hinweislogik ----
function summary(r, from = 0, to = 99) {
  const f = r.facts, t = r.sunTotals, k = r.key, wx = r.weather;
  const tile = (l, v, s, warn) => ({ l, v, s, warn: !!warn });
  const groups = [
    ['Besonnung', [
      tile('Tageslicht pro Jahr', `${n0(t.possibleH)} h`, 'zwischen Sonnenauf- und -untergang'),
      tile('Verlust: Gelände', `−${n0(t.lossTerrain)} h`, 'Hügel und Berge ringsum', t.lossTerrain / t.possibleH >= 0.2),
      tile('Verlust: nahe Objekte', r.horizon.objectsAvailable ? `−${n0(t.lossObjects)} h` : 'n. v.', 'Gebäude, Bäume bis 100 m', t.lossObjects / t.possibleH >= 0.2),
      tile('Verlust: Wetter', wx ? `−${n0(t.lossWeather)} h` : 'n. v.', wx ? `Norm 1991–2020, ${wx.station.name}` : 'Messreihe nicht geladen'),
      tile('Erwartete Sonne', wx ? `${n0(t.expectedH)} h` : 'n. v.', 'pro Jahr, mit Wetter', wx && t.expectedH < 1700),
      tile('Sonnenreichster Tag', D(k.best.all), `${fmtDate(k.best.doy)}, ${T(k.best.aRise)}–${T(k.best.aSet)}`),
      tile('Sonnenärmster Tag', D(k.worst.all), `${fmtDate(k.worst.doy)}, ${T(k.worst.aRise)}–${T(k.worst.aSet)}`, k.worst.all < 90),
      tile('Wintersonne 21. Feb', D(k.feb21.all), k.feb21.all >= 240 ? 'EN 17037: hohes Niveau' : k.feb21.all >= 180 ? 'EN 17037: mittel' : k.feb21.all >= 90 ? 'EN 17037: Minimum' : 'unter EN-17037-Minimum', k.feb21.all < 90),
      tile('Solar, 30°-Dach', f.solar30?.year ? `${n0(f.solar30.year)} kWh/m²` : 'n. v.', 'pro Jahr, nach Süden', f.solar30?.year && f.solar30.year < 1000),
      tile('Solar, Fassade 90°', f.solar90?.year ? `${n0(f.solar90.year)} kWh/m²` : 'n. v.', 'pro Jahr, nach Süden'),
    ]],
    ['Lärm', [
      tile('Strassenlärm, Tag', f.roadDay.text, 'Planungswert 55 dB', f.roadDay.value >= 60), tile('Strassenlärm, Nacht', f.roadNight.text, 'Planungswert 45 dB', f.roadNight.value >= 50),
      tile('Bahnlärm, Tag', f.railDay.text, 'Planungswert 55 dB', f.railDay.value >= 60), tile('Bahnlärm, Nacht', f.railNight.text, 'Planungswert 45 dB', f.railNight.value >= 50),
      tile('Fluglärm', f.airBig || f.airSmall ? 'Lärmkurve' : 'Keine Lärmzone', 'grosse und kleine Flugplätze', f.airBig || f.airSmall),
    ]],
    ['Anbindung', [
      tile('Mit dem Auto', f.carMin != null ? `${n0(f.carMin)} min` : 'n. v.', 'zu den grossen Zentren', f.carMin > 45), tile('Mit dem ÖV', f.ptMin != null ? `${n0(f.ptMin)} min` : 'n. v.', 'zu den grossen Zentren', f.ptMin > 75),
      tile('Nächste Haltestelle', f.stop ? `${n0(f.stop.dist)} m` : '> 3 km', f.stop ? f.stop.name : 'keine im Umkreis', !f.stop || f.stop.dist > 500),
      tile('ÖV-Güteklasse', f.ptClass ? `Klasse ${f.ptClass}` : 'keine', 'A sehr gut bis D gering', !f.ptClass || f.ptClass === 'D'),
      tile('Mobilfunk 4G', f.g4 || 'keine Angabe', 'im Freien erwartet', f.g4n == null || f.g4n < 3), tile('Mobilfunk 5G', f.g5 || 'keine Angabe', 'im Freien erwartet', f.g5n == null || f.g5n < 3),
      tile('Kabel', f.coax || 'keine Angabe', 'der Gebäude in der Umgebung', !f.coaxClass || f.coaxClass <= 2), tile('Glasfaser', f.fibre || 'keine Angabe', 'der Gebäude in der Umgebung', !f.fibreClass || f.fibreClass <= 2),
    ]],
    ['Quartier', [
      tile('Gebäude', f.building?.year ? String(f.building.year) : 'n. v.', [f.building?.heating, f.building?.floors ? `${f.building.floors} Geschosse` : ''].filter(Boolean).join(' · '), /öl|gas/i.test(f.building?.heating || '')),
      tile('Bauzone', f.zone || 'keine Bauzone', 'harmonisierte Bauzonen', !f.zone), tile('Schutz', f.bln || f.isos || f.kgs ? 'Ja' : 'Nein', [f.bln && 'BLN', f.isos && 'ISOS', f.kgs && 'KGS'].filter(Boolean).join(', ') || 'kein Bundesinventar', f.bln || f.isos || f.kgs),
      tile('Bevölkerung', f.pop != null ? `${n0(f.pop)} / ha` : '0 / ha', `Personen pro Hektare${f.popYear ? ` (${f.popYear})` : ''}`), tile('Unfälle', String(f.acc.recent), `mit Personenschaden, 200 m, seit ${f.acc.since}`, f.acc.severe > 0),
    ]],
    ['Strahlungsquellen', [
      tile('Mobilfunkantenne', f.antenna ? (f.antenna.dist >= 1000 ? `${(f.antenna.dist / 1000).toFixed(1)} km` : `${f.antenna.dist} m`) : '> 6 km', 'nächste', f.antenna && f.antenna.dist < 100),
      tile('Radio / TV', f.broadcast ? `${(f.broadcast.dist / 1000).toFixed(1)} km` : '> 30 km', 'nächster Sender'),
      tile('Hochspannung', f.power ? `${n0(f.power.dist)} m` : '> 8 km', f.power?.kv ? `nächste, ${f.power.kv}` : 'nächste Anlage', f.power && f.power.dist < 300),
      tile('Kernkraftwerke', f.nuclear ? 'In Zone' : 'Ausserhalb', 'Notfallschutzzonen', !!f.nuclear),
    ]],
    ['Gefahren', [
      tile('Erdbebenzone', f.quake || 'n. v.', 'SIA 261', /3/.test(f.quake || '')), tile('Radon', f.radon != null ? `${n0(f.radon)} %` : 'n. v.', 'Wahrsch. > 300 Bq/m³', f.radon > 10),
      tile('Lawinen', f.avalanche ? 'Gebiet markiert' : 'Keine markiert', 'am Standort (Rasterzelle)', f.avalanche), tile('Hangmuren', f.debris ? 'Gebiet markiert' : 'Keine markiert', 'am Standort (Rasterzelle)', f.debris),
      tile('Oberflächenabfluss', f.runoff ? 'Gebiet markiert' : 'Keine markiert', 'Starkregen, am Standort', !!f.runoff), tile('Überschwemmung', f.flood ? 'Gebiet markiert' : 'Keine markiert', '100-jährlich, am Standort', f.flood),
    ]],
    ['Planungen und Projekte', projTiles(r, tile)],
  ];
  return groups.map(([name, tiles], i) => i < from || i >= to ? '' : (() => {
    const w = tiles.filter(x => x.warn).length;
    return `<div class="sec"><b>${i + 1}</b>${name}<span class="${w ? 'w' : ''}">${w ? `${w} zu prüfen` : 'nichts markiert'}</span></div><div class="tiles"${tiles.length === 6 ? ' style="grid-template-columns:repeat(6,1fr)"' : ''}>${tiles.map(x => `<div class="tile${x.warn ? ' w' : ''}"><div class="l">${esc(x.l)}</div><div class="v">${esc(x.v)}</div><div class="s">${esc(x.s)}</div></div>`).join('')}</div>`;
  })()).join('');
}

// ---- Einordnung der Sonnenstunden: Vergleich mit einer freien Lage am selben Ort ----
// Referenz = gemessene Sonnenscheindauer der naechsten MeteoSchweiz-Station (freie Lage, ohne Horizont und Gebaeude).
const SUN_SCALE = [[90, 'sehr sonnig'], [75, 'sonnig'], [55, 'mittel'], [35, 'eher schattig'], [0, 'schattig']];
function sunBench(r) {
  const wx = r.weather, t = r.sunTotals; if (!wx || !t.expectedH) return null;
  const month = d => sun.dateOf(d.doy).month - 1;
  const terrainExp = r.days.reduce((a, d) => a + d.terrain * wx.fraction[month(d)], 0) / 60;
  const pct = Math.round(100 * t.expectedH / wx.yearH), label = SUN_SCALE.find(([m]) => pct >= m)[1];
  return { station: wx.station.name, stationH: wx.yearH, terrainExp, siteH: t.expectedH, pct, label, objLoss: terrainExp - t.expectedH };
}
function sunBars(r) {
  const b = sunBench(r); if (!b) return '';
  const mx = Math.max(b.stationH, 2300), row = (lab, v, cls, note) => `<div class="sb"><div class="sl">${lab}</div><div class="st2"><i class="${cls}" style="width:${(100 * v / mx).toFixed(1)}%"></i><span>${n0(v)} h</span></div><div class="sn">${note}</div></div>`;
  return `<div class="sunb">${row(`Freie Lage, Messstation ${esc(b.station)}`, b.stationH, 'ref', 'Referenz 100 %')}
    ${row('Ihr Standort, nur Gelände', b.terrainExp, 'ter', `${Math.round(100 * b.terrainExp / b.stationH)} %`)}
    ${row('Ihr Standort, mit Gebäuden und Bäumen', b.siteH, 'site', `<b>${b.pct} % · ${b.label}</b>`)}
    <div class="scale">${SUN_SCALE.slice().reverse().map(([m, l], i, a) => `<span><b>${l}</b> ${i === a.length - 1 ? `ab ${m} %` : `${m}–${a[i + 1][0]} %`}</span>`).join('')}</div>
    <p class="note">Sonnenschein pro Jahr, Norm 1991–2020. Zum Vergleich messen freie Stationen im Mittelland rund 1'500 bis 1'800 Stunden, im Tessin und im Wallis über 2'000 Stunden.${b.objLoss > 150 ? ` Gebäude und Bäume im Umkreis von 100 m kosten hier ${n0(b.objLoss)} Stunden; ein Teil davon (Bäume) kann sich ändern.` : ''}</p></div>`;
}

// ---- Lagebild-Profil: 7 Themen, nach Wichtigkeit fuer Kaufende geordnet ----
// level: 0 = unauffaellig, 1 = beachten, 2 = genauer pruefen
const LV = ['Unauffällig', 'Beachten', 'Prüfen'];
// Themen-Icons: dieselben wie auf der Website (public/img/icons.svg), inline fuer das PDF
const ICONS = (() => { const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'img', 'icons.svg'), 'utf8'), o = {};
  for (const m of src.matchAll(/<symbol id="(i-[\w-]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)) o[m[1]] = `<svg class="ic" viewBox="${m[2]}" aria-hidden="true">${m[3]}</svg>`; return o; })();
const THEME_ICON = { 'Sonne und Licht': 'i-sun', 'Ruhe': 'i-noise', 'Künftige Veränderungen': 'i-crane', 'Naturgefahren': 'i-hazard', 'Anbindung': 'i-transit', 'Strahlung': 'i-radio', 'Gebäude und Quartier': 'i-house' };
const icon = name => ICONS[THEME_ICON[name]] || '';
const PILL = ['unauffällig', 'beachten', 'genauer prüfen'];
function themes(r) {
  const f = r.facts, t = r.sunTotals, k = r.key, ps = projSummary(r);
  const share = Math.round(100 * t.allH / t.possibleH), yearH = r.weather ? t.expectedH : t.allH;
  const out = [];
  // Sonne & Licht
  { const sb = sunBench(r);
    const lv = sb ? (k.feb21.all < 90 || sb.pct < 35 ? 2 : sb.pct < 75 || k.feb21.all < 180 ? 1 : 0) : (k.feb21.all < 90 || share < 60 ? 2 : k.feb21.all < 180 || share < 75 ? 1 : 0);
    out.push({ name: 'Sonne und Licht', chap: 1, level: lv, kpi: `${n0(yearH)} h Sonne/Jahr`,
      head: sb ? `${n0(yearH)} h Sonne pro Jahr: ${sb.label} (${sb.pct} % einer freien Lage)` : `${n0(yearH)} h Sonne pro Jahr möglich, im Winter ${D(k.dec21.all)} am kürzesten Tag`,
      text: `${sb ? `Freie Lage am Ort (Station ${sb.station}): ${n0(sb.stationH)} h. Am kürzesten Tag ${D(k.dec21.all)} direkte Sonne. ` : ''}${share} % des Tageslichts erreichen den Standort. ${k.feb21.all >= 240 ? 'Gute Wintersonne' : k.feb21.all >= 90 ? 'Wintersonne eingeschränkt' : 'Wenig Wintersonne'}: ${D(k.feb21.all)} am 21. Februar (EN 17037). ${t.lossObjects / t.possibleH >= 0.2 && r.horizon.objectsAvailable ? `Nahe Gebäude und Bäume nehmen ${n0(t.lossObjects)} h weg.` : ''}` }); }
  // Ruhe
  { const v = x => x.value ?? 0, igw = v(f.roadDay) >= 60 || v(f.roadNight) >= 50 || v(f.railDay) >= 60 || v(f.railNight) >= 50;
    const plan = v(f.roadDay) >= 55 || v(f.roadNight) >= 45 || v(f.railDay) >= 55 || v(f.railNight) >= 45 || f.airBig || f.airSmall;
    const lv = igw ? 2 : plan ? 1 : 0;
    out.push({ name: 'Ruhe', chap: 2, level: lv, kpi: `Strasse ${f.roadDay.text} am Tag`,
      head: lv === 0 ? 'Ruhig: Verkehrslärm unter den Planungswerten' : lv === 1 ? 'Hörbarer Verkehrslärm, über dem Planungswert' : 'Laut: über dem Immissionsgrenzwert für Wohnzonen',
      text: `Strasse ${f.roadDay.text} am Tag, ${f.roadNight.text} in der Nacht · Bahn ${f.railDay.text} · ${f.airBig || f.airSmall ? 'in einer Fluglärmzone' : 'keine Fluglärmzone'}.` }); }
  // Kuenftige Veraenderungen (geplante Vorhaben; bestehende Anlagen nur als Hinweis)
  { const pl = ps.planned[0], ex = ps.existing[0], lead = ps.open[0] || ps.cur[0];
    const lv = ps.open.length || ps.hearing.some(i => i.dist < 3000) ? 2 : ps.cur.length || (pl && pl.dist < 1500) ? 1 : 0;
    out.push({ name: 'Künftige Veränderungen', chap: 7, level: lv, kpi: ps.open.length ? 'laufende Mitwirkung' : pl ? `Vorhaben in ${km(pl.dist)}` : 'nichts geplant',
      head: lead ? lead.title : pl ? `Geplantes Vorhaben in ${km(pl.dist)}: ${pl.topic}` : 'Keine Vorhaben in der Umgebung geplant',
      text: (lead ? `${lead.operator}: ${lead.status}.${lead.consultationOpen ? ` Mitwirkung bis ${new Date(lead.consultation.to).toLocaleDateString('de-CH')}.` : ''} ` : pl ? `${pl.name} (${pl.status}). ` : '')
        + (ex && !lead ? `Bestehend in der Nähe: ${ex.topic} ${ex.name} (${km(ex.dist)}).` : '') }); }
  // Naturgefahren
  { const marked = [f.avalanche && 'Lawinen', f.debris && 'Hangmuren', f.runoff && 'Oberflächenabfluss', f.flood && 'Überschwemmung'].filter(Boolean);
    const lv = marked.length || f.radon > 10 || /3/.test(f.quake || '') ? 2 : /2/.test(f.quake || '') || f.radon > 5 ? 1 : 0;
    out.push({ name: 'Naturgefahren', chap: 6, level: lv, kpi: marked.length ? `${marked.length} markiert` : `Radon ${f.radon != null ? n0(f.radon) + ' %' : 'n. v.'}`,
      head: marked.length ? `Markiert: ${marked.join(', ')}` : 'Keine Naturgefahr am Standort markiert',
      text: `Erdbeben ${f.quake || 'n. v.'} · Radon ${f.radon != null ? `${n0(f.radon)} % Wahrscheinlichkeit` : 'n. v.'}${marked.length ? ' · kantonale Gefahrenkarte einsehen' : ''}.` }); }
  // Anbindung
  { const lv = !f.ptClass || f.ptClass === 'D' ? 2 : f.ptClass === 'C' || (f.carMin ?? 0) > 45 ? 1 : 0;
    out.push({ name: 'Anbindung', chap: 3, level: lv, kpi: f.ptClass ? `ÖV-Güteklasse ${f.ptClass}` : 'ohne ÖV-Güteklasse',
      head: `${f.ptClass ? `ÖV-Güteklasse ${f.ptClass}` : 'Ausserhalb der ÖV-Güteklassen'}, ${f.stop ? `Haltestelle in ${n0(f.stop.dist)} m` : 'keine Haltestelle in 3 km'}`,
      text: `${f.carMin != null ? `${n0(f.carMin)} min mit dem Auto` : ''}${f.ptMin != null ? `, ${n0(f.ptMin)} min mit dem ÖV zu den grossen Zentren` : ''} · ${f.fibreClass >= 3 ? 'Glasfaser verfügbar' : 'Glasfaser kaum verfügbar'} · 4G ${f.g4 || 'n. v.'}.` }); }
  // Strahlung
  { const lv = (f.power && f.power.dist < 300) || (f.antenna && f.antenna.dist < 100) || f.nuclear ? 2 : (f.power && f.power.dist < 1000) || (f.antenna && f.antenna.dist < 300) ? 1 : 0;
    out.push({ name: 'Strahlung', chap: 5, level: lv, kpi: f.power ? `Hochspannung ${km(f.power.dist)}` : 'keine Leitung nah',
      head: f.power && f.power.dist < 1000 ? `Hochspannung in ${n0(f.power.dist)} m${f.power.kv ? ` (${f.power.kv})` : ''}` : f.antenna ? `Nächste Mobilfunkantenne in ${km(f.antenna.dist)}` : 'Keine Anlage in der Nähe',
      text: `Antenne ${f.antenna ? km(f.antenna.dist) : '> 6 km'} · Hochspannung ${f.power ? km(f.power.dist) : '> 8 km'} · ${f.nuclear ? 'in einer Notfallschutzzone' : 'ausserhalb der Notfallschutzzonen'}.` }); }
  // Gebaeude & Quartier
  { const b = f.building, fossil = /öl|gas/i.test(b?.heating || '');
    const lv = fossil || f.bln || f.isos ? 1 : !f.zone ? 2 : 0;
    out.push({ name: 'Gebäude und Quartier', chap: 4, level: lv, kpi: b?.year ? `Baujahr ${b.year}` : (f.zone ? 'in der Bauzone' : 'keine Bauzone'),
      head: b?.year ? `Baujahr ${b.year}${b.heating ? `, Heizung: ${b.heating}` : ''}` : (f.zone || 'Keine Bauzone'),
      text: `${f.zone || 'keine Bauzone'}${f.bln || f.isos ? ' · in einem Bundesinventar (Auflagen bei Umbau)' : ''} · ${f.acc.recent} Unfälle mit Personenschaden im Umkreis von 200 m seit ${f.acc.since}.` }); }
  return out;
}
// Vergleichsskalen je Thema: links ungünstig, rechts günstig. pos = Lage der Adresse (0..Anzahl Stufen)
function scales(r) {
  const f = r.facts, sb = sunBench(r), ps = projSummary(r), sc = {};
  const band = (v, cuts) => { for (let i = 0; i < cuts.length; i++) if (v < cuts[i]) return i + (i === 0 ? Math.max(0, v) / cuts[0] : (v - cuts[i - 1]) / (cuts[i] - cuts[i - 1])); return cuts.length + 0.5; };
  if (sb) sc['Sonne und Licht'] = { labels: ['schattig', 'eher schattig', 'mittel', 'sonnig', 'sehr sonnig'], pos: band(sb.pct, [35, 55, 75, 90]), ref: `${sb.pct} % einer freien Lage` };
  { const loud = Math.max(f.roadDay.value ?? 35, f.railDay.value ?? 35);
    sc['Ruhe'] = { labels: ['sehr laut', 'laut', 'hörbar', 'ruhig', 'sehr ruhig'], pos: 5 - band(loud, [40, 50, 55, 60]), ref: `lautester Wert am Tag ${loud <= 35 ? 'unter 40' : n0(loud)} dB`,
      note: '40 dB ruhiges Quartier · 55 dB Planungswert · 60 dB Grenzwert Wohnzone · 70 dB Hauptstrasse' }; }
  { const d = Math.min(...[...ps.planned.map(i => i.dist), ...(ps.cur.length ? [300] : []), 99999]);
    sc['Künftige Veränderungen'] = { labels: ['direkt betroffen', 'in der Nähe', 'Umgebung', 'weiter weg', 'nichts geplant'], pos: ps.open.length ? 0.5 : band(d, [300, 1000, 3000, 6000]), ref: d < 99999 ? `nächstes geplantes Vorhaben ${km(d)}` : 'kein geplantes Vorhaben erfasst',
      note: 'laufende Mitwirkung = direkt betroffen · Grossprojekt in der Gemeinde = in der Nähe' }; }
  { const marked = [f.avalanche, f.debris, f.runoff, f.flood].filter(Boolean).length, raised = f.radon > 10 || /[23]/.test(f.quake || '');
    sc['Naturgefahren'] = { labels: ['mehrere markiert', 'eine markiert', 'erhöht', 'gering'], pos: marked >= 2 ? 0.5 : marked === 1 ? 1.5 : raised ? 2.5 : 3.5, ref: `Radon ${f.radon != null ? n0(f.radon) + ' %' : 'n. v.'}, Erdbeben ${f.quake || 'n. v.'}`,
      note: 'Radon unter 10 % gering, über 20 % erhöht · Erdbebenzonen 1a (gering) bis 3b (hoch)' }; }
  { const cls = { A: 4.5, B: 3.5, C: 2.5, D: 1.5 }[f.ptClass] ?? 0.5;
    sc['Anbindung'] = { labels: ['ohne ÖV-Klasse', 'D gering', 'C mittel', 'B gut', 'A sehr gut'], pos: cls, ref: `ÖV-Güteklasse ${f.ptClass || 'keine'}`,
      note: f.carMin != null ? `Auto zu den Zentren ${n0(f.carMin)} min: unter 30 zentral, über 60 peripher` : '' }; }
  { const pw = f.power?.dist ?? 99999, an = f.antenna?.dist ?? 99999, pPow = band(pw, [100, 300, 1000]), pAnt = band(an, [100, 300, 1000]);
    sc['Strahlung'] = { labels: ['sehr nah', 'nah', 'mittel', 'fern'], pos: Math.min(pPow, pAnt, f.nuclear ? 1 : 9), ref: pPow <= pAnt ? `Hochspannung ${km(pw)}` : `Antenne ${km(an)}`,
      note: 'Hochspannung ab 300 m meist unter dem Anlagegrenzwert 1 µT, unter 100 m Messung empfohlen' }; }
  { const d = f.pop ?? 0;
    sc['Gebäude und Quartier'] = { labels: ['ländlich', 'locker bebaut', 'Agglomeration', 'städtisch'], pos: band(d, [10, 40, 100]), ref: `${n0(d)} Personen pro ha`, neutral: true,
      note: 'Personen pro ha: unter 10 ländlich, 10–40 locker, 40–100 Agglomeration, über 100 städtisch' }; }
  return sc;
}
function scaleHtml(x) {
  if (!x) return '';
  const n = x.labels.length, p = Math.max(0.15, Math.min(n - 0.15, x.pos)), cur = Math.min(n - 1, Math.floor(p));
  return `<div class="scl${x.neutral ? ' neu' : ''}"><div class="bar2">${x.labels.map((_, i) => `<i class="s${Math.round(i / (n - 1) * 4)}${i === cur ? ' on' : ''}"></i>`).join('')}<b style="left:${(100 * p / n).toFixed(1)}%"></b></div>
    <div class="ends"><span>${cur === 0 ? '' : esc(x.labels[0])}</span><strong>${esc(x.labels[cur])}</strong><span>${cur === n - 1 ? '' : esc(x.labels[n - 1])}</span></div><div class="ref">${esc(x.ref)}</div></div>`;
}
function glance(r) {
  const th = themes(r), bad = th.filter(x => x.level === 2), mid = th.filter(x => x.level === 1), good = th.filter(x => x.level === 0);
  const names = a => a.map(x => x.name).join(', ').replace(/, ([^,]*)$/, ' und $1');
  const lead = `${good.length} von ${th.length} Themen sind unauffällig${good.length ? ` (${names(good)})` : ''}.` + (bad.length ? ` Genauer prüfen: ${names(bad)}.` : '') + (mid.length ? ` Beachten: ${names(mid)}.` : '');
  const sc = scales(r);
  const rows = th.map(x => `<div class="th l${x.level}"><div class="tn"><span class="icb">${icon(x.name)}</span><div><b>${esc(x.name)}</b><span class="pill">${PILL[x.level]}</span><span class="cp">Kapitel ${x.chap}</span></div></div><div class="tc"><div class="hd">${esc(x.head)}</div><div class="tx">${esc(x.text)}</div>${sc[x.name]?.note ? `<div class="vg">Vergleich: ${esc(sc[x.name].note)}</div>` : ''}</div>${scaleHtml(sc[x.name])}</div>`).join('');
  return { lead, rows, th };
}
function strip(r) {
  const th = themes(r), cnt = [0, 1, 2].map(l => th.filter(x => x.level === l).length);
  return `<div class="ctiles">${th.map(x => `<div class="ctile l${x.level}"><span class="icb">${icon(x.name)}</span><div class="tt"><b>${esc(x.name)}</b><span class="kpi">${esc(x.kpi || '')}</span><span class="pill">${['unauffällig', 'beachten', 'prüfen'][x.level]}</span></div></div>`).join('')}
    <div class="ctile sum"><div class="tt"><b>Gesamtbild</b><span class="kpi">${cnt[0]} unauffällig · ${cnt[1]} beachten · ${cnt[2]} prüfen</span><span class="go">Einordnung auf Seite 2 →</span></div></div></div>`;
}
function nextSteps(r) {
  const ps = projSummary(r), f = r.facts, steps = [];
  ps.open.forEach(c => steps.push(`Mitwirkung «${c.title}» bis ${new Date(c.consultation.to).toLocaleDateString('de-CH')}: Unterlagen ansehen, allenfalls Stellung nehmen (<a href="${esc(c.url)}">Projektseite</a>).`));
  if (ps.p.oereb?.pdf) steps.push(`Amtlichen ÖREB-Auszug zum Grundstück abrufen: Planungszonen, Baulinien, Lärmempfindlichkeitsstufe (<a href="${esc(ps.p.oereb.pdf)}">PDF</a>).`);
  steps.push('Beim Bauamt der Gemeinde nach laufenden Baugesuchen und Planungen im Umkreis von 300 m fragen.');
  if ([f.avalanche, f.debris, f.runoff, f.flood].some(Boolean)) steps.push('Kantonale Gefahrenkarte für die Parzelle einsehen.');
  if (f.radon > 10) steps.push('Radonmessung über einige Wintermonate einplanen.');
  if (f.power && f.power.dist < 300) steps.push('Beim Netzbetreiber die Belastung durch die nahe Hochspannungsleitung erfragen.');
  if (/öl|gas/i.test(f.building?.heating || '')) steps.push('Ersatz der fossilen Heizung in die Kostenplanung aufnehmen.');
  steps.push('Besichtigung im Winter: Sonne am Nachmittag und Schatten der Nachbargebäude prüfen.');
  return steps.slice(0, 4);
}

// ---- Kapitel 7: Planungen und Projekte ----
const km = d => d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${d} m`;
function projSummary(r) {
  const p = r.projects || { items: [], curated: [] }, items = p.items || [], cur = p.curated || [];
  const bund = items.filter(i => !/^Belasteter/.test(i.topic)), polluted = items.filter(i => /^Belasteter/.test(i.topic));
  const hearing = bund.filter(i => i.hearing), near = bund[0] || null, open = cur.filter(c => c.consultationOpen);
  const isPlanned = i => i.hearing || /Neubau|Anpassung|Erweiterung|Ausbau|Umnutzung|geplant|Projekt/i.test(i.status || '');
  const planned = bund.filter(isPlanned), existing = bund.filter(i => !isPlanned(i));
  return { p, bund, polluted, hearing, near, open, cur, planned, existing };
}
function projTiles(r, tile) {
  const s = projSummary(r);
  return [
    tile('Grossprojekte Gemeinde', String(s.cur.length), s.cur.length ? s.cur.map(c => c.operator).join(', ') : 'keine erfasst', s.cur.length > 0),
    tile('Mitwirkung offen', s.open.length ? 'Ja' : 'Nein', s.open.length ? `bis ${new Date(s.open[0].consultation.to).toLocaleDateString('de-CH')}` : 'keine laufende', s.open.length > 0),
    tile('Vorhaben Bund', String(s.bund.length), 'Sachpläne im Umkreis', false),
    tile('Nächstes Vorhaben', s.near ? km(s.near.dist) : '–', s.near ? s.near.topic : 'keines im Suchradius', s.near && s.near.dist < 1000),
    tile('In Anhörung', String(s.hearing.length), 'Sachplan-Entwürfe', s.hearing.length > 0),
    tile('Belastete Standorte', String(s.polluted.length), 'Bund, im Umkreis 300 m', s.polluted.length > 0),
  ];
}
function projChapter(r, P, map) {
  const s = projSummary(r), o = s.p.oereb, ch = '7  Planungen und Projekte', pages = [];
  const card = c => `<div class="pcard">${c.consultationOpen ? `<div class="open">Mitwirkung läuft bis ${new Date(c.consultation.to).toLocaleDateString('de-CH')}</div>` : ''}<h3>${esc(c.title)}</h3>
    <div class="meta">${esc(c.operator)} · ${esc(c.topic)} · Einwirkung: ${esc(c.impact)}</div><p class="you" style="margin:1mm 0">${esc(c.status)}</p>${c.timeline ? `<p style="margin:0 0 1mm">${esc(c.timeline)}</p>` : ''}
    <div class="meta">Betrifft die Gemeinde ${esc(o?.commune || '')}. Quelle: <a href="${esc(c.url)}">${esc(c.source)}</a>, geprüft am ${new Date(c.checked).toLocaleDateString('de-CH')}.</div></div>`;
  const rows = s.bund.map(i => `<tr class="${i.hearing || i.dist < 1000 ? 'w' : ''}"><td>${esc(i.name)}</td><td>${esc(i.topic)}</td><td>${esc(i.impact)}</td><td>${esc(i.status)}</td><td style="white-space:nowrap">${km(i.dist)}</td><td>${i.doc ? `<a href="${esc(i.doc)}">${esc(i.docTitle || 'Objektblatt')}</a>` : '–'}</td></tr>`).join('');
  pages.push(P(ch, `<p class="note">Kapitel 7 von 7</p><h1>Planungen und Projekte</h1><div class="sub">Was sich rund um die Adresse verändern wird</div>
    <p>Die Karten der Kapitel 1 bis 6 zeigen den heutigen Zustand. Dieses Kapitel listet, was geplant ist: Vorhaben aus den Sachplänen des Bundes, grosse Netz- und Infrastrukturprojekte in der Gemeinde und die öffentlich-rechtlichen Eigentumsbeschränkungen des Grundstücks. Massgebend sind die verlinkten Originalquellen.</p>
    <h2>7.1&nbsp;&nbsp; Grossprojekte in der Gemeinde ${esc(o?.commune || '')}</h2>
    ${s.cur.length ? s.cur.map(card).join('') : '<p class="you">Für diese Gemeinde ist kein Grossprojekt erfasst.</p>'}
    <h2>7.2&nbsp;&nbsp; Vorhaben des Bundes im Umkreis</h2>
    <p>Sachpläne für Übertragungsleitungen, Nationalstrassen, Bahn, Luftfahrt und Militär, Windenergie, Geothermie und Kiesabbau. Suchradius je nach Thema 2 bis 10 km; markiert sind Entwürfe in Anhörung und Vorhaben unter 1 km.</p>
    ${rows ? `<table class="pj"><tr><th>Vorhaben</th><th>Thema</th><th>Einwirkung</th><th>Status</th><th>Distanz</th><th>Objektblatt</th></tr>${rows}</table>` : '<p class="you">Kein Sachplan-Vorhaben im Suchradius.</p>'}
    ${s.polluted.length ? `<p class="you">Belastete Standorte des Bundes im Umkreis von 300 m: ${s.polluted.map(i => `${esc(i.name)} (${km(i.dist)})`).join(', ')}. Den kantonalen Kataster belasteter Standorte prüfen Sie im ÖREB-Auszug.</p>` : ''}`));
  const top = s.bund.find(i => i.hearing) || s.bund[0];
  pages.push(P(ch, (top ? sect('7.3', `Karte: ${top.topic}`, `Ausschnitt um das nächstgelegene ${top.hearing ? 'Vorhaben in Anhörung' : 'Vorhaben'}: ${esc(top.name)}.`, `Distanz zur Adresse: ${km(top.dist)}.`, map(r, top.layer, Math.min(20000, Math.max(2600, top.dist * 2.6)), 'Sachpläne des Bundes')) : '')
    + `<h2>7.4&nbsp;&nbsp; Grundstück: öffentlich-rechtliche Eigentumsbeschränkungen</h2>
    ${o ? `<p>Der ÖREB-Kataster ist der amtliche Auszug zu Nutzungsplanung, Planungszonen, Baulinien, Lärmempfindlichkeitsstufe, Projektierungszonen und belasteten Standorten des Grundstücks.</p>
      <p class="you">Gemeinde ${esc(o.commune)} (${esc(o.canton)}), E-GRID ${esc(o.egrid || 'n. v.')}. ${o.pdf ? `<a href="${esc(o.pdf)}">Amtlichen ÖREB-Auszug als PDF abrufen</a>` : ''}${o.viewer ? ` · <a href="${esc(o.viewer)}">Kantonaler Viewer</a>` : ''}</p>
      ${o.office ? `<p>Zuständige Stelle: ${esc(o.office.name)}${o.office.phone ? `, ${esc(o.office.phone)}` : ''}${o.office.email ? `, ${esc(o.office.email)}` : ''}.</p>` : ''}` : '<p class="you">Der ÖREB-Kataster war bei der Erstellung nicht abrufbar.</p>'}
    <h2>7.5&nbsp;&nbsp; Was in keiner Datenbank steht</h2>
    <p>Baugesuche vor der öffentlichen Auflage, private Projekte und Absichten der Nachbarschaft sind nirgends publiziert. Diese Fragen klären Sie am besten direkt:</p>
    <ul><li>Gemeinde-Bauamt: laufende und angekündigte Baugesuche im Umkreis von 300 m, Planungszonen, Revision der Ortsplanung, Gestaltungs- und Bebauungspläne.</li>
    <li>Baupublikationen im Amtsblatt des Kantons (<a href="https://www.amtsblattportal.ch">amtsblattportal.ch</a>, Rubrik Baupublikationen) der letzten 12 Monate.</li>
    <li>Strassen- und Bahnprojekte von Kanton und SBB mit Lärmsanierung oder Ausbau; Mobilfunk-Baugesuche (neue Antennen müssen öffentlich aufgelegt werden).</li>
    <li>Verkäuferschaft: Kenntnis von Einsprachen, Dienstbarkeiten und Projekten der Nachbarn.</li></ul>`));
  return pages;
}

// ---- Tabellen ----
function horizonTable(r) {
  const hT = sun.makeHorizon(r.horizon.terrain), hA = sun.makeHorizon(r.horizon.all);
  let cols = '';
  for (let c = 0; c < 6; c++) { let rows = ''; for (let a = c * 60; a < c * 60 + 60; a += 5) rows += `<tr><td>${a}°</td><td>${hT(a).toFixed(1)}°</td><td>${hA(a).toFixed(1)}°</td></tr>`; cols += `<table class="d"><tr><th>Azimut</th><th>Gelände</th><th>+ Objekte</th></tr>${rows}</table>`; }
  return `<div class="cols6">${cols}</div>`;
}
function dayTable(r, cell) {
  let h = '<tr><th>Tag</th>' + sun.MONTHS.map(m => `<th colspan="2">${m}</th>`).join('') + '</tr>', rows = '';
  for (let d = 1; d <= 31; d++) { rows += `<tr><td>${d}</td>`; for (let m = 1; m <= 12; m++) { rows += d <= sun.MONTH_LEN[m - 1] ? cell(r.days[sun.doyOf(m, d) - 1]) : '<td></td><td></td>'; } rows += '</tr>'; }
  return `<table class="d">${h}${rows}</table>`;
}
const hm = min => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;

// Datenprotokoll: jede Kennzahl mit Rohwert, Datensatz, Abfrageart und Abrufzeit
function dataLog(r) {
  const f = r.facts, hz = r.horizon, wx = r.weather, au = r.audit || [];
  const yes = b => b ? 'Treffer' : 'kein Treffer', nv = v => v == null || v === '' ? 'kein Wert' : String(v);
  const rows = [
    ['Adresse, Koordinaten', `${r.E.toFixed(1)} / ${r.N.toFixed(1)} (LV95)`, 'Gebäudeadressverzeichnis', null, 'SearchServer'],
    ['Geländehöhe', `${r.alt} m`, 'swissALTI3D', 'height'],
    ['Geländehorizont', `${hz.profiles} Profile, ${hz.step}°-Raster, max. ${hz.maxEl.toFixed(1)}° bei ${hz.maxAz}°`, 'swissALTI3D', 'profile'],
    ['Nahe Objekte', hz.objectsAvailable ? `max. ${Math.max(...Object.values(hz.objects)).toFixed(1)}°` : `nicht geladen${r.objectsReason ? ` (${r.objectsReason})` : ''}`, 'swissSURFACE3D Raster, swissALTI3D', 'surface'],
    ['Sonnenscheindauer Norm', wx ? `${wx.station.name} (${wx.station.abbr}), ${wx.period.join('–')}: ${Math.round(wx.yearH)} h/Jahr` : 'nicht geladen', 'MeteoSchweiz NBCN, shs000m0', 'meteo'],
    ['Einstrahlung 30° Süd', f.solar30 ? `${nv(f.solar30.year)} kWh/m², PV ${nv(f.solar30.pv)} kWh/kWp` : 'kein Wert', L.solar30],
    ['Einstrahlung 90° Süd', f.solar90 ? `${nv(f.solar90.year)} kWh/m²` : 'kein Wert', L.solar90],
    ['Strassenlärm Tag', f.roadDay.value != null ? `${f.roadDay.value} dB(A)` : 'kein Rasterwert', L.roadDay], ['Strassenlärm Nacht', f.roadNight.value != null ? `${f.roadNight.value} dB(A)` : 'kein Rasterwert', L.roadNight],
    ['Bahnlärm Tag', f.railDay.value != null ? `${f.railDay.value} dB(A)` : 'kein Rasterwert', L.railDay], ['Bahnlärm Nacht', f.railNight.value != null ? `${f.railNight.value} dB(A)` : 'kein Rasterwert', L.railNight],
    ['Fluglärm Gross-/Kleinflugzeuge', yes(f.airBig), L.airBig], ['Fluglärm Kleinluftfahrzeuge', yes(f.airSmall), L.airSmall],
    ['Reisezeit Strasse / ÖV', `${nv(f.carMin)} / ${nv(f.ptMin)} min`, L.reachCar],
    ['Nächste Haltestelle', f.stop ? `${f.stop.name}, ${f.stop.dist} m` : 'kein Treffer', L.stops], ['ÖV-Güteklasse', nv(f.ptClass), L.ptClass],
    ['Mobilfunk 4G', `Rasterwert ${nv(f.g4n)}`, L.mobile4g], ['Mobilfunk 5G', `Rasterwert ${nv(f.g5n)}`, L.mobile5g],
    ['Koaxialkabel', `Klasse ${nv(f.coaxClass)}`, L.coax], ['Glasfaser', `Klasse ${nv(f.fibreClass)}`, L.fibre],
    ['Bauzone', nv(f.zone), L.zones], ['BLN', f.bln ? `Objekt ${nv(f.bln.nr)}` : 'kein Treffer', L.bln], ['ISOS', `${f.isos} Treffer`, L.isos], ['KGS', `${f.kgs} Treffer`, L.kgs],
    ['Bevölkerung', f.pop != null ? `${f.pop} pro ha (${nv(f.popYear)})` : 'kein Wert', L.population], ['Unfälle', `${f.acc.total} seit 2011, ${f.acc.recent} seit ${f.acc.since}`, L.accidents],
    ['Gebäude', f.building ? `EGID ${nv(f.building.egid)}, Stand ${nv(f.building.stand)}` : 'kein Treffer', L.gwr],
    ['Mobilfunkantenne', f.antenna ? `${f.antenna.dist} m` : 'kein Treffer', L.antennas], ['Radio-/TV-Sender', f.broadcast ? `${nv(f.broadcast.name)}, ${f.broadcast.dist} m` : 'kein Treffer', L.broadcast],
    ['Hochspannung', f.power ? `${f.power.dist} m, ${nv(f.power.kv)}` : 'kein Treffer', L.power], ['Notfallschutzzone', f.nuclear || 'kein Treffer', L.nuclear],
    ['Erdbebenzone', nv(f.quake), L.quake], ['Radon', f.radon != null ? `${f.radon} %` : 'kein Wert', L.radon],
    ['Lawinen', yes(f.avalanche), L.avalanche], ['Hangmuren', yes(f.debris), L.debris], ['Oberflächenabfluss', yes(f.runoff), L.runoff], ['Überschwemmung', yes(f.flood), L.flood],
  ];
  const how = e => e.kind === 'identify' ? `identify${e.radius ? `, ${e.radius} m` : ', am Punkt'}` : e.kind === 'featureinfo' ? 'GetFeatureInfo, am Punkt' : e.kind === 'profile' ? 'profile' : e.kind === 'meteo' ? 'CSV' : e.kind === 'surface' ? 'STAC, COG' : e.kind;
  const tr = rows.map(([label, value, layer, kind, fixed]) => {
    const hits = au.filter(e => kind ? e.kind === kind : e.layer === layer), last = hits[hits.length - 1];
    const methods = fixed || [...new Set(hits.map(how))].join('; ') || '–';
    return `<tr><td>${esc(label)}</td><td>${esc(value)}</td><td>${last ? `<a href="${esc(last.url)}">${esc(layer)}</a>` : esc(layer)}</td><td>${esc(methods)}</td><td>${last ? (last.source === 'live' ? esc(last.at.slice(0, 16).replace('T', ' ')) + ' UTC' : esc(last.source)) : '–'}</td></tr>`;
  });
  const out = []; for (let i = 0; i < tr.length; i += 20) out.push(`<table class="log"><tr><th>Kennzahl</th><th>Rohwert</th><th>Datensatz (Link zur Abfrage)</th><th>Abfrage</th><th>Abruf</th></tr>${tr.slice(i, i + 20).join('')}</table>`);
  return out;
}

// Kurzfazit: Pluspunkte und Pruefpunkte, nur aus den Daten abgeleitet
function verdict(r) {
  const f = r.facts, t = r.sunTotals, k = r.key, plus = [], check = [];
  const share = Math.round(100 * t.allH / t.possibleH);
  if (k.feb21.all >= 240) plus.push(`Wintersonne am 21. Februar ${sun.fmtDur(k.feb21.all)} (EN 17037: hohes Niveau)`); else if (k.feb21.all < 90) check.push(`Wintersonne am 21. Februar nur ${sun.fmtDur(k.feb21.all)}`);
  if (k.dec21.aRise != null && k.dec21.aRise - k.dec21.rise > 90) check.push(`Im Dezember erreicht die Sonne den Standort erst um ${sun.fmtTime(k.dec21.aRise)}`);
  if (k.jun21.set - (k.jun21.aSet ?? k.jun21.set) > 90) check.push(`Im Juni endet die Abendsonne um ${sun.fmtTime(k.jun21.aSet)} (Normalzeit)`);
  if (share >= 85) plus.push(`${share} % des Tageslichts erreichen den Standort`); else if (share < 75) check.push(`Nur ${share} % des Tageslichts erreichen den Standort`);
  if (f.solar30?.year >= 1300) plus.push(`Solarertrag ${n0(f.solar30.year)} kWh/m² auf einem Süddach`);
  const quiet = (f.roadDay.value ?? 0) < 55 && (f.roadNight.value ?? 0) < 45 && (f.railDay.value ?? 0) < 55 && (f.railNight.value ?? 0) < 45 && !f.airBig && !f.airSmall;
  if (quiet) plus.push('Strassen-, Bahn- und Fluglärm unter den Planungswerten');
  else if ((f.roadDay.value ?? 0) >= 60 || (f.roadNight.value ?? 0) >= 50 || (f.railNight.value ?? 0) >= 50) check.push('Lärm über dem Immissionsgrenzwert für Wohnzonen');
  else check.push(`Strassenlärm am Tag ${f.roadDay.text}${f.roadDay.value >= 55 ? ' (über dem Planungswert)' : ''}`);
  if (f.ptClass === 'A' || f.ptClass === 'B') plus.push(`ÖV-Güteklasse ${f.ptClass}`); else check.push(f.ptClass ? `ÖV-Güteklasse ${f.ptClass}` : 'Ausserhalb der ÖV-Güteklassen');
  if (f.fibreClass >= 3) plus.push('Glasfaser in der Umgebung verfügbar');
  if (f.g4n >= 3) plus.push('4G im Freien bei allen drei Anbietern');
  if (f.g5n != null && f.g5n < 3) check.push('5G im Freien bei weniger als drei Anbietern');
  if (f.power && f.power.dist < 300) check.push(`Hochspannungsanlage in ${f.power.dist} m (${[f.power.kind, f.power.kv].filter(Boolean).join(', ')})`);
  if (f.building?.heating && !/öl|gas|unbestimmt|keine/i.test(f.building.heating)) plus.push(`Heizung ohne fossile Energie (${f.building.heating})`);
  if (/öl|gas/i.test(f.building?.heating || '')) check.push(`Fossile Heizung (${f.building.heating}${f.building.year ? `, Baujahr ${f.building.year}` : ''})`);
  if (f.bln || f.isos) check.push('Lage in einem Bundesinventar: Auflagen für Um- und Anbauten klären');
  const haz = [f.debris && 'Hangmuren', f.avalanche && 'Lawinen', f.runoff && 'Oberflächenabfluss', f.flood && 'Überschwemmung'].filter(Boolean);
  if (haz.length) check.push(`${haz.join(', ')}: kantonale Gefahrenkarte einsehen`); else plus.push('Keine Naturgefahr am Punkt markiert');
  if (f.radon > 10) check.push(`Radon: ${f.radon} % Wahrscheinlichkeit über dem Referenzwert`); else if (f.radon != null) plus.push(`Radonpotenzial gering (${f.radon} %)`);
  const ps = projSummary(r);
  ps.open.forEach(c => check.unshift(`Laufende Mitwirkung: ${c.title}, bis ${new Date(c.consultation.to).toLocaleDateString('de-CH')}`));
  ps.cur.filter(c => !c.consultationOpen).forEach(c => check.push(`Grossprojekt in der Gemeinde: ${c.title}`));
  ps.hearing.filter(i => i.dist < 3000).slice(0, 1).forEach(i => check.push(`Sachplan in Anhörung in ${km(i.dist)}: ${i.name}`));
  const li = a => a.slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('');
  return `<div class="verdict"><div><h3>Pluspunkte</h3><ul>${li(plus) || '<li>–</li>'}</ul></div><div><h3>Zu prüfen</h3><ul class="c">${li(check) || '<li>–</li>'}</ul></div></div>`;
}

function buildHtml(r) {
  const wx = r.weather; const { P } = ctx(r), f = r.facts, t = r.sunTotals, k = r.key, hz = r.horizon, dirs = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
  const dir = az => dirs[Math.round(az / 45) % 8];
  const pages = [];
  // Titel
  pages.push(P(null, `<div class="top"><div class="brandrow">${r.wl ? '' : LOGO_WHITE}<div class="k">${r.wl ? `${esc(r.wl.name.toUpperCase())} · ` : ''}STANDORTANALYSE</div></div><h1>${esc(r.label).replace(/,\s*/, ',<br>')}</h1><div class="t">BESONNUNG · LÄRM · ANBINDUNG · QUARTIER · STRAHLUNGSQUELLEN · GEFAHREN · PROJEKTE</div>${r.wl ? `<div class="wlcover">${r.wl.logo ? `<img src="${esc(r.wl.logo)}" alt="">` : ''}<div>${esc(r.wl.name)}</div>${r.wl.contact ? `<div>${esc(r.wl.contact)}</div>` : ''}${r.wl.ref ? `<div>Referenz: ${esc(r.wl.ref)}</div>` : ''}</div>` : ''}</div>
    <div class="mapwrap">${map(r, 'ch.kantone.cadastralwebmap-farbe', 220, 'swisstopo', { base: 'ch.swisstopo.swissimage', noLegend: true }).replace(/<div class="src">.*?<\/div>$/s, '').replace('class="fig"', 'class="fig" style="margin:0;border:0"')}</div>
    <div class="stats"><div class="st"><div class="l">Sonnenreichster Tag</div><div class="v">${D(k.best.all)}</div><div class="s">${fmtDate(k.best.doy)}, ${T(k.best.aRise)}–${T(k.best.aSet)}</div></div>
    <div class="st"><div class="l">Sonnenärmster Tag</div><div class="v">${D(k.worst.all)}</div><div class="s">${fmtDate(k.worst.doy)}, ${T(k.worst.aRise)}–${T(k.worst.aSet)}</div></div>
    <div class="st"><div class="l">${r.weather ? 'Sonnenschein pro Jahr' : 'Direkte Sonne pro Jahr'}</div><div class="v">${r.weather ? n0(t.expectedH) + ' h' : n0(t.allH) + ' h'}</div><div class="s">${sunBench(r) ? `<b>${sunBench(r).label}</b>: ${sunBench(r).pct} % einer freien Lage (${n0(r.weather.yearH)} h, Station ${esc(r.weather.station.name)})` : r.weather ? 'zu erwarten, mit Gelände und Wetter' : 'möglich bei klarem Himmel (Wetterdaten nicht geladen)'}</div></div>
    <div class="st sm"><div class="l">Koordinaten (WGS84)</div><div class="v">${r.lat.toFixed(5)}° N, ${r.lon.toFixed(5)}° E</div></div><div class="st sm"><div class="l">Höhe</div><div class="v">${n0(r.alt)} m ü. M., ${esc(r.floor)}</div></div><div class="st sm"><div class="l">Berichtsdatum</div><div class="v">${new Date(r.createdAt).toLocaleDateString('de-CH')}</div></div></div><div class="cvs"><div class="l">Lagebild in sieben Themen</div>${strip(r)}</div>`, 'cover'));
  // Auf einen Blick: Fazit, sieben Themen nach Wichtigkeit, naechste Schritte
  { const g = glance(r);
    pages.push(P('Auf einen Blick', `<h1 style="font-size:17pt">Auf einen Blick</h1><p class="lead2">${esc(g.lead)}</p>${g.rows}
      <h2 style="margin-top:4mm">Nächste Schritte</h2><ol class="steps">${nextSteps(r).map(x => `<li>${x}</li>`).join('')}</ol>
`)); }

  // 1 Besonnung
  const ch1 = '1  Besonnung';
  pages.push(P(ch1, `<p class="note">Kapitel 1 von 7</p><h1>Besonnung</h1><div class="sub">Sonne und Schatten über das ganze Jahr</div>
    <p>Eine Besichtigung zeigt einen einzigen Moment. Dieses Kapitel rechnet die Sonne an Ihrer Adresse für jeden Tag des Jahres: wie hoch sie steigt, wann Berge und Hügel sie verdecken, was nahe Gebäude und Bäume zusätzlich wegnehmen und wie viel das Wetter im Mittel übrig lässt. Grundlage ist das digitale Höhenmodell swissALTI3D des Bundes.</p>
    ${sunBench(r) ? `<h3>Wie viel Sonne ist das?</h3>${sunBars(r)}` : ''}
    <h3>Inhalt</h3><ul><li>1.1–1.4 Horizont, Sonnenbahnen und Sonnenstand nach Uhrzeit</li><li>1.5–1.7 Nahe Objekte, Kreisdarstellung und Horizonttabelle</li><li>1.8–1.11 Tägliche Sonnenstunden, Anteil am Tageslicht, Sonnenauf- und -untergang</li><li>1.12–1.17 Einfluss des Wetters, solare Einstrahlung nach Monat und als Karte</li></ul>
    <h3>So lesen Sie die Grafiken</h3><ul><li>Verläuft eine Sonnenbahn hinter dem Gelände, ist die Sonne zu dieser Zeit verdeckt.</li><li>Entscheidend ist der Winter. Die Norm EN 17037 verlangt in einem Hauptwohnraum mindestens 1.5 Stunden direkte Sonne an einem Tag zwischen 1. Februar und 21. März (3 Stunden gelten als mittel, 4 Stunden als hoch).</li><li>Geländeverluste sind dauerhaft. Gebäude und Bäume ändern sich; Bäume werden als undurchlässig gerechnet, der gezeigte Verlust ist deshalb eine obere Schätzung.</li><li>Der Wetteranteil ist ein langjähriges Mittel nahegelegener Stationen und schwankt von Jahr zu Jahr.</li></ul>
    <h3>Ihr Standort in Kürze</h3><p class="you">Der Geländehorizont erreicht ${hz.maxEl.toFixed(1)}° Richtung ${dir(hz.maxAz)}. Am 21. Dezember erscheint die Sonne um ${T(k.dec21.tRise)} statt um ${T(k.dec21.rise)} und verschwindet um ${T(k.dec21.tSet)} statt um ${T(k.dec21.set)}. Am 21. Juni sind es ${T(k.jun21.tRise)} bis ${T(k.jun21.tSet)} (astronomisch ${T(k.jun21.rise)} bis ${T(k.jun21.set)}). Übers Jahr erreichen ${Math.round(100 * t.terrainH / t.possibleH)} % des Tageslichts den Standort${hz.objectsAvailable ? `, mit nahen Objekten ${Math.round(100 * t.allH / t.possibleH)} %` : ''}.</p>
    ${hz.coverageGaps > 200 ? '<p class="note">Hinweis: Ein Teil des Fernhorizonts liegt ausserhalb des Schweizer Höhenmodells und ist nicht berücksichtigt.</p>' : ''}`));
  pages.push(P(ch1, sect('1.1', 'Panorama des Geländes', (hz.bands ? 'Das Gelände rund um den Standort als gestaffelte Silhouetten: nahes Gelände dunkel, fernes hell.' : 'Der Geländehorizont rund um den Standort.') + ' Himmelsrichtungen bezogen auf geografisch Nord, Standpunkt ' + esc(r.floor) + ` (${r.eyeH} m über Boden).`, `Höchster Horizont: ${hz.maxEl.toFixed(1)}° Richtung ${dir(hz.maxAz)}.`, fig(ch.horizonChart(r)))
    + sect('1.2', 'Horizont und Sonnenbahnen', 'Die Sonnenbahnen am 21. jedes Monats. Die oberste Linie ist der 21. Juni, die unterste der 21. Dezember.', `Am 21. Dezember steigt die Sonne um ${T(k.dec21.tRise)} über das Gelände (flacher Horizont: ${T(k.dec21.rise)}), am 21. Juni um ${T(k.jun21.tRise)} (${T(k.jun21.rise)}).`, fig(ch.horizonChart(r, { paths: true })))));
  pages.push(P(ch1, sect('1.3', 'Sonnenstand nach Uhrzeit', 'Jede Schleife zeigt, wo die Sonne zu einer festen Uhrzeit (Normalzeit) im Lauf des Jahres steht: oben im Juni, unten im Dezember. Liegt ein Teil der Schleife hinter dem Gelände, ist die Sonne zu dieser Uhrzeit in jener Jahreszeit verdeckt.', '', fig(ch.horizonChart(r, { analemma: true })))
    + sect('1.4', 'Horizont der nahen Objekte', 'Gebäude, Bäume und Mauern im Umkreis von 100 m, aus dem Oberflächenmodell swissSURFACE3D (alles, was mindestens 3 m über dem Boden liegt). Das Gebäude am Standort selbst ist ausgenommen.', hz.objectsAvailable ? `Nahe Objekte erreichen bis ${Math.max(...Object.values(hz.objects)).toFixed(1)}°.` : 'Für diesen Standort konnten die Oberflächendaten nicht geladen werden; der Bericht rechnet nur mit dem Gelände.', hz.objectsAvailable ? fig(ch.objectsChart(r)) : '')));
  pages.push(P(ch1, sect('1.5', 'Sonnenbahnen mit Gelände und nahen Objekten', 'Dieselbe Darstellung wie 1.2, ergänzt um die nahen Objekte (dunkel).', `Am 21. Dezember erreicht Sie die Sonne von ${T(k.dec21.aRise)} bis ${T(k.dec21.aSet)} (${D(k.dec21.all)}).`, fig(ch.horizonChart(r, { paths: true, objects: true })))
    + sect('1.6', 'Sonnenstand nach Uhrzeit mit nahen Objekten', 'Dieselbe Darstellung wie 1.3, ergänzt um die nahen Objekte.', '', fig(ch.horizonChart(r, { analemma: true, objects: true })))));
  pages.push(P(ch1, sect('1.7', 'Kreisdarstellung und Horizonttabelle', 'Blick senkrecht nach oben: Der äussere Kreis ist der Horizont, die Mitte der Zenit. Die Tabelle nennt den Höhenwinkel des Horizonts in 5°-Schritten (0° = Nord, 90° = Ost) und eignet sich als Horizont-Eingabe für Solarsimulationen.', '', `<div class="fig" style="width:118mm;margin-left:auto;margin-right:auto">${ch.polarChart(r)}</div>${horizonTable(r)}`)));
  pages.push(P(ch1, sect('1.8', 'Tägliche Sonnenstunden', 'Maximal mögliche direkte Sonne pro Tag bei klarem Himmel.', `Bester Tag: ${fmtDate(k.best.doy)} mit ${D(k.best.all)} (${Math.round(100 * k.best.all / k.best.possible)} % des Tageslichts). Schwächster Tag: ${fmtDate(k.worst.doy)} mit ${D(k.worst.all)} (${Math.round(100 * k.worst.all / k.worst.possible)} %).`, fig(ch.dailyChart(r)))
    + sect('1.9', 'Anteil des Tageslichts mit Sonne', 'Welcher Teil des Tageslichts den Standort Tag für Tag erreicht.', `Übers Jahr sind es ${Math.round(100 * t.allH / t.possibleH)} %.`, fig(ch.shareChart(r)))));
  pages.push(P(ch1, sect('1.10', 'Sonnenaufgang und Sonnenuntergang am Standort', 'Die farbige Fläche sind die Stunden mit direkter Sonne; die grauen Ränder gehen nach dem astronomischen Sonnenaufgang und vor dem astronomischen Sonnenuntergang verloren.', `21. Juni: ${T(k.jun21.aRise)}–${T(k.jun21.aSet)} statt ${T(k.jun21.rise)}–${T(k.jun21.set)}. 21. Dezember: ${T(k.dec21.aRise)}–${T(k.dec21.aSet)} statt ${T(k.dec21.rise)}–${T(k.dec21.set)}.`, fig(ch.riseSetChart(r)))
    + sect('1.11', 'Tabelle der täglichen Sonnenstunden', 'Stunden:Minuten direkte Sonne bei klarem Himmel. Je Monat links nur Gelände, rechts mit nahen Objekten.', '', dayTable(r, d => `<td>${hm(d.terrain)}</td><td>${hm(d.all)}</td>`))));
  pages.push(P(ch1, sect('1.12', 'Tabelle Sonnenaufgang und -untergang', 'Erste und letzte direkte Sonne am Standort mit Gelände und nahen Objekten (Normalzeit). Je Monat links Aufgang, rechts Untergang.', '', dayTable(r, d => `<td>${T(d.aRise)}</td><td>${T(d.aSet)}</td>`))
    + (wx ? sect('1.13', 'Einfluss des Wetters über ein Jahr', `Grundlage ist die gemessene Sonnenscheindauer der nächstgelegenen Station des Klimamessnetzes von MeteoSchweiz: ${esc(wx.station.name)} (${n0(wx.station.alt)} m ü. M., ${wx.station.distKm.toFixed(1)} km entfernt), Norm ${wx.period[0]}–${wx.period[1]}: ${n0(wx.yearH)} Stunden pro Jahr. Für jeden Monat wird der Anteil der gemessenen an der astronomisch möglichen Dauer auf die an Ihrem Standort sichtbare Sonne übertragen.`, `Von ${n0(t.possibleH)} Stunden Tageslicht bleiben ${n0(t.expectedH)} Stunden Sonnenschein (${Math.round(100 * t.expectedH / t.possibleH)} %). Liegt Ihr Standort deutlich höher oder tiefer als die Station, weicht der Nebelanteil ab.`, fig(ch.waterfallChart(r)))
      : sect('1.13', 'Einfluss des Wetters', 'Die Messreihe der Sonnenscheindauer von MeteoSchweiz konnte bei der Erstellung nicht geladen werden. Der Bericht weist deshalb keine erwartete Sonnenscheindauer aus und zeigt nur die mögliche Sonne bei klarem Himmel.', '', ''))));
  const s30 = f.solar30, s90 = f.solar90;
  pages.push(P(ch1, (wx ? sect('1.14', 'Einfluss des Wetters im Jahresverlauf', 'Dieselbe Rechnung Tag für Tag, mit dem Monatsanteil der Station ' + esc(wx.station.name) + '. Die Stufen an den Monatsgrenzen sind gewollt: Gerechnet wird mit Monatsnormen.', '', fig(ch.dailyChart(r, { weather: true }))) : '')
    + (s30?.year ? sect('1.15', 'Solare Einstrahlung nach Monat', 'Globalstrahlung gemäss Bundesamt für Energie für die Rasterzelle Ihres Standorts, mit Wetter und Horizont: auf ein 30° geneigtes Süddach und auf eine senkrechte Südfassade.',
      `Dach: ${n0(s30.year)} kWh/m² pro Jahr, davon ${n0(s30.winter)} im Winterhalbjahr.${s30.pv ? ` Eine Photovoltaikanlage liefert dort rund ${n0(s30.pv)} kWh pro kWp und Jahr.` : ''}${s90?.year ? ` Fassade: ${n0(s90.year)} kWh/m², davon ${n0(s90.winter)} im Winterhalbjahr.` : ''}`, fig(ch.solarChart(s30, s90?.monthly?.every(v => v != null) ? s90 : null))) : '')));
  pages.push(P(ch1, sect('1.16', 'Karte: Einstrahlung auf ein Süddach (30°)', 'Theoretische Sonneneinstrahlung in kWh/m² pro Jahr auf eine südorientierte, 30° geneigte Fläche. Im Mittelland sind 1\'200 bis 1\'400 kWh/m² typisch, in den Bergen mehr.', s30?.year ? `Ihr Standort: ${n0(s30.year)} kWh/m² pro Jahr.` : '', map(r, L.solar30, 1300, 'Bundesamt für Energie, swisstopo, MeteoSchweiz'))
    + sect('1.17', 'Karte: Einstrahlung auf eine Südfassade (90°)', 'Dieselbe Grösse für eine senkrechte, südorientierte Fläche. Im Winter fängt eine Fassade etwa so viel ein wie ein 30°-Dach.', s90?.year ? `Ihr Standort: ${n0(s90.year)} kWh/m² pro Jahr.` : '', map(r, L.solar90, 1300, 'Bundesamt für Energie, swisstopo, MeteoSchweiz'))));

  // 2 Lärm
  const ch2 = '2  Lärm', lim = (v, plan, igw) => v == null ? 'unter 40 dB, ruhig nach Schweizer Massstäben' : v < plan ? `unter dem Planungswert von ${plan} dB` : v < igw ? `über dem Planungswert von ${plan} dB, unter dem Immissionsgrenzwert von ${igw} dB` : `über dem Immissionsgrenzwert von ${igw} dB`;
  pages.push(P(ch2, `<p class="note">Kapitel 2 von 7</p><h1>Lärm</h1><div class="sub">Strasse, Bahn und Flugverkehr, Tag und Nacht</div>
    <p>Lärm lässt sich nach dem Einzug kaum mehr ändern, und eine Besichtigung am Wochenende sagt wenig über den Werktagsverkehr. Die Karten zeigen den modellierten Aussenlärm aus den Lärmdaten des Bundes.</p>
    <h3>Einordnung</h3><ul><li>Lärmschutz-Verordnung, Wohnzonen (Empfindlichkeitsstufe II): Planungswerte 55 dB(A) am Tag und 45 dB(A) in der Nacht, Immissionsgrenzwerte 60 und 50 dB(A). Die amtliche Beurteilung nimmt die Behörde für das einzelne Gebäude vor.</li><li>40 dB entsprechen einem ruhigen Schlafzimmer, 60 dB einem Gespräch, 70 dB einer stark befahrenen Strasse. 10 dB mehr wirken etwa doppelt so laut.</li><li>Tag und Nacht vergleichen: Entlang von Bahnlinien mit Güterverkehr ist die Nacht oft das Problem.</li><li>Die Fluglärmkarten erfassen Zivilflugplätze mit Lärmbelastungskataster; Helikopter- und Militärflugplätze fehlen.</li></ul>`));
  pages.push(P(ch2, sect('2.1', 'Strassenverkehrslärm am Tag', 'Modellierter Beurteilungspegel 06–22 Uhr.', `Ihr Standort: ${f.roadDay.text}, ${lim(f.roadDay.value, 55, 60)}.`, map(r, L.roadDay, 1300, 'Bundesamt für Umwelt, swisstopo'))
    + sect('2.2', 'Strassenverkehrslärm in der Nacht', 'Modellierter Beurteilungspegel 22–06 Uhr.', `Ihr Standort: ${f.roadNight.text}, ${lim(f.roadNight.value, 45, 50)}.`, map(r, L.roadNight, 1300, 'Bundesamt für Umwelt, swisstopo'))));
  pages.push(P(ch2, sect('2.3', 'Eisenbahnlärm am Tag', 'Berechnet für das Normalspurnetz und weitere erfasste Bahnen.', `Ihr Standort: ${f.railDay.text}, ${lim(f.railDay.value, 55, 60)}.`, map(r, L.railDay, 1300, 'Bundesamt für Umwelt, swisstopo'))
    + sect('2.4', 'Eisenbahnlärm in der Nacht', 'Nachts gilt für Wohnzonen ein Immissionsgrenzwert von 50 dB.', `Ihr Standort: ${f.railNight.text}, ${lim(f.railNight.value, 45, 50)}.`, map(r, L.railNight, 1300, 'Bundesamt für Umwelt, swisstopo'))));
  pages.push(P(ch2, sect('2.5', 'Fluglärm der grossen Zivilflugplätze', 'Lärmkurven für Klein- und Grossflugzeuge.', f.airBig ? 'Ihr Standort liegt innerhalb einer Lärmkurve.' : 'Ihr Standort: keine Fluglärmkurve am Punkt.', map(r, L.airBig, 8000, 'Bundesamt für Zivilluftfahrt'))
    + sect('2.6', 'Kleinflugzeug-Lärm kleinerer Flugplätze', 'Lärmkurven der Regionalflugplätze und Flugfelder mit Kataster.', f.airSmall ? 'Ihr Standort liegt innerhalb einer Lärmkurve.' : 'Ihr Standort: keine Fluglärmkurve am Punkt.', map(r, L.airSmall, 8000, 'Bundesamt für Zivilluftfahrt'))));

  // 3 Anbindung
  const ch3 = '3  Anbindung';
  pages.push(P(ch3, `<p class="note">Kapitel 3 von 7</p><h1>Anbindung</h1><div class="sub">Pendeln, öffentlicher Verkehr, Mobilfunk und Internet</div>
    <p>Ob ein Zuhause für Arbeitsweg, Familienalltag und Homeoffice taugt, entscheidet sich an Reisezeiten und Netzen. Dieses Kapitel zeigt beides.</p>
    <h3>Einordnung</h3><ul><li>Reisezeiten gelten zu den nächsten grossen Zentren gemäss Verkehrsmodell des Bundes, nicht zu Ihrem Arbeitsort. Den eigenen Weg prüfen Sie am besten im Fahrplan zur gewünschten Zeit.</li><li>ÖV-Güteklasse A bedeutet ein sehr dichtes Angebot, D ein Grundangebot (etwa ein Bus pro Stunde). Ausserhalb der Klassen besteht keine oder nur marginale Erschliessung.</li><li>Mobilfunkkarten zeigen die erwartete Abdeckung im Freien; im Gebäude ist der Empfang schwächer.</li><li>Bei Kabel und Glasfaser zählt die Verfügbarkeit am Gebäude. Fragen Sie den Anbieter für die genaue Adresse.</li></ul>`));
  pages.push(P(ch3, sect('3.1', 'Reisezeit mit dem Auto', 'Reisezeit auf der Strasse zu den Zentren.', f.carMin != null ? `Ihr Standort: ${n0(f.carMin)} Minuten.` : '', map(r, L.reachCar, 40000, 'Nationales Personenverkehrsmodell (UVEK), swisstopo'))
    + sect('3.2', 'Reisezeit mit dem öffentlichen Verkehr', 'Reisezeit mit Bahn und Bus zu den Zentren.', f.ptMin != null ? `Ihr Standort: ${n0(f.ptMin)} Minuten.` : '', map(r, L.reachPt, 40000, 'Nationales Personenverkehrsmodell (UVEK), swisstopo'))));
  pages.push(P(ch3, sect('3.3', 'Haltestellen', '300 m (rund vier Gehminuten) gelten als gängiger Richtwert für gute Erreichbarkeit.', f.stop ? `Nächste Haltestelle: ${esc(f.stop.name)}${f.stop.mode ? ` (${esc(f.stop.mode)})` : ''}, ${n0(f.stop.dist)} m Luftlinie (rund ${Math.max(1, Math.round(f.stop.dist / 80))} Min. zu Fuss).` : 'Keine Haltestelle im Umkreis von 3 km gefunden.', map(r, L.stops, 2600, 'swisstopo, Bundesamt für Verkehr'))
    + sect('3.4', 'ÖV-Güteklassen', 'Erschliessungsqualität aus den Fahrplänen, Klasse A bis D.', f.ptClass ? `Ihr Standort: Klasse ${esc(f.ptClass)}.` : 'Ihr Standort liegt ausserhalb der Güteklassen.', map(r, L.ptClass, 2600, 'Bundesamt für Raumentwicklung'))));
  pages.push(P(ch3, sect('3.5', '4G-Abdeckung', 'Anzahl Betreiber mit erwarteter 4G-Abdeckung im Freien.', f.g4 ? `Ihr Standort: ${f.g4}.` : '', map(r, L.mobile4g, 8000, 'Bakom, swisstopo'))
    + sect('3.6', '5G-Abdeckung', 'Anzahl Betreiber mit erwarteter 5G-Abdeckung im Freien.', f.g5 ? `Ihr Standort: ${f.g5}.` : '', map(r, L.mobile5g, 8000, 'Bakom, swisstopo'))));
  pages.push(P(ch3, sect('3.7', 'Koaxialkabel', 'Anteil der Gebäude in der Umgebung mit Kabelanschluss.', f.coax ? `Ihre Umgebung: ${f.coax} der Gebäude.` : 'Für diese Rasterzelle liegt keine Angabe vor.', map(r, L.coax, 2600, 'Bakom, swisstopo'))
    + sect('3.8', 'Glasfaser', 'Anteil der Gebäude in der Umgebung mit Glasfaser bis mindestens zum Gebäude.', f.fibre ? `Ihre Umgebung: ${f.fibre} der Gebäude.` : 'Für diese Rasterzelle liegt keine Angabe vor.', map(r, L.fibre, 2600, 'Bakom, swisstopo'))));

  // 4 Quartier
  const ch4 = '4  Quartier', b = f.building;
  pages.push(P(ch4, `<p class="note">Kapitel 4 von 7</p><h1>Quartier</h1><div class="sub">Bauzonen, Schutzobjekte, Bevölkerungsdichte und Unfälle</div>
    <p>Was am Standort und daneben gebaut werden darf, bestimmt die Zone. Ob eine Aussicht bleibt, hängt von den Nachbarparzellen ab.</p>
    <h3>Einordnung</h3><ul><li>Die harmonisierten Bauzonen zeigen die Nutzungsart, nicht Gebäudehöhen oder Dichte. Verbindlich sind Zonenplan und Bauordnung der Gemeinde.</li><li>Ein Eintrag in einem Bundesinventar (BLN, ISOS, KGS) ist ein Hinweis, kein Verbot. Er kann An- und Umbauten, Solaranlagen oder Neubauten einschränken; fragen Sie die Gemeinde.</li><li>Bevölkerungsdichte: Dorfzentren liegen oft bei 20 bis 50 Personen pro Hektare, dichte Stadtquartiere über 100.</li><li>Die Unfallkarte zeigt eine Anzahl, keine Rate: Eine stark befahrene Strasse hat mehr Unfälle als eine ruhige.</li></ul>`));
  pages.push(P(ch4, sect('4.1', 'Bauzonen', 'Harmonisierte Bauzonen der Schweiz.', `Ihr Standort: ${f.zone ? esc(f.zone) : 'ausserhalb der Bauzonen'}.${b ? ` Gebäude gemäss eidg. Gebäude- und Wohnungsregister (Stand ${esc(b.stand || '–')}): ${esc([b.address, b.type, b.year && `Baujahr ${b.year}`, b.floors && `${b.floors} Geschosse`, b.flats && `${b.flats} Wohnung${b.flats > 1 ? 'en' : ''}`, b.footprint && `Gebäudefläche ${b.footprint} m²`, b.flatArea && `Wohnfläche ${b.flatArea} m²`, b.rooms && `${b.rooms} Zimmer`, b.heating && `Heizung: ${[b.generator, b.heating].filter(Boolean).join(', ')}`, b.parcel && `Parzelle ${b.parcel}`, b.egid && `EGID ${b.egid}`].filter(Boolean).join('; '))}.` : ''}`, map(r, L.zones, 8000, 'Bundesamt für Raumentwicklung'))
    + sect('4.2', 'Schutzgebiete und Schutzobjekte', 'Landschaften von nationaler Bedeutung (BLN). Ortsbilder (ISOS) und Kulturgüter (KGS) sind im Text ausgewiesen.', [f.bln ? `Im BLN-Gebiet${f.bln.nr ? ` ${f.bln.nr}` : ''}${f.bln.name ? ` «${esc(f.bln.name)}»` : ''}${f.bln.part ? `, Teilraum ${esc(f.bln.part)}` : ''}.` : 'Nicht in einem BLN-Gebiet.', `ISOS-Einträge im Umkreis von 300 m: ${f.isos}. KGS-Objekte im Umkreis von 300 m: ${f.kgs}.`].join(' '), map(r, L.bln, 1300, 'Bundesamt für Umwelt'))));
  pages.push(P(ch4, sect('4.3', 'Bevölkerungsdichte', 'Einwohner pro Hektare gemäss Bevölkerungsstatistik.', `Ihr Standort: ${f.pop != null ? n0(f.pop) : 'weniger als 1'} ${f.pop === 1 ? 'Person' : 'Personen'} pro Hektare${f.popYear ? ` (${f.popYear})` : ''}.`, map(r, L.population, 8000, 'Bundesamt für Statistik'))
    + sect('4.4', 'Strassenverkehrsunfälle mit Personenschaden', 'Jedes Symbol ist ein Unfall mit Personenschaden seit 2011 (ASTRA); Positionen sind anonymisiert.', `Im Umkreis von 200 m: ${f.acc.recent} seit ${f.acc.since}, davon ${f.acc.severe} mit Schwerverletzten oder Todesopfern (seit 2011 insgesamt ${f.acc.total}).`, map(r, L.accidents, 700, 'Bundesamt für Strassen'))));

  // 5 Strahlungsquellen
  const ch5 = '5  Strahlungsquellen';
  pages.push(P(ch5, `<p class="note">Kapitel 5 von 7</p><h1>Strahlungsquellen</h1><div class="sub">Antennen, Sender, Hochspannung und Kernanlagen</div>
    <p>Die Karten zeigen Standorte von Anlagen, nicht Feldstärken, und sagen nichts über gesundheitliche Wirkungen aus.</p>
    <h3>Einordnung</h3><ul><li>An Orten mit empfindlicher Nutzung (Wohnungen, Schulen) gelten Anlagegrenzwerte von 4 bis 6 V/m für Mobilfunk und 1 µT für Hochspannungsleitungen.</li><li>Die Feldstärke nimmt mit der Distanz rasch ab; Höhe und Senderichtung zählen ebenfalls. Das Standortdatenblatt einer Antenne erhalten Sie beim kantonalen Amt für Umwelt.</li><li>Notfallschutzzonen um Kernkraftwerke zeigen, wo die Behörden Schutzmassnahmen planen; sie sind keine Risikobewertung.</li></ul>`));
  pages.push(P(ch5, sect('5.1', 'Mobilfunkanlagen', 'Standorte der Mobilfunkantennen.', f.antenna ? `Nächste Antenne: ${n0(f.antenna.dist)} m${f.antenna.tech ? ` (${esc(f.antenna.tech)}${f.antenna.power ? `, Leistungsklasse ${esc(f.antenna.power)}` : ''})` : ''}.` : 'Keine Antenne im Umkreis von 6 km gefunden.', map(r, L.antennas, 2600, 'Bundesamt für Kommunikation'))
    + sect('5.2', 'Radio- und Fernsehsender', 'Standorte der Rundfunksender (UKW, DAB, TV).', f.broadcast ? `Nächster Sender${f.broadcast.name ? ` (${esc(f.broadcast.name)})` : ''}: ${(f.broadcast.dist / 1000).toFixed(1)} km.` : 'Kein Sender im Umkreis von 30 km gefunden.', map(r, L.broadcast, 8000, 'Bundesamt für Kommunikation'))));
  pages.push(P(ch5, sect('5.3', 'Hochspannungsanlagen', 'Leitungen, Unterwerke und Transformatorenstationen über 36 kV.', f.power ? `Nächste Anlage: ${n0(f.power.dist)} m${f.power.kv || f.power.kind ? ` (${esc([f.power.kind, f.power.kv].filter(Boolean).join(', '))})` : ''}.` : 'Keine Anlage im Umkreis von 8 km gefunden.', map(r, L.power, 2600, 'Bundesamt für Energie'))
    + sect('5.4', 'Notfallschutzzonen um Kernkraftwerke', 'Zone 1 reicht etwa 3 bis 5 km, Zone 2 etwa 20 km.', f.nuclear ? `Ihr Standort liegt in einer Notfallschutzzone (${esc(f.nuclear)}).` : 'Ihr Standort liegt ausserhalb der Notfallschutzzonen.', map(r, L.nuclear, 40000, 'Eidgenössisches Nuklearsicherheitsinspektorat ENSI'))));

  // 6 Gefahren
  const ch6 = '6  Gefahren';
  pages.push(P(ch6, `<p class="note">Kapitel 6 von 7</p><h1>Gefahren</h1><div class="sub">Erdbeben, Radon, Lawinen, Hangmuren und Wasser</div>
    <p>Dies sind nationale Übersichtskarten, keine parzellenscharfen Gefahrenkarten. Sie zeigen, wo Fragen angebracht sind. Massgebend ist die Gefahrenkarte von Kanton oder Gemeinde.</p>
    <h3>Einordnung</h3><ul><li>Erdbebenzonen nach SIA 261 reichen von 1a bis 3b. Erdbebenschäden deckt die Gebäudeversicherung in der Regel nicht.</li><li>Radon: Referenzwert 300 Bq/m³. Die Karte zeigt die Wahrscheinlichkeit einer Überschreitung; Gewissheit gibt nur eine Messung im Gebäude.</li><li>Kantonale Gefahrenkarten kennen rote (Bauverbot), blaue (Bauen mit Auflagen) und gelbe (Hinweis) Zonen. Betrachten Sie auch den Hang oberhalb des Standorts.</li><li>Oberflächenabfluss zeigt, wo sich Regenwasser bei Starkregen sammelt; Aquaprotect zeigt grob die Flächen eines 100-jährlichen Hochwassers ohne Schutzbauten.</li></ul>`));
  pages.push(P(ch6, sect('6.1', 'Erdbebenzone (SIA 261)', 'Zonen nach der maximal zu erwartenden Bodenbeschleunigung.', f.quake ? `Ihr Standort: ${esc(f.quake)}${/2/.test(f.quake) ? ' – mittlere Gefährdung' : /1/.test(f.quake) ? ' – geringe Gefährdung' : ' – erhöhte Gefährdung'}.` : '', map(r, L.quake, 40000, 'Bundesamt für Umwelt'))
    + sect('6.2', 'Radonpotenzial', 'Wahrscheinlichkeit, dass der Referenzwert von 300 Bq/m³ in einem Gebäude überschritten wird.', f.radon != null ? `Ihr Standort: ${n0(f.radon)} %.${f.radon > 10 ? ' Eine Messung über einige Wintermonate ist ratsam.' : ''}` : '', map(r, L.radon, 40000, 'Bundesamt für Gesundheit'))));
  pages.push(P(ch6, sect('6.3', 'Lawinen', 'Lawinenpotenzial gemäss SilvaProtect-CH.', f.avalanche ? 'Ihr Standort liegt in einer markierten Fläche.' : 'Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt).', map(r, L.avalanche, 2600, 'Bundesamt für Umwelt'))
    + sect('6.4', 'Hangmuren', 'Hangmurenpotenzial gemäss SilvaProtect-CH: schnell fliessende Gemische aus Erde und Wasser an offenen Hängen.', f.debris ? 'Ihr Standort liegt in einer markierten Prozessfläche (Rasterzelle am Adresspunkt). Prüfen Sie die kantonale Gefahrenkarte.' : 'Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt).', map(r, L.debris, 2600, 'Bundesamt für Umwelt'))));
  pages.push(P(ch6, sect('6.5', 'Oberflächenabfluss bei Starkregen', 'Wo sich Regenwasser bei einem seltenen Starkregen über den Boden ausbreitet.', f.runoff ? 'Ihr Standort: am Adresspunkt ist Oberflächenabfluss ausgewiesen. Die Karte zeigt die Wassertiefe.' : 'Ihr Standort: am Adresspunkt nicht markiert. Beachten Sie auf der Karte die Flächen unmittelbar daneben.', map(r, L.runoff, 700, 'Bundesamt für Umwelt'))
    + sect('6.6', 'Überschwemmung durch Flüsse und Seen', 'Aquaprotect: grobe Übersicht eines 100-jährlichen Hochwassers ohne Hochwasserschutz.', f.flood ? 'Ihr Standort liegt in einer markierten Fläche.' : 'Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt).', map(r, L.flood, 2600, 'Bundesamt für Umwelt'))));

  // 7 Planungen und Projekte
  projChapter(r, P, map).forEach(x => pages.push(x));

  // Anhang: alle Kennzahlen fuer Fachleute
  pages.push(P('Anhang: alle Kennzahlen', `<h1 style="font-size:17pt">Alle Kennzahlen</h1><p>Die Werte der sieben Kapitel in einer Übersicht, zum Vergleich mehrerer Objekte. Markiert ist, was einen genaueren Blick verdient.</p>${summary(r, 0, 4)}`));
  pages.push(P('Anhang: alle Kennzahlen', summary(r, 4, 7)));

  // Datenprotokoll
  dataLog(r).forEach((tbl, i) => pages.push(P('Datenprotokoll', (i === 0 ? `<h1 style="font-size:17pt">Datenprotokoll</h1><p>Jede Kennzahl dieses Berichts mit ihrem Rohwert, dem Datensatz und der Abfrage, aus der sie stammt. Der Datensatzname ist mit der ausgeführten Abfrage verlinkt; wer sie erneut aufruft, erhält den aktuellen Wert der Quelle. Abgeleitete Grössen (Sonnenstunden, Distanzen, Lärmklassen) werden aus diesen Rohwerten nach der unter «Grundlagen» beschriebenen Methode gerechnet. Insgesamt ${(r.audit || []).reduce((a, e) => a + (e.count || 1), 0)} Abfragen.</p>` : '') + tbl
    + (i > 0 && cfg.mockGeo ? '<p class="note" style="margin-top:3mm">Dieser Bericht wurde im Offline-Betrieb aus aufgezeichneten Antworten erstellt. Kartenbilder, Oberflächenmodell und Distanzbänder des Panoramas sind darin nicht enthalten und werden nicht ersetzt.</p>' : ''))));

  // Grundlagen
  pages.push(P('Grundlagen und Nutzungshinweise', `<div class="legal"><h3 style="margin-top:0">Methode</h3>
    <p>Geländehorizont: ${hz.profiles} Höhenprofile aus swissALTI3D in ${hz.step}°-Schritten${hz.recorded ? ` (aufgezeichnete Messung: ${esc(hz.detail || '')})` : ' bis 50 km, mit Erdkrümmung und Standardrefraktion'}; zwischen den Richtungen wird linear interpoliert. Jenseits der Landesgrenze liegen keine Daten vor. Nahe Objekte: swissSURFACE3D minus swissALTI3D im Umkreis von 100 m, ab 3 m Höhe${hz.objectsAvailable ? '' : ' (für diesen Bericht nicht geladen)'}. Sonnenstand: NOAA-Algorithmus im 2-Minuten-Raster für das Jahr 2027, alle Zeiten in Normalzeit (MEZ). Wetter: ${wx ? `gemessene Monatssummen der Sonnenscheindauer ${wx.period[0]}–${wx.period[1]} der Station ${esc(wx.station.name)} (MeteoSchweiz, NBCN), geteilt durch die astronomisch mögliche Dauer am Stationsort` : 'nicht geladen'}. Sachdaten: Wert der Rasterzelle beziehungsweise des Objekts am Adresspunkt; Suchradien sind im Datenprotokoll angegeben.</p>
    <h3>Datenquellen</h3><p>Bundesamt für Landestopografie swisstopo, Bundesamt für Umwelt, Bundesamt für Energie, Bundesamt für Kommunikation, Bundesamt für Raumentwicklung, Bundesamt für Verkehr, Bundesamt für Zivilluftfahrt, Bundesamt für Strassen, Bundesamt für Statistik, Bundesamt für Gesundheit, ENSI, MeteoSchweiz. Karten und Sachdaten über die Geodienste der Bundesgeodaten-Infrastruktur (geo.admin.ch). © Daten: swisstopo und genannte Bundesstellen.</p>
    <h3>Grenzen des Berichts</h3><p>Der Bericht ist eine automatisch erstellte, modellbasierte Schätzung zur allgemeinen Information. Er ist kein Gutachten, keine Vermessung und keine bau-, umwelt-, rechts-, steuer- oder anlagebezogene Beratung und ersetzt weder eine Besichtigung noch die Auskunft von Gemeinde, Kanton oder Fachpersonen. Geplante Bauten, Veränderungen der Umgebung nach dem Datenstand, Mikroklima und das tatsächliche Wetter sind nicht berücksichtigt. Er darf nicht alleinige Grundlage für Kauf, Miete, Bau oder Finanzierung sein.</p>
    <h3>Gewähr und Haftung</h3><p>${esc(cfg.company)} prüft die Daten Dritter nicht und übernimmt keine Gewähr für deren Richtigkeit, Vollständigkeit oder Aktualität. Die Haftung ist, soweit gesetzlich zulässig, ausgeschlossen. Es gelten die Allgemeinen Geschäftsbedingungen auf ${esc(cfg.brandDomain)}.</p>
    <h3>Nutzung</h3><p>${r.wl ? `Erweiterte Lizenz für ${esc(r.wl.name)}: Der Bericht, seine Grafiken und Karten dürfen in eigenen Dokumenten, Verkaufsunterlagen, Inseraten und Schätzungen verwendet und an Kundinnen und Kunden weitergegeben werden. Ein Weiterverkauf als eigenständiges Produkt ist ausgeschlossen. ` : ''}Der Bericht ist für den eigenen Gebrauch bestimmt und darf unverändert an Beratende, Kreditgeber und Vertragspartner zum betreffenden Standort weitergegeben werden. Kontakt: ${esc(cfg.supportEmail)}.</p></div>`));

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(cfg.brand)} – ${esc(r.label)}</title><style>${CSS}</style></head><body>${pages.join('')}</body></html>`;
}
module.exports = { buildHtml };
