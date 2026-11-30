'use strict';
const { __t } = require('./i18n-rt');
// Sammelt alle Zahlen und Fakten fuer einen Standort. Ergebnis ist ein reines Datenobjekt fuer lib/report.js.
const geo = require('./geo'), L = require('./layers'), sun = require('./sun');
const { terrainHorizon } = require('./horizon');
const { nearObjects } = require('./surface');
const { sunshineNormals } = require('./weather');

const FLOORS = { EG: 1.6, '1. OG': 4.6, '2. OG': 7.6, '3. OG': 10.6, '4. OG': 13.6, '5. OG': 16.6 };

// --- Attribut-Helfer (Attributnamen der Bundes-Layer sind uneinheitlich) --
const numOf = v => { if (typeof v === 'number') return v; const m = String(v ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
function pickNum(attrs, keys = []) {
  if (!attrs) return null;
  for (const k of keys) if (attrs[k] != null && numOf(attrs[k]) != null) return numOf(attrs[k]);
  for (const [k, v] of Object.entries(attrs)) if (!/id$|^id|objectid|label|year|jahr|bfs|egid|^x$|^y$/i.test(k) && (typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)))) return +v;
  return null;
}
function pickStr(attrs, keys = []) {
  if (!attrs) return null;
  for (const k of keys) if (attrs[k]) return String(attrs[k]);
  return null;
}
const ok = r => Array.isArray(r) ? r : [];
const first = r => ok(r)[0]?.attrs || null;

function distToGeom(g, E, N) {
  if (!g) return Infinity;
  const segs = c => { let m = Infinity; for (let i = 0; i < c.length; i++) { const [x1, y1] = c[i], [x2, y2] = c[Math.min(i + 1, c.length - 1)]; const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((E - x1) * dx + (N - y1) * dy) / l)) : 0; m = Math.min(m, Math.hypot(E - x1 - t * dx, N - y1 - t * dy)); } return m; };
  const walk = c => !c.length ? Infinity : typeof c[0] === 'number' ? Math.hypot(c[0] - E, c[1] - N) : typeof c[0][0] === 'number' ? segs(c) : Math.min(...c.map(walk));
  if (g.type === 'GeometryCollection') return Math.min(...g.geometries.map(x => distToGeom(x, E, N)));
  if (g.coordinates) return walk(g.coordinates);            // GeoJSON
  if (typeof g.x === 'number') return Math.hypot(g.x - E, g.y - N); // Esri-Punkt
  if (g.points) return Math.min(...g.points.map(p => Math.hypot(p[0] - E, p[1] - N)));  // Esri-Multipoint: naechster Punkt
  if (g.paths || g.rings) return walk(g.paths || g.rings);   // Esri-Linie/-Flaeche
  return Infinity;
}
async function nearest(layer, E, N, radii) {
  for (const r of radii) {
    const res = await geo.identify(layer, E, N, r, { geometry: true });
    if (res.error) return { error: res.error };
    if (res.length) return res.map(f => ({ ...f, dist: distToGeom(f.geometry, E, N) })).sort((a, b) => a.dist - b.dist)[0];
  }
  return null;
}
function noiseBand(v) {
  if (v == null || v < 40) return { text: '< 40 dB', value: v ?? null };
  const lo = Math.floor(v / 5) * 5; return { text: `${lo}–${lo + 5} dB`, value: v };
}
// GWR-Codes (Merkmalskatalog BFS)
const GWR_ENERGY = { 7500: 'keine', 7501: 'Luft', 7510: 'Erdwärme', 7511: 'Erdwärmesonde', 7512: 'Erdregister', 7513: 'Wasser', 7520: 'Gas', 7530: 'Heizöl', 7540: 'Holz', 7541: 'Stückholz', 7542: 'Pellets', 7543: 'Holzschnitzel', 7550: 'Abwärme', 7560: 'Elektrizität', 7570: 'Sonne (thermisch)', 7580: 'Fernwärme', 7581: 'Fernwärme', 7582: 'Fernwärme', 7598: 'unbestimmt', 7599: 'andere' };
const GWR_GENERATOR = { 7400: 'kein Wärmeerzeuger', 7410: 'Wärmepumpe', 7411: 'Wärmepumpe', 7420: 'Solarthermie', 7421: 'Solarthermie', 7430: 'Heizkessel', 7431: 'Heizkessel', 7432: 'Heizkessel', 7433: 'Heizkessel', 7434: 'Heizkessel', 7435: 'Heizkessel', 7436: 'Heizkessel', 7440: 'Wärmekraftkopplung', 7441: 'Wärmekraftkopplung', 7450: 'Elektroheizung', 7451: 'Elektroheizung', 7452: 'Elektroheizung', 7460: 'Fernwärme', 7461: 'Fernwärme', 7499: 'andere' };
const GWR_CLASS = { 1110: 'Einfamilienhaus', 1121: 'Zweifamilienhaus', 1122: 'Mehrfamilienhaus', 1130: 'Wohngebäude für Gemeinschaften' };
const SHARE_CLASS = { 1: '> 0–10 %', 2: '> 10–50 %', 3: '> 50–90 %', 4: '> 90 %' };
const SOLAR_MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const solarOf = a => a ? { year: numOf(a.globalstrahlung_jahressumme_kwhm2), winter: numOf(a.globalstrahlung_wintersumme_kwhm2), pv: numOf(a.pvproduktion_jahressumme_kwhkwp),
  monthly: SOLAR_MONTHS.map(m => numOf(a[`globalstrahlung_${m}_kwhm2`])), pvMonthly: SOLAR_MONTHS.map(m => numOf(a[`pvproduktion_${m}_kwhkwp`])) } : null;

