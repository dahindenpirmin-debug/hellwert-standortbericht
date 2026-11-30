'use strict';
// Client fuer api3.geo.admin.ch / wms.geo.admin.ch gemaess https://docs.geo.admin.ch
// (Search, Identify Features, Get Elevation Profile, WMS). Im Mock-Modus liefert lib/mock.js die Daten.
// Fair Use (Nutzungsbedingungen BGDI): kleine Parallelitaet, Ergebnisse cachen, Quellenangabe "(c) Daten: swisstopo".
const { AsyncLocalStorage } = require('async_hooks');
const cfg = require('./config');
// Datenprotokoll: jede Abfrage eines Berichts wird mit URL und Zeitpunkt festgehalten (Nachvollziehbarkeit).
const auditStore = new AsyncLocalStorage();
const RECORDED = 'aufgezeichnet 10./11.11.2026';
function note(kind, url, extra = {}) {
  const log = auditStore.getStore(); if (!log) return;
  log.push({ kind, url, at: new Date().toISOString(), source: cfg.mockGeo ? RECORDED : 'live', ...extra });
}
async function withAudit(fn) { const log = []; const result = await auditStore.run(log, fn); return { result, log }; }
const API = 'https://api3.geo.admin.ch';
const WMS = 'https://wms.geo.admin.ch/';

// --- kleine Hilfen -------------------------------------------------------
async function fetchJson(url, { retries = 3, timeoutMs = 20000 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), timeoutMs);
      const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': cfg.userAgent, Referer: cfg.baseUrl } });
      clearTimeout(t);
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) { const e = new Error(`HTTP ${res.status} ${url}`); e.permanent = true; throw e; }
      const txt = await res.text();
      try { return JSON.parse(txt); } catch { return txt; }
    } catch (e) {
      lastErr = e;
      if (e.permanent) break; // 4xx nicht wiederholen
      // Truncated exponential backoff mit Jitter (docs.geo.admin.ch/get-started/retry.html)
      await new Promise(r => setTimeout(r, Math.min(64000, 1000 * 2 ** i) + Math.random() * 1000));
    }
  }
  throw lastErr;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

// LV95 -> WGS84 (Naeherungsformeln swisstopo, Genauigkeit ~1 m)
function lv95ToWgs84(E, N) {
  const y = (E - 2600000) / 1e6, x = (N - 1200000) / 1e6;
  const lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x * x * x;
  return { lat: lat * 100 / 36, lon: lon * 100 / 36 };
}
const inSwitzerland = (E, N) => E > 2480000 && E < 2840000 && N > 1070000 && N < 1300000;

// --- Adresssuche ---------------------------------------------------------
async function searchAddress(q) {
  if (cfg.mockGeo) return require('./mock').search(q);
  const url = `${API}/rest/services/ech/SearchServer?searchText=${encodeURIComponent(q)}&type=locations&origins=address&sr=2056&limit=8`;
  const d = await fetchJson(url);
  return (d.results || []).map(r => {
    const a = r.attrs || r; // LV95: y = Ost, x = Nord
    const E = Math.max(a.x, a.y), N = Math.min(a.x, a.y);
    const w = a.lat && a.lon ? { lat: a.lat, lon: a.lon } : lv95ToWgs84(E, N);
    return { label: String(a.label || '').replace(/<[^>]+>/g, '').trim(), E, N, lat: w.lat, lon: w.lon };
  }).filter(r => inSwitzerland(r.E, r.N));
}

// --- Hoehenprofil (swissALTI3D) -----------------------------------------
async function profile(E1, N1, E2, N2, nb) {
  const geom = JSON.stringify({ type: 'LineString', coordinates: [[+E1.toFixed(1), +N1.toFixed(1)], [+E2.toFixed(1), +N2.toFixed(1)]] });
  const url = `${API}/rest/services/profile.json?geom=${encodeURIComponent(geom)}&sr=2056&nb_points=${nb}&distinct_points=true`;
  note('profile', url);
  const d = await fetchJson(url);
  if (!Array.isArray(d)) return [];
  return d.map(p => ({ dist: p.dist, alt: p.alts ? (p.alts.COMB ?? p.alts.DTM2 ?? p.alts.DTM25 ?? null) : null }));
}

async function height(E, N) {
  const url = `${API}/rest/services/height?easting=${E}&northing=${N}&sr=2056`;
  note('height', url, { layer: 'swissALTI3D' });
  if (cfg.mockGeo) return require('./mock').height(E, N);
  const d = await fetchJson(url);
  return parseFloat(d.height);
}

