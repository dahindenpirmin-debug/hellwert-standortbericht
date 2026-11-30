'use strict';
// Nahe Objekte (Gebaeude, Baeume) im Umkreis von 100 m aus swissSURFACE3D Raster (0.5 m) minus swissALTI3D.
// Die Kacheln liegen als Cloud-Optimized GeoTIFF auf data.geo.admin.ch (STAC); gelesen wird nur das Fenster.
// Schlaegt der Abruf fehl, laeuft der Bericht ohne nahe Objekte weiter (available=false).
const geo = require('./geo');
const cfg = require('./config');
const STAC = 'https://data.geo.admin.ch/api/stac/v1/collections';
const RADIUS = 100, MIN_H = 3;

// Alle Kacheln, die das Suchfenster beruehren (STAC v1, geprueft 11.11.2026: Assets mit `gsd` und `proj:epsg`,
// COG z.B. swisssurface3d-raster_2020_2670-1204_0.5_2056_5728.tif). Je Kachel (km-Feld) die feinste, juengste Datei.
async function findTiles(collection, E, N, half) {
  const a = geo.lv95ToWgs84(E - half, N - half), b = geo.lv95ToWgs84(E + half, N + half);
  const j = await geo.fetchJson(`${STAC}/${collection}/items?bbox=${a.lon.toFixed(6)},${a.lat.toFixed(6)},${b.lon.toFixed(6)},${b.lat.toFixed(6)}&limit=100`, { retries: 1 });
  const best = {};
  for (const f of j.features || []) for (const as of Object.values(f.assets || {})) {
    if (!/\.tif$/.test(as.href) || (as['proj:epsg'] ?? 2056) !== 2056) continue;
    const tile = (/_(\d{4}-\d{4})/.exec(f.id) || [])[1]; if (!tile) continue;
    const res = as.gsd ?? as['eo:gsd'] ?? 2, dt = f.properties?.datetime || '';
    const c = best[tile];
    if (!c || res < c.res || (res === c.res && dt > c.dt)) best[tile] = { href: as.href, res, dt, tile };
  }
  return Object.values(best);
}

async function openTile(href, E, N, half) {
  const { fromUrl } = await import('geotiff');
  const img = await (await fromUrl(href)).getImage();
  const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
  const x0 = Math.max(0, Math.floor((E - half - ox) / rx)), x1 = Math.min(img.getWidth(), Math.ceil((E + half - ox) / rx));
  const y0 = Math.max(0, Math.floor((N + half - oy) / ry)), y1 = Math.min(img.getHeight(), Math.ceil((N - half - oy) / ry));
  if (x1 <= x0 || y1 <= y0) return null;
  const data = (await img.readRasters({ window: [x0, y0, x1, y1], samples: [0] }))[0], w = x1 - x0, h = y1 - y0;
  return (e, n) => { const cx = Math.floor((e - ox) / rx) - x0, cy = Math.floor((n - oy) / ry) - y0; if (cx < 0 || cy < 0 || cx >= w || cy >= h) return null; const v = data[cy * w + cx]; return v == null || !isFinite(v) || v < -1000 ? null : v; };
}
// Liest das Fenster aus allen betroffenen Kacheln und liefert eine gemeinsame Abfragefunktion
async function readWindow(collection, E, N, half) {
  const tiles = await findTiles(collection, E, N, half);
  if (!tiles.length) return null;
  const readers = (await Promise.all(tiles.map(t => openTile(t.href, E, N, half)))).filter(Boolean);
  return { tiles: tiles.map(t => t.href), at: (e, n) => { for (const r of readers) { const v = r(e, n); if (v != null) return v; } return null; } };
}

async function nearObjects(E, N, groundAlt, eyeHeight, step = 3) {
  geo.note('surface', `${STAC}/ch.swisstopo.swisssurface3d-raster/items`, { layer: 'swissSURFACE3D Raster, swissALTI3D (COG)' });
  if (cfg.mockGeo) return require('./mock').nearObjects(E, N);
  try {
    const [dsm, dtm] = await Promise.all([readWindow('ch.swisstopo.swisssurface3d-raster', E, N, RADIUS + 2), readWindow('ch.swisstopo.swissalti3d', E, N, RADIUS + 2)]);
    if (!dsm || !dtm) return { horizon: {}, available: false, reason: 'keine Kachel im STAC-Katalog' };
    for (const h of [...dsm.tiles, ...dtm.tiles]) geo.note('surface', h, { layer: 'swissSURFACE3D Raster, swissALTI3D (COG)' });
    // Eigenes Gebaeude: zusammenhaengende Flaeche >= 3 m ab dem Standort (Suchstart bis 3 m) ausnehmen
    const own = new Set(), key = (e, n) => `${Math.round(e * 2)}_${Math.round(n * 2)}`;
    const isObj = (e, n) => { const s = dsm.at(e, n), t = dtm.at(e, n); return s != null && t != null && s - t >= MIN_H; };
    const queue = [];
    for (let de = -3; de <= 3; de += 0.5) for (let dn = -3; dn <= 3; dn += 0.5) if (isObj(E + de, N + dn)) queue.push([E + de, N + dn]);
    while (queue.length && own.size < 40000) {
      const [e, n] = queue.pop(), k = key(e, n);
      if (own.has(k) || Math.hypot(e - E, n - N) > 40 || !isObj(e, n)) continue;
      own.add(k); queue.push([e + 0.5, n], [e - 0.5, n], [e, n + 0.5], [e, n - 0.5]);
    }
    const eye = groundAlt + eyeHeight, horizon = {};
    for (let a = 0; a < 360; a += step) {
      const r = a * Math.PI / 180; let best = 0;
      for (let d = 2; d <= RADIUS; d += 0.5) {
        const e = E + d * Math.sin(r), n = N + d * Math.cos(r);
        if (own.has(key(e, n)) || !isObj(e, n)) continue;
        const ang = Math.atan2(dsm.at(e, n) - eye, d) * 180 / Math.PI;
        if (ang > best) best = ang;
      }
      horizon[a] = best;
    }
    return { horizon, available: true };
  } catch (e) {
    return { horizon: {}, available: false, reason: e.message };
  }
}

module.exports = { nearObjects };
