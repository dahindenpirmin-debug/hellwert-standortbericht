'use strict';
// Nachbarschaftsbericht und Baualarm: was rund um eine Adresse gebaut wird oder geplant ist.
// Quelle der Bauvorhaben ist das eidg. Gebaeude- und Wohnungsregister (GWR, taeglich nachgefuehrt): Gebaeude mit Status
// projektiert (Baugesuch erfasst), bewilligt oder im Bau. Dazu die Planungen des Bundes und der Netzbetreiber (lib/projects.js).
// Der Bericht richtet Kernaussagen und naechste Schritte nach dem Zweck des Kunden aus (Kauf, Eigentum, Verkauf).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config'), geo = require('./geo');

const LAYER = 'ch.bfs.gebaeude_wohnungs_register', API = 'https://api3.geo.admin.ch';
const STATUS = { 1001: 'projektiert', 1002: 'bewilligt', 1003: 'im Bau' };
const STAGE = {
  1001: 'Baugesuch im Register erfasst. Auflage und Einsprachefrist bei der Gemeinde prüfen.',
  1002: 'Bewilligt. Einsprache ist in der Regel nicht mehr möglich, der Baubeginn ist offen.',
  1003: 'Im Bau. Mit Baulärm und Baustellenverkehr ist zu rechnen.',
};
const KLASSE = { 1110: 'Einfamilienhaus', 1121: 'Zweifamilienhaus', 1122: 'Mehrfamilienhaus', 1130: 'Wohngebäude für Gemeinschaften', 1211: 'Hotel', 1212: 'Beherbergung',
  1220: 'Bürogebäude', 1230: 'Handelsgebäude', 1231: 'Restaurant', 1241: 'Verkehrsgebäude', 1242: 'Garage', 1251: 'Industriegebäude', 1252: 'Lager',
  1261: 'Kultur- und Freizeitgebäude', 1262: 'Museum, Bibliothek', 1263: 'Schulgebäude', 1264: 'Spital, Heim', 1265: 'Sporthalle', 1271: 'Landwirtschaftsgebäude', 1272: 'Kirche', 1274: 'Nebengebäude' };
