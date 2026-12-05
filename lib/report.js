'use strict';
const { __t, lazy, loc, date: fdate, setLang, getLang } = require('./i18n-rt');
const I18N = require('./i18n');
// Baut den Bericht als HTML (A4, druckfertig). lib/pdf.js macht daraus ein PDF.
const cfg = require('./config'), geo = require('./geo'), L = require('./layers'), sun = require('./sun'), ch = require('./charts');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => v == null ? '–' : Math.round(v).toLocaleString(loc());
const { fmtTime: T, fmtDur: D, fmtDate } = sun;

const LOGO_WHITE = `<svg class="lw" viewBox="0 0 300 64" role="img" aria-label="${'Lagebild'}"><defs><clipPath id="lbw"><rect width="64" height="64" rx="14"/></clipPath></defs><g clip-path="url(#lbw)"><rect width="64" height="64" fill="#fff"/><circle cx="46" cy="18" r="7.5" fill="#f0a202"/><g fill="none" stroke="#0e5a63" stroke-linecap="round"><path d="M-4 50C8 38 18 30 30 31s22 9 38 2" stroke-width="3.2"/><path d="M-4 61C10 50 20 44 31 45s21 7 37 1" stroke-width="3.2" opacity=".5"/><path d="M-4 39C6 29 15 21 26 20" stroke-width="3.2" opacity=".5"/></g><circle cx="30" cy="31" r="5" fill="#0e5a63"/><circle cx="30" cy="31" r="2" fill="#fff"/></g><text x="80" y="45" font-family="Inter,Helvetica Neue,Arial,sans-serif" font-size="40" font-weight="700" letter-spacing="-1.2" fill="#fff">lage<tspan fill="#9fd8dc">bild</tspan></text></svg>`;
const MARK = '<svg viewBox="0 0 64 64"><defs><clipPath id="lb"><rect width="64" height="64" rx="14"/></clipPath></defs><g clip-path="url(#lb)"><rect width="64" height="64" fill="#0e5a63"/><circle cx="46" cy="18" r="7.5" fill="#f0a202"/><g fill="none" stroke="#fff" stroke-linecap="round"><path d="M-4 50C8 38 18 30 30 31s22 9 38 2" stroke-width="3.2"/><path d="M-4 61C10 50 20 44 31 45s21 7 37 1" stroke-width="3.2" opacity=".55"/><path d="M-4 39C6 29 15 21 26 20" stroke-width="3.2" opacity=".55"/></g><circle cx="30" cy="31" r="5" fill="#fff"/><circle cx="30" cy="31" r="2" fill="#0e5a63"/></g></svg>';
const CSS = `
.ic { width: 100%; height: 100% }
.icb { flex: none; width: 7mm; height: 7mm; display: inline-flex; opacity: .9 }
.stt { display: inline-flex; align-items: center; gap: 1.2mm; font-size: 7pt; color: #6b7783; margin-top: .8mm; white-space: nowrap }
.stt::before { content: ''; width: 2mm; height: 2mm; border-radius: 50%; background: #c5ccd4 }
.l0 .stt::before { background: #3f8f5f } .l1 .stt::before { background: #e0a10b } .l2 .stt::before { background: #c8553d }
.ctiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3.2mm 4mm; margin-top: 3mm }
.ctile { display: flex; gap: 2.4mm; align-items: flex-start }
.ctile .tt { display: flex; flex-direction: column; min-width: 0 } .ctile b { font-size: 8pt; font-weight: 600; color: #1c2530; line-height: 1.2 } .ctile .kpi { font-size: 7.2pt; color: #6b7783; margin-top: .5mm; line-height: 1.25 }
.ctile.sum .go { font-size: 7.2pt; color: #0e5a63; font-weight: 600; margin-top: .8mm }
.th .tn .icb { width: 8mm; height: 8mm } .th .tn .cp { display: block; font-size: 7pt; color: #8a94a0 !important; margin-top: .4mm; font-weight: 400 !important } .th .tn .stt { font-size: 7pt !important; color: #6b7783 !important; font-weight: 400 !important }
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
.cvs { margin: 7mm 18mm 0; padding: 4mm 0 0; border-top: 1px solid #e3e7ec } .cvs > .l { letter-spacing: 1.5px; font-size: 7pt; color: #8a94a0; text-transform: uppercase } .cvs .strip { margin-top: 2.5mm }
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
.brnotes { font-size: 8.3pt; line-height: 1.45; color: #1c2530; margin: 2mm 0 } table.kv td:first-child { padding-right: 4mm } table.kv { border-collapse: collapse; width: 100%; font-size: 8.5pt } table.kv td { padding: 1.3mm 0; border-bottom: 1px solid #e3e7ec } table.kv td:last-child { text-align: right; vertical-align: top } table.kv tr.g td { text-align: left; font-size: 7pt; letter-spacing: 1.2px; text-transform: uppercase; color: #566270; padding-top: 2.6mm; border-bottom: 1px solid #c5ccd4 } table.kv tr.g:first-child td { padding-top: 0 }\n.bfplan { border: 1px solid #d5dbe2; margin: 3mm 0 4mm; padding: 2mm } .bfplan svg { display: block; max-height: 105mm } .bfleg { display: flex; gap: 6mm; font-size: 7.5pt; color: #566270; padding: 1mm 2mm 0 } .bfleg i { display: inline-block; width: 4mm; height: 2.6mm; margin-right: 1.5mm; vertical-align: -0.3mm; border: 1px solid #0e5a63 } .bfleg i.p { background: #f3f6f7; border-color: #16222b } .bfleg i.z { background: #e1e5ea; border-color: #8a94a0 } .bfleg i.k { background: rgba(14,90,99,.16); border-style: dashed } .bfleg i.g { background: rgba(14,90,99,.34) }\ntable.kv.bf td { padding: 1.8mm 0; vertical-align: top } table.kv.bf td .s { display: block; font-size: 7.5pt; color: #8a94a0; margin-top: .4mm } table.kv.bf td:last-child { white-space: nowrap; font-size: 10pt }\ntable.kv.txt td { vertical-align: top; line-height: 1.5; padding: 1.8mm 0 } table.kv.txt td:first-child { width: 50mm; color: #566270; padding-right: 4mm } table.kv.txt td:last-child { text-align: left } ul.chk li { margin-bottom: 1mm }
.tiles.br { grid-template-columns: minmax(0,1fr) minmax(0,.72fr) minmax(0,1.5fr) minmax(0,1.22fr) minmax(0,.66fr) } .tiles.br .v { white-space: normal; overflow: visible; font-size: 10pt } .tiles.br .l { white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.brgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-top: 3mm } .potbox { background: #f3f6f7; border-left: 3px solid #0e5a63; padding: 3mm 4mm; margin-top: 9mm } .potbox .l { font-size: 7pt; letter-spacing: 1.5px; text-transform: uppercase; color: #566270; margin-bottom: 1.5mm } .potbox ul, .potbox ol { margin: 0; padding-left: 4mm; font-size: 9pt; line-height: 1.6 } .potbox ol li { margin-bottom: 1.2mm } .potbox + .potbox, .potbox + .warn { margin-top: 4mm } .brtext { font-size: 9pt; line-height: 1.55; color: #1c2530; margin-top: 2mm } .u { color: #8a94a0; font-size: 7.5pt; white-space: nowrap }
.warn { background: #fdf3dc; border-left: 3px solid #f0a202; padding: 2mm 3mm; font-size: 8.5pt } ul.docs { font-size: 8.5pt; padding-left: 4mm }
.note { font-size: 7.5pt; color: #8a94a0 } .legal { columns: 2; column-gap: 8mm; font-size: 7.6pt } .legal p { color: #1c2530 }
`;

function ctx(r) {
  let page = 0; const id = r.orderId || '';
  const wl = r.wl, brandBox = wl ? `<div class="logo wl">${wl.logo ? `<img src="${esc(wl.logo)}" alt="">` : ''}${wl.logo ? '' : esc(wl.name)}</div>` : `<div class="logo">${MARK}${esc(cfg.brand)}</div>`;
  const foot = wl ? __t("{0} · erstellt mit {1}", [esc(wl.name), esc(cfg.brand)]) : `© ${new Date().getFullYear()} ${esc(cfg.brand)}`;
  const P = (chap, body, cls = '') => `<section class="page ${cls}">${chap == null ? '' : `<div class="hdr"><div><div class="addr">${esc(r.label)} · ${esc(I18N.floorName(r.floor, getLang()))}</div><div class="chap">${esc(chap)}</div></div>${brandBox}</div>`}${body}<div class="ftr"><span>${esc(id)}</span><span>${++page}</span><span>${foot}</span></div></section>`;
  return { P };
}
const fig = (svg) => `<div class="fig">${svg}</div>`;
function map(r, layer, widthM, source, o = {}) {
  const scale = widthM >= 20000 ? 5000 : widthM >= 4000 ? 500 : widthM >= 1500 ? 200 : 100, label = scale >= 1000 ? `${scale / 1000} km` : `${scale} m`;
  const inner = cfg.mockGeo
    ? __t("<div class=\"ph\">Karte «{0}» · im Offline-Testmodus nicht geladen</div>", [esc(layer || __t("Basiskarte"))])
    : `<img src="${esc(geo.wmsUrl(o.base || L.base, r.E, r.N, widthM, 1386, o.h || 650, false))}">${layer ? `<img class="ov" src="${esc(geo.wmsUrl(layer, r.E, r.N, widthM, 1386, o.h || 650))}">${o.noLegend ? '' : `<div class="lg"><img src="${esc(geo.legendUrl(layer))}"></div>`}` : ''}`;
  return __t("<div class=\"fig\"><div class=\"map\">{0}<div class=\"x\"></div><div class=\"sc\" style=\"width:{1}mm\"><span>{2}</span></div><div class=\"cr\">© Daten: swisstopo</div></div></div>", [inner, (scale / widthM * 178).toFixed(1), label])
    + __t("<div class=\"src\"><span>Quelle: {0}</span>{1}</div>", [esc(source), layer ? `<a href="${esc(geo.mapLink(layer, r.E, r.N))}">› map.geo.admin.ch</a>` : '<span></span>']);
}
const sect = (no, title, intro, you, body) => `<h2>${no}&nbsp;&nbsp; ${esc(title)}</h2><p>${intro}</p>${you ? `<p class="you">${you}</p>` : ''}${body}`;

// ---- Kennzahlen-Kacheln mit Hinweislogik ----
function summary(r, from = 0, to = 99) {
  const f = r.facts, t = r.sunTotals, k = r.key, wx = r.weather;
  const tile = (l, v, s, warn) => ({ l, v, s, warn: !!warn });
  const groups = [
    [__t("Besonnung"), [
      tile(__t("Tageslicht pro Jahr"), `${n0(t.possibleH)} h`, __t("zwischen Sonnenauf- und -untergang")),
      tile(__t("Verlust: Gelände"), `−${n0(t.lossTerrain)} h`, __t("Hügel und Berge ringsum"), t.lossTerrain / t.possibleH >= 0.2),
      tile(__t("Verlust: nahe Objekte"), r.horizon.objectsAvailable ? `−${n0(t.lossObjects)} h` : __t('n. v.'), __t("Gebäude, Bäume bis 100 m"), t.lossObjects / t.possibleH >= 0.2),
      tile(__t("Verlust: Wetter"), wx ? `−${n0(t.lossWeather)} h` : __t('n. v.'), wx ? __t("Norm 1991–2020, {0}", [wx.station.name]) : __t("Messreihe nicht geladen")),
      tile(__t("Erwartete Sonne"), wx ? `${n0(t.expectedH)} h` : __t('n. v.'), __t("pro Jahr, mit Wetter"), wx && t.expectedH < 1700),
      tile(__t("Sonnenreichster Tag"), D(k.best.all), `${fmtDate(k.best.doy)}, ${T(k.best.aRise)}–${T(k.best.aSet)}`),
      tile(__t("Sonnenärmster Tag"), D(k.worst.all), `${fmtDate(k.worst.doy)}, ${T(k.worst.aRise)}–${T(k.worst.aSet)}`, k.worst.all < 90),
      tile(__t("Wintersonne 21. Feb"), D(k.feb21.all), k.feb21.all >= 240 ? __t("EN 17037: hohes Niveau") : k.feb21.all >= 180 ? 'EN 17037: mittel' : k.feb21.all >= 90 ? __t("EN 17037: Minimum") : __t("unter EN-17037-Minimum"), k.feb21.all < 90),
      tile(__t("Solar, 30°-Dach"), f.solar30?.year ? `${n0(f.solar30.year)} kWh/m²` : __t('n. v.'), __t("pro Jahr, nach Süden"), f.solar30?.year && f.solar30.year < 1000),
      tile(__t("Solar, Fassade 90°"), f.solar90?.year ? `${n0(f.solar90.year)} kWh/m²` : __t('n. v.'), __t("pro Jahr, nach Süden")),
    ]],
    [__t("Lärm"), [
      tile(__t("Strassenlärm, Tag"), f.roadDay.text, __t("Planungswert 55 dB"), f.roadDay.value >= 60), tile(__t("Strassenlärm, Nacht"), f.roadNight.text, __t("Planungswert 45 dB"), f.roadNight.value >= 50),
      tile(__t("Bahnlärm, Tag"), f.railDay.text, __t("Planungswert 55 dB"), f.railDay.value >= 60), tile(__t("Bahnlärm, Nacht"), f.railNight.text, __t("Planungswert 45 dB"), f.railNight.value >= 50),
      tile(__t("Fluglärm"), f.airBig || f.airSmall ? __t("Lärmkurve") : __t("Keine Lärmzone"), __t("grosse und kleine Flugplätze"), f.airBig || f.airSmall),
    ]],
    [__t("Anbindung"), [
      tile(__t("Mit dem Auto"), f.carMin != null ? `${n0(f.carMin)} min` : __t('n. v.'), __t("zu den grossen Zentren"), f.carMin > 45), tile(__t("Mit dem ÖV"), f.ptMin != null ? `${n0(f.ptMin)} min` : __t('n. v.'), __t("zu den grossen Zentren"), f.ptMin > 75),
      tile(__t("Nächste Haltestelle"), f.stop ? `${n0(f.stop.dist)} m` : '> 3 km', f.stop ? f.stop.name : __t("keine im Umkreis"), !f.stop || f.stop.dist > 500),
      tile(__t("ÖV-Güteklasse"), f.ptClass ? __t("Klasse {0}", [f.ptClass]) : __t('keine'), __t("A sehr gut bis D gering"), !f.ptClass || f.ptClass === 'D'),
      tile(__t("Mobilfunk 4G"), f.g4 || __t("keine Angabe"), __t("im Freien erwartet"), f.g4n == null || f.g4n < 3), tile(__t("Mobilfunk 5G"), f.g5 || __t("keine Angabe"), __t("im Freien erwartet"), f.g5n == null || f.g5n < 3),
      tile(__t("Kabel"), f.coax || __t("keine Angabe"), __t("der Gebäude in der Umgebung"), !f.coaxClass || f.coaxClass <= 2), tile(__t("Glasfaser"), f.fibre || __t("keine Angabe"), __t("der Gebäude in der Umgebung"), !f.fibreClass || f.fibreClass <= 2),
    ]],
    [__t("Quartier"), [
      tile(__t("Gebäude"), f.building?.year ? String(f.building.year) : __t('n. v.'), [f.building?.heating && __t(f.building.heating), f.building?.floors ? __t("{0} Geschosse", [f.building.floors]) : ''].filter(Boolean).join(' · '), /öl|gas/i.test(f.building?.heating || '')),
      tile(__t("Bauzone"), f.zone && __t(f.zone) || __t("keine Bauzone"), __t("harmonisierte Bauzonen"), !f.zone), tile(__t("Schutz"), f.bln || f.isos || f.kgs ? __t('Ja') : __t("Nein"), [f.bln && 'BLN', f.isos && 'ISOS', f.kgs && 'KGS'].filter(Boolean).join(', ') || __t("kein Bundesinventar"), f.bln || f.isos || f.kgs),
      tile(__t("Bevölkerung"), f.pop != null ? `${n0(f.pop)} / ha` : '0 / ha', __t("Personen pro Hektare{0}", [f.popYear ? ` (${f.popYear})` : ''])), tile(__t("Unfälle"), String(f.acc.recent), __t("mit Personenschaden, 200 m, seit {0}", [f.acc.since]), f.acc.severe > 0),
    ]],
    [__t("Strahlungsquellen"), [
      tile(__t("Mobilfunkantenne"), f.antenna ? (f.antenna.dist >= 1000 ? `${(f.antenna.dist / 1000).toFixed(1)} km` : `${f.antenna.dist} m`) : '> 6 km', __t("nächste"), f.antenna && f.antenna.dist < 100),
      tile(__t("Radio / TV"), f.broadcast ? `${(f.broadcast.dist / 1000).toFixed(1)} km` : '> 30 km', __t("nächster Sender")),
      tile(__t("Hochspannung"), f.power ? `${n0(f.power.dist)} m` : '> 8 km', f.power?.kv ? __t("nächste, {0}", [f.power.kv]) : __t("nächste Anlage"), f.power && f.power.dist < 300),
      tile(__t("Kernkraftwerke"), f.nuclear ? __t("In Zone") : __t("Ausserhalb"), __t("Notfallschutzzonen"), !!f.nuclear),
    ]],
    [__t("Gefahren"), [
      tile(__t("Erdbebenzone"), f.quake || __t('n. v.'), 'SIA 261', /3/.test(f.quake || '')), tile(__t("Radon"), f.radon != null ? `${n0(f.radon)} %` : __t('n. v.'), __t("Wahrsch. > 300 Bq/m³"), f.radon > 10),
      tile(__t("Lawinen"), f.avalanche ? __t("Gebiet markiert") : __t("Keine markiert"), __t("am Standort (Rasterzelle)"), f.avalanche), tile(__t("Hangmuren"), f.debris ? __t("Gebiet markiert") : __t("Keine markiert"), __t("am Standort (Rasterzelle)"), f.debris),
      tile(__t("Oberflächenabfluss"), f.runoff ? __t("Gebiet markiert") : __t("Keine markiert"), __t("Starkregen, am Standort"), !!f.runoff), tile(__t("Überschwemmung"), f.flood ? __t("Gebiet markiert") : __t("Keine markiert"), __t("100-jährlich, am Standort"), f.flood),
    ]],
    [__t("Planungen und Projekte"), projTiles(r, tile)],
  ];
  return groups.map(([name, tiles], i) => i < from || i >= to ? '' : (() => {
    const w = tiles.filter(x => x.warn).length;
    return `<div class="sec"><b>${i + 1}</b>${name}<span class="${w ? 'w' : ''}">${w ? __t("{0} zu prüfen", [w]) : __t("nichts markiert")}</span></div><div class="tiles"${tiles.length === 6 ? ' style="grid-template-columns:repeat(6,1fr)"' : ''}>${tiles.map(x => `<div class="tile${x.warn ? ' w' : ''}"><div class="l">${esc(x.l)}</div><div class="v">${esc(x.v)}</div><div class="s">${esc(x.s)}</div></div>`).join('')}</div>`;
  })()).join('');
}

