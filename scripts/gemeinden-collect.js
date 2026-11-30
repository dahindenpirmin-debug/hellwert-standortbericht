// Sammelt Kennzahlen fuer alle Schweizer Gemeinden (Ortszentrum laut swissNAMES3D) -> data-static/gemeinden.json
// Fortsetzbar: bereits erhobene Gemeinden werden uebersprungen.  node scripts/gemeinden-collect.js [--limit N]
'use strict';
const fs = require('fs'), path = require('path');
const geo = require('../lib/geo'), L = require('../lib/layers');
const { quickCheck } = require('../lib/analyze');
const { sunshineNormals } = require('../lib/weather');
const OUT = path.join(__dirname, '..', 'content', 'gemeinden.json');
const API = 'https://api3.geo.admin.ch/rest/services/api';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lim = (() => { const i = process.argv.indexOf('--limit'); return i > 0 ? +process.argv[i + 1] : Infinity; })();

async function list() {
  const seen = new Map();
  const tiles = []; for (let x = 2480000; x < 2840000; x += 60000) for (let y = 1070000; y < 1300000; y += 46000) tiles.push([x, y, x + 60000, y + 46000]);
  for (const t of tiles) for (let off = 0; ; off += 200) {
    const b = t.join(',');
    const j = await geo.fetchJson(`${API}/MapServer/identify?geometryType=esriGeometryEnvelope&geometry=${b}&imageDisplay=1000,1000,96&mapExtent=${b}&tolerance=0&layers=all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill&returnGeometry=false&sr=2056&timeInstant=2026&limit=200&offset=${off}`);
    for (const a of (j.results || []).map(x => x.attributes)) if (a.is_current_jahr && a.objektart === 0 && !seen.has(a.gde_nr)) seen.set(a.gde_nr, { bfs: a.gde_nr, name: a.gemname, kt: a.kanton, ha: Math.round(a.gemflaeche) });
    if ((j.results || []).length < 200) break;
  }
  return [...seen.values()].sort((a, b) => a.bfs - b.bfs);
}

const strip = s => ((String(s).match(/<b>(.*?)<\/b>\s*(\([A-Z]{2}\))?/) || []).slice(1).join(' ') || String(s).replace(/<[^>]+>/g, '')).trim();
async function center(g) {
  const base = g.name.replace(/\s*\((?:[A-Z]{2})\)$/, '');
  const q = encodeURIComponent(base);
  try {
    const j = await geo.fetchJson(`${API}/SearchServer?searchText=${q}&type=locations&origins=gazetteer&limit=15&sr=2056`);
    const hit = (j.results || []).map(x => x.attrs).find(a => /SIEDLUNGSNAME/i.test(a.objectclass || '') && strip(a.label) === `${base} (${g.kt})`)
      || (j.results || []).map(x => x.attrs).find(a => /SIEDLUNGSNAME/i.test(a.objectclass || '') && strip(a.label).startsWith(base) && strip(a.label).endsWith(`(${g.kt})`) && /- (.*)$/.test(String(a.label)) && String(a.label).split(' - ').pop().split(',').map(x => x.trim()).includes(base));
    if (hit) return { E: Math.round(hit.y), N: Math.round(hit.x), lat: hit.lat, lon: hit.lon, src: 'swissNAMES3D' };
  } catch { /* weiter */ }
  const j = await geo.fetchJson(`${API}/SearchServer?searchText=${q}&type=locations&origins=gg25&limit=10&sr=2056`);
  const hit = (j.results || []).map(x => x.attrs).find(a => +a.featureId === g.bfs) || (j.results || [])[0]?.attrs;
  if (!hit) return null;
  return { E: Math.round(hit.y), N: Math.round(hit.x), lat: hit.lat, lon: hit.lon, src: 'gg25' };
}

const numOf = v => { const m = String(v ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
async function metrics(c) {
  const [q, wx, alt, quake, car] = await Promise.all([
    quickCheck(c.E, c.N), sunshineNormals(c.E, c.N), geo.height(c.E, c.N).catch(() => null),
    geo.query(L.quake, c.E, c.N, 0).catch(() => null), geo.query(L.reachCar, c.E, c.N, 0).catch(() => null)]);
  const qa = Array.isArray(quake) && quake[0]?.attrs, ca = Array.isArray(car) && car[0]?.attrs;
  return {
    alt: alt != null ? Math.round(typeof alt === 'object' ? alt.height ?? alt : alt) : null,
    road: q.road?.value ?? null, pt: q.ptClass, radon: q.radon, power: q.power, solar: q.solar,
    quake: qa ? String(qa.Erdbebenzone_SIA_261 || qa.zone || qa.label || '').replace(/^Z\s*/i, '') || null : null,
    carMin: ca ? numOf(ca.strasse_reisezeit_z) : null, ptMin: ca ? numOf(ca.oev_reisezeit_z) : null,
    sun: wx && !wx.error ? { st: wx.station.name, abbr: wx.station.abbr, km: +wx.station.distKm.toFixed(1), stAlt: wx.station.alt, year: Math.round(wx.yearH), month: wx.normMin.map(v => Math.round(v / 60)) } : null,
  };
}

(async () => {
  const db = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { updated: null, items: {} };
  const gs = await list(); console.log('Gemeinden', gs.length);
  const todo = gs.filter(g => !db.items[g.bfs] || !db.items[g.bfs].m).slice(0, lim);
  let n = 0; const save = () => { db.updated = new Date().toISOString().slice(0, 10); fs.writeFileSync(OUT, JSON.stringify(db)); };
  await geo.pool(todo, 4, async g => {
    try {
      const c = await center(g); if (!c) { console.log('kein Zentrum', g.name); return; }
      const m = await metrics(c);
      db.items[g.bfs] = { ...g, c, m };
    } catch (e) { console.log('Fehler', g.name, e.message); }
    if (++n % 25 === 0) { save(); console.log(n, '/', todo.length); }
    await sleep(150);
  });
  for (const g of gs) if (db.items[g.bfs]) Object.assign(db.items[g.bfs], { name: g.name, kt: g.kt, ha: g.ha });
  // Gemeinden, die es nicht mehr gibt (Fusionen), entfernen
  const cur = new Set(gs.map(g => String(g.bfs))); for (const k of Object.keys(db.items)) if (!cur.has(k)) delete db.items[k];
  save(); console.log('fertig', Object.keys(db.items).length);
})().catch(e => { console.error(e); process.exit(1); });
