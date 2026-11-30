'use strict';
const { __t, lazy } = require('./i18n-rt');
// Sonnenstand (NOAA-Algorithmus) und Tagesauswertung gegen einen Horizont.
// Alle Zeiten in Normalzeit MEZ (UTC+1), wie in der Fachliteratur ueblich; Sommerzeit = +1 h.
const rad = Math.PI / 180;

function solarPosition(jd, lat, lon) {
  const T = (jd - 2451545.0) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * rad;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad)) / rad;
  const y = Math.tan(eps * rad / 2) ** 2, L0r = L0 * rad;
  const eqt = 4 / rad * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r)
    - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
  const utcMin = ((jd + 0.5) % 1) * 1440;
  const tst = (((utcMin + eqt + 4 * lon) % 1440) + 1440) % 1440;
  const ha = tst / 4 - 180;
  const cosZ = Math.sin(lat * rad) * Math.sin(decl * rad) + Math.cos(lat * rad) * Math.cos(decl * rad) * Math.cos(ha * rad);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZ))) / rad;
  let el = 90 - zen;
  // Refraktion
  let r = 0;
  if (el > 85) r = 0;
  else if (el > 5) { const te = Math.tan(el * rad); r = (58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5) / 3600; }
  else if (el > -0.575) r = (1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)))) / 3600;
  else r = (-20.774 / Math.tan(el * rad)) / 3600;
  el += r;
  let az = 180;
  const sz = Math.sin(zen * rad);
  if (Math.abs(sz) > 1e-9) {
    const ca = (Math.sin(lat * rad) * Math.cos(zen * rad) - Math.sin(decl * rad)) / (Math.cos(lat * rad) * sz);
    const a = Math.acos(Math.max(-1, Math.min(1, ca))) / rad;
    az = ha > 0 ? (a + 180) % 360 : (540 - a) % 360;
  }
  return { el, az };
}

// Julianisches Datum fuer Tag d (1..365) eines Nicht-Schaltjahres und Minute MEZ
const JD_2027 = 2461406.5; // 1.1.2027 00:00 UTC
const jdAt = (doy, minuteCET) => JD_2027 + (doy - 1) + (minuteCET - 60) / 1440;

const MONTH_LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = lazy(['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez']);
const MONTHS_LONG = lazy(['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']);
function doyOf(month, day) { let d = day; for (let m = 0; m < month - 1; m++) d += MONTH_LEN[m]; return d; }
function dateOf(doy) { let m = 0; while (doy > MONTH_LEN[m]) { doy -= MONTH_LEN[m]; m++; } return { month: m + 1, day: doy }; }
const fmtDate = doy => { const { month, day } = dateOf(doy); return __t('{0}. {1}', [day, MONTHS_LONG[month - 1]]); };
const fmtTime = min => min == null ? '–' : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`;
const fmtDur = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;

// Interpolierender Horizont aus {azimut: winkel} mit gleichmaessigem Raster
function makeHorizon(table) {
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b), step = keys[1] - keys[0];
  return az => {
    az = ((az % 360) + 360) % 360;
    const a0 = Math.floor(az / step) * step, f = (az - a0) / step;
    return table[a0] * (1 - f) + table[(a0 + step) % 360] * f;
  };
}

// Tagesauswertung: Minuten moeglich / ueber Gelaende / ueber Gelaende+Objekte, erste und letzte Sonne
function dayStats(doy, lat, lon, hTerrain, hAll, step = 2) {
  let possible = 0, terrain = 0, all = 0, rise = null, set = null, tRise = null, tSet = null, aRise = null, aSet = null, maxEl = -90;
  let azRise = null, azSet = null, azTRise = null, azTSet = null;
  for (let m = 0; m < 1440; m += step) {
    const { el, az } = solarPosition(jdAt(doy, m), lat, lon);
    if (el > maxEl) maxEl = el;
    if (el <= 0) continue;
    possible += step; if (rise == null) { rise = m; azRise = az; } set = m + step; azSet = az;
    if (el > hTerrain(az)) { terrain += step; if (tRise == null) { tRise = m; azTRise = az; } tSet = m + step; azTSet = az; }
    if (el > hAll(az)) { all += step; if (aRise == null) aRise = m; aSet = m + step; }
  }
  return { doy, possible, terrain, all, rise, set, tRise, tSet, aRise, aSet, maxEl, azRise, azSet, azTRise, azTSet };
}

function yearStats(lat, lon, hTerrain, hAll) {
  const days = []; for (let d = 1; d <= 365; d++) days.push(dayStats(d, lat, lon, hTerrain, hAll));
  return days;
}

// Sonnenbahn eines Tages als Punkte [{az, el, min}]
function sunPath(doy, lat, lon, step = 4) {
  const pts = []; for (let m = 0; m <= 1440; m += step) { const p = solarPosition(jdAt(doy, m), lat, lon); if (p.el > -12) pts.push({ ...p, min: m }); }
  return pts;
}
// Analemma: Sonnenstand zu fester Uhrzeit ueber das Jahr
function analemma(hourCET, lat, lon) {
  const pts = []; for (let d = 1; d <= 365; d += 3) pts.push({ ...solarPosition(jdAt(d, hourCET * 60), lat, lon), doy: d });
  return pts;
}

module.exports = { solarPosition, jdAt, dayStats, yearStats, sunPath, analemma, makeHorizon, doyOf, dateOf, fmtDate, fmtTime, fmtDur, MONTHS, MONTHS_LONG, MONTH_LEN };