// ---- Einordnung der Sonnenstunden: Vergleich mit einer freien Lage am selben Ort ----
// Referenz = gemessene Sonnenscheindauer der naechsten MeteoSchweiz-Station (freie Lage, ohne Horizont und Gebaeude).
const SUN_SCALE = [[90, 'sehr sonnig'], [75, 'sonnig'], [55, 'mittel'], [35, 'eher schattig'], [0, 'schattig']];
function sunBench(r) {
  const wx = r.weather, t = r.sunTotals; if (!wx || !t.expectedH) return null;
  const month = d => sun.dateOf(d.doy).month - 1;
  const terrainExp = r.days.reduce((a, d) => a + d.terrain * wx.fraction[month(d)], 0) / 60;
  const pct = Math.round(100 * t.expectedH / wx.yearH), label = __t(SUN_SCALE.find(([m]) => pct >= m)[1]);
  return { station: wx.station.name, stationH: wx.yearH, terrainExp, siteH: t.expectedH, pct, label, objLoss: terrainExp - t.expectedH };
}
function sunBars(r) {
  const b = sunBench(r); if (!b) return '';
  const mx = Math.max(b.stationH, 2300), row = (lab, v, cls, note) => `<div class="sb"><div class="sl">${lab}</div><div class="st2"><i class="${cls}" style="width:${(100 * v / mx).toFixed(1)}%"></i><span>${n0(v)} h</span></div><div class="sn">${note}</div></div>`;
  return __t("<div class=\"sunb\">{0}\n    {1}\n    {2}\n    <div class=\"scale\">{3}</div>\n    <p class=\"note\">Sonnenschein pro Jahr, Norm 1991–2020. Zum Vergleich messen freie Stationen im Mittelland rund 1'500 bis 1'800 Stunden, im Tessin und im Wallis über 2'000 Stunden.{4}</p></div>", [row(__t("Freie Lage, Messstation {0}", [esc(b.station)]), b.stationH, 'ref', __t("Referenz 100 %")), row(__t("Ihr Standort, nur Gelände"), b.terrainExp, 'ter', `${Math.round(100 * b.terrainExp / b.stationH)} %`), row(__t("Ihr Standort, mit Gebäuden und Bäumen"), b.siteH, 'site', `<b>${b.pct} % · ${b.label}</b>`), SUN_SCALE.slice().reverse().map(([m, l], i, a) => `<span><b>${__t(l)}</b> ${i === a.length - 1 ? __t('ab {0} %', [m]) : `${m}–${a[i + 1][0]} %`}</span>`).join(''), b.objLoss > 150 ? __t(" Gebäude und Bäume im Umkreis von 100 m kosten hier {0} Stunden; ein Teil davon (Bäume) kann sich ändern.", [n0(b.objLoss)]) : '']);
}