const PERIODE = { 8011: 1900, 8012: 1930, 8013: 1953, 8014: 1965, 8015: 1975, 8016: 1983, 8017: 1988, 8018: 1993, 8019: 1998, 8020: 2003, 8021: 2008, 8022: 2013, 8023: 2019 };
const RICHT = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const ZWECK = { kauf: 'Kaufentscheid', eigentum: 'Eigentümer und Bewohner', verkauf: 'Verkauf und Vermarktung' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
const dateCH = d => new Date(d).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Zurich' });

// --- Register lesen: alle Gebaeude im Umkreis, seitenweise (die Schnittstelle liefert hoechstens 200 je Abruf) ---
async function fetchBuildings(E, N, radius) {
  if (cfg.mockGeo) return require('./mock').gwr ? require('./mock').gwr(E, N, radius) : MOCK(E, N);
  const half = radius * 1.2, px = 1000, tol = Math.round(radius / (2 * half) * px), seen = new Map();
  for (let page = 0; page < 15; page++) {
    const p = new URLSearchParams({ geometry: `${E},${N}`, geometryType: 'esriGeometryPoint', layers: `all:${LAYER}`, tolerance: String(tol), sr: '2056', lang: 'de',
      limit: '200', offset: String(page * 200), returnGeometry: 'false', imageDisplay: `${px},${px},96`, mapExtent: `${E - half},${N - half},${E + half},${N + half}` });
    const d = await geo.fetchJson(`${API}/rest/services/ech/MapServer/identify?${p}`, { retries: 2 });
    const rows = d.results || [];
    for (const r of rows) { const a = r.attributes || r.properties || {}; if (a.egid && !seen.has(a.egid)) seen.set(a.egid, a); }
    if (rows.length < 200) return { rows: [...seen.values()], complete: true };
  }
  return { rows: [...seen.values()], complete: false }; // sehr dichtes Gebiet: Liste gekappt, im Bericht ausgewiesen
}
const MOCK = (E, N) => ({ complete: true, rows: [
  { egid: 'm1', gstat: 1001, gklas: 1122, gbez: null, strname_deinr: 'Musterweg 8', gkode: E - 120, gkodn: N - 90, gastw: 4, ganzwhg: 12, garea: 420, ggdename: 'Musterwil', gexpdat: '01.12.2026', lparz: '1162' },
  { egid: 'm2', gstat: 1003, gklas: 1110, strname_deinr: 'Musterweg 3', gkode: E + 60, gkodn: N + 40, gastw: 2, ganzwhg: 1, garea: 110, ggdename: 'Musterwil', gexpdat: '01.12.2026' },
  { egid: 'm3', gstat: 1002, gklas: 1242, gbez: 'Velounterstand', strname_deinr: 'Hauptstrasse 4.1', gkode: E + 200, gkodn: N - 10, gastw: 1, garea: 10, ggdename: 'Musterwil', gexpdat: '01.12.2026' },
  ...Array.from({ length: 24 }, (_, i) => ({ egid: 'b' + i, gstat: 1004, gklas: 1110, gkode: E + (i % 6 - 3) * 35, gkodn: N + (Math.floor(i / 6) - 2) * 35, gastw: i % 3 ? 2 : 1, gbauj: 1950 + i * 3, garea: 100, ggdename: 'Musterwil' })),
] });

// --- Einordnung eines Vorhabens aus Sicht der Adresse ---
function assess(a, E, N) {
  const dx = a.gkode - E, dy = a.gkodn - N, dist = Math.round(Math.hypot(dx, dy));
  const bearing = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360, dir = RICHT[Math.round(bearing / 45) % 8];
  const floors = +a.gastw || null, height = floors ? floors * 3 : null, flats = +a.ganzwhg || 0, area = +a.garea || 0;
  const minor = !flats && area > 0 && area < 30; // Kleinbaute (Velounterstand, Gartenhaus)
  const what = a.gbez || KLASSE[a.gklas] || (flats ? 'Wohngebäude' : 'Gebäude');
  const notes = [];
  // Schatten: Bau liegt zwischen Suedost und West und ist im Verhaeltnis zur Distanz hoch (Wintersonne steht rund 15-20 Grad hoch)
  const shade = height && bearing >= 100 && bearing <= 280 && dist <= height * 3.5;
  if (shade) notes.push(`Liegt im ${dir} und ist rund ${height} m hoch: im Winter kann Sonne verloren gehen.`);
  if (!minor && dist <= 60) notes.push('Sehr nah: Aussicht, Einblick und Abstand zum eigenen Grundstück können sich ändern.');
  if (a.gstat === 1003 && dist <= 150) notes.push('Baustelle in Hörweite, je nach Projekt über Monate.');
  if (a.gstat !== 1003 && !minor && dist <= 150) notes.push('Während der Bauzeit ist mit Lärm und Lastwagen zu rechnen.');
  if (flats >= 10) notes.push(`${flats} neue Wohnungen bringen mehr Verkehr und mehr Nachfrage nach Parkplätzen.`);
  const level = minor ? 1 : (dist <= 100 && (flats >= 3 || area >= 150 || (floors || 0) >= 3)) || shade || (flats >= 10 && dist <= 200) ? 3 : dist <= 250 || flats >= 10 ? 2 : 1;
  return { egid: String(a.egid), status: STATUS[a.gstat], gstat: a.gstat, stage: STAGE[a.gstat], what, address: a.strname_deinr || null, parcel: a.lparz || null,
    dist, dir, bearing: Math.round(bearing), floors, height, flats, area: area || null, minor, shade: !!shade, level, notes };
}

async function scan(E, N, radius = 300) {
  radius = Math.max(100, Math.min(1000, +radius || 300));
  const { rows, complete } = await fetchBuildings(E, N, radius);
  const inR = rows.map(a => ({ a, d: Math.hypot(a.gkode - E, a.gkodn - N) })).filter(x => Number.isFinite(x.d) && x.d <= radius);
  const projects = inR.filter(x => STATUS[x.a.gstat]).map(x => assess(x.a, E, N)).sort((p, q) => q.level - p.level || p.dist - q.dist);
  const existing = inR.filter(x => x.a.gstat === 1004), year = new Date().getFullYear();
  const yr = a => +a.gbauj || PERIODE[a.gbaup] || null;
  const years = existing.map(x => yr(x.a)).filter(Boolean).sort((a, b) => a - b);
  const recent = existing.filter(x => (+x.a.gbauj || 0) >= year - 2);
  // Erneuerungspotenzial: aeltere, niedrige Wohnbauten in der Naehe sind typische Kandidaten fuer Ersatzneubauten
  const renew = existing.filter(x => x.d <= Math.min(radius, 150) && (yr(x.a) || 9999) < 1975 && (+x.a.gastw || 9) <= 2 && [1110, 1121, 1122].includes(x.a.gklas)).length;
  const any = rows[0] || {};
  return { E, N, radius, complete, at: new Date().toISOString(), commune: any.ggdename || null, bfs: any.ggdenr || null, canton: any.gdekt || null, registerDate: any.gexpdat || null,
    projects, counts: { projektiert: projects.filter(p => p.gstat === 1001).length, bewilligt: projects.filter(p => p.gstat === 1002).length, imBau: projects.filter(p => p.gstat === 1003).length,
      relevant: projects.filter(p => p.level >= 2).length, hoch: projects.filter(p => p.level === 3).length },
    context: { buildings: existing.length, medianYear: years.length ? years[Math.floor(years.length / 2)] : null, recent: recent.length, renew } };
}

// --- Kundennutzen: Kernaussagen und naechste Schritte je Zweck ---
function insights(s, big, zweck) {
  const c = s.counts, top = s.projects.find(p => p.level === 3), out = [], todo = [];
  const sum = c.projektiert + c.bewilligt + c.imBau;
  if (!sum) out.push(`Im Umkreis von ${s.radius} m ist im Gebäuderegister kein Bauvorhaben erfasst.`);
  else out.push(`Im Umkreis von ${s.radius} m sind ${sum} Bauvorhaben erfasst: ${c.projektiert} projektiert, ${c.bewilligt} bewilligt, ${c.imBau} im Bau. ${c.relevant} davon sind für diese Adresse von Bedeutung.`);
  if (top) out.push(`Am wichtigsten: ${top.what}${top.address ? ` (${top.address})` : ''}, ${top.dist} m im ${top.dir}, ${top.status}. ${top.notes[0] || ''}`.trim());
  if (s.projects.some(p => p.shade)) out.push('Mindestens ein Vorhaben kann die Besonnung im Winter verändern. Das lässt sich mit den Bauplänen genau prüfen.');
  if (big.hearing) out.push(`Ein Vorhaben des Bundes liegt in der Anhörung: ${big.hearing.topic} in ${num(big.hearing.dist)} m. Stellungnahmen sind nur während der Auflage möglich.`);
  else if (big.near) out.push(`Grösstes Infrastrukturvorhaben in der Nähe: ${big.near.topic} in ${num(big.near.dist)} m (${big.near.status}).`);
  if (s.context.renew >= 3) out.push(`${s.context.renew} ältere, niedrige Wohnhäuser stehen im nahen Umkreis. Solche Parzellen werden oft neu und höher überbaut.`);
  const gem = s.commune ? `Bauamt ${s.commune}` : 'Bauamt der Gemeinde';
  if (zweck === 'kauf') {
    if (c.projektiert) todo.push(`Vor dem Kaufentscheid beim ${gem} die Pläne der projektierten Vorhaben einsehen und nach der Einsprachefrist fragen.`);
    todo.push('Die Verkäuferschaft schriftlich fragen, ob ihr Bauvorhaben oder Einsprachen in der Nachbarschaft bekannt sind.');
    if (top) todo.push('Das wichtigste Vorhaben in die Preisverhandlung einbeziehen: Bauzeit, Aussicht und Besonnung beeinflussen den Wert.');
    if (s.context.renew >= 3) todo.push('Im Zonenplan prüfen, wie hoch und dicht auf den Nachbarparzellen gebaut werden darf.');
    todo.push('Mit dem Baualarm die Adresse bis zur Beurkundung überwachen, damit kein neues Gesuch entgeht.');
  } else if (zweck === 'verkauf') {
    todo.push(sum ? 'Bekannte Bauvorhaben im Verkaufsdossier offen nennen. Das schützt vor späteren Vorwürfen und schafft Vertrauen.' : 'Im Verkaufsdossier festhalten, dass im Register kein Bauvorhaben im Umkreis erfasst ist (Stand dieses Berichts).');
    if (c.imBau) todo.push('Besichtigungen so legen, dass Interessenten die Baustelle realistisch erleben, und das Bauende nennen.');
    todo.push('Den Bericht dem Dossier beilegen und bei längerer Vermarktung nach drei Monaten erneuern.');
  } else {
    if (c.projektiert) todo.push(`Beim ${gem} sofort nach Auflage und Einsprachefrist der projektierten Vorhaben fragen. Die Frist dauert je nach Kanton nur 20 bis 30 Tage.`);
    if (s.projects.some(p => p.shade)) todo.push('Pläne einsehen und Gebäudehöhe und Abstand prüfen. Bei Bedarf früh mit der Bauherrschaft sprechen, bevor Sie Einsprache erheben.');
    if (c.imBau) todo.push('Vor Baubeginn in der Nähe den Zustand des eigenen Hauses mit Fotos festhalten (Risse, Fassade).');
    todo.push('Den Baualarm einschalten: Sie erhalten eine Meldung, sobald ein neues Vorhaben im Register erscheint.');
  }
  return { points: out, todo };
}

// --- Bericht (HTML fuer PDF) ---
const DOT = { 1001: '#d99a06', 1002: '#c8553d', 1003: '#7a3b8f' };
function radar(s) {
  const W = 520, c = W / 2, R = 220, k = R / s.radius;
  const rings = [1 / 3, 2 / 3, 1].map(f => `<circle cx="${c}" cy="${c}" r="${R * f}" fill="none" stroke="#b9c7cd" stroke-dasharray="4 5"/><text x="${c + 4}" y="${c - R * f - 4}" font-size="11" fill="#52606c">${Math.round(s.radius * f)} m</text>`).join('');
  const pts = s.projects.map((p, i) => { const x = c + Math.sin(p.bearing * Math.PI / 180) * p.dist * k, y = c - Math.cos(p.bearing * Math.PI / 180) * p.dist * k;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.minor ? 5 : 6 + p.level * 2}" fill="${DOT[p.gstat]}" opacity=".9"/>${i < 12 ? `<text x="${(x + 11).toFixed(1)}" y="${(y + 4).toFixed(1)}" font-size="11" font-weight="700" fill="#16222b">${i + 1}</text>` : ''}`; }).join('');
  return `<svg viewBox="0 0 ${W} ${W}" width="100%" role="img" aria-label="Lage der Bauvorhaben"><rect width="${W}" height="${W}" rx="12" fill="#f3f7f7"/>${rings}
<text x="${c}" y="18" text-anchor="middle" font-size="12" font-weight="700" fill="#52606c">N</text><text x="${c}" y="${W - 8}" text-anchor="middle" font-size="12" fill="#52606c">S (Sonnenseite)</text>${pts}
<circle cx="${c}" cy="${c}" r="9" fill="#0e5a63"/><circle cx="${c}" cy="${c}" r="3.5" fill="#fff"/></svg>`;
}
function buildHtml(r) {
  const s = r.scan, ins = r.insights, lv = ['', 'gering', 'mittel', 'hoch'], col = ['', '#3a8f5c', '#d99a06', '#c8553d'];
  const rows = s.projects.slice(0, 30).map((p, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(p.what)}</b>${p.address ? `<br><span class="m">${esc(p.address)}${p.parcel ? `, Parz. ${esc(p.parcel)}` : ''}</span>` : ''}</td>
<td><span class="st" style="background:${DOT[p.gstat]}">${esc(p.status)}</span></td><td class="nw">${p.dist} m<br><span class="m">${p.dir}</span></td>
<td class="m">${[p.floors ? `${p.floors} Geschosse` : '', p.flats ? `${p.flats} Whg.` : '', p.area ? `${num(p.area)} m² Grundfläche` : ''].filter(Boolean).join(', ') || 'keine Angaben'}</td>
<td><b style="color:${col[p.level]}">${lv[p.level]}</b>${p.notes.length ? `<br><span class="m">${esc(p.notes.join(' '))}</span>` : ''}</td></tr>`).join('');
  const bigRows = (r.big.items || []).slice(0, 8).map(p => `<tr><td><b>${esc(p.topic)}</b><br><span class="m">${esc(p.name)}</span></td><td class="nw">${num(p.dist)} m</td><td>${esc(p.status)}</td><td class="m">${esc(p.impact)}</td></tr>`).join('');
  const cur = (r.big.curated || []).slice(0, 5).map(p => `<li><b>${esc(p.name || p.title || '')}</b>${p.status ? `: ${esc(p.status)}` : ''}${p.consultationOpen ? ' <b style="color:#c8553d">(Mitwirkung läuft)</b>' : ''}</li>`).join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Nachbarschaftsbericht ${esc(r.label)}</title><style>
@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#16222b;font-size:10.5pt;line-height:1.45;margin:0}
h1{font-size:22pt;margin:0 0 4px;line-height:1.15}h2{font-size:13.5pt;margin:22px 0 8px;color:#0e5a63;break-after:avoid}.m{color:#52606c;font-size:9pt}.nw{white-space:nowrap}
.head{border-bottom:3px solid #0e5a63;padding-bottom:12px;margin-bottom:14px}.eyebrow{font-size:9pt;letter-spacing:.08em;font-weight:700;color:#0e5a63}
.key{background:#f3f7f7;border-left:4px solid #0e5a63;border-radius:6px;padding:12px 16px}.key li{margin:5px 0}.key ul,.todo ol{margin:0;padding-left:18px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}.kpi{border:1px solid #dfe5ea;border-radius:8px;padding:9px 11px}.kpi b{display:block;font-size:19pt;line-height:1.1}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}table{width:100%;border-collapse:collapse;font-size:9.5pt}th,td{text-align:left;padding:6px 6px;border-bottom:1px solid #dfe5ea;vertical-align:top}
th{font-size:8.5pt;color:#52606c}td.n{font-weight:700;color:#0e5a63}.st{color:#fff;border-radius:99px;padding:2px 8px;font-size:8.5pt;font-weight:700;white-space:nowrap}
.todo{border:1px solid #dfe5ea;border-radius:8px;padding:12px 16px}.todo li{margin:6px 0}.legend span{display:inline-block;margin-right:12px;font-size:9pt}.legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}
.foot{margin-top:20px;border-top:1px solid #dfe5ea;padding-top:8px;font-size:8.5pt;color:#52606c}tr{break-inside:avoid}</style></head><body>
<div class="head"><div class="eyebrow">${esc(cfg.brand.toUpperCase())} · NACHBARSCHAFTSBERICHT · ${esc(ZWECK[r.zweck].toUpperCase())}</div><h1>${esc(r.label)}</h1>
<div class="m">Umkreis ${s.radius} m · Stand ${dateCH(s.at)}${s.registerDate ? ` · Gebäuderegister vom ${esc(s.registerDate)}` : ''} · ${esc(r.orderId || '')}</div></div>
<div class="key"><b>Das Wichtigste für Sie</b><ul>${ins.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
<div class="kpis"><div class="kpi"><b>${s.counts.projektiert}</b>projektiert</div><div class="kpi"><b>${s.counts.bewilligt}</b>bewilligt</div><div class="kpi"><b>${s.counts.imBau}</b>im Bau</div><div class="kpi"><b style="color:${s.counts.hoch ? '#c8553d' : '#3a8f5c'}">${s.counts.hoch}</b>mit hoher Bedeutung</div></div>
<div class="two"><div>${radar(s)}<div class="legend"><span><i style="background:#d99a06"></i>projektiert</span><span><i style="background:#c8553d"></i>bewilligt</span><span><i style="background:#7a3b8f"></i>im Bau</span></div></div>
<div class="todo"><b>Ihre nächsten Schritte</b><ol>${ins.todo.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div></div>
<h2>Bauvorhaben im Umkreis</h2>${rows ? `<table><thead><tr><th></th><th>Vorhaben</th><th>Stand</th><th>Distanz</th><th>Grösse</th><th>Bedeutung für Ihre Adresse</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Kein Bauvorhaben im Register erfasst.</p>'}
<h2>Was die Stände bedeuten</h2><table><tbody>${[1001, 1002, 1003].map(k => `<tr><td class="nw"><span class="st" style="background:${DOT[k]}">${STATUS[k]}</span></td><td>${STAGE[k]}</td></tr>`).join('')}</tbody></table>
<h2>Grosse Planungen und Infrastruktur</h2>${bigRows ? `<table><thead><tr><th>Vorhaben</th><th>Distanz</th><th>Stand</th><th>Mögliche Wirkung</th></tr></thead><tbody>${bigRows}</tbody></table>` : '<p>Kein Vorhaben des Bundes im Suchradius.</p>'}${cur ? `<p><b>Projekte in der Gemeinde</b></p><ul>${cur}</ul>` : ''}
<h2>Die Nachbarschaft heute</h2><p>${num(s.context.buildings)} bestehende Gebäude im Umkreis${s.context.medianYear ? `, mittleres Baujahr ${s.context.medianYear}` : ''}. In den letzten zwei Jahren fertiggestellt: ${s.context.recent}.
${s.context.renew ? `Ältere, niedrige Wohnhäuser im Umkreis von 150 m: ${s.context.renew}. Wird eine solche Parzelle verkauft, folgt oft ein grösserer Ersatzneubau.` : 'Im nahen Umkreis stehen kaum ältere, niedrige Wohnhäuser, die typischerweise ersetzt werden.'}</p>
<div class="foot"><b>Grundlagen und Grenzen.</b> Bauvorhaben: eidg. Gebäude- und Wohnungsregister (BFS) über geo.admin.ch. Ein Vorhaben erscheint, sobald die Gemeinde es im Register erfasst; das kann vor, während oder nach der öffentlichen Auflage sein.
Umbauten ohne neues Gebäude, Antennen und Zonenplanänderungen sind nicht enthalten. Die Einschätzung zu Schatten und Bedeutung ist ein Hinweis aus Lage, Distanz und Geschosszahl, kein Gutachten. Massgebend sind die Baupublikation und die Pläne bei der Gemeinde.
${s.complete ? '' : 'Das Gebiet ist sehr dicht bebaut, die Registerabfrage wurde gekappt; einzelne Vorhaben am Rand können fehlen. '}Planungen: Sachpläne und Kataster des Bundes. ${esc(cfg.brand)} · ${esc(cfg.baseUrl.replace(/^https?:\/\//, ''))}</div></body></html>`;
}

async function report({ label, E, N, radius = 300, zweck = 'eigentum' }) {
  if (!ZWECK[zweck]) zweck = 'eigentum';
  const s = await scan(E, N, radius);
  let pr = { items: [], curated: [] }; try { pr = await require('./projects').projects(E, N); } catch (e) { console.error('Planungen', e.message); }
  const big = { items: pr.items || [], curated: pr.curated || [], hearing: (pr.items || []).find(p => p.hearing) || null, near: (pr.items || [])[0] || null };
  if (!s.commune && pr.oereb?.commune) s.commune = pr.oereb.commune;
  return { kind: 'nachbar', label, zweck, scan: s, big, insights: insights(s, big, zweck) };
}

// --- Baualarm: ueberwachte Adressen, Meldung bei neuen oder geaenderten Vorhaben ---
const FILE = () => path.join(cfg.dataDir, 'baualarm.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return {}; } };
const write = d => { fs.mkdirSync(cfg.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(d, null, 1)); };
const snapshot = s => Object.fromEntries(s.projects.map(p => [p.egid, p.gstat]));
function watchCreate({ email, label, E, N, radius = 300 }) {
  const d = read(), token = crypto.randomBytes(18).toString('hex');
  const dup = Object.values(d).find(w => w.email === email && Math.hypot(w.E - E, w.N - N) < 5);
  if (dup) return dup;
  d[token] = { token, email, label, E, N, radius: Math.max(100, Math.min(1000, +radius || 300)), createdAt: new Date().toISOString(), confirmedAt: null, known: null };
  write(d); return d[token];
}
function watchPatch(token, fn) { const d = read(); if (!d[token]) return null; fn(d[token]); write(d); return d[token]; }
const watchConfirm = token => watchPatch(token, w => { w.confirmedAt = w.confirmedAt || new Date().toISOString(); });
function watchRemove(token) { const d = read(); if (!d[token]) return false; delete d[token]; write(d); return true; }
const watchList = () => Object.values(read());

function alertMail(w, fresh, changed) {
  const line = p => `${p.what}${p.address ? `, ${p.address}` : ''}: ${p.dist} m im ${p.dir}, ${p.status}.${p.notes[0] ? ` ${p.notes[0]}` : ''}`;
  const off = `${cfg.baseUrl}/nachbarschaft/abmelden/${w.token}`;
  const text = `Guten Tag\n\nRund um ${w.label} (Umkreis ${w.radius} m) gibt es Neues im Gebäuderegister.\n\n${fresh.length ? `Neu erfasst:\n${fresh.map(p => `- ${line(p)}`).join('\n')}\n\n` : ''}${changed.length ? `Stand geändert:\n${changed.map(p => `- ${line(p)}`).join('\n')}\n\n` : ''}Bei projektierten Vorhaben läuft möglicherweise die Einsprachefrist. Fragen Sie beim Bauamt der Gemeinde nach Auflage und Frist.\n\nDen ganzen Nachbarschaftsbericht erstellen Sie hier: ${cfg.baseUrl}/nachbarschaft\n\nFreundliche Grüsse\n${cfg.brand}\n\nBaualarm abbestellen: ${off}`;
  return { from: cfg.mailFrom, to: w.email, replyTo: cfg.supportEmail, subject: `Baualarm: ${fresh.length ? `${fresh.length} neues Bauvorhaben` : 'Stand geändert'} bei ${w.label}`, text };
}
// Taeglicher Lauf. Der erste Lauf je Adresse merkt sich nur den Stand (keine Meldung ueber Bestehendes).
async function checkWatches({ send = require('./mail').send } = {}) {
  const out = { checked: 0, mailed: 0, errors: 0 };
  for (const w of watchList().filter(x => x.confirmedAt)) {
    try {
      const s = await scan(w.E, w.N, w.radius), now = snapshot(s); out.checked++;
      if (w.known) {
        const rel = s.projects.filter(p => !p.minor);
        const fresh = rel.filter(p => !(p.egid in w.known)), changed = rel.filter(p => p.egid in w.known && w.known[p.egid] !== p.gstat);
        if ((fresh.length || changed.length) && cfg.mailReady) { await send(alertMail(w, fresh, changed)); out.mailed++; }
      }
      watchPatch(w.token, x => { x.known = now; x.checkedAt = new Date().toISOString(); });
    } catch (e) { out.errors++; console.error('Baualarm', w.token.slice(0, 8), e.message); }
    await new Promise(r => setTimeout(r, 1500)); // Geodienste schonen
  }
  return out;
}

module.exports = { scan, report, buildHtml, insights, assess, ZWECK, watchCreate, watchConfirm, watchRemove, watchList, checkWatches, alertMail };