async function analyze(args) { const { result, log } = await geo.withAudit(() => analyzeInner(args)); result.audit = log; return result; }
async function analyzeInner({ label, E, N, floor = '1. OG', onProgress = () => {} }) {
  const eyeH = FLOORS[floor] ?? 4.6;
  const { lat, lon } = geo.lv95ToWgs84(E, N);
  onProgress(5, __t("Höhenmodell"));
  const alt = await geo.height(E, N);

  // ---- 1 Besonnung ----
  onProgress(10, __t("Horizont"));
  const [terr, objs] = await Promise.all([terrainHorizon(E, N, alt, eyeH), nearObjects(E, N, alt, eyeH)]);
  const allTable = {}; for (const a of Object.keys(terr.table)) allTable[a] = Math.max(terr.table[a], objs.horizon[a] ?? 0);
  const hT = sun.makeHorizon(terr.table), hA = sun.makeHorizon(allTable);
  onProgress(45, __t("Sonnenbahnen"));
  const days = sun.yearStats(lat, lon, hT, hA);
  const wxRaw = await sunshineNormals(E, N), wx = wxRaw && !wxRaw.error ? wxRaw : null;
  const sum = k => days.reduce((a, d) => a + d[k], 0) / 60;
  const possibleH = sum('possible'), terrainH = sum('terrain'), allH = sum('all');
  // Erwartete Sonne = sichtbare Sonne x gemessener Anteil (Norm 1991-2020 / astronomisch moeglich) des Monats
  days.forEach(d => { d.expected = wx ? d.all * wx.fraction[sun.dateOf(d.doy).month - 1] : null; });
  const expectedH = wx ? sum('expected') : null;
  const best = days.reduce((a, d) => d.all > a.all ? d : a), worst = days.reduce((a, d) => d.all < a.all ? d : a);
  const feb21 = days[sun.doyOf(2, 21) - 1], dec21 = days[sun.doyOf(12, 21) - 1], jun21 = days[sun.doyOf(6, 21) - 1];
  const maxAz = Object.keys(terr.table).reduce((a, b) => terr.table[a] > terr.table[b] ? a : b);

  // ---- 2–6 Fakten (parallel, jede Abfrage darf einzeln scheitern) ----
  onProgress(55, __t("Standortdaten"));
  const Q = geo.query;
  const q = {
    solar30: Q(L.solar30, E, N, 0), solar90: Q(L.solar90, E, N, 0),
    roadDay: Q(L.roadDay, E, N), roadNight: Q(L.roadNight, E, N), railDay: Q(L.railDay, E, N), railNight: Q(L.railNight, E, N),
    airBig: Q(L.airBig, E, N, 0), airSmall: Q(L.airSmall, E, N, 0),
    car: Q(L.reachCar, E, N, 0),
    stop: nearest(L.stops, E, N, [300, 1000, 3000]), ptClass: Q(L.ptClass, E, N, 0),
    g4: Q(L.mobile4g, E, N, 0), g5: Q(L.mobile5g, E, N, 0), coax: Q(L.coax, E, N, 0), fibre: Q(L.fibre, E, N, 0),
    zone: Q(L.zones, E, N, 0), bln: Q(L.bln, E, N, 0), isos: Q(L.isos, E, N, 300), kgs: Q(L.kgs, E, N, 300),
    pop: Q(L.population, E, N, 0), acc: geo.identify(L.accidents, E, N, 200, { geometry: true }),
    gwr: nearest(L.gwr, E, N, [15, 40]),
    antenna: nearest(L.antennas, E, N, [150, 400, 1000, 2500, 6000]), broadcast: nearest(L.broadcast, E, N, [3000, 10000, 30000]),
    power: nearest(L.power, E, N, [150, 400, 1000, 2500, 5000, 10000]), nuclear: Q(L.nuclear, E, N, 0),
    quake: Q(L.quake, E, N, 0), radon: Q(L.radon, E, N, 0),
    avalanche: Q(L.avalanche, E, N, 0), debris: Q(L.debris, E, N, 0), runoff: Q(L.runoff, E, N, 0), flood: Q(L.flood, E, N, 0),
  };
  const projP = require('./projects').projects(E, N).catch(e => ({ items: [], curated: [], oereb: null, failed: ['projekte'], error: e.message }));
  const keys = Object.keys(q), vals = await Promise.all(Object.values(q)), r = {};
  const proj = await projP;
  // Grundstueck, Bauzone und Bauregeln (OeREB-Auszug, Kanton LU: Zonenplan, sonst Register)
  const baurecht = await require('./baurecht').fetchAll(E, N, proj.oereb).catch(e => ({ failed: ['baurecht'], error: e.message }));
  keys.forEach((k, i) => { r[k] = vals[i]; });
  const failed = keys.filter(k => r[k] && r[k].error);
  if (proj.failed?.length) failed.push(...proj.failed.map(x => 'projekte: ' + x));
  if (wxRaw && wxRaw.error) failed.push('wetter'); if (!objs.available) failed.push(__t("nahe Objekte"));
  const val = k => { const a = first(r[k]); return a ? pickNum(a, ['value', 'pixel_value', 'GRAY_INDEX']) : null; };
  const noise = k => noiseBand(val(k));
  const g = r.gwr && !r.gwr.error ? r.gwr.attrs : null;
  const accs = ok(r.acc).filter(a => distToGeom(a.geometry, E, N) <= 200).map(a => ({ year: pickNum(a.attrs, ['accidentyear']), sev: pickStr(a.attrs, ['severitycategory_de']) || '', type: pickStr(a.attrs, ['accidenttype_de']) || '' }));
  const recent = accs.filter(a => a.year >= new Date().getFullYear() - 5);
  const pops = ok(r.pop).map(x => ({ n: pickNum(x.attrs, ['number']), y: pickNum(x.attrs, ['i_year']) })).filter(x => x.n != null).sort((a, b) => (b.y || 0) - (a.y || 0));
  const providers = v => v == null ? null : v >= 3 ? __t("3 Anbieter") : __t("< 3 Anbieter");
  const kv = s => s ? String(s).replace(/^S/, '').replace(/kV$/i, ' kV') : null;
  const zoneTxt = z => z ? String(z).replace(/^Z\s*/i, __t("Zone ")) : null;
  const arr1 = v => Array.isArray(v) ? v.find(x => x != null) : v;

  onProgress(70, __t("Auswertung"));
  const carA = first(r.car);
  const facts = {
    solar30: solarOf(first(r.solar30)), solar90: solarOf(first(r.solar90)),
    roadDay: noise('roadDay'), roadNight: noise('roadNight'), railDay: noise('railDay'), railNight: noise('railNight'),
    airBig: ok(r.airBig).length > 0, airSmall: ok(r.airSmall).length > 0,
    carMin: pickNum(carA, ['strasse_reisezeit_z']) ?? null, ptMin: pickNum(carA, ['oev_reisezeit_z']) ?? null,
    stop: r.stop && !r.stop.error ? { name: pickStr(r.stop.attrs, ['name', 'label']) || __t("Haltestelle"), mode: pickStr(r.stop.attrs, ['verkehrsmittel_de']), dist: Math.round(r.stop.dist) } : null,
    ptClass: ((pickStr(first(r.ptClass), ['klasse_de', 'label']) || '').match(/^\s*([ABCD])\b/) || [])[1] || null,
    g4: providers(val('g4')), g4n: val('g4'), g5: providers(val('g5')), g5n: val('g5'),
    coax: SHARE_CLASS[val('coax')] || null, coaxClass: val('coax'), fibre: SHARE_CLASS[val('fibre')] || null, fibreClass: val('fibre'),
    zone: pickStr(first(r.zone), ['ch_bez_d']), zoneCommune: pickStr(first(r.zone), ['name']),
    bln: first(r.bln) ? { name: pickStr(first(r.bln), ['bln_name', 'label']), nr: pickNum(first(r.bln), ['bln_obj']), part: pickStr(first(r.bln), ['subareaname']) } : null,
    isos: ok(r.isos).length, kgs: ok(r.kgs).length,
    pop: pops[0]?.n ?? null, popYear: pops[0]?.y ?? null,
    acc: { total: accs.length, recent: recent.length, severe: recent.filter(a => /schwer|getötet/i.test(a.sev)).length, since: new Date().getFullYear() - 5 },
    building: g ? { address: pickStr(g, ['strname_deinr']), commune: pickStr(g, ['ggdename']), year: numOf(g.gbauj), floors: numOf(g.gastw), flats: numOf(g.ganzwhg),
      heating: GWR_ENERGY[g.genh1] || null, generator: GWR_GENERATOR[g.gwaerzh1] || null, type: GWR_CLASS[g.gklas] || null,
      footprint: numOf(g.garea), flatArea: numOf(arr1(g.warea)), rooms: numOf(arr1(g.wazim)), parcel: pickStr(g, ['lparz']), egid: pickStr(g, ['egid']), egrid: pickStr(g, ['egrid']), stand: pickStr(g, ['gexpdat']) } : null,
    antenna: r.antenna && !r.antenna.error ? { dist: Math.round(r.antenna.dist), tech: (pickStr(r.antenna.attrs, ['techno_de']) || '').replace(/^Technologie\s*/, ''), power: (pickStr(r.antenna.attrs, ['power_de']) || '').replace(/^Leistungsklasse\s*:\s*/, '') } : null,
    broadcast: r.broadcast && !r.broadcast.error ? { dist: Math.round(r.broadcast.dist), name: pickStr(r.broadcast.attrs, ['name', 'station', 'label']) } : null,
    power: r.power && !r.power.error ? { dist: Math.round(r.power.dist), kv: kv(pickStr(r.power.attrs, ['spannung'])), kind: pickStr(r.power.attrs, ['leitungtyp']), name: pickStr(r.power.attrs, ['bezeichnung']) } : null,
    nuclear: ok(r.nuclear).length ? (pickStr(first(r.nuclear), ['zone', 'zone_de', 'label']) || __t("in Zone")) : null,
    quake: zoneTxt(pickStr(first(r.quake), ['Erdbebenzone_SIA_261', 'zone', 'label'])),
    radon: pickNum(first(r.radon), ['probability_prozent']),
    avalanche: ok(r.avalanche).length > 0, debris: ok(r.debris).length > 0,
    runoff: ok(r.runoff).length > 0, flood: ok(r.flood).length > 0,
  };

  return {
    label, E, N, lat, lon, alt, floor, eyeH, createdAt: new Date().toISOString(),
    horizon: { terrain: terr.table, all: allTable, objects: objs.horizon, bands: terr.bands, bandLimits: terr.bandLimits, step: terr.step,
      objectsAvailable: objs.available, profiles: terr.profiles, recorded: terr.recorded, detail: terr.detail || null, maxAz: +maxAz, maxEl: terr.table[maxAz], coverageGaps: terr.coverageGaps },
    days: days.map(d => ({ ...d })),
    sunTotals: { possibleH, terrainH, allH, expectedH, lossTerrain: possibleH - terrainH, lossObjects: terrainH - allH, lossWeather: wx ? allH - expectedH : null },
    key: { best, worst, feb21, dec21, jun21 },
    weather: wx, objectsReason: objs.reason || null,
    facts, failed, projects: proj, baurecht,
  };
}

// Gratis-Kurzcheck fuer die Website: vier schnelle Abfragen, kein Horizont
async function quickCheck(E, N) {
  const Q = geo.query;
  const [road, pt, radon, power, sol] = await Promise.all([Q(L.roadDay, E, N), Q(L.ptClass, E, N, 0), Q(L.radon, E, N, 0), nearest(L.power, E, N, [400, 1500, 5000]), Q(L.solar30, E, N, 0)]);
  const val = r => { const a = first(r); return a ? pickNum(a, ['value', 'pixel_value', 'GRAY_INDEX']) : null; };
  return {
    road: noiseBand(val(road)),
    ptClass: ((pickStr(first(pt), ['klasse_de', 'label']) || '').match(/^\s*([ABCD])\b/) || [])[1] || null,
    radon: pickNum(first(radon), ['probability_prozent']),
    power: power && !power.error ? Math.round(power.dist) : null,
    solar: solarOf(first(sol))?.year ?? null,
  };
}
module.exports = { analyze, FLOORS, quickCheck };