// ---- Lagebild-Profil: 7 Themen, nach Wichtigkeit fuer Kaufende geordnet ----
// level: 0 = unauffaellig, 1 = beachten, 2 = genauer pruefen
const LV = lazy(['Unauffällig', 'Beachten', 'Prüfen']);
// Themen-Icons: dieselben wie auf der Website (public/img/icons.svg), inline fuer das PDF
const ICONS = (() => { const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'img', 'icons.svg'), 'utf8'), o = {};
  for (const m of src.matchAll(/<symbol id="(i-[\w-]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)) o[m[1]] = `<svg class="ic" viewBox="${m[2]}" aria-hidden="true">${m[3]}</svg>`; return o; })();
const THEME_ICON = { 'Sonne und Licht': 'i-sun', 'Ruhe': 'i-noise', 'Künftige Veränderungen': 'i-crane', 'Naturgefahren': 'i-hazard', 'Anbindung': 'i-transit', 'Strahlung': 'i-radio', 'Gebäude und Quartier': 'i-house' };
const icon = name => ICONS[THEME_ICON[name] || THEME_ICON[Object.keys(THEME_ICON).find(k => __t(k) === name)]] || '';
// Leistungsklasse Mobilfunk (BAKOM, nur deutsch geliefert): Woerter einzeln uebersetzen
const powerTxt = s => getLang() === 'de' ? s : String(s).replace(/sehr klein|sehr gross|klein|mittel|gross|bis/g, w => __t('ant:' + w));
const PILL = lazy(['unauffällig', 'beachten', 'genauer prüfen']);
function themes(r) {
  const f = r.facts, t = r.sunTotals, k = r.key, ps = projSummary(r);
  const share = Math.round(100 * t.allH / t.possibleH), yearH = r.weather ? t.expectedH : t.allH;
  const out = [];
  // Sonne & Licht
  { const sb = sunBench(r);
    const lv = sb ? (k.feb21.all < 90 || sb.pct < 35 ? 2 : sb.pct < 75 || k.feb21.all < 180 ? 1 : 0) : (k.feb21.all < 90 || share < 60 ? 2 : k.feb21.all < 180 || share < 75 ? 1 : 0);
    out.push({ name: __t("Sonne und Licht"), chap: 1, level: lv, kpi: __t("{0} h Sonne/Jahr", [n0(yearH)]),
      head: sb ? __t("{0} h Sonne pro Jahr: {1} ({2} % einer freien Lage)", [n0(yearH), sb.label, sb.pct]) : __t("{0} h Sonne pro Jahr möglich, im Winter {1} am kürzesten Tag", [n0(yearH), D(k.dec21.all)]),
      text: __t("{0}{1} % des Tageslichts erreichen den Standort. {2}: {3} am 21. Februar (EN 17037). {4}", [sb ? __t("Freie Lage am Ort (Station {0}): {1} h. Am kürzesten Tag {2} direkte Sonne. ", [sb.station, n0(sb.stationH), D(k.dec21.all)]) : '', share, k.feb21.all >= 240 ? __t("Gute Wintersonne") : k.feb21.all >= 90 ? __t("Wintersonne eingeschränkt") : __t("Wenig Wintersonne"), D(k.feb21.all), t.lossObjects / t.possibleH >= 0.2 && r.horizon.objectsAvailable ? __t("Nahe Gebäude und Bäume nehmen {0} h weg.", [n0(t.lossObjects)]) : '']) }); }
  // Ruhe
  { const v = x => x.value ?? 0, igw = v(f.roadDay) >= 60 || v(f.roadNight) >= 50 || v(f.railDay) >= 60 || v(f.railNight) >= 50;
    const plan = v(f.roadDay) >= 55 || v(f.roadNight) >= 45 || v(f.railDay) >= 55 || v(f.railNight) >= 45 || f.airBig || f.airSmall;
    const lv = igw ? 2 : plan ? 1 : 0;
    out.push({ name: __t("Ruhe"), chap: 2, level: lv, kpi: __t("Strasse {0} am Tag", [f.roadDay.text]),
      head: lv === 0 ? __t("Ruhig: Verkehrslärm unter den Planungswerten") : lv === 1 ? __t("Hörbarer Verkehrslärm, über dem Planungswert") : __t("Laut: über dem Immissionsgrenzwert für Wohnzonen"),
      text: __t("Strasse {0} am Tag, {1} in der Nacht · Bahn {2} · {3}.", [f.roadDay.text, f.roadNight.text, f.railDay.text, f.airBig || f.airSmall ? __t("in einer Fluglärmzone") : __t("keine Fluglärmzone")]) }); }
  // Kuenftige Veraenderungen (geplante Vorhaben; bestehende Anlagen nur als Hinweis)
  { const pl = ps.planned[0], ex = ps.existing[0], lead = ps.open[0] || ps.cur[0];
    const lv = ps.open.length || ps.hearing.some(i => i.dist < 3000) ? 2 : ps.cur.length || (pl && pl.dist < 1500) ? 1 : 0;
    out.push({ name: __t("Künftige Veränderungen"), chap: 7, level: lv, kpi: ps.open.length ? __t("laufende Mitwirkung") : pl ? __t("Vorhaben in {0}", [km(pl.dist)]) : __t("nichts geplant"),
      head: lead ? lead.title : pl ? __t("Geplantes Vorhaben in {0}: {1}", [km(pl.dist), __t(pl.topic)]) : __t("Keine Vorhaben in der Umgebung geplant"),
      text: (lead ? `${lead.operator}: ${lead.status}.${lead.consultationOpen ? __t(" Mitwirkung bis {0}.", [fdate(lead.consultation.to)]) : ''} ` : pl ? `${pl.name} (${pl.status}). ` : '')
        + (ex && !lead ? __t("Bestehend in der Nähe: {0} {1} ({2}).", [__t(ex.topic), ex.name, km(ex.dist)]) : '') }); }
  // Naturgefahren
  { const marked = [f.avalanche && __t("Lawinen"), f.debris && __t("Hangmuren"), f.runoff && __t("Oberflächenabfluss"), f.flood && __t("Überschwemmung")].filter(Boolean);
    const lv = marked.length || f.radon > 10 || /3/.test(f.quake || '') ? 2 : /2/.test(f.quake || '') || f.radon > 5 ? 1 : 0;
    out.push({ name: __t("Naturgefahren"), chap: 6, level: lv, kpi: marked.length ? __t('{0} markiert', [marked.length]) : __t("Radon {0}", [f.radon != null ? n0(f.radon) + ' %' : __t('n. v.')]),
      head: marked.length ? __t("Markiert: {0}", [marked.join(', ')]) : __t("Keine Naturgefahr am Standort markiert"),
      text: __t("Erdbeben {0} · Radon {1}{2}.", [f.quake || __t('n. v.'), f.radon != null ? __t("{0} % Wahrscheinlichkeit", [n0(f.radon)]) : __t('n. v.'), marked.length ? __t(" · kantonale Gefahrenkarte einsehen") : '']) }); }
  // Anbindung
  { const lv = !f.ptClass || f.ptClass === 'D' ? 2 : f.ptClass === 'C' || (f.carMin ?? 0) > 45 ? 1 : 0;
    out.push({ name: __t("Anbindung"), chap: 3, level: lv, kpi: f.ptClass ? __t("ÖV-Güteklasse {0}", [f.ptClass]) : __t("ohne ÖV-Güteklasse"),
      head: `${f.ptClass ? __t("ÖV-Güteklasse {0}", [f.ptClass]) : __t("Ausserhalb der ÖV-Güteklassen")}, ${f.stop ? __t("Haltestelle in {0} m", [n0(f.stop.dist)]) : __t("keine Haltestelle in 3 km")}`,
      text: `${f.carMin != null ? __t("{0} min mit dem Auto", [n0(f.carMin)]) : ''}${f.ptMin != null ? __t(", {0} min mit dem ÖV zu den grossen Zentren", [n0(f.ptMin)]) : ''} · ${f.fibreClass >= 3 ? __t("Glasfaser verfügbar") : __t("Glasfaser kaum verfügbar")} · 4G ${f.g4 || __t('n. v.')}.` }); }
  // Strahlung
  { const lv = (f.power && f.power.dist < 300) || (f.antenna && f.antenna.dist < 100) || f.nuclear ? 2 : (f.power && f.power.dist < 1000) || (f.antenna && f.antenna.dist < 300) ? 1 : 0;
    out.push({ name: __t("Strahlung"), chap: 5, level: lv, kpi: f.power ? __t("Hochspannung {0}", [km(f.power.dist)]) : __t("keine Leitung nah"),
      head: f.power && f.power.dist < 1000 ? __t("Hochspannung in {0} m{1}", [n0(f.power.dist), f.power.kv ? ` (${f.power.kv})` : '']) : f.antenna ? __t("Nächste Mobilfunkantenne in {0}", [km(f.antenna.dist)]) : __t("Keine Anlage in der Nähe"),
      text: __t("Antenne {0} · Hochspannung {1} · {2}.", [f.antenna ? km(f.antenna.dist) : '> 6 km', f.power ? km(f.power.dist) : '> 8 km', f.nuclear ? __t("in einer Notfallschutzzone") : __t("ausserhalb der Notfallschutzzonen")]) }); }
  // Gebaeude & Quartier
  { const b = f.building, fossil = /öl|gas/i.test(b?.heating || '');
    const lv = fossil || f.bln || f.isos ? 1 : !f.zone ? 2 : 0;
    out.push({ name: __t("Gebäude und Quartier"), chap: 4, level: lv, kpi: b?.year ? __t("Baujahr {0}", [b.year]) : (f.zone ? __t("in der Bauzone") : __t("keine Bauzone")),
      head: b?.year ? __t("Baujahr {0}{1}", [b.year, b.heating ? __t(", Heizung: {0}", [__t(b.heating)]) : '']) : ((f.zone && __t(f.zone)) || __t("Keine Bauzone")),
      text: __t("{0}{1} · {2} Unfälle mit Personenschaden im Umkreis von 200 m seit {3}.", [(f.zone && __t(f.zone)) || __t("keine Bauzone"), f.bln || f.isos ? __t(" · in einem Bundesinventar (Auflagen bei Umbau)") : '', f.acc.recent, f.acc.since]) }); }
  return out;
}
// Vergleichsskalen je Thema: links ungünstig, rechts günstig. pos = Lage der Adresse (0..Anzahl Stufen)
function scales(r) {
  const f = r.facts, sb = sunBench(r), ps = projSummary(r), sc = {};
  const band = (v, cuts) => { for (let i = 0; i < cuts.length; i++) if (v < cuts[i]) return i + (i === 0 ? Math.max(0, v) / cuts[0] : (v - cuts[i - 1]) / (cuts[i] - cuts[i - 1])); return cuts.length + 0.5; };
  if (sb) sc[__t("Sonne und Licht")] = { labels: [__t('schattig'), __t("eher schattig"), __t('mittel'), __t('sonnig'), __t("sehr sonnig")], pos: band(sb.pct, [35, 55, 75, 90]), ref: __t("{0} % einer freien Lage", [sb.pct]) };
  { const loud = Math.max(f.roadDay.value ?? 35, f.railDay.value ?? 35);
    sc[__t("Ruhe")] = { labels: [__t("sehr laut"), __t('laut'), __t("hörbar"), __t('ruhig'), __t("sehr ruhig")], pos: 5 - band(loud, [40, 50, 55, 60]), ref: __t("lautester Wert am Tag {0} dB", [loud <= 35 ? __t('unter 40') : n0(loud)]),
      note: __t("40 dB ruhiges Quartier · 55 dB Planungswert · 60 dB Grenzwert Wohnzone · 70 dB Hauptstrasse") }; }
  { const d = Math.min(...[...ps.planned.map(i => i.dist), ...(ps.cur.length ? [300] : []), 99999]);
    sc[__t("Künftige Veränderungen")] = { labels: [__t("direkt betroffen"), __t("in der Nähe"), __t("Umgebung"), __t("weiter weg"), __t("nichts geplant")], pos: ps.open.length ? 0.5 : band(d, [300, 1000, 3000, 6000]), ref: d < 99999 ? __t("nächstes geplantes Vorhaben {0}", [km(d)]) : __t("kein geplantes Vorhaben erfasst"),
      note: __t("laufende Mitwirkung = direkt betroffen · Grossprojekt in der Gemeinde = in der Nähe") }; }
  { const marked = [f.avalanche, f.debris, f.runoff, f.flood].filter(Boolean).length, raised = f.radon > 10 || /[23]/.test(f.quake || '');
    sc[__t("Naturgefahren")] = { labels: [__t("mehrere markiert"), __t("eine markiert"), __t("erhöht"), __t('gering')], pos: marked >= 2 ? 0.5 : marked === 1 ? 1.5 : raised ? 2.5 : 3.5, ref: __t("Radon {0}, Erdbeben {1}", [f.radon != null ? n0(f.radon) + ' %' : __t('n. v.'), f.quake || __t('n. v.')]),
      note: __t("Radon unter 10 % gering, über 20 % erhöht · Erdbebenzonen 1a (gering) bis 3b (hoch)") }; }
  { const cls = { A: 4.5, B: 3.5, C: 2.5, D: 1.5 }[f.ptClass] ?? 0.5;
    sc[__t("Anbindung")] = { labels: [__t("ohne ÖV-Klasse"), __t('D gering'), __t('C mittel'), __t('B gut'), __t("A sehr gut")], pos: cls, ref: __t("ÖV-Güteklasse {0}", [f.ptClass || __t('keine')]),
      note: f.carMin != null ? __t("Auto zu den Zentren {0} min: unter 30 zentral, über 60 peripher", [n0(f.carMin)]) : '' }; }
  { const pw = f.power?.dist ?? 99999, an = f.antenna?.dist ?? 99999, pPow = band(pw, [100, 300, 1000]), pAnt = band(an, [100, 300, 1000]);
    sc[__t("Strahlung")] = { labels: [__t("sehr nah"), __t('nah'), __t('mittel'), __t('fern')], pos: Math.min(pPow, pAnt, f.nuclear ? 1 : 9), ref: pPow <= pAnt ? __t("Hochspannung {0}", [km(pw)]) : __t("Antenne {0}", [km(an)]),
      note: __t("Hochspannung ab 300 m meist unter dem Anlagegrenzwert 1 µT, unter 100 m Messung empfohlen") }; }
  { const d = f.pop ?? 0;
    sc[__t("Gebäude und Quartier")] = { labels: [__t("ländlich"), __t("locker bebaut"), __t("Agglomeration"), __t("städtisch")], pos: band(d, [10, 40, 100]), ref: __t("{0} Personen pro ha", [n0(d)]), neutral: true,
      note: __t("Personen pro ha: unter 10 ländlich, 10–40 locker, 40–100 Agglomeration, über 100 städtisch") }; }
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
  const names = a => a.map(x => x.name).join(', ').replace(/, ([^,]*)$/, (m, x) => __t(' und {0}', [x]));
  const lead = __t("{0} von {1} Themen sind unauffällig{2}.", [good.length, th.length, good.length ? ` (${names(good)})` : '']) + (bad.length ? __t(" Genauer prüfen: {0}.", [names(bad)]) : '') + (mid.length ? __t(" Beachten: {0}.", [names(mid)]) : '');
  const sc = scales(r);
  const rows = th.map(x => __t("<div class=\"th l{0}\"><div class=\"tn\"><span class=\"icb\">{1}</span><div><b>{2}</b><span class=\"stt\">{3}</span><span class=\"cp\">Kapitel {4}</span></div></div><div class=\"tc\"><div class=\"hd\">{5}</div><div class=\"tx\">{6}</div>{7}</div>{8}</div>", [x.level, icon(x.name), esc(x.name), PILL[x.level], x.chap, esc(x.head), esc(x.text), sc[x.name]?.note ? __t("<div class=\"vg\">Vergleich: {0}</div>", [esc(sc[x.name].note)]) : '', scaleHtml(sc[x.name])])).join('');
  return { lead, rows, th };
}
function strip(r) {
  const th = themes(r), cnt = [0, 1, 2].map(l => th.filter(x => x.level === l).length);
  return __t("<div class=\"ctiles\">{0}\n    <div class=\"ctile sum\"><span class=\"icb\"></span><div class=\"tt\"><b>Gesamtbild</b><span class=\"kpi\">{1} unauffällig · {2} beachten · {3} prüfen</span><span class=\"go\">Einordnung auf Seite 2 →</span></div></div></div>", [th.map(x => `<div class="ctile l${x.level}"><span class="icb">${icon(x.name)}</span><div class="tt"><b>${esc(x.name)}</b><span class="kpi">${esc(x.kpi || '')}</span><span class="stt">${PILL[x.level]}</span></div></div>`).join(''), cnt[0], cnt[1], cnt[2]]);
}
function nextSteps(r) {
  const ps = projSummary(r), f = r.facts, steps = [];
  ps.open.forEach(c => steps.push(__t("Mitwirkung «{0}» bis {1}: Unterlagen ansehen, allenfalls Stellung nehmen (<a href=\"{2}\">Projektseite</a>).", [c.title, fdate(c.consultation.to), esc(c.url)])));
  if (ps.p.oereb?.pdf) steps.push(__t("Amtlichen ÖREB-Auszug zum Grundstück abrufen: Planungszonen, Baulinien, Lärmempfindlichkeitsstufe (<a href=\"{0}\">PDF</a>).", [esc(ps.p.oereb.pdf)]));
  steps.push(__t("Beim Bauamt der Gemeinde nach laufenden Baugesuchen und Planungen im Umkreis von 300 m fragen."));
  if ([f.avalanche, f.debris, f.runoff, f.flood].some(Boolean)) steps.push(__t("Kantonale Gefahrenkarte für die Parzelle einsehen."));
  if (f.radon > 10) steps.push(__t("Radonmessung über einige Wintermonate einplanen."));
  if (f.power && f.power.dist < 300) steps.push(__t("Beim Netzbetreiber die Belastung durch die nahe Hochspannungsleitung erfragen."));
  if (/öl|gas/i.test(f.building?.heating || '')) steps.push(__t("Ersatz der fossilen Heizung in die Kostenplanung aufnehmen."));
  steps.push(__t("Besichtigung im Winter: Sonne am Nachmittag und Schatten der Nachbargebäude prüfen."));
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
    tile(__t("Grossprojekte Gemeinde"), String(s.cur.length), s.cur.length ? s.cur.map(c => c.operator).join(', ') : __t("keine erfasst"), s.cur.length > 0),
    tile(__t("Mitwirkung offen"), s.open.length ? __t('Ja') : __t("Nein"), s.open.length ? __t('bis {0}', [fdate(s.open[0].consultation.to)]) : __t("keine laufende"), s.open.length > 0),
    tile(__t("Vorhaben Bund"), String(s.bund.length), __t("Sachpläne im Umkreis"), false),
    tile(__t("Nächstes Vorhaben"), s.near ? km(s.near.dist) : '–', s.near ? __t(s.near.topic) : __t("keines im Suchradius"), s.near && s.near.dist < 1000),
    tile(__t("In Anhörung"), String(s.hearing.length), __t("Sachplan-Entwürfe"), s.hearing.length > 0),
    tile(__t("Belastete Standorte"), String(s.polluted.length), __t("Bund, im Umkreis 300 m"), s.polluted.length > 0),
  ];
}
function projChapter(r, P, map) {
  const s = projSummary(r), o = s.p.oereb, ch = __t("7  Planungen und Projekte"), pages = [];
  const card = c => __t("<div class=\"pcard\">{0}<h3>{1}</h3>\n    <div class=\"meta\">{2} · {3} · Einwirkung: {4}</div><p class=\"you\" style=\"margin:1mm 0\">{5}</p>{6}\n    <div class=\"meta\">Betrifft die Gemeinde {7}. Quelle: <a href=\"{8}\">{9}</a>, geprüft am {10}.</div></div>", [c.consultationOpen ? __t("<div class=\"open\">Mitwirkung läuft bis {0}</div>", [fdate(c.consultation.to)]) : '', esc(c.title), esc(c.operator), esc(__t(c.topic)), esc(__t(c.impact)), esc(c.status), c.timeline ? `<p style="margin:0 0 1mm">${esc(c.timeline)}</p>` : '', esc(o?.commune || ''), esc(c.url), esc(c.source), fdate(c.checked)]);
  const rows = s.bund.map(i => `<tr class="${i.hearing || i.dist < 1000 ? 'w' : ''}"><td>${esc(i.name)}</td><td>${esc(__t(i.topic))}</td><td>${esc(__t(i.impact))}</td><td>${esc(i.status)}</td><td style="white-space:nowrap">${km(i.dist)}</td><td>${i.doc ? `<a href="${esc(i.doc)}">${esc(i.docTitle || __t("Objektblatt"))}</a>` : '–'}</td></tr>`).join('');
  pages.push(P(ch, __t("<p class=\"note\">Kapitel 7 von 7</p><h1>Planungen und Projekte</h1><div class=\"sub\">Was sich rund um die Adresse verändern wird</div>\n    <p>Die Karten der Kapitel 1 bis 6 zeigen den heutigen Zustand. Dieses Kapitel listet, was geplant ist: Vorhaben aus den Sachplänen des Bundes, grosse Netz- und Infrastrukturprojekte in der Gemeinde und die öffentlich-rechtlichen Eigentumsbeschränkungen des Grundstücks. Massgebend sind die verlinkten Originalquellen.</p>\n    <h2>7.1&nbsp;&nbsp; Grossprojekte in der Gemeinde {0}</h2>\n    {1}\n    <h2>7.2&nbsp;&nbsp; Vorhaben des Bundes im Umkreis</h2>\n    <p>Sachpläne für Übertragungsleitungen, Nationalstrassen, Bahn, Luftfahrt und Militär, Windenergie, Geothermie und Kiesabbau. Suchradius je nach Thema 2 bis 10 km; markiert sind Entwürfe in Anhörung und Vorhaben unter 1 km.</p>\n    {2}\n    {3}", [esc(o?.commune || ''), s.cur.length ? s.cur.map(card).join('') : __t("<p class=\"you\">Für diese Gemeinde ist kein Grossprojekt erfasst.</p>"), rows ? __t("<table class=\"pj\"><tr><th>Vorhaben</th><th>Thema</th><th>Einwirkung</th><th>Status</th><th>Distanz</th><th>Objektblatt</th></tr>{0}</table>", [rows]) : __t("<p class=\"you\">Kein Sachplan-Vorhaben im Suchradius.</p>"), s.polluted.length ? __t("<p class=\"you\">Belastete Standorte des Bundes im Umkreis von 300 m: {0}. Den kantonalen Kataster belasteter Standorte prüfen Sie im ÖREB-Auszug.</p>", [s.polluted.map(i => `${esc(i.name)} (${km(i.dist)})`).join(', ')]) : ''])));
  const top = s.bund.find(i => i.hearing) || s.bund[0];
  pages.push(P(ch, (top ? sect('7.3', __t("Karte: {0}", [__t(top.topic)]), __t("Ausschnitt um das nächstgelegene {0}: {1}.", [top.hearing ? __t("Vorhaben in Anhörung") : __t("Vorhaben"), esc(top.name)]), __t("Distanz zur Adresse: {0}.", [km(top.dist)]), map(r, top.layer, Math.min(20000, Math.max(2600, top.dist * 2.6)), __t("Sachpläne des Bundes"))) : '')
    + __t("<h2>7.4&nbsp;&nbsp; Grundstück: öffentlich-rechtliche Eigentumsbeschränkungen</h2>\n    {0}\n    <h2>7.5&nbsp;&nbsp; Was in keiner Datenbank steht</h2>\n    <p>Baugesuche vor der öffentlichen Auflage, private Projekte und Absichten der Nachbarschaft sind nirgends publiziert. Diese Fragen klären Sie am besten direkt:</p>\n    <ul><li>Gemeinde-Bauamt: laufende und angekündigte Baugesuche im Umkreis von 300 m, Planungszonen, Revision der Ortsplanung, Gestaltungs- und Bebauungspläne.</li>\n    <li>Baupublikationen im Amtsblatt des Kantons (<a href=\"https://www.amtsblattportal.ch\">amtsblattportal.ch</a>, Rubrik Baupublikationen) der letzten 12 Monate.</li>\n    <li>Strassen- und Bahnprojekte von Kanton und SBB mit Lärmsanierung oder Ausbau; Mobilfunk-Baugesuche (neue Antennen müssen öffentlich aufgelegt werden).</li>\n    <li>Verkäuferschaft: Kenntnis von Einsprachen, Dienstbarkeiten und Projekten der Nachbarn.</li></ul>", [o ? __t("<p>Der ÖREB-Kataster ist der amtliche Auszug zu Nutzungsplanung, Planungszonen, Baulinien, Lärmempfindlichkeitsstufe, Projektierungszonen und belasteten Standorten des Grundstücks.</p>\n      <p class=\"you\">Gemeinde {0} ({1}), E-GRID {2}. {3}{4}</p>\n      {5}", [esc(o.commune), esc(o.canton), esc(o.egrid || __t('n. v.')), o.pdf ? __t("<a href=\"{0}\">Amtlichen ÖREB-Auszug als PDF abrufen</a>", [esc(o.pdf)]) : '', o.viewer ? __t(" · <a href=\"{0}\">Kantonaler Viewer</a>", [esc(o.viewer)]) : '', o.office ? __t("<p>Zuständige Stelle: {0}{1}{2}.</p>", [esc(o.office.name), o.office.phone ? `, ${esc(o.office.phone)}` : '', o.office.email ? `, ${esc(o.office.email)}` : '']) : '']) : __t("<p class=\"you\">Der ÖREB-Kataster war bei der Erstellung nicht abrufbar.</p>")])));
  return pages;
}

// ---- Tabellen ----
function horizonTable(r) {
  const hT = sun.makeHorizon(r.horizon.terrain), hA = sun.makeHorizon(r.horizon.all);
  let cols = '';
  for (let c = 0; c < 6; c++) { let rows = ''; for (let a = c * 60; a < c * 60 + 60; a += 5) rows += `<tr><td>${a}°</td><td>${hT(a).toFixed(1)}°</td><td>${hA(a).toFixed(1)}°</td></tr>`; cols += __t("<table class=\"d\"><tr><th>Azimut</th><th>Gelände</th><th>+ Objekte</th></tr>{0}</table>", [rows]); }
  return `<div class="cols6">${cols}</div>`;
}
function dayTable(r, cell) {
  let h = __t("<tr><th>Tag</th>") + sun.MONTHS.map(m => `<th colspan="2">${m}</th>`).join('') + '</tr>', rows = '';
  for (let d = 1; d <= 31; d++) { rows += `<tr><td>${d}</td>`; for (let m = 1; m <= 12; m++) { rows += d <= sun.MONTH_LEN[m - 1] ? cell(r.days[sun.doyOf(m, d) - 1]) : '<td></td><td></td>'; } rows += '</tr>'; }
  return `<table class="d">${h}${rows}</table>`;
}
const hm = min => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;

// Datenprotokoll: jede Kennzahl mit Rohwert, Datensatz, Abfrageart und Abrufzeit
function dataLog(r) {
  const f = r.facts, hz = r.horizon, wx = r.weather, au = r.audit || [];
  const yes = b => b ? __t("Treffer") : __t("kein Treffer"), nv = v => v == null || v === '' ? __t("kein Wert") : String(v);
  const rows = [
    [__t("Adresse, Koordinaten"), `${r.E.toFixed(1)} / ${r.N.toFixed(1)} (LV95)`, __t("Gebäudeadressverzeichnis"), null, __t("SearchServer")],
    [__t("Geländehöhe"), `${r.alt} m`, 'swissALTI3D', 'height'],
    [__t("Geländehorizont"), __t("{0} Profile, {1}°-Raster, max. {2}° bei {3}°", [hz.profiles, hz.step, hz.maxEl.toFixed(1), hz.maxAz]), 'swissALTI3D', 'profile'],
    [__t("Nahe Objekte"), hz.objectsAvailable ? `max. ${Math.max(...Object.values(hz.objects)).toFixed(1)}°` : __t("nicht geladen{0}", [r.objectsReason ? ` (${r.objectsReason})` : '']), __t("swissSURFACE3D Raster, swissALTI3D"), 'surface'],
    [__t("Sonnenscheindauer Norm"), wx ? __t("{0} ({1}), {2}: {3} h/Jahr", [wx.station.name, wx.station.abbr, wx.period.join('–'), Math.round(wx.yearH)]) : __t("nicht geladen"), __t("MeteoSchweiz NBCN, shs000m0"), 'meteo'],
    [__t("Einstrahlung 30° Süd"), f.solar30 ? `${nv(f.solar30.year)} kWh/m², PV ${nv(f.solar30.pv)} kWh/kWp` : __t("kein Wert"), L.solar30],
    [__t("Einstrahlung 90° Süd"), f.solar90 ? `${nv(f.solar90.year)} kWh/m²` : __t("kein Wert"), L.solar90],
    [__t("Strassenlärm Tag"), f.roadDay.value != null ? `${f.roadDay.value} dB(A)` : __t("kein Rasterwert"), L.roadDay], [__t("Strassenlärm Nacht"), f.roadNight.value != null ? `${f.roadNight.value} dB(A)` : __t("kein Rasterwert"), L.roadNight],
    [__t("Bahnlärm Tag"), f.railDay.value != null ? `${f.railDay.value} dB(A)` : __t("kein Rasterwert"), L.railDay], [__t("Bahnlärm Nacht"), f.railNight.value != null ? `${f.railNight.value} dB(A)` : __t("kein Rasterwert"), L.railNight],
    [__t("Fluglärm Gross-/Kleinflugzeuge"), yes(f.airBig), L.airBig], [__t("Fluglärm Kleinluftfahrzeuge"), yes(f.airSmall), L.airSmall],
    [__t("Reisezeit Strasse / ÖV"), `${nv(f.carMin)} / ${nv(f.ptMin)} min`, L.reachCar],
    [__t("Nächste Haltestelle"), f.stop ? `${f.stop.name}, ${f.stop.dist} m` : __t("kein Treffer"), L.stops], [__t("ÖV-Güteklasse"), nv(f.ptClass), L.ptClass],
    [__t("Mobilfunk 4G"), __t("Rasterwert {0}", [nv(f.g4n)]), L.mobile4g], [__t("Mobilfunk 5G"), __t("Rasterwert {0}", [nv(f.g5n)]), L.mobile5g],
    [__t("Koaxialkabel"), __t("Klasse {0}", [nv(f.coaxClass)]), L.coax], [__t("Glasfaser"), __t("Klasse {0}", [nv(f.fibreClass)]), L.fibre],
    [__t("Bauzone"), nv(f.zone), L.zones], ['BLN', f.bln ? __t("Objekt {0}", [nv(f.bln.nr)]) : __t("kein Treffer"), L.bln], ['ISOS', __t("{0} Treffer", [f.isos]), L.isos], ['KGS', __t("{0} Treffer", [f.kgs]), L.kgs],
    [__t("Bevölkerung"), f.pop != null ? __t("{0} pro ha ({1})", [f.pop, nv(f.popYear)]) : __t("kein Wert"), L.population], [__t("Unfälle"), __t('{0} seit 2011, {1} seit {2}', [f.acc.total, f.acc.recent, f.acc.since]), L.accidents],
    [__t("Gebäude"), f.building ? __t("EGID {0}, Stand {1}", [nv(f.building.egid), nv(f.building.stand)]) : __t("kein Treffer"), L.gwr],
    [__t("Mobilfunkantenne"), f.antenna ? `${f.antenna.dist} m` : __t("kein Treffer"), L.antennas], [__t("Radio-/TV-Sender"), f.broadcast ? `${nv(f.broadcast.name)}, ${f.broadcast.dist} m` : __t("kein Treffer"), L.broadcast],
    [__t("Hochspannung"), f.power ? `${f.power.dist} m, ${nv(f.power.kv)}` : __t("kein Treffer"), L.power], [__t("Notfallschutzzone"), f.nuclear || __t("kein Treffer"), L.nuclear],
    [__t("Erdbebenzone"), nv(f.quake), L.quake], [__t("Radon"), f.radon != null ? `${f.radon} %` : __t("kein Wert"), L.radon],
    [__t("Lawinen"), yes(f.avalanche), L.avalanche], [__t("Hangmuren"), yes(f.debris), L.debris], [__t("Oberflächenabfluss"), yes(f.runoff), L.runoff], [__t("Überschwemmung"), yes(f.flood), L.flood],
  ];
  const how = e => e.kind === 'identify' ? `identify${e.radius ? `, ${e.radius} m` : __t(", am Punkt")}` : e.kind === 'featureinfo' ? __t("GetFeatureInfo, am Punkt") : e.kind === 'profile' ? 'profile' : e.kind === 'meteo' ? 'CSV' : e.kind === 'surface' ? 'STAC, COG' : e.kind;
  const tr = rows.map(([label, value, layer, kind, fixed]) => {
    const hits = au.filter(e => kind ? e.kind === kind : e.layer === layer), last = hits[hits.length - 1];
    const methods = fixed || [...new Set(hits.map(how))].join('; ') || '–';
    return `<tr><td>${esc(label)}</td><td>${esc(value)}</td><td>${last ? `<a href="${esc(last.url)}">${esc(layer)}</a>` : esc(layer)}</td><td>${esc(methods)}</td><td>${last ? (last.source === 'live' ? esc(last.at.slice(0, 16).replace('T', ' ')) + ' UTC' : esc(last.source)) : '–'}</td></tr>`;
  });
  const out = []; for (let i = 0; i < tr.length; i += 20) out.push(__t("<table class=\"log\"><tr><th>Kennzahl</th><th>Rohwert</th><th>Datensatz (Link zur Abfrage)</th><th>Abfrage</th><th>Abruf</th></tr>{0}</table>", [tr.slice(i, i + 20).join('')]));
  return out;
}

// Kurzfazit: Pluspunkte und Pruefpunkte, nur aus den Daten abgeleitet
function verdict(r) {
  const f = r.facts, t = r.sunTotals, k = r.key, plus = [], check = [];
  const share = Math.round(100 * t.allH / t.possibleH);
  if (k.feb21.all >= 240) plus.push(__t("Wintersonne am 21. Februar {0} (EN 17037: hohes Niveau)", [sun.fmtDur(k.feb21.all)])); else if (k.feb21.all < 90) check.push(__t("Wintersonne am 21. Februar nur {0}", [sun.fmtDur(k.feb21.all)]));
  if (k.dec21.aRise != null && k.dec21.aRise - k.dec21.rise > 90) check.push(__t("Im Dezember erreicht die Sonne den Standort erst um {0}", [sun.fmtTime(k.dec21.aRise)]));
  if (k.jun21.set - (k.jun21.aSet ?? k.jun21.set) > 90) check.push(__t("Im Juni endet die Abendsonne um {0} (Normalzeit)", [sun.fmtTime(k.jun21.aSet)]));
  if (share >= 85) plus.push(__t("{0} % des Tageslichts erreichen den Standort", [share])); else if (share < 75) check.push(__t("Nur {0} % des Tageslichts erreichen den Standort", [share]));
  if (f.solar30?.year >= 1300) plus.push(__t("Solarertrag {0} kWh/m² auf einem Süddach", [n0(f.solar30.year)]));
  const quiet = (f.roadDay.value ?? 0) < 55 && (f.roadNight.value ?? 0) < 45 && (f.railDay.value ?? 0) < 55 && (f.railNight.value ?? 0) < 45 && !f.airBig && !f.airSmall;
  if (quiet) plus.push(__t("Strassen-, Bahn- und Fluglärm unter den Planungswerten"));
  else if ((f.roadDay.value ?? 0) >= 60 || (f.roadNight.value ?? 0) >= 50 || (f.railNight.value ?? 0) >= 50) check.push(__t("Lärm über dem Immissionsgrenzwert für Wohnzonen"));
  else check.push(__t("Strassenlärm am Tag {0}{1}", [f.roadDay.text, f.roadDay.value >= 55 ? __t(" (über dem Planungswert)") : '']));
  if (f.ptClass === 'A' || f.ptClass === 'B') plus.push(__t("ÖV-Güteklasse {0}", [f.ptClass])); else check.push(f.ptClass ? __t("ÖV-Güteklasse {0}", [f.ptClass]) : __t("Ausserhalb der ÖV-Güteklassen"));
  if (f.fibreClass >= 3) plus.push(__t("Glasfaser in der Umgebung verfügbar"));
  if (f.g4n >= 3) plus.push(__t("4G im Freien bei allen drei Anbietern"));
  if (f.g5n != null && f.g5n < 3) check.push(__t("5G im Freien bei weniger als drei Anbietern"));
  if (f.power && f.power.dist < 300) check.push(__t("Hochspannungsanlage in {0} m ({1})", [f.power.dist, [f.power.kind, f.power.kv].filter(Boolean).join(', ')]));
  if (f.building?.heating && !/öl|gas|unbestimmt|keine/i.test(f.building.heating)) plus.push(__t("Heizung ohne fossile Energie ({0})", [__t(f.building.heating)]));
  if (/öl|gas/i.test(f.building?.heating || '')) check.push(__t("Fossile Heizung ({0}{1})", [__t(f.building.heating), f.building.year ? __t(", Baujahr {0}", [f.building.year]) : '']));
  if (f.bln || f.isos) check.push(__t("Lage in einem Bundesinventar: Auflagen für Um- und Anbauten klären"));
  const haz = [f.debris && __t("Hangmuren"), f.avalanche && __t("Lawinen"), f.runoff && __t("Oberflächenabfluss"), f.flood && __t("Überschwemmung")].filter(Boolean);
  if (haz.length) check.push(__t("{0}: kantonale Gefahrenkarte einsehen", [haz.join(', ')])); else plus.push(__t("Keine Naturgefahr am Punkt markiert"));
  if (f.radon > 10) check.push(__t("Radon: {0} % Wahrscheinlichkeit über dem Referenzwert", [f.radon])); else if (f.radon != null) plus.push(__t("Radonpotenzial gering ({0} %)", [f.radon]));
  const ps = projSummary(r);
  ps.open.forEach(c => check.unshift(__t("Laufende Mitwirkung: {0}, bis {1}", [c.title, fdate(c.consultation.to)])));
  ps.cur.filter(c => !c.consultationOpen).forEach(c => check.push(__t("Grossprojekt in der Gemeinde: {0}", [c.title])));
  ps.hearing.filter(i => i.dist < 3000).slice(0, 1).forEach(i => check.push(__t("Sachplan in Anhörung in {0}: {1}", [km(i.dist), i.name])));
  const li = a => a.slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('');
  return __t("<div class=\"verdict\"><div><h3>Pluspunkte</h3><ul>{0}</ul></div><div><h3>Zu prüfen</h3><ul class=\"c\">{1}</ul></div></div>", [li(plus) || '<li>–</li>', li(check) || '<li>–</li>']);
}

// Grundstueck und Bauzone: Parzelle, Zone, Kennzahlen, grobes Bebauungspotenzial
function baurechtPage(r) {
  const b = r.baurecht || {}, p = b.parcel, ru = b.rules, h = b.hint || {}, pot = b.potential, o = r.projects?.oereb;
  const m2 = v => v == null ? '–' : `${n0(v)} m²`, dec = v => v == null ? null : String(+v.toFixed(2)).replace('.', loc().startsWith('de') ? '.' : loc().startsWith('en') ? '.' : ',');
  // Website der Gemeinde (Bauverwaltung); Hostname sichtbar, damit der Verweis auch auf Papier nuetzt
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const gName = b.municipality || p?.municipality || '';
  const webA = t => b.web ? `<a href="${esc(b.web)}">${t}</a> <span class="u">${esc(host(b.web))}</span>` : t;
  const webLi = b.web ? `<li>${webA(gName ? __t("Gemeinde {0}: Bauverwaltung und Reglemente", [esc(gName)]) : __t("Website der Gemeinde: Bauverwaltung und Reglemente"))}</li>` : '';
  if (!p) {
    const li = [o?.pdf ? `<li><a href="${esc(o.pdf)}">${__t("Amtlicher ÖREB-Auszug (PDF)")}</a></li>` : '', webLi].join('');
    return __t("<h1 style=\"font-size:17pt\">Grundstück und Bauzone</h1><p class=\"lead2\">Der ÖREB-Kataster des Kantons war bei der Erstellung nicht abrufbar. Zone, Grundstücksfläche und die geltenden Bauvorschriften stehen im amtlichen ÖREB-Auszug{0}.</p>", [o?.pdf ? ` (<a href="${esc(o.pdf)}">PDF</a>)` : ''])
      + (li ? `<h2>${__t("Verbindliche Grundlagen")}</h2><ul class="docs">${li}</ul>` : '');
  }
  const z = p.zones || [], z0 = z[0], zoneName = ru?.zone || z0?.label || __t("keine Zone erfasst");
  const tile2 = (l, v, s) => `<div class="tile"><div class="l">${esc(l)}</div><div class="v">${v}</div><div class="s">${esc(s || '')}</div></div>`;
  const tiles = [
    tile2(__t("Grundstück"), esc(p.number ? `${__t('Nr.')} ${p.number}` : '–'), [p.municipality, p.egrid].filter(Boolean).join(' · ')),
    tile2(__t("Fläche"), m2(p.area), __t("laut Grundbuch")),
    tile2(__t("Bauzone"), esc(zoneName), z0 ? __t("{0} % der Fläche{1}", [n0(z0.pct), ru?.abbr ? ` · ${ru.abbr}` : '']) : ''),
    tile2(__t("Empfindlichkeitsstufe"), esc((p.es?.[0]?.label || (ru?.es >= 1 && ru.es <= 4 ? `ES ${['I', 'II', 'III', 'IV'][ru.es - 1]}` : '–')).replace(/^(Lärm)?[Ee]mpfindlichkeitsstufe\s*/, 'ES ').replace(/^Degré de sensibilité\s*/, 'DS ')), __t("Lärmschutz-Verordnung")),
    tile2(__t("Geschosse"), pot?.geschosse ? `${pot.geschosse}${pot.geschosseGeschaetzt ? ' *' : ''}` : '–', pot?.geschosseGeschaetzt ? __t("* geschätzt aus der Höhe") : __t("Vollgeschosse")),
  ].join('');
  // Kennzahlen, gruppiert nach dem, was die Projektierung braucht
  const rows = [];
  const add = (k, v, unit = '') => { if (v != null) rows.push([k, `${typeof v === 'number' ? dec(v) : esc(v)}${unit}`]); };
  const group = t => rows.push([t]);
  const noRatio = ru && ru.az == null && ru.uez == null && ru.gfz == null && ru.bmz == null;
  if (ru) {
    group(__t("Nutzungsmass"));
    add(__t("Ausnützungsziffer (AZ)"), ru.az); add(__t("Geschossflächenziffer (GFZ)"), ru.gfz); add(__t("Überbauungsziffer (ÜZ)"), ru.uez); add(__t("Baumassenziffer (BMZ)"), ru.bmz, ' m³/m²');
    if (noRatio) rows.push([__t("Nutzungsziffer (AZ, GFZ, ÜZ, BMZ)"), ru.keineZiffer ? __t("keine festgelegt") : __t("keine Angabe gefunden")]);
    add(__t("Mindestdichte"), ru.dichteMin); add(__t("Grünflächenziffer min."), ru.gruen);
    add(__t("Wohnanteil"), ru.wohnanteil != null ? `${ru.wohnanteil}${ru.wohnanteil <= 1 ? '' : ' %'}` : null);
    const n1 = rows.length; group(__t("Höhen und Geschosse"));
    add(__t("Gesamthöhe max."), ru.hoehe, ' m'); add(__t("Fassadenhöhe traufseitig max."), ru.fassade, ' m'); add(__t("Fassadenhöhe giebelseitig max."), ru.fassadeGiebel, ' m');
    add(__t("Firsthöhe max."), ru.first, ' m'); add(__t("Traufhöhe"), ru.traufe, ' m'); add(__t("Vollgeschosse max."), ru.geschosse);
    if (rows.length === n1 + 1) rows.pop();
    const n2 = rows.length; group(__t("Abstände und Abmessungen"));
    add(__t("Grenzabstand klein"), ru.grenzKlein, ' m'); add(__t("Grenzabstand gross"), ru.grenzGross, ' m');
    add(__t("Gebäudelänge max."), ru.laenge, ' m'); add(__t("Gebäudebreite max."), ru.breite, ' m');
    if (ru.bauweise) add(__t("Bauweise"), __t(ru.bauweise));
    if (rows.length === n2 + 1) rows.pop();
    if (ru.artikel) add(__t("Artikel im Reglement"), ru.artikel);
  } else {
    if (h.hoeheKlasse) add(__t("Höhenklasse laut Zonenbezeichnung"), __t("bis {0} m", [h.hoeheKlasse]));
    add(__t("Ausnützungsziffer (AZ)"), h.az); add(__t("Überbauungsziffer (ÜZ)"), h.uez);
  }
  const table = rows.length ? `<table class="kv"><tbody>${rows.map(([k, v]) => v === undefined ? `<tr class="g"><td colspan="2">${esc(k)}</td></tr>` : `<tr><td>${esc(k)}</td><td><b>${v}</b></td></tr>`).join('')}</tbody></table>` : '';
  const notesHtml = ru?.notes ? `<p class="brnotes">${esc(ru.notes)}</p>` : '';
  const src = ru ? (ru.auto ? __t("Automatisch aus dem Bau- und Zonenreglement gelesen{0}; bitte im Reglement bestätigen.", [ru.artikel ? ` (${esc(ru.artikel)})` : '']) + ' ' : '') + __t("Quelle: {0}{1}.", [esc(__t(ru.source || '')), ru.inKraft ? __t(", in Kraft seit {0}", [fdate(ru.inKraft)]) : ru.stand ? __t(", Stand {0}", [esc(ru.stand)]) : ''])
    : b.needsRules ? __t("Die Kennzahlen dieser Zone (Ausnützung, Höhen, Abstände) legt das Bau- und Zonenreglement der Gemeinde fest. Sie liessen sich für diese Zone nicht automatisch auslesen; der Kasten rechts führt direkt zum Reglement und zur Gemeinde.")
    : __t("Die Kennzahlen dieser Zone (Ausnützung, Höhen, Abstände) legt das Bau- und Zonenreglement der Gemeinde fest; sie sind für diese Gemeinde noch nicht erfasst.");
  // Potenzial
  const potLines = [];
  if (pot?.gf != null) potLines.push(__t("Anrechenbare Geschossfläche: {0} × AZ {1} = <b>{2}</b>", [m2(pot.zoneArea), dec(ru?.az ?? h.az), m2(pot.gf)]));
  if (pot?.gfGfz != null) potLines.push(__t("Geschossfläche: {0} × GFZ {1} = <b>{2}</b>", [m2(pot.zoneArea), dec(ru?.gfz), m2(pot.gfGfz)]));
  if (pot?.volume != null) potLines.push(__t("Bauvolumen: {0} × BMZ {1} = <b>{2} m³</b>", [m2(pot.zoneArea), dec(ru?.bmz), n0(pot.volume)]));
  if (pot?.footprint != null) potLines.push(__t("Anrechenbare Gebäudefläche: {0} × ÜZ {1} = <b>{2}</b>", [m2(pot.zoneArea), dec(ru?.uez ?? h.uez), m2(pot.footprint)]));
  if (pot?.perFloor != null) potLines.push(__t("Bei {0} Geschossen rund <b>{1}</b> pro Geschoss", [pot.geschosse, m2(pot.perFloor)]));
  if (pot?.gfFromUez != null) potLines.push(__t("Bei {0} Geschossen rund <b>{1}</b> Geschossfläche", [pot.geschosse, m2(pot.gfFromUez)]));
  if (noRatio && ru.keineZiffer) {
    const parts = [ru.grenzKlein != null ? __t("Grenzabstand {0} m{1}", [dec(ru.grenzKlein), ru.grenzGross != null ? ` / ${dec(ru.grenzGross)} m` : '']) : null,
      ru.fassade != null ? __t("Fassadenhöhe {0} m", [dec(ru.fassade)]) : ru.hoehe != null ? __t("Gesamthöhe {0} m", [dec(ru.hoehe)]) : null,
      ru.geschosse != null ? __t("{0} Vollgeschosse", [ru.geschosse]) : null, ru.laenge != null ? __t("Gebäudelänge {0} m", [dec(ru.laenge)]) : null].filter(Boolean);
    potLines.unshift(__t("<b>Keine Nutzungsziffer:</b> Das Reglement begrenzt das Bauvolumen über Abstände, Höhen und Gebäudemasse{0}.", [parts.length ? ` (${parts.join(', ')})` : '']));
  }
  { const ev = b.envelope; if (ev?.area) { const base = ev.areaG != null ? ev.areaG : ev.area;
    potLines.push(ev.gf != null ? __t("Baufeld nach Grenzabständen: {0} × {1} Vollgeschosse = <b>{2}</b> Geschossfläche (Obergrenze, siehe Seite «Baufeld und Bauvolumen»)", [m2(base), ev.geschosse, m2(ev.gf)])
      : __t("Baufeld nach Grenzabständen: <b>{0}</b> (siehe Seite «Baufeld und Bauvolumen»)", [m2(base)])); } }
  if (!potLines.length && pot?.geschosse) potLines.push(pot.geschosseQuelle === 'label' ? __t("Die Zonenbezeichnung lässt {0} Vollgeschosse erwarten.", [pot.geschosse]) : pot.geschosseQuelle === 'hoehe' ? __t("Rund {0} Geschosse aus der zulässigen Höhe (Annahme 3 m pro Geschoss).", [pot.geschosse]) : __t("{0} Vollgeschosse zulässig.", [pot.geschosse]));
  const potBox = potLines.length ? `<div class="potbox"><div class="l">${__t("Bebauungspotenzial (Richtwert)")}</div><ul>${potLines.map(x => `<li>${x}</li>`).join('')}</ul><p class="note">${__t("Grobe Rechnung mit der Fläche in der Bauzone. Bestehende Bauten, Baulinien, Abstände, Dachgeschosse, Boni und Abzüge sind nicht berücksichtigt.")}</p></div>` : '';
  // Weitere Festlegungen
  const more = [...(p.overlays || []), ...(p.other || []).map(x => x.label)].filter(Boolean).slice(0, 10);
  const zonesList = z.length > 1 ? `<p>${__t("Das Grundstück liegt in mehreren Zonen:")} ${z.map(x => `${esc(x.label)} (${m2(x.area)}, ${n0(x.pct)} %)`).join(' · ')}</p>` : '';
  const vw = p.vorwirkung?.length ? `<p class="warn">${__t("Laufende Planänderung mit Vorwirkung: {0}. Die neuen Vorschriften können bereits gelten.", [esc(p.vorwirkung.join(', '))])}</p>` : '';
  const docs = (p.docs || []).slice(0, 4).map(d => `<li><a href="${esc(d.url)}">${esc(d.title || d.url)}</a></li>`).join('');
  const grund = docs + (o?.pdf ? `<li><a href="${esc(o.pdf)}">${__t("Amtlicher ÖREB-Auszug (PDF)")}</a></li>` : '') + webLi;
  const bzr = (p.docs || []).find(d => d.url && /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|zonenordnung|règlement|regolamento|norme di attuazione/i.test(d.title || '')) || (p.docs || []).find(d => d.url);
  const howto = !ru && b.needsRules ? `<div class="potbox"><div class="l">${__t("So finden Sie die Kennzahlen")}</div><ol>`
    + `<li>${bzr ? __t("Reglement öffnen: {0}", [`<a href="${esc(bzr.url)}">${esc(bzr.title || __t("Bau- und Zonenreglement"))}</a>`]) : __t("Bau- und Zonenreglement öffnen: {0}", [webA(__t("Website der Gemeinde"))])}</li>`
    + `<li>${__t("Darin die Zone «{0}» suchen. Massgebend ist die Tabelle der Grundmasse: Ausnützungs- oder Überbauungsziffer, Höhen, Geschosszahl und Grenzabstände.", [esc(z0?.label || zoneName)])}</li>`
    + `<li>${__t("Werte bestätigen lassen: {0}", [webA(gName ? __t("Bauverwaltung {0}", [esc(gName)]) : __t("Bauverwaltung der Gemeinde"))])}</li></ol></div>` : '';
  const lead = ru
    ? __t("Das Grundstück Nr. {0} ({1}) liegt in der Zone «{2}». {3}", [esc(p.number || '–'), m2(p.area), esc(zoneName), pot?.gf != null ? __t("Mit der Ausnützungsziffer {0} ergibt das rund {1} anrechenbare Geschossfläche.", [dec(ru.az), m2(pot.gf)]) : pot?.footprint != null ? __t("Mit der Überbauungsziffer {0} darf rund {1} der Fläche überbaut werden.", [dec(ru.uez), m2(pot.footprint)]) : ''])
    : __t("Das Grundstück Nr. {0} ({1}) liegt in der Zone «{2}». Die Kennzahlen stehen im Bau- und Zonenreglement der Gemeinde (siehe unten).", [esc(p.number || '–'), m2(p.area), esc(zoneName)]);
  return __t("<h1 style=\"font-size:17pt\">Grundstück und Bauzone</h1><p class=\"lead2\">{0}</p>", [lead])
    + `<div class="tiles br">${tiles}</div>`
    + `<div class="brgrid"><div><h2>${__t("Bauvorschriften der Zone")}</h2>${table}${notesHtml}${baurechtDetail(r).length ? `<p class="note">${__t("Nutzung, Dach, Attika, Abstände zu Strassen, Parkierung und weitere Vorschriften: nächste Seite.")}</p>` : ''}<p class="${ru ? 'note' : 'brtext'}">${src}</p></div><div>${howto}${potBox}${vw}</div></div>`
    + zonesList
    + (more.length ? `<h2>${__t("Weitere Festlegungen auf dem Grundstück")}</h2><p>${more.map(esc).join(' · ')}</p>` : '')
    + (grund ? `<h2>${__t("Verbindliche Grundlagen")}</h2><ul class="docs">${grund}</ul>` : '')
    + `<p class="note">${__t("Angaben aus dem ÖREB-Kataster{0}. Verbindlich sind das Bau- und Zonenreglement, der Zonenplan der Gemeinde und der amtliche ÖREB-Auszug; vor Kauf oder Planung bei der Gemeinde bestätigen lassen.", [ru?.source && /Luzern/.test(ru.source) ? __t(" und dem harmonisierten Zonenplan des Kantons Luzern") : ''])}</p>`;
}

// Seiten fuer die Projektierung: Textvorschriften der Zone und allgemeine Bauvorschriften des Reglements.
// Die Seitenhoehe ist fest; lange Texte werden deshalb nach geschaetzter Hoehe auf mehrere Seiten verteilt.
function baurechtDetail(r) {
  const b = r.baurecht || {}, ru = b.rules, ag = ru?.allgemein || {};
  if (!ru) return [];
  const items = [];
  const add = (grp, k, v) => { if (v) items.push({ grp, k, v: String(v), h: Math.ceil(String(v).length / 82) * 4.45 + 4.6 }); };
  const Z = __t("Vorschriften der Zone"), A = __t("Allgemeine Bauvorschriften der Gemeinde");
  add(Z, __t("Zulässige Nutzung"), ru.nutzung); add(Z, __t("Dach (zonenspezifisch)"), ru.dach); add(Z, __t("Planungspflicht und Sonderbestimmungen"), ru.sonder);
  add(A, __t("Bauliche Dichte"), ag.dichte); add(A, __t("Attika und Dachgeschoss"), ag.attika); add(A, __t("Dachgestaltung"), ag.dachAllg);
  add(A, __t("Gebäudeabstand"), ag.gebaeudeabstand); add(A, __t("Strassenabstand und Baulinien"), ag.strassenabstand); add(A, __t("An- und Kleinbauten"), ag.anbauten);
  add(A, __t("Parkierung"), ag.parkierung); add(A, __t("Boni und Zuschläge"), ag.bonus); add(A, __t("Umgebung und Freiflächen"), ag.umgebung); add(A, __t("Messweise und Begriffe"), ag.messweise);
  if (!items.length) return [];
  const zoneName = ru.zone || b.parcel?.zones?.[0]?.label || '';
  const tail = `<h2>${__t("Vor der Projektierung prüfen")}</h2><ul class="docs chk">`
    + `<li>${__t("Baulinien, Gewässerraum, Waldabstand und überlagernde Festlegungen: amtlicher ÖREB-Auszug (Seite «Grundstück und Bauzone»).")}</li>`
    + `<li>${__t("Naturgefahren, Lärm und Altlasten: Kapitel dieses Berichts und Kataster der belasteten Standorte des Kantons.")}</li>`
    + `<li>${__t("Kantonales Baurecht (Abstände, Parkierung, Energie, Hindernisfreiheit) gilt zusätzlich zum Reglement der Gemeinde.")}</li>`
    + `<li>${__t("Erschliessung, Dienstbarkeiten und Baurechte: Grundbuchauszug.")}</li></ul>`
    + `<p class="note">${ru.auto ? __t("Automatisch aus dem Reglement gelesen und gekürzt wiedergegeben, in der Sprache des Reglements.") + ' ' : ''}${ag.erlass ? __t("Grundlage: {0}.", [esc(ag.erlass)]) + ' ' : ''}${__t("Verbindlich ist der Wortlaut des Reglements; vor der Eingabe bei der Bauverwaltung bestätigen lassen.")}</p>`;
  // nutzbare Hoehe je Seite in mm (A4 abzueglich Rand, Kopf, Titel, Fuss); Schluss (Pruefliste, Hinweis) braucht rund 52 mm
  const FIRST = 212, NEXT = 232, TAIL = 48, pages = []; let cur = [], used = 0, cap = FIRST, grp = null;
  const flush = () => { pages.push(cur); cur = []; used = 0; cap = NEXT; grp = null; };
  for (const it of items) { const need = it.h + (it.grp !== grp ? 11 : 0); if (used + need > cap && cur.length) flush(); if (it.grp !== grp) { used += 11; grp = it.grp; } cur.push(it); used += it.h; }
  const tailOwn = used + TAIL > cap; pages.push(cur);
  const body = list => { let g = null, h = ''; for (const it of list) { if (it.grp !== g) { h += `${g ? '</tbody></table>' : ''}<h2>${it.grp}</h2><table class="kv txt"><tbody>`; g = it.grp; } h += `<tr><td>${esc(it.k)}</td><td>${esc(it.v)}</td></tr>`; } return h + (g ? '</tbody></table>' : ''); };
  const out = pages.map((list, i) => (i === 0
    ? __t("<h1 style=\"font-size:17pt\">Bauvorschriften für die Planung</h1><p class=\"lead2\">Was das Reglement über die Kennzahlen hinaus für ein Projekt in der Zone «{0}» vorgibt.</p>", [esc(zoneName)])
    : `<h1 style="font-size:17pt">${__t("Bauvorschriften für die Planung (Fortsetzung)")}</h1>`) + body(list));
  if (tailOwn) out.push(`<h1 style="font-size:17pt">${__t("Bauvorschriften für die Planung (Fortsetzung)")}</h1>` + tail); else out[out.length - 1] += tail;
  return out;
}

// Plan der Parzelle mit Baufeld (Norden oben, Massstabsbalken, Seitenlaengen)
function baufeldSvg(ev) {
  const W = 640, H = 400, pad = 46, all = ev.parcel.flat();
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0])), minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
  const k = Math.min((W - 2 * pad) / (maxX - minX || 1), (H - 2 * pad) / (maxY - minY || 1));
  const ox = (W - (maxX - minX) * k) / 2, oy = (H - (maxY - minY) * k) / 2;
  const X = x => +(ox + (x - minX) * k).toFixed(1), Y = y => +(H - oy - (y - minY) * k).toFixed(1);
  const d = rings => rings.map(r => 'M' + r.map(p => `${X(p[0])},${Y(p[1])}`).join('L') + 'Z').join('');
  // Seitenlaengen der Parzelle (nur laengere Seiten, aussen beschriftet)
  const outer = ev.parcel[0] || [], diag = Math.hypot(maxX - minX, maxY - minY); let labels = '';
  const sgn = outer.reduce((a, p, i) => { const q = outer[(i + 1) % outer.length]; return a + (p[0] * q[1] - q[0] * p[1]); }, 0) >= 0 ? 1 : -1;
  outer.forEach((p, i) => { const q = outer[(i + 1) % outer.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < Math.max(3, diag * 0.12)) return;
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = sgn * (q[1] - p[1]) / len, ny = -sgn * (q[0] - p[0]) / len, off = 13 / k;
    let ang = -Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    const lx = X(mx + nx * off), ly = Y(my + ny * off);
    labels += `<text x="${lx}" y="${ly}" transform="rotate(${ang.toFixed(1)} ${lx} ${ly})" text-anchor="middle" dominant-baseline="middle" font-size="11" fill="#566270">${len.toFixed(1).replace('.', loc().startsWith('fr') || loc().startsWith('it') ? ',' : '.')} m</text>`; });
  const bar = [5, 10, 20, 50, 100].find(m => m * k >= 60) || 100;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Inter,Arial,sans-serif">`
    + `<path d="${d(ev.parcel)}" fill="${ev.zone ? '#e1e5ea' : '#f3f6f7'}" stroke="#16222b" stroke-width="1.6" fill-rule="evenodd"/>`
    + (ev.zone?.length ? `<path d="${d(ev.zone)}" fill="#f6f8f9" stroke="#8a94a0" stroke-width=".8" stroke-dasharray="2 2" fill-rule="evenodd"/>` : '')
    + (ev.field?.length ? (ev.fieldG?.length ? `<path d="${d(ev.field)}" fill="#0e5a63" fill-opacity=".16" stroke="#0e5a63" stroke-width="1.2" stroke-dasharray="5 3" fill-rule="evenodd"/>` : `<path d="${d(ev.field)}" fill="#0e5a63" fill-opacity=".34" stroke="#0e5a63" stroke-width="1.4" fill-rule="evenodd"/>`) : '')
    + (ev.fieldG?.length ? `<path d="${d(ev.fieldG)}" fill="#0e5a63" fill-opacity=".34" stroke="#0e5a63" stroke-width="1.4" fill-rule="evenodd"/>` : '')
    + labels
    + `<g transform="translate(${W - 34} 40)"><path d="M0,-22L7,6L0,1L-7,6Z" fill="#16222b"/><text y="22" text-anchor="middle" font-size="12" font-weight="700" fill="#16222b">N</text></g>`
    + `<g transform="translate(24 ${H - 20})"><path d="M0,0H${(bar * k).toFixed(1)}M0,-4V4M${(bar * k).toFixed(1)},-4V4" stroke="#16222b" stroke-width="1.4" fill="none"/><text x="${(bar * k / 2).toFixed(1)}" y="-7" text-anchor="middle" font-size="11" fill="#16222b">${bar} m</text></g></svg>`;
}
// Seite "Baufeld und Bauvolumen": was die Parzelle nach Abzug der Grenzabstaende geometrisch hergibt
function baufeldPage(r) {
  const b = r.baurecht || {}, ev = b.envelope, ru = b.rules; if (!ev || !ru || !ev.parcel?.length) return '';
  const m2 = v => `${n0(v)} m²`, dec = v => String(+(+v).toFixed(2)), pot = b.potential || {};
  const row = (k, v, s) => `<tr><td>${k}${s ? `<span class="s">${s}</span>` : ''}</td><td><b>${v}</b></td></tr>`;
  if (!ev.area) return __t("<h1 style=\"font-size:17pt\">Baufeld und Bauvolumen</h1><p class=\"lead2\">Nach Abzug des Grenzabstands von {0} m auf allen Seiten bleibt auf dieser Parzelle rechnerisch kein Baufeld. Ein Neubau ist nur mit Näherbaurecht, Grenzbau oder im Rahmen des Bestandes denkbar; das klärt die Bauverwaltung.</p>", [dec(ev.kA)])
    + `<div class="bfplan">${baufeldSvg(ev)}</div>`;
  const base = ev.areaG != null ? ev.areaG : ev.area, noRatio = ru.az == null && ru.gfz == null && ru.uez == null && ru.bmz == null;
  const rows = row(__t("Parzelle"), m2(ev.parcelArea), __t("Fläche aus der amtlichen Vermessung"))
    + (ev.zoneArea != null ? row(__t("davon in der Bauzone"), m2(ev.zoneArea), __t("nur dieser Teil ist überbaubar; der Grenzabstand gilt ab der Parzellengrenze")) : '')
    + row(__t("Baufeld mit kleinem Grenzabstand ({0} m) auf allen Seiten", [dec(ev.kA)]), m2(ev.area), ev.length ? __t("rund {0} × {1} m, {2} % der Parzelle{3}", [n0(ev.length), n0(ev.width), n0(100 * ev.area / ev.parcelArea), ev.parts > 1 ? __t(", in {0} Teilflächen", [ev.parts]) : '']) : '')
    + (ev.areaG != null ? row(__t("Baufeld mit grossem Grenzabstand ({0} m) auf einer Längsseite", [dec(ev.gA)]), m2(ev.areaG), __t("der grosse Grenzabstand gilt auf der Hauptwohnseite; gerechnet ist die günstigere Längsseite")) : '')
    + (ev.gf != null ? row(__t("Geschossfläche oberirdisch, Obergrenze"), m2(ev.gf), __t("{0} × {1} Vollgeschosse, Aussenmasse, ohne Attika- und Dachgeschoss", [m2(base), ev.geschosse])) : '')
    + (ev.volume != null ? row(__t("Hüllvolumen, Obergrenze"), `${n0(ev.volume)} m³`, __t("{0} × {1} m Fassaden- bzw. Gesamthöhe", [m2(base), dec(ev.hoehe)])) : '')
    + (pot.gf != null ? row(__t("Zum Vergleich: Geschossfläche nach Ausnützungsziffer"), m2(pot.gf), __t("massgebend ist der kleinere Wert")) : '')
    + (pot.gfGfz != null ? row(__t("Zum Vergleich: Geschossfläche nach Geschossflächenziffer"), m2(pot.gfGfz), __t("massgebend ist der kleinere Wert")) : '')
    + (pot.footprint != null ? row(__t("Zum Vergleich: Gebäudefläche nach Überbauungsziffer"), m2(pot.footprint), __t("massgebend ist der kleinere Wert")) : '');
  const lead = noRatio
    ? __t("Das Reglement kennt für diese Zone keine Nutzungsziffer. Was gebaut werden darf, ergibt sich aus der Form der Parzelle, den Grenzabständen und den zulässigen Höhen. Die Rechnung zeigt die geometrische Obergrenze.")
    : __t("Neben der Nutzungsziffer begrenzen die Grenzabstände, wo auf der Parzelle gebaut werden darf. Die Rechnung zeigt das Baufeld und die geometrische Obergrenze.");
  return __t("<h1 style=\"font-size:17pt\">Baufeld und Bauvolumen</h1><p class=\"lead2\">{0}</p>", [lead])
    + `<div class="bfplan">${baufeldSvg(ev)}<div class="bfleg"><span><i class="p"></i>${__t("Parzelle")}</span>${ev.zone?.length ? `<span><i class="z"></i>${__t("ausserhalb der Bauzone")}</span>` : ''}<span><i class="${ev.fieldG?.length ? 'k' : 'g'}"></i>${__t("Baufeld, kleiner Grenzabstand")}</span>${ev.fieldG?.length ? `<span><i class="g"></i>${__t("Baufeld, grosser Grenzabstand auf einer Längsseite")}</span>` : ''}</div></div>`
    + `<table class="kv bf"><tbody>${rows}</tbody></table>`
    + (ev.laengeMax ? `<p class="brtext">${__t("Das Baufeld ist rund {0} m lang, die zulässige Gebäudelänge beträgt {1} m. Die volle Fläche lässt sich nur mit mehreren Baukörpern und dem Gebäudeabstand dazwischen nutzen.", [n0(ev.length), dec(ev.laengeMax)])}</p>` : '')
    + `<p class="note">${__t("Geometrische Rechnung aus Parzellenform und Grenzabständen des Reglements. Nicht berücksichtigt sind Strassenabstand und Baulinien, Gebäudeabstand zu Nachbarbauten, bestehende Bauten, Näherbaurechte und Dienstbarkeiten, Gewässerraum und Waldabstand sowie Vorschriften zu Dach und Attika. Die Werte sind Obergrenzen für eine erste Einschätzung und ersetzen keine Projektstudie.")}</p>`;
}

