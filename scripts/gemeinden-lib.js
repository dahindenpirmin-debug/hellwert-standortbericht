// Gemeinsame Hilfen fuer die Gemeinde-Kennzahlen (gemeinden-collect.js, gemeinden-fix-centers.js)
'use strict';
const geo = require('../lib/geo'), L = require('../lib/layers');
const { quickCheck } = require('../lib/analyze');
const { sunshineNormals } = require('../lib/weather');
const API = 'https://api3.geo.admin.ch/rest/services/api';

// Aktuelle Gemeinde an einem Punkt (Gemeindegrenzen swisstopo)
async function bfsAt(E, N) {
  const j = await geo.fetchJson(`${API}/MapServer/identify?geometryType=esriGeometryPoint&geometry=${E},${N}&imageDisplay=1,1,96&mapExtent=${E - 1},${N - 1},${E + 1},${N + 1}&tolerance=0&layers=all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill&returnGeometry=false&sr=2056`, { retries: 3, timeoutMs: 20000 });
  const a = (j.results || []).map(x => x.attributes).find(a => a.is_current_jahr && a.objektart === 0) || (j.results || []).map(x => x.attributes).find(a => a.is_current_jahr);
  return a ? +a.gde_nr : null;
}
// Ortszentrum aus dem Gebaeude- und Wohnungsregister: das Wohngebaeude, das dem Median aller Wohngebaeude am naechsten liegt.
// Liegt sicher in der Gemeinde (Gemeindenummer exakt) und im Siedlungsgebiet.
async function gwrCenter(bfs) {
  const j = await geo.fetchJson(`${API}/MapServer/find?layer=ch.bfs.gebaeude_wohnungs_register&searchField=ggdenr&searchText=${bfs}&returnGeometry=true&sr=2056&contains=false`, { retries: 3, timeoutMs: 30000 });
  const all = (j.results || []).filter(x => +x.attributes?.ggdenr === +bfs && +x.attributes?.gstat === 1004 && x.geometry?.x && x.geometry?.y);
  const res = all.filter(x => [1020, 1030].includes(+x.attributes.gkat)), src = (res.length >= 5 ? res : all).map(x => x.geometry);
  if (!src.length) return null;
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const mx = med(src.map(g => g.x)), my = med(src.map(g => g.y));
  const g = src.reduce((b, c) => ((c.x - mx) ** 2 + (c.y - my) ** 2 < (b.x - mx) ** 2 + (b.y - my) ** 2 ? c : b));
  const E = Math.round(g.x), N = Math.round(g.y), [lat, lon] = (() => { const w = geo.lv95ToWgs84(E, N); return Array.isArray(w) ? w : [w.lat, w.lon]; })();
  return { E, N, lat, lon, src: 'GWR' };
}
// Wohnungszahl der Gemeinde (Wohnungsinventar ARE)
async function dwOf(bfs, c) {
  const r = await geo.identify('ch.are.wohnungsinventar-zweitwohnungsanteil', c.E, c.N, 0);
  const a = (Array.isArray(r) ? r : []).map(x => x.attrs).find(a => +a.gemeinde_nummer === +bfs);
  return a ? a.zwg_3150 ?? null : null;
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

module.exports = { API, bfsAt, gwrCenter, dwOf, metrics };
