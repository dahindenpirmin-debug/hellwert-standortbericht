'use strict';
// Gelaendehorizont aus swissALTI3D-Hoehenprofilen: pro Azimut ein Nah- und ein Fernprofil.
const geo = require('./geo');
const cfg = require('./config');

const STEP = 3;                 // Azimutraster in Grad
const NEAR = { len: 2500, nb: 126 };   // 20 m Raster
const FAR = { len: 50000, nb: 200 };   // ~250 m Raster
const BANDS = [100, 500, 2000, 12000, 50000]; // Distanzbaender fuer das Panorama (m)
const R_EFF = 6371000 / (1 - 0.13);    // Erdkruemmung inkl. Standardrefraktion

async function terrainHorizon(E, N, groundAlt, eyeHeight) {
  if (cfg.mockGeo) { // aufgezeichnete Horizonttabelle statt 240 Profilabfragen
    const rec = require('./mock').horizon(E, N);
    geo.note('profile', `${geo.API}/rest/services/profile.csv`, { layer: 'swissALTI3D', count: rec.profiles, detail: rec.detail });
    return { table: rec.table, bands: null, dist: {}, step: rec.step, bandLimits: BANDS, coverageGaps: 0, profiles: rec.profiles, recorded: true, detail: rec.detail };
  }
  const eye = groundAlt + eyeHeight;
  const azs = []; for (let a = 0; a < 360; a += STEP) azs.push(a);
  const jobs = azs.flatMap(a => [{ a, ...NEAR }, { a, ...FAR }]);
  const res = await geo.pool(jobs, cfg.geoConcurrency, async j => {
    const r = j.a * Math.PI / 180;
    return geo.profile(E, N, E + j.len * Math.sin(r), N + j.len * Math.cos(r), j.nb);
  });
  const table = {}, bands = {}, dist = {};
  let coverageGaps = 0;
  azs.forEach((a, i) => {
    const pts = [...res[2 * i], ...res[2 * i + 1].filter(p => p.dist > NEAR.len)];
    const perBand = BANDS.map(() => -90); let best = -90, bestD = 0;
    for (const p of pts) {
      if (p.dist < 15) continue;                  // Standort selbst
      if (p.alt == null || !isFinite(p.alt)) { coverageGaps++; continue; } // ausserhalb der Landesdaten
      const ang = Math.atan2(p.alt - eye - p.dist * p.dist / (2 * R_EFF), p.dist) * 180 / Math.PI;
      const b = BANDS.findIndex(x => p.dist <= x);
      if (b >= 0 && ang > perBand[b]) perBand[b] = ang;
      if (ang > best) { best = ang; bestD = p.dist; }
    }
    // kumuliert: Silhouette bis zur jeweiligen Distanz
    let run = -90; bands[a] = perBand.map(v => (run = Math.max(run, v)));
    table[a] = Math.max(0, best); dist[a] = bestD;
  });
  return { table, bands, dist, step: STEP, bandLimits: BANDS, coverageGaps, profiles: jobs.length, recorded: false };
}

module.exports = { terrainHorizon, STEP, BANDS };