// --- Objektabfrage -------------------------------------------------------
// tolM = Suchradius in Metern (ueber mapExtent/imageDisplay als Pixel abgebildet).
async function identify(layer, E, N, tolM = 0, { geometry = false, limit = 200 } = {}) {
  const half = Math.max(50, tolM * 1.2);
  const px = 1000; // 1000 px ueber 2*half Meter
  const tolPx = Math.round(tolM / (2 * half) * px);
  const p = new URLSearchParams({
    geometry: `${E},${N}`, geometryType: 'esriGeometryPoint', layers: `all:${layer}`,
    tolerance: String(tolPx), sr: '2056', lang: 'de', limit: String(Math.min(200, limit)),
    returnGeometry: geometry ? 'true' : 'false', geometryFormat: 'geojson',
    imageDisplay: `${px},${px},96`, mapExtent: `${E - half},${N - half},${E + half},${N + half}`,
  });
  const url = `${API}/rest/services/ech/MapServer/identify?${p}`;
  note('identify', url, { layer, radius: tolM });
  if (cfg.mockGeo) return require('./mock').identify(layer, E, N, tolM);
  try {
    const d = await fetchJson(url, { retries: 1 });
    return (d.results || []).filter(r => r.featureId !== -99 && r.id !== -99)
      .map(r => ({ id: r.featureId ?? r.id, attrs: r.attributes || r.properties || {}, geometry: r.geometry || null }));
  } catch (e) {
    return { error: e.message };
  }
}

// Rasterebenen (Laerm, Mobilfunk, Breitband, Erdbebenzonen ...) beantworten identify mit HTTP 400; dort hilft
// WMS GetFeatureInfo. Antwort (am 10.11.2026 geprueft) ist Text: "<layer>.value_0.name = '56'" bzw. "Erdbebenzone_SIA_261 = 'Z2'".
async function featureInfo(layer, E, N, half = 5) {
  const p = new URLSearchParams({
    SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetFeatureInfo', LAYERS: layer, QUERY_LAYERS: layer, STYLES: '',
    CRS: 'EPSG:2056', BBOX: `${E - half},${N - half},${E + half},${N + half}`, WIDTH: '3', HEIGHT: '3',
    I: '1', J: '1', INFO_FORMAT: 'text/plain', FEATURE_COUNT: '10', LANG: 'de',
  });
  const url = `${WMS}?${p}`;
  note('featureinfo', url, { layer, radius: 0 });
  if (cfg.mockGeo) return require('./mock').featureInfo(layer, E, N);
  try {
    const d = await fetchJson(url, { retries: 1 });
    return parseFeatureInfo(typeof d === 'string' ? d : JSON.stringify(d));
  } catch (e) {
    return { error: e.message };
  }
}
function parseFeatureInfo(text) {
  const out = []; let cur = null;
  for (const line of String(text).split('\n')) {
    if (/^\s*Feature\s+\d+/.test(line)) { cur = { attrs: {} }; out.push(cur); continue; }
    const m = line.match(/^\s*([^\s=][^=]*?)\s*=\s*'?(.*?)'?\s*$/);
    if (m && cur) { const key = m[1].replace(/^.*\.(value_\d+\.name)$/, 'value'); cur.attrs[key] = m[2]; }
  }
  return out.filter(f => Object.keys(f.attrs).length);
}

// Einheitliche Abfrage: zuerst identify (Vektor), bei Fehler oder leerem Ergebnis GetFeatureInfo (Raster).
// Rasterebenen werden immer AM PUNKT gelesen (eine Rasterzelle); ein Suchradius wirkt nur bei Vektorebenen.
async function query(layer, E, N, tolM = 0, opts = {}) {
  const a = await identify(layer, E, N, tolM, opts);
  if (Array.isArray(a) && a.length) return a;
  const b = await featureInfo(layer, E, N, 5);
  if (Array.isArray(b)) return b;
  return Array.isArray(a) ? a : b; // beide fehlgeschlagen -> Fehlerobjekt
}

// --- Karten --------------------------------------------------------------
function wmsUrl(layer, E, N, widthM, wPx = 1386, hPx = 650, transparent = true) {
  const hM = widthM * hPx / wPx;
  const p = new URLSearchParams({
    SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetMap', FORMAT: transparent ? 'image/png' : 'image/jpeg',
    TRANSPARENT: transparent ? 'true' : 'false', LAYERS: layer, STYLES: '', CRS: 'EPSG:2056',
    BBOX: `${(E - widthM / 2).toFixed(0)},${(N - hM / 2).toFixed(0)},${(E + widthM / 2).toFixed(0)},${(N + hM / 2).toFixed(0)}`,
    WIDTH: String(wPx), HEIGHT: String(hPx), LANG: 'de',
  });
  return `${WMS}?${p}`;
}
// GetLegendGraphic verlangt LAYER (Einzahl); mit LAYERS antwortet der Dienst «Mandatory LAYER parameter missing» (geprueft 11.11.2026)
const legendUrl = layer => `${WMS}?SERVICE=WMS&REQUEST=GetLegendGraphic&VERSION=1.3.0&LAYER=${layer}&STYLE=default&LANG=de&FORMAT=image/png&SLD_VERSION=1.1.0`;
const mapLink = (layer, E, N, z = 9) =>
  `https://map.geo.admin.ch/#/map?lang=de&center=${E.toFixed(0)},${N.toFixed(0)}&z=${z}&bgLayer=ch.swisstopo.pixelkarte-grau&layers=${layer}&crosshair=marker`;

module.exports = { withAudit, note, RECORDED, fetchJson, pool, lv95ToWgs84, inSwitzerland, searchAddress, profile, height, identify, featureInfo, parseFeatureInfo, query, wmsUrl, legendUrl, mapLink, API };
