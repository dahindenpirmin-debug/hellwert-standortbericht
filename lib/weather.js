'use strict';
// Sonnenscheindauer aus den offenen Daten von MeteoSchweiz (Klimamessnetz NBCN, homogene Monatsreihen).
// Es wird nichts geschaetzt: Die Norm 1991-2020 ist das Mittel der gemessenen Monatssummen (Spalte shs000m0, Minuten)
// der naechstgelegenen Station mit vollstaendiger Reihe. Fehlen die Daten, weist der Bericht keinen Wetteranteil aus.
//   Stationsliste: https://data.geo.admin.ch/ch.meteoschweiz.ogd-nbcn/ogd-nbcn_meta_stations.csv
//   Monatsreihe:   https://data.geo.admin.ch/ch.meteoschweiz.ogd-nbcn/<abk>/ogd-nbcn_<abk>_m.csv
const cfg = require('./config'), geo = require('./geo'), sun = require('./sun');
const BASE = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-nbcn';
const FROM = 1991, TO = 2020, MIN_YEARS = 25;
const cache = new Map(), TTL = 24 * 3600e3;
async function cached(key, fn) {
  const c = cache.get(key); if (c && Date.now() - c.t < TTL) return c.v;
  const v = await fn(); cache.set(key, { t: Date.now(), v }); return v;
}
const csv = text => { const [head, ...rows] = String(text).replace(/^﻿/, '').trim().split(/\r?\n/); const h = head.split(';'); return rows.map(r => { const c = r.split(';'), o = {}; h.forEach((k, i) => { o[k] = c[i]; }); return o; }); };

const metaUrl = `${BASE}/ogd-nbcn_meta_stations.csv`;
const monthlyUrl = abbr => `${BASE}/${abbr.toLowerCase()}/ogd-nbcn_${abbr.toLowerCase()}_m.csv`;

// Stationsliste ist Windows-1252 kodiert (Umlaute in Stationsnamen)
async function metaText() {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(metaUrl, { headers: { 'User-Agent': cfg.userAgent } }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
    } catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
}
async function stations() {
  geo.note('meteo', metaUrl, { layer: 'MeteoSchweiz NBCN Stationsliste' });
  if (cfg.mockGeo) return require('./mock').nbcnStations();
  return cached('meta', async () => csv(await metaText()).map(r => ({ abbr: r.station_abbr, name: r.station_name, alt: +r.station_height_masl,
    E: +r.station_coordinates_lv95_east, N: +r.station_coordinates_lv95_north, lat: +r.station_coordinates_wgs84_lat, lon: +r.station_coordinates_wgs84_lon })).filter(s => s.abbr && isFinite(s.E)));
}
// -> { jahr: [12 Monatssummen in Minuten] }
async function monthly(abbr) {
  geo.note('meteo', monthlyUrl(abbr), { layer: `MeteoSchweiz NBCN ${abbr}, shs000m0` });
  if (cfg.mockGeo) return require('./mock').nbcnMonthly(abbr);
  return cached(`m_${abbr}`, async () => {
    const out = {};
    for (const r of csv(await geo.fetchJson(monthlyUrl(abbr), { timeoutMs: 40000 }))) {
      const m = /^(\d\d)\.(\d\d)\.(\d{4})/.exec(r.reference_timestamp || ''); if (!m || r.shs000m0 === '' || r.shs000m0 == null) continue;
      const y = +m[3], v = parseFloat(r.shs000m0); if (!isFinite(v)) continue;
      (out[y] = out[y] || new Array(12).fill(null))[+m[2] - 1] = v;
    }
    return out;
  });
}

// Astronomisch moegliche Sonnenscheindauer je Monat (Minuten, flacher Horizont) am Ort der Station
function possibleMonthly(lat, lon) {
  const flat = () => 0, out = new Array(12).fill(0);
  for (let d = 1; d <= 365; d++) out[sun.dateOf(d).month - 1] += sun.dayStats(d, lat, lon, flat, flat).possible;
  return out;
}

async function sunshineNormals(E, N) {
  try {
    const list = (await stations()).map(s => ({ ...s, dist: Math.hypot(s.E - E, s.N - N) })).sort((a, b) => a.dist - b.dist);
    for (const st of list.slice(0, 4)) {
      const series = await monthly(st.abbr); if (!series) continue;
      const norm = [], years = [];
      for (let m = 0; m < 12; m++) {
        const v = []; for (let y = FROM; y <= TO; y++) if (series[y] && series[y][m] != null) v.push(series[y][m]);
        years.push(v.length); norm.push(v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
      }
      if (Math.min(...years) < MIN_YEARS) continue; // Reihe unvollstaendig -> naechste Station
      const possible = possibleMonthly(st.lat, st.lon);
      const fraction = norm.map((v, m) => Math.min(1, v / possible[m]));
      return { station: { abbr: st.abbr, name: st.name, alt: st.alt, distKm: st.dist / 1000 }, period: [FROM, TO], normMin: norm, possibleMin: possible, fraction,
        yearH: norm.reduce((a, b) => a + b, 0) / 60, sources: [metaUrl, monthlyUrl(st.abbr)] };
    }
    return null;
  } catch (e) {
    return { error: e.message };
  }
}
module.exports = { sunshineNormals };