function buildHtml(r) {
  setLang(r.lang || 'de');
  const wx = r.weather; const { P } = ctx(r), f = r.facts, t = r.sunTotals, k = r.key, hz = r.horizon, dirs = [__t("Norden"), __t("Nordosten"), __t("Osten"), __t("Südosten"), __t("Süden"), __t("Südwesten"), __t("Westen"), __t("Nordwesten")];
  const dir = az => dirs[Math.round(az / 45) % 8];
  const pages = [];
  // Titel
  pages.push(P(null, __t("<div class=\"top\"><div class=\"brandrow\">{0}<div class=\"k\">{1}STANDORTANALYSE</div></div><h1>{2}</h1><div class=\"t\">BESONNUNG · LÄRM · ANBINDUNG · QUARTIER · STRAHLUNGSQUELLEN · GEFAHREN · PROJEKTE</div>{3}</div>\n    <div class=\"mapwrap\">{4}</div>\n    <div class=\"stats\"><div class=\"st\"><div class=\"l\">Sonnenreichster Tag</div><div class=\"v\">{5}</div><div class=\"s\">{6}, {7}–{8}</div></div>\n    <div class=\"st\"><div class=\"l\">Sonnenärmster Tag</div><div class=\"v\">{9}</div><div class=\"s\">{10}, {11}–{12}</div></div>\n    <div class=\"st\"><div class=\"l\">{13}</div><div class=\"v\">{14}</div><div class=\"s\">{15}</div></div>\n    <div class=\"st sm\"><div class=\"l\">Koordinaten (WGS84)</div><div class=\"v\">{16}° N, {17}° E</div></div><div class=\"st sm\"><div class=\"l\">Höhe</div><div class=\"v\">{18} m ü. M., {19}</div></div><div class=\"st sm\"><div class=\"l\">Berichtsdatum</div><div class=\"v\">{20}</div></div></div><div class=\"cvs\"><div class=\"l\">Lagebild in sieben Themen</div>{21}</div>", [r.wl ? '' : LOGO_WHITE, r.wl ? `${esc(r.wl.name.toUpperCase())} · ` : '', esc(r.label).replace(/,\s*/, ',<br>'), r.wl ? `<div class="wlcover">${r.wl.logo ? `<img src="${esc(r.wl.logo)}" alt="">` : ''}<div>${esc(r.wl.name)}</div>${r.wl.contact ? `<div>${esc(r.wl.contact)}</div>` : ''}${r.wl.ref ? __t("<div>Referenz: {0}</div>", [esc(r.wl.ref)]) : ''}</div>` : '', map(r, 'ch.kantone.cadastralwebmap-farbe', 220, 'swisstopo', { base: 'ch.swisstopo.swissimage', noLegend: true }).replace(/<div class="src">.*?<\/div>$/s, '').replace('class="fig"', 'class="fig" style="margin:0;border:0"'), D(k.best.all), fmtDate(k.best.doy), T(k.best.aRise), T(k.best.aSet), D(k.worst.all), fmtDate(k.worst.doy), T(k.worst.aRise), T(k.worst.aSet), r.weather ? __t("Sonnenschein pro Jahr") : __t("Direkte Sonne pro Jahr"), r.weather ? n0(t.expectedH) + ' h' : n0(t.allH) + ' h', sunBench(r) ? __t("<b>{0}</b>: {1} % einer freien Lage ({2} h, Station {3})", [sunBench(r).label, sunBench(r).pct, n0(r.weather.yearH), esc(r.weather.station.name)]) : r.weather ? __t("zu erwarten, mit Gelände und Wetter") : __t("möglich bei klarem Himmel (Wetterdaten nicht geladen)"), r.lat.toFixed(5), r.lon.toFixed(5), n0(r.alt), esc(I18N.floorName(r.floor, getLang())), fdate(r.createdAt), strip(r)]), 'cover'));
  // Auf einen Blick: Fazit, sieben Themen nach Wichtigkeit, naechste Schritte
  { const g = glance(r);
    pages.push(P(__t("Auf einen Blick"), __t("<h1 style=\"font-size:17pt\">Auf einen Blick</h1><p class=\"lead2\">{0}</p>{1}\n      <h2 style=\"margin-top:4mm\">Nächste Schritte</h2><ol class=\"steps\">{2}</ol>\n", [esc(g.lead), g.rows, nextSteps(r).map(x => `<li>${x}</li>`).join('')]))); }
  // Grundstueck und Bauzone (eigene Seite direkt nach der Zusammenfassung)
  pages.push(P(__t("Grundstück und Bauzone"), baurechtPage(r)));
  for (const d of baurechtDetail(r)) pages.push(P(__t("Grundstück und Bauzone"), d));
  { const d = baufeldPage(r); if (d) pages.push(P(__t("Grundstück und Bauzone"), d)); }

  // 1 Besonnung
  const ch1 = __t("1  Besonnung");
  pages.push(P(ch1, __t("<p class=\"note\">Kapitel 1 von 7</p><h1>Besonnung</h1><div class=\"sub\">Sonne und Schatten über das ganze Jahr</div>\n    <p>Eine Besichtigung zeigt einen einzigen Moment. Dieses Kapitel rechnet die Sonne an Ihrer Adresse für jeden Tag des Jahres: wie hoch sie steigt, wann Berge und Hügel sie verdecken, was nahe Gebäude und Bäume zusätzlich wegnehmen und wie viel das Wetter im Mittel übrig lässt. Grundlage ist das digitale Höhenmodell swissALTI3D des Bundes.</p>\n    {0}\n    <h3>Inhalt</h3><ul><li>1.1–1.4 Horizont, Sonnenbahnen und Sonnenstand nach Uhrzeit</li><li>1.5–1.7 Nahe Objekte, Kreisdarstellung und Horizonttabelle</li><li>1.8–1.11 Tägliche Sonnenstunden, Anteil am Tageslicht, Sonnenauf- und -untergang</li><li>1.12–1.17 Einfluss des Wetters, solare Einstrahlung nach Monat und als Karte</li></ul>\n    <h3>So lesen Sie die Grafiken</h3><ul><li>Verläuft eine Sonnenbahn hinter dem Gelände, ist die Sonne zu dieser Zeit verdeckt.</li><li>Entscheidend ist der Winter. Die Norm EN 17037 verlangt in einem Hauptwohnraum mindestens 1.5 Stunden direkte Sonne an einem Tag zwischen 1. Februar und 21. März (3 Stunden gelten als mittel, 4 Stunden als hoch).</li><li>Geländeverluste sind dauerhaft. Gebäude und Bäume ändern sich; Bäume werden als undurchlässig gerechnet, der gezeigte Verlust ist deshalb eine obere Schätzung.</li><li>Der Wetteranteil ist ein langjähriges Mittel nahegelegener Stationen und schwankt von Jahr zu Jahr.</li></ul>\n    <h3>Ihr Standort in Kürze</h3><p class=\"you\">Der Geländehorizont erreicht {1}° Richtung {2}. Am 21. Dezember erscheint die Sonne um {3} statt um {4} und verschwindet um {5} statt um {6}. Am 21. Juni sind es {7} bis {8} (astronomisch {9} bis {10}). Übers Jahr erreichen {11} % des Tageslichts den Standort{12}.</p>\n    {13}", [sunBench(r) ? __t("<h3>Wie viel Sonne ist das?</h3>{0}", [sunBars(r)]) : '', hz.maxEl.toFixed(1), dir(hz.maxAz), T(k.dec21.tRise), T(k.dec21.rise), T(k.dec21.tSet), T(k.dec21.set), T(k.jun21.tRise), T(k.jun21.tSet), T(k.jun21.rise), T(k.jun21.set), Math.round(100 * t.terrainH / t.possibleH), hz.objectsAvailable ? __t(", mit nahen Objekten {0} %", [Math.round(100 * t.allH / t.possibleH)]) : '', hz.coverageGaps > 200 ? __t("<p class=\"note\">Hinweis: Ein Teil des Fernhorizonts liegt ausserhalb des Schweizer Höhenmodells und ist nicht berücksichtigt.</p>") : ''])));
  pages.push(P(ch1, sect('1.1', __t("Panorama des Geländes"), (hz.bands ? __t("Das Gelände rund um den Standort als gestaffelte Silhouetten: nahes Gelände dunkel, fernes hell.") : __t("Der Geländehorizont rund um den Standort.")) + __t(" Himmelsrichtungen bezogen auf geografisch Nord, Standpunkt ") + esc(I18N.floorName(r.floor, getLang())) + __t(" ({0} m über Boden).", [r.eyeH]), __t("Höchster Horizont: {0}° Richtung {1}.", [hz.maxEl.toFixed(1), dir(hz.maxAz)]), fig(ch.horizonChart(r)))
    + sect('1.2', __t("Horizont und Sonnenbahnen"), __t("Die Sonnenbahnen am 21. jedes Monats. Die oberste Linie ist der 21. Juni, die unterste der 21. Dezember."), __t("Am 21. Dezember steigt die Sonne um {0} über das Gelände (flacher Horizont: {1}), am 21. Juni um {2} ({3}).", [T(k.dec21.tRise), T(k.dec21.rise), T(k.jun21.tRise), T(k.jun21.rise)]), fig(ch.horizonChart(r, { paths: true })))));
  pages.push(P(ch1, sect('1.3', __t("Sonnenstand nach Uhrzeit"), __t("Jede Schleife zeigt, wo die Sonne zu einer festen Uhrzeit (Normalzeit) im Lauf des Jahres steht: oben im Juni, unten im Dezember. Liegt ein Teil der Schleife hinter dem Gelände, ist die Sonne zu dieser Uhrzeit in jener Jahreszeit verdeckt."), '', fig(ch.horizonChart(r, { analemma: true })))
    + sect('1.4', __t("Horizont der nahen Objekte"), __t("Gebäude, Bäume und Mauern im Umkreis von 100 m, aus dem Oberflächenmodell swissSURFACE3D (alles, was mindestens 3 m über dem Boden liegt). Das Gebäude am Standort selbst ist ausgenommen."), hz.objectsAvailable ? __t("Nahe Objekte erreichen bis {0}°.", [Math.max(...Object.values(hz.objects)).toFixed(1)]) : __t("Für diesen Standort konnten die Oberflächendaten nicht geladen werden; der Bericht rechnet nur mit dem Gelände."), hz.objectsAvailable ? fig(ch.objectsChart(r)) : '')));
  pages.push(P(ch1, sect('1.5', __t("Sonnenbahnen mit Gelände und nahen Objekten"), __t("Dieselbe Darstellung wie 1.2, ergänzt um die nahen Objekte (dunkel)."), __t("Am 21. Dezember erreicht Sie die Sonne von {0} bis {1} ({2}).", [T(k.dec21.aRise), T(k.dec21.aSet), D(k.dec21.all)]), fig(ch.horizonChart(r, { paths: true, objects: true })))
    + sect('1.6', __t("Sonnenstand nach Uhrzeit mit nahen Objekten"), __t("Dieselbe Darstellung wie 1.3, ergänzt um die nahen Objekte."), '', fig(ch.horizonChart(r, { analemma: true, objects: true })))));
  pages.push(P(ch1, sect('1.7', __t("Kreisdarstellung und Horizonttabelle"), __t("Blick senkrecht nach oben: Der äussere Kreis ist der Horizont, die Mitte der Zenit. Die Tabelle nennt den Höhenwinkel des Horizonts in 5°-Schritten (0° = Nord, 90° = Ost) und eignet sich als Horizont-Eingabe für Solarsimulationen."), '', `<div class="fig" style="width:118mm;margin-left:auto;margin-right:auto">${ch.polarChart(r)}</div>${horizonTable(r)}`)));
  pages.push(P(ch1, sect('1.8', __t("Tägliche Sonnenstunden"), __t("Maximal mögliche direkte Sonne pro Tag bei klarem Himmel."), __t("Bester Tag: {0} mit {1} ({2} % des Tageslichts). Schwächster Tag: {3} mit {4} ({5} %).", [fmtDate(k.best.doy), D(k.best.all), Math.round(100 * k.best.all / k.best.possible), fmtDate(k.worst.doy), D(k.worst.all), Math.round(100 * k.worst.all / k.worst.possible)]), fig(ch.dailyChart(r)))
    + sect('1.9', __t("Anteil des Tageslichts mit Sonne"), __t("Welcher Teil des Tageslichts den Standort Tag für Tag erreicht."), __t("Übers Jahr sind es {0} %.", [Math.round(100 * t.allH / t.possibleH)]), fig(ch.shareChart(r)))));
  pages.push(P(ch1, sect('1.10', __t("Sonnenaufgang und Sonnenuntergang am Standort"), __t("Die farbige Fläche sind die Stunden mit direkter Sonne; die grauen Ränder gehen nach dem astronomischen Sonnenaufgang und vor dem astronomischen Sonnenuntergang verloren."), __t("21. Juni: {0}–{1} statt {2}–{3}. 21. Dezember: {4}–{5} statt {6}–{7}.", [T(k.jun21.aRise), T(k.jun21.aSet), T(k.jun21.rise), T(k.jun21.set), T(k.dec21.aRise), T(k.dec21.aSet), T(k.dec21.rise), T(k.dec21.set)]), fig(ch.riseSetChart(r)))
    + sect('1.11', __t("Tabelle der täglichen Sonnenstunden"), __t("Stunden:Minuten direkte Sonne bei klarem Himmel. Je Monat links nur Gelände, rechts mit nahen Objekten."), '', dayTable(r, d => `<td>${hm(d.terrain)}</td><td>${hm(d.all)}</td>`))));
  pages.push(P(ch1, sect('1.12', __t("Tabelle Sonnenaufgang und -untergang"), __t("Erste und letzte direkte Sonne am Standort mit Gelände und nahen Objekten (Normalzeit). Je Monat links Aufgang, rechts Untergang."), '', dayTable(r, d => `<td>${T(d.aRise)}</td><td>${T(d.aSet)}</td>`))
    + (wx ? sect('1.13', __t("Einfluss des Wetters über ein Jahr"), __t("Grundlage ist die gemessene Sonnenscheindauer der nächstgelegenen Station des Klimamessnetzes von MeteoSchweiz: {0} ({1} m ü. M., {2} km entfernt), Norm {3}–{4}: {5} Stunden pro Jahr. Für jeden Monat wird der Anteil der gemessenen an der astronomisch möglichen Dauer auf die an Ihrem Standort sichtbare Sonne übertragen.", [esc(wx.station.name), n0(wx.station.alt), wx.station.distKm.toFixed(1), wx.period[0], wx.period[1], n0(wx.yearH)]), __t("Von {0} Stunden Tageslicht bleiben {1} Stunden Sonnenschein ({2} %). Liegt Ihr Standort deutlich höher oder tiefer als die Station, weicht der Nebelanteil ab.", [n0(t.possibleH), n0(t.expectedH), Math.round(100 * t.expectedH / t.possibleH)]), fig(ch.waterfallChart(r)))
      : sect('1.13', __t("Einfluss des Wetters"), __t("Die Messreihe der Sonnenscheindauer von MeteoSchweiz konnte bei der Erstellung nicht geladen werden. Der Bericht weist deshalb keine erwartete Sonnenscheindauer aus und zeigt nur die mögliche Sonne bei klarem Himmel."), '', ''))));
  const s30 = f.solar30, s90 = f.solar90;
  pages.push(P(ch1, (wx ? sect('1.14', __t("Einfluss des Wetters im Jahresverlauf"), __t("Dieselbe Rechnung Tag für Tag, mit dem Monatsanteil der Station ") + esc(wx.station.name) + __t(". Die Stufen an den Monatsgrenzen sind gewollt: Gerechnet wird mit Monatsnormen."), '', fig(ch.dailyChart(r, { weather: true }))) : '')
    + (s30?.year ? sect('1.15', __t("Solare Einstrahlung nach Monat"), __t("Globalstrahlung gemäss Bundesamt für Energie für die Rasterzelle Ihres Standorts, mit Wetter und Horizont: auf ein 30° geneigtes Süddach und auf eine senkrechte Südfassade."),
      __t("Dach: {0} kWh/m² pro Jahr, davon {1} im Winterhalbjahr.{2}{3}", [n0(s30.year), n0(s30.winter), s30.pv ? __t(" Eine Photovoltaikanlage liefert dort rund {0} kWh pro kWp und Jahr.", [n0(s30.pv)]) : '', s90?.year ? __t(" Fassade: {0} kWh/m², davon {1} im Winterhalbjahr.", [n0(s90.year), n0(s90.winter)]) : '']), fig(ch.solarChart(s30, s90?.monthly?.every(v => v != null) ? s90 : null))) : '')));
  pages.push(P(ch1, sect('1.16', __t("Karte: Einstrahlung auf ein Süddach (30°)"), __t("Theoretische Sonneneinstrahlung in kWh/m² pro Jahr auf eine südorientierte, 30° geneigte Fläche. Im Mittelland sind 1'200 bis 1'400 kWh/m² typisch, in den Bergen mehr."), s30?.year ? __t("Ihr Standort: {0} kWh/m² pro Jahr.", [n0(s30.year)]) : '', map(r, L.solar30, 1300, __t("Bundesamt für Energie, swisstopo, MeteoSchweiz")))
    + sect('1.17', __t("Karte: Einstrahlung auf eine Südfassade (90°)"), __t("Dieselbe Grösse für eine senkrechte, südorientierte Fläche. Im Winter fängt eine Fassade etwa so viel ein wie ein 30°-Dach."), s90?.year ? __t("Ihr Standort: {0} kWh/m² pro Jahr.", [n0(s90.year)]) : '', map(r, L.solar90, 1300, __t("Bundesamt für Energie, swisstopo, MeteoSchweiz")))));

  // 2 Lärm
  const ch2 = __t("2  Lärm"), lim = (v, plan, igw) => v == null ? __t("unter 40 dB, ruhig nach Schweizer Massstäben") : v < plan ? __t("unter dem Planungswert von {0} dB", [plan]) : v < igw ? __t("über dem Planungswert von {0} dB, unter dem Immissionsgrenzwert von {1} dB", [plan, igw]) : __t("über dem Immissionsgrenzwert von {0} dB", [igw]);
  pages.push(P(ch2, __t("<p class=\"note\">Kapitel 2 von 7</p><h1>Lärm</h1><div class=\"sub\">Strasse, Bahn und Flugverkehr, Tag und Nacht</div>\n    <p>Lärm lässt sich nach dem Einzug kaum mehr ändern, und eine Besichtigung am Wochenende sagt wenig über den Werktagsverkehr. Die Karten zeigen den modellierten Aussenlärm aus den Lärmdaten des Bundes.</p>\n    <h3>Einordnung</h3><ul><li>Lärmschutz-Verordnung, Wohnzonen (Empfindlichkeitsstufe II): Planungswerte 55 dB(A) am Tag und 45 dB(A) in der Nacht, Immissionsgrenzwerte 60 und 50 dB(A). Die amtliche Beurteilung nimmt die Behörde für das einzelne Gebäude vor.</li><li>40 dB entsprechen einem ruhigen Schlafzimmer, 60 dB einem Gespräch, 70 dB einer stark befahrenen Strasse. 10 dB mehr wirken etwa doppelt so laut.</li><li>Tag und Nacht vergleichen: Entlang von Bahnlinien mit Güterverkehr ist die Nacht oft das Problem.</li><li>Die Fluglärmkarten erfassen Zivilflugplätze mit Lärmbelastungskataster; Helikopter- und Militärflugplätze fehlen.</li></ul>", [])));
  pages.push(P(ch2, sect('2.1', __t("Strassenverkehrslärm am Tag"), __t("Modellierter Beurteilungspegel 06–22 Uhr."), __t("Ihr Standort: {0}, {1}.", [f.roadDay.text, lim(f.roadDay.value, 55, 60)]), map(r, L.roadDay, 1300, __t("Bundesamt für Umwelt, swisstopo")))
    + sect('2.2', __t("Strassenverkehrslärm in der Nacht"), __t("Modellierter Beurteilungspegel 22–06 Uhr."), __t("Ihr Standort: {0}, {1}.", [f.roadNight.text, lim(f.roadNight.value, 45, 50)]), map(r, L.roadNight, 1300, __t("Bundesamt für Umwelt, swisstopo")))));
  pages.push(P(ch2, sect('2.3', __t("Eisenbahnlärm am Tag"), __t("Berechnet für das Normalspurnetz und weitere erfasste Bahnen."), __t("Ihr Standort: {0}, {1}.", [f.railDay.text, lim(f.railDay.value, 55, 60)]), map(r, L.railDay, 1300, __t("Bundesamt für Umwelt, swisstopo")))
    + sect('2.4', __t("Eisenbahnlärm in der Nacht"), __t("Nachts gilt für Wohnzonen ein Immissionsgrenzwert von 50 dB."), __t("Ihr Standort: {0}, {1}.", [f.railNight.text, lim(f.railNight.value, 45, 50)]), map(r, L.railNight, 1300, __t("Bundesamt für Umwelt, swisstopo")))));
  pages.push(P(ch2, sect('2.5', __t("Fluglärm der grossen Zivilflugplätze"), __t("Lärmkurven für Klein- und Grossflugzeuge."), f.airBig ? __t("Ihr Standort liegt innerhalb einer Lärmkurve.") : __t("Ihr Standort: keine Fluglärmkurve am Punkt."), map(r, L.airBig, 8000, __t("Bundesamt für Zivilluftfahrt")))
    + sect('2.6', __t("Kleinflugzeug-Lärm kleinerer Flugplätze"), __t("Lärmkurven der Regionalflugplätze und Flugfelder mit Kataster."), f.airSmall ? __t("Ihr Standort liegt innerhalb einer Lärmkurve.") : __t("Ihr Standort: keine Fluglärmkurve am Punkt."), map(r, L.airSmall, 8000, __t("Bundesamt für Zivilluftfahrt")))));

  // 3 Anbindung
  const ch3 = __t("3  Anbindung");
  pages.push(P(ch3, __t("<p class=\"note\">Kapitel 3 von 7</p><h1>Anbindung</h1><div class=\"sub\">Pendeln, öffentlicher Verkehr, Mobilfunk und Internet</div>\n    <p>Ob ein Zuhause für Arbeitsweg, Familienalltag und Homeoffice taugt, entscheidet sich an Reisezeiten und Netzen. Dieses Kapitel zeigt beides.</p>\n    <h3>Einordnung</h3><ul><li>Reisezeiten gelten zu den nächsten grossen Zentren gemäss Verkehrsmodell des Bundes, nicht zu Ihrem Arbeitsort. Den eigenen Weg prüfen Sie am besten im Fahrplan zur gewünschten Zeit.</li><li>ÖV-Güteklasse A bedeutet ein sehr dichtes Angebot, D ein Grundangebot (etwa ein Bus pro Stunde). Ausserhalb der Klassen besteht keine oder nur marginale Erschliessung.</li><li>Mobilfunkkarten zeigen die erwartete Abdeckung im Freien; im Gebäude ist der Empfang schwächer.</li><li>Bei Kabel und Glasfaser zählt die Verfügbarkeit am Gebäude. Fragen Sie den Anbieter für die genaue Adresse.</li></ul>", [])));
  pages.push(P(ch3, sect('3.1', __t("Reisezeit mit dem Auto"), __t("Reisezeit auf der Strasse zu den Zentren."), f.carMin != null ? __t("Ihr Standort: {0} Minuten.", [n0(f.carMin)]) : '', map(r, L.reachCar, 40000, __t("Nationales Personenverkehrsmodell (UVEK), swisstopo")))
    + sect('3.2', __t("Reisezeit mit dem öffentlichen Verkehr"), __t("Reisezeit mit Bahn und Bus zu den Zentren."), f.ptMin != null ? __t("Ihr Standort: {0} Minuten.", [n0(f.ptMin)]) : '', map(r, L.reachPt, 40000, __t("Nationales Personenverkehrsmodell (UVEK), swisstopo")))));
  pages.push(P(ch3, sect('3.3', __t("Haltestellen"), __t("300 m (rund vier Gehminuten) gelten als gängiger Richtwert für gute Erreichbarkeit."), f.stop ? __t("Nächste Haltestelle: {0}{1}, {2} m Luftlinie (rund {3} Min. zu Fuss).", [esc(f.stop.name), f.stop.mode ? ` (${esc(f.stop.mode)})` : '', n0(f.stop.dist), Math.max(1, Math.round(f.stop.dist / 80))]) : __t("Keine Haltestelle im Umkreis von 3 km gefunden."), map(r, L.stops, 2600, __t("swisstopo, Bundesamt für Verkehr")))
    + sect('3.4', __t("ÖV-Güteklassen"), __t("Erschliessungsqualität aus den Fahrplänen, Klasse A bis D."), f.ptClass ? __t("Ihr Standort: Klasse {0}.", [esc(f.ptClass)]) : __t("Ihr Standort liegt ausserhalb der Güteklassen."), map(r, L.ptClass, 2600, __t("Bundesamt für Raumentwicklung")))));
  pages.push(P(ch3, sect('3.5', __t("4G-Abdeckung"), __t("Anzahl Betreiber mit erwarteter 4G-Abdeckung im Freien."), f.g4 ? __t("Ihr Standort: {0}.", [f.g4]) : '', map(r, L.mobile4g, 8000, __t("Bakom, swisstopo")))
    + sect('3.6', __t("5G-Abdeckung"), __t("Anzahl Betreiber mit erwarteter 5G-Abdeckung im Freien."), f.g5 ? __t("Ihr Standort: {0}.", [f.g5]) : '', map(r, L.mobile5g, 8000, __t("Bakom, swisstopo")))));
  pages.push(P(ch3, sect('3.7', __t("Koaxialkabel"), __t("Anteil der Gebäude in der Umgebung mit Kabelanschluss."), f.coax ? __t("Ihre Umgebung: {0} der Gebäude.", [f.coax]) : __t("Für diese Rasterzelle liegt keine Angabe vor."), map(r, L.coax, 2600, __t("Bakom, swisstopo")))
    + sect('3.8', __t("Glasfaser"), __t("Anteil der Gebäude in der Umgebung mit Glasfaser bis mindestens zum Gebäude."), f.fibre ? __t("Ihre Umgebung: {0} der Gebäude.", [f.fibre]) : __t("Für diese Rasterzelle liegt keine Angabe vor."), map(r, L.fibre, 2600, __t("Bakom, swisstopo")))));

  // 4 Quartier
  const ch4 = __t("4  Quartier"), b = f.building;
  pages.push(P(ch4, __t("<p class=\"note\">Kapitel 4 von 7</p><h1>Quartier</h1><div class=\"sub\">Bauzonen, Schutzobjekte, Bevölkerungsdichte und Unfälle</div>\n    <p>Was am Standort und daneben gebaut werden darf, bestimmt die Zone. Ob eine Aussicht bleibt, hängt von den Nachbarparzellen ab.</p>\n    <h3>Einordnung</h3><ul><li>Die harmonisierten Bauzonen zeigen die Nutzungsart, nicht Gebäudehöhen oder Dichte. Verbindlich sind Zonenplan und Bauordnung der Gemeinde.</li><li>Ein Eintrag in einem Bundesinventar (BLN, ISOS, KGS) ist ein Hinweis, kein Verbot. Er kann An- und Umbauten, Solaranlagen oder Neubauten einschränken; fragen Sie die Gemeinde.</li><li>Bevölkerungsdichte: Dorfzentren liegen oft bei 20 bis 50 Personen pro Hektare, dichte Stadtquartiere über 100.</li><li>Die Unfallkarte zeigt eine Anzahl, keine Rate: Eine stark befahrene Strasse hat mehr Unfälle als eine ruhige.</li></ul>", [])));
  pages.push(P(ch4, sect('4.1', __t("Bauzonen"), __t("Harmonisierte Bauzonen der Schweiz."), __t("Ihr Standort: {0}.{1}", [f.zone ? esc(__t(f.zone)) : __t("ausserhalb der Bauzonen"), b ? __t(" Gebäude gemäss eidg. Gebäude- und Wohnungsregister (Stand {0}): {1}.", [esc(b.stand || '–'), esc([b.address, b.type && __t(b.type), b.year && __t("Baujahr {0}", [b.year]), b.floors && __t("{0} Geschosse", [b.floors]), b.flats && (b.flats > 1 ? __t('{0} Wohnungen', [b.flats]) : __t('{0} Wohnung', [b.flats])), b.footprint && __t("Gebäudefläche {0} m²", [b.footprint]), b.flatArea && __t("Wohnfläche {0} m²", [b.flatArea]), b.rooms && __t("{0} Zimmer", [b.rooms]), b.heating && __t("Heizung: {0}", [[b.generator, b.heating].filter(Boolean).map(x => __t(x)).join(', ')]), b.parcel && __t("Parzelle {0}", [b.parcel]), b.egid && `EGID ${b.egid}`].filter(Boolean).join('; '))]) : '']), map(r, L.zones, 8000, __t("Bundesamt für Raumentwicklung")))
    + sect('4.2', __t("Schutzgebiete und Schutzobjekte"), __t("Landschaften von nationaler Bedeutung (BLN). Ortsbilder (ISOS) und Kulturgüter (KGS) sind im Text ausgewiesen."), [f.bln ? __t("Im BLN-Gebiet{0}{1}{2}.", [f.bln.nr ? ` ${f.bln.nr}` : '', f.bln.name ? ` «${esc(f.bln.name)}»` : '', f.bln.part ? __t(", Teilraum {0}", [esc(f.bln.part)]) : '']) : __t("Nicht in einem BLN-Gebiet."), __t("ISOS-Einträge im Umkreis von 300 m: {0}. KGS-Objekte im Umkreis von 300 m: {1}.", [f.isos, f.kgs])].join(' '), map(r, L.bln, 1300, __t("Bundesamt für Umwelt")))));
  pages.push(P(ch4, sect('4.3', __t("Bevölkerungsdichte"), __t("Einwohner pro Hektare gemäss Bevölkerungsstatistik."), __t("Ihr Standort: {0} {1} pro Hektare{2}.", [f.pop != null ? n0(f.pop) : __t("weniger als 1"), f.pop === 1 ? __t("Person") : __t("Personen"), f.popYear ? ` (${f.popYear})` : '']), map(r, L.population, 8000, __t("Bundesamt für Statistik")))
    + sect('4.4', __t("Strassenverkehrsunfälle mit Personenschaden"), __t("Jedes Symbol ist ein Unfall mit Personenschaden seit 2011 (ASTRA); Positionen sind anonymisiert."), __t("Im Umkreis von 200 m: {0} seit {1}, davon {2} mit Schwerverletzten oder Todesopfern (seit 2011 insgesamt {3}).", [f.acc.recent, f.acc.since, f.acc.severe, f.acc.total]), map(r, L.accidents, 700, __t("Bundesamt für Strassen")))));

  // 5 Strahlungsquellen
  const ch5 = __t("5  Strahlungsquellen");
  pages.push(P(ch5, __t("<p class=\"note\">Kapitel 5 von 7</p><h1>Strahlungsquellen</h1><div class=\"sub\">Antennen, Sender, Hochspannung und Kernanlagen</div>\n    <p>Die Karten zeigen Standorte von Anlagen, nicht Feldstärken, und sagen nichts über gesundheitliche Wirkungen aus.</p>\n    <h3>Einordnung</h3><ul><li>An Orten mit empfindlicher Nutzung (Wohnungen, Schulen) gelten Anlagegrenzwerte von 4 bis 6 V/m für Mobilfunk und 1 µT für Hochspannungsleitungen.</li><li>Die Feldstärke nimmt mit der Distanz rasch ab; Höhe und Senderichtung zählen ebenfalls. Das Standortdatenblatt einer Antenne erhalten Sie beim kantonalen Amt für Umwelt.</li><li>Notfallschutzzonen um Kernkraftwerke zeigen, wo die Behörden Schutzmassnahmen planen; sie sind keine Risikobewertung.</li></ul>", [])));
  pages.push(P(ch5, sect('5.1', __t("Mobilfunkanlagen"), __t("Standorte der Mobilfunkantennen."), f.antenna ? __t("Nächste Antenne: {0} m{1}.", [n0(f.antenna.dist), f.antenna.tech ? ` (${esc(f.antenna.tech)}${f.antenna.power ? __t(", Leistungsklasse {0}", [esc(powerTxt(f.antenna.power))]) : ''})` : '']) : __t("Keine Antenne im Umkreis von 6 km gefunden."), map(r, L.antennas, 2600, __t("Bundesamt für Kommunikation")))
    + sect('5.2', __t("Radio- und Fernsehsender"), __t("Standorte der Rundfunksender (UKW, DAB, TV)."), f.broadcast ? __t("Nächster Sender{0}: {1} km.", [f.broadcast.name ? ` (${esc(f.broadcast.name)})` : '', (f.broadcast.dist / 1000).toFixed(1)]) : __t("Kein Sender im Umkreis von 30 km gefunden."), map(r, L.broadcast, 8000, __t("Bundesamt für Kommunikation")))));
  pages.push(P(ch5, sect('5.3', __t("Hochspannungsanlagen"), __t("Leitungen, Unterwerke und Transformatorenstationen über 36 kV."), f.power ? __t("Nächste Anlage: {0} m{1}.", [n0(f.power.dist), f.power.kv || f.power.kind ? ` (${esc([f.power.kind, f.power.kv].filter(Boolean).join(', '))})` : '']) : __t("Keine Anlage im Umkreis von 8 km gefunden."), map(r, L.power, 2600, __t("Bundesamt für Energie")))
    + sect('5.4', __t("Notfallschutzzonen um Kernkraftwerke"), __t("Zone 1 reicht etwa 3 bis 5 km, Zone 2 etwa 20 km."), f.nuclear ? __t("Ihr Standort liegt in einer Notfallschutzzone ({0}).", [esc(f.nuclear)]) : __t("Ihr Standort liegt ausserhalb der Notfallschutzzonen."), map(r, L.nuclear, 40000, __t("Eidgenössisches Nuklearsicherheitsinspektorat ENSI")))));

  // 6 Gefahren
  const ch6 = __t("6  Gefahren");
  pages.push(P(ch6, __t("<p class=\"note\">Kapitel 6 von 7</p><h1>Gefahren</h1><div class=\"sub\">Erdbeben, Radon, Lawinen, Hangmuren und Wasser</div>\n    <p>Dies sind nationale Übersichtskarten, keine parzellenscharfen Gefahrenkarten. Sie zeigen, wo Fragen angebracht sind. Massgebend ist die Gefahrenkarte von Kanton oder Gemeinde.</p>\n    <h3>Einordnung</h3><ul><li>Erdbebenzonen nach SIA 261 reichen von 1a bis 3b. Erdbebenschäden deckt die Gebäudeversicherung in der Regel nicht.</li><li>Radon: Referenzwert 300 Bq/m³. Die Karte zeigt die Wahrscheinlichkeit einer Überschreitung; Gewissheit gibt nur eine Messung im Gebäude.</li><li>Kantonale Gefahrenkarten kennen rote (Bauverbot), blaue (Bauen mit Auflagen) und gelbe (Hinweis) Zonen. Betrachten Sie auch den Hang oberhalb des Standorts.</li><li>Oberflächenabfluss zeigt, wo sich Regenwasser bei Starkregen sammelt; Aquaprotect zeigt grob die Flächen eines 100-jährlichen Hochwassers ohne Schutzbauten.</li></ul>", [])));
  pages.push(P(ch6, sect('6.1', __t("Erdbebenzone (SIA 261)"), __t("Zonen nach der maximal zu erwartenden Bodenbeschleunigung."), f.quake ? __t("Ihr Standort: {0}{1}.", [esc(f.quake), /2/.test(f.quake) ? __t(" – mittlere Gefährdung") : /1/.test(f.quake) ? __t(" – geringe Gefährdung") : __t(" – erhöhte Gefährdung")]) : '', map(r, L.quake, 40000, __t("Bundesamt für Umwelt")))
    + sect('6.2', __t("Radonpotenzial"), __t("Wahrscheinlichkeit, dass der Referenzwert von 300 Bq/m³ in einem Gebäude überschritten wird."), f.radon != null ? __t("Ihr Standort: {0} %.{1}", [n0(f.radon), f.radon > 10 ? __t(" Eine Messung über einige Wintermonate ist ratsam.") : '']) : '', map(r, L.radon, 40000, __t("Bundesamt für Gesundheit")))));
  pages.push(P(ch6, sect('6.3', __t("Lawinen"), __t("Lawinenpotenzial gemäss SilvaProtect-CH."), f.avalanche ? __t("Ihr Standort liegt in einer markierten Fläche.") : __t("Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt)."), map(r, L.avalanche, 2600, __t("Bundesamt für Umwelt")))
    + sect('6.4', __t("Hangmuren"), __t("Hangmurenpotenzial gemäss SilvaProtect-CH: schnell fliessende Gemische aus Erde und Wasser an offenen Hängen."), f.debris ? __t("Ihr Standort liegt in einer markierten Prozessfläche (Rasterzelle am Adresspunkt). Prüfen Sie die kantonale Gefahrenkarte.") : __t("Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt)."), map(r, L.debris, 2600, __t("Bundesamt für Umwelt")))));
  pages.push(P(ch6, sect('6.5', __t("Oberflächenabfluss bei Starkregen"), __t("Wo sich Regenwasser bei einem seltenen Starkregen über den Boden ausbreitet."), f.runoff ? __t("Ihr Standort: am Adresspunkt ist Oberflächenabfluss ausgewiesen. Die Karte zeigt die Wassertiefe.") : __t("Ihr Standort: am Adresspunkt nicht markiert. Beachten Sie auf der Karte die Flächen unmittelbar daneben."), map(r, L.runoff, 700, __t("Bundesamt für Umwelt")))
    + sect('6.6', __t("Überschwemmung durch Flüsse und Seen"), __t("Aquaprotect: grobe Übersicht eines 100-jährlichen Hochwassers ohne Hochwasserschutz."), f.flood ? __t("Ihr Standort liegt in einer markierten Fläche.") : __t("Ihr Standort: nicht markiert (Rasterzelle am Adresspunkt)."), map(r, L.flood, 2600, __t("Bundesamt für Umwelt")))));

  // 7 Planungen und Projekte
  projChapter(r, P, map).forEach(x => pages.push(x));

  // Anhang: alle Kennzahlen fuer Fachleute
  pages.push(P(__t("Anhang: alle Kennzahlen"), __t("<h1 style=\"font-size:17pt\">Alle Kennzahlen</h1><p>Die Werte der sieben Kapitel in einer Übersicht, zum Vergleich mehrerer Objekte. Markiert ist, was einen genaueren Blick verdient.</p>{0}", [summary(r, 0, 4)])));
  pages.push(P(__t("Anhang: alle Kennzahlen"), summary(r, 4, 7)));

  // Datenprotokoll
  dataLog(r).forEach((tbl, i) => pages.push(P(__t("Datenprotokoll"), (i === 0 ? __t("<h1 style=\"font-size:17pt\">Datenprotokoll</h1><p>Jede Kennzahl dieses Berichts mit ihrem Rohwert, dem Datensatz und der Abfrage, aus der sie stammt. Der Datensatzname ist mit der ausgeführten Abfrage verlinkt; wer sie erneut aufruft, erhält den aktuellen Wert der Quelle. Abgeleitete Grössen (Sonnenstunden, Distanzen, Lärmklassen) werden aus diesen Rohwerten nach der unter «Grundlagen» beschriebenen Methode gerechnet. Insgesamt {0} Abfragen.</p>", [(r.audit || []).reduce((a, e) => a + (e.count || 1), 0)]) : '') + tbl
    + (i > 0 && cfg.mockGeo ? __t("<p class=\"note\" style=\"margin-top:3mm\">Dieser Bericht wurde im Offline-Betrieb aus aufgezeichneten Antworten erstellt. Kartenbilder, Oberflächenmodell und Distanzbänder des Panoramas sind darin nicht enthalten und werden nicht ersetzt.</p>") : ''))));

  // Grundlagen
  pages.push(P(__t("Grundlagen und Nutzungshinweise"), __t("<div class=\"legal\"><h3 style=\"margin-top:0\">Methode</h3>\n    <p>Geländehorizont: {0} Höhenprofile aus swissALTI3D in {1}°-Schritten{2}; zwischen den Richtungen wird linear interpoliert. Jenseits der Landesgrenze liegen keine Daten vor. Nahe Objekte: swissSURFACE3D minus swissALTI3D im Umkreis von 100 m, ab 3 m Höhe{3}. Sonnenstand: NOAA-Algorithmus im 2-Minuten-Raster für das Jahr 2027, alle Zeiten in Normalzeit (MEZ). Wetter: {4}. Sachdaten: Wert der Rasterzelle beziehungsweise des Objekts am Adresspunkt; Suchradien sind im Datenprotokoll angegeben.</p>\n    <h3>Datenquellen</h3><p>Bundesamt für Landestopografie swisstopo, Bundesamt für Umwelt, Bundesamt für Energie, Bundesamt für Kommunikation, Bundesamt für Raumentwicklung, Bundesamt für Verkehr, Bundesamt für Zivilluftfahrt, Bundesamt für Strassen, Bundesamt für Statistik, Bundesamt für Gesundheit, ENSI, MeteoSchweiz. Karten und Sachdaten über die Geodienste der Bundesgeodaten-Infrastruktur (geo.admin.ch). © Daten: swisstopo und genannte Bundesstellen.</p>\n    <h3>Grenzen des Berichts</h3><p>Der Bericht ist eine automatisch erstellte, modellbasierte Schätzung zur allgemeinen Information. Er ist kein Gutachten, keine Vermessung und keine bau-, umwelt-, rechts-, steuer- oder anlagebezogene Beratung und ersetzt weder eine Besichtigung noch die Auskunft von Gemeinde, Kanton oder Fachpersonen. Geplante Bauten, Veränderungen der Umgebung nach dem Datenstand, Mikroklima und das tatsächliche Wetter sind nicht berücksichtigt. Er darf nicht alleinige Grundlage für Kauf, Miete, Bau oder Finanzierung sein.</p>\n    <h3>Gewähr und Haftung</h3><p>{5} prüft die Daten Dritter nicht und übernimmt keine Gewähr für deren Richtigkeit, Vollständigkeit oder Aktualität. Die Haftung ist, soweit gesetzlich zulässig, ausgeschlossen. Es gelten die Allgemeinen Geschäftsbedingungen auf {6}.</p>\n    <h3>Nutzung</h3><p>{7}Der Bericht ist für den eigenen Gebrauch bestimmt und darf unverändert an Beratende, Kreditgeber und Vertragspartner zum betreffenden Standort weitergegeben werden. Kontakt: {8}.</p></div>", [hz.profiles, hz.step, hz.recorded ? __t(" (aufgezeichnete Messung: {0})", [esc(hz.detail || '')]) : __t(" bis 50 km, mit Erdkrümmung und Standardrefraktion"), hz.objectsAvailable ? '' : __t(" (für diesen Bericht nicht geladen)"), wx ? __t("gemessene Monatssummen der Sonnenscheindauer {0}–{1} der Station {2} (MeteoSchweiz, NBCN), geteilt durch die astronomisch mögliche Dauer am Stationsort", [wx.period[0], wx.period[1], esc(wx.station.name)]) : __t("nicht geladen"), esc(cfg.company), esc(cfg.brandDomain), r.wl ? __t("Erweiterte Lizenz für {0}: Der Bericht, seine Grafiken und Karten dürfen in eigenen Dokumenten, Verkaufsunterlagen, Inseraten und Schätzungen verwendet und an Kundinnen und Kunden weitergegeben werden. Ein Weiterverkauf als eigenständiges Produkt ist ausgeschlossen. ", [esc(r.wl.name)]) : '', esc(cfg.supportEmail)])));

  const html = `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${esc(cfg.brand)} – ${esc(r.label)}</title><style>${CSS}</style></head><body>${pages.join('')}</body></html>`;
  return r.wl?.theme ? require('./wltheme').apply(html, r.wl.theme) : html;
}
module.exports = { buildHtml, LOGO_WHITE };
