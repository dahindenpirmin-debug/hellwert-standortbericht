'use strict';
const { __t, loc } = require('./i18n-rt');
// SVG-Grafiken fuer den Bericht (ohne externe Bibliothek).
const sun = require('./sun');
const C = { ink: '#1c2530', ink2: '#566270', muted: '#8a94a0', grid: '#e3e7ec', axis: '#c5ccd4', surface: '#ffffff',
  sun: '#f0a202', sunDark: '#b87a00', terrain: '#9aa7b4', objects: '#3f4a57', weather: '#f6dfa6', possible: '#eef1f4',
  bands: ['#55616e', '#6f7c89', '#8d99a5', '#aeb8c2', '#d2d9df'] };
const W = 1000, H = 440, M = { l: 46, r: 14, t: 14, b: 30 };
const f1 = v => (+v).toFixed(1);
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" font-family="Inter,Helvetica,Arial,sans-serif">${body}</svg>`;
const txt = (x, y, s, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size || 11}" fill="${o.fill || C.ink2}" text-anchor="${o.anchor || 'middle'}"${o.bold ? ' font-weight="600"' : ''}${o.rot ? ` transform="rotate(${o.rot} ${f1(x)} ${f1(y)})"` : ''}>${String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;

// ---------- Horizontdiagramme (abgerollt) ----------
const EL_MIN = -5, EL_MAX = 70;
const X = az => M.l + (az / 360) * (W - M.l - M.r);
const Y = el => M.t + (1 - (Math.max(EL_MIN, Math.min(EL_MAX, el)) - EL_MIN) / (EL_MAX - EL_MIN)) * (H - M.t - M.b);
function frame() {
  let s = `<rect x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}" fill="${C.surface}"/>`;
  for (let e = 0; e <= 70; e += 10) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${f1(Y(e))}" y2="${f1(Y(e))}" stroke="${e === 0 ? C.axis : C.grid}" stroke-width="1"/>` + txt(M.l - 6, Y(e) + 4, `${e}°`, { anchor: 'end' });
  ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW', 'N'].forEach((d, i) => { s += txt(X(i * 45), H - 10, d, { bold: i % 2 === 0 }); });
  return s;
}
function areaFromTable(tableFn, color, opacity = 1) {
  let d = `M${f1(X(0))},${f1(Y(EL_MIN))}`;
  for (let a = 0; a <= 360; a += 1) d += `L${f1(X(a))},${f1(Y(tableFn(a)))}`;
  return `<path d="${d}L${f1(X(360))},${f1(Y(EL_MIN))}Z" fill="${color}" opacity="${opacity}"/>`;
}
function pathLine(pts, color, width = 1.6, dash = '') {
  // bricht die Linie, wenn die Bahn ueber 0/360 springt
  let d = '', prev = null;
  for (const p of pts) { d += (prev == null || Math.abs(p.az - prev) > 180 ? 'M' : 'L') + `${f1(X(p.az))},${f1(Y(p.el))}`; prev = p.az; }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>`;
}
const clip = id => `<clipPath id="${id}"><rect x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}"/></clipPath>`;

function horizonChart(r, { paths = false, analemma = false, objects = false, bandsOnly = false } = {}) {
  const step = r.horizon.step, id = 'c' + Math.random().toString(36).slice(2, 8);
  let s = clip(id) + frame() + `<g clip-path="url(#${id})">`;
  if (paths) {
    const months = [[6, __t("21. Juni")], [5, __t("21. Mai / Juli")], [4, __t("21. Apr / Aug")], [3, __t("21. März / Sept")], [2, __t("21. Feb / Okt")], [1, __t("21. Jan / Nov")], [12, __t("21. Dez")]];
    for (const [m, lab] of months) {
      const pts = sun.sunPath(sun.doyOf(m, 21), r.lat, r.lon).filter(p => p.el > EL_MIN);
      s += pathLine(pts, C.sun, m === 6 || m === 12 ? 2 : 1.3);
      const top = pts.reduce((a, p) => p.el > a.el ? p : a);
      s += txt(X(top.az), Y(top.el) - 5, lab, { size: 10, fill: C.sunDark });
    }
  }
  if (analemma) {
    for (let h = 5; h <= 20; h++) {
      const pts = sun.analemma(h, r.lat, r.lon); pts.push(pts[0]);
      if (Math.max(...pts.map(p => p.el)) < EL_MIN) continue;
      s += pathLine(pts, C.sun, 1.2);
      const top = pts.reduce((a, p) => p.el > a.el ? p : a);
      s += txt(X(top.az), Y(top.el) - 5, `${h} h`, { size: 10, fill: C.sunDark });
    }
  }
  // Gelaende in Distanzbaendern (fernes hell, nahes dunkel); ohne Baender eine einzige Silhouette
  const hasBands = !!r.horizon.bands, nb = hasBands ? r.horizon.bandLimits.length : 1;
  if (hasBands) for (let b = nb - 1; b >= 0; b--) {
    const t = {}; for (const a of Object.keys(r.horizon.bands)) t[a] = r.horizon.bands[a][b];
    s += areaFromTable(sun.makeHorizon(t), C.bands[b]);
  } else s += areaFromTable(sun.makeHorizon(r.horizon.terrain), C.terrain);
  if (objects && r.horizon.objectsAvailable) s += areaFromTable(sun.makeHorizon(r.horizon.objects), C.objects, 0.92);
  s += '</g>';
  // Legende
  const labels = hasBands ? ['< 0.1 km', '< 0.5 km', '< 2 km', '< 12 km', '< 50 km'] : [__t("Gelände")], cols = hasBands ? C.bands : [C.terrain];
  const showObj = objects && r.horizon.objectsAvailable;
  s += `<g transform="translate(${M.l + 10},${M.t + 10})"><rect width="92" height="${nb * 15 + (showObj ? 25 : 10)}" fill="#fff" stroke="${C.axis}" rx="3"/>`;
  labels.forEach((l, i) => { s += `<rect x="8" y="${7 + i * 15}" width="12" height="10" fill="${cols[i]}"/>` + txt(26, 16 + i * 15, l, { anchor: 'start', size: 10 }); });
  if (showObj) s += `<rect x="8" y="${7 + nb * 15}" width="12" height="10" fill="${C.objects}"/>` + txt(26, 16 + nb * 15, __t("Objekte"), { anchor: 'start', size: 10 });
  s += '</g>';
  void step; void bandsOnly;
  return svg(W, H, s);
}

function objectsChart(r) {
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  let s = clip(id) + frame() + `<g clip-path="url(#${id})">` + areaFromTable(sun.makeHorizon(r.horizon.objects), C.objects) + '</g>';
  return svg(W, H, s);
}

// ---------- Kreisdarstellung ----------
function polarChart(r) {
  const S = 620, c = S / 2, R = 270, rr = el => R * (1 - Math.max(0, el) / 90);
  const P = (az, el) => [c + rr(el) * Math.sin(az * Math.PI / 180), c - rr(el) * Math.cos(az * Math.PI / 180)];
  const ring = (fn, color) => { let d = ''; for (let a = 0; a <= 360; a += 1) { const [x, y] = P(a, 0); d += (a ? 'L' : 'M') + `${f1(x)},${f1(y)}`; } for (let a = 360; a >= 0; a -= 1) { const [x, y] = P(a, fn(a)); d += `L${f1(x)},${f1(y)}`; } return `<path d="${d}Z" fill="${color}"/>`; };
  let s = `<circle cx="${c}" cy="${c}" r="${R}" fill="#fff" stroke="${C.axis}"/>`;
  for (let e = 10; e < 90; e += 10) s += `<circle cx="${c}" cy="${c}" r="${f1(rr(e))}" fill="none" stroke="${C.grid}"/>`;
  s += ring(sun.makeHorizon(r.horizon.all), C.objects) + ring(sun.makeHorizon(r.horizon.terrain), C.terrain);
  for (const [m, lab] of [[6, '21.6.'], [5, '21.5./7.'], [4, '21.4./8.'], [3, '21.3./9.'], [2, '21.2./10.'], [1, '21.1./11.'], [12, '21.12.']]) {
    const pts = sun.sunPath(sun.doyOf(m, 21), r.lat, r.lon, 3).filter(p => p.el >= 0);
    s += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + P(p.az, p.el).map(f1).join(',')).join('')}" fill="none" stroke="${C.sun}" stroke-width="${m === 6 || m === 12 ? 2 : 1.2}"/>`;
    const noon = pts.reduce((a, p) => p.el > a.el ? p : a), [x, y] = P(noon.az, noon.el);
    s += txt(x, y + 12, lab, { size: 10, fill: C.sunDark });
  }
  for (let e = 0; e <= 90; e += 30) s += txt(c + 4, c - rr(e) + 12, `${e}°`, { size: 9, anchor: 'start', fill: C.muted });
  [['N', 0], ['NO', 45], ['O', 90], ['SO', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]].forEach(([d, a]) => { const [x, y] = [c + (R + 18) * Math.sin(a * Math.PI / 180), c - (R + 18) * Math.cos(a * Math.PI / 180)]; s += txt(x, y + 4, d, { bold: true, size: 12 }); });
  s += `<g transform="translate(10,10)"><rect x="0" y="0" width="12" height="10" fill="${C.terrain}"/>${txt(18, 9, __t("Gelände"), { anchor: 'start', size: 10 })}<rect x="0" y="16" width="12" height="10" fill="${C.objects}"/>${txt(18, 25, __t("Nahe Objekte"), { anchor: 'start', size: 10 })}</g>`;
  return svg(S, S, s);
}

// ---------- Jahresgrafiken ----------
const YW = 1000, YH = 400, YM = { l: 46, r: 14, t: 14, b: 30 };
const DX = doy => YM.l + ((doy - 1) / 364) * (YW - YM.l - YM.r);
function yearFrame(maxV, unit, ticks) {
  const y = v => YM.t + (1 - v / maxV) * (YH - YM.t - YM.b);
  let s = `<rect x="${YM.l}" y="${YM.t}" width="${YW - YM.l - YM.r}" height="${YH - YM.t - YM.b}" fill="#fff"/>`;
  for (const t of ticks) s += `<line x1="${YM.l}" x2="${YW - YM.r}" y1="${f1(y(t))}" y2="${f1(y(t))}" stroke="${t === 0 ? C.axis : C.grid}"/>` + txt(YM.l - 6, y(t) + 4, `${t}${unit}`, { anchor: 'end' });
  let d = 1; sun.MONTHS.forEach((m, i) => { s += txt(DX(d + sun.MONTH_LEN[i] / 2), YH - 10, m); d += sun.MONTH_LEN[i]; });
  return { s, y };
}
const smooth = arr => arr; // keine Glaettung: gezeigt werden die gerechneten Tageswerte
function areaBetween(lo, hi, y, color) {
  let d = ''; hi.forEach((v, i) => { d += (i ? 'L' : 'M') + `${f1(DX(i + 1))},${f1(y(v))}`; });
  for (let i = lo.length - 1; i >= 0; i--) d += `L${f1(DX(i + 1))},${f1(y(lo[i]))}`;
  return `<path d="${d}Z" fill="${color}"/>`;
}
function legend(items, x = YM.l + 10, y0 = YM.t + 10) {
  const w = Math.max(...items.map(i => i[1].length)) * 6 + 34;
  let s = `<g transform="translate(${x},${y0})"><rect width="${w}" height="${items.length * 16 + 10}" fill="#fff" stroke="${C.axis}" rx="3"/>`;
  items.forEach(([c, l], i) => { s += `<rect x="8" y="${8 + i * 16}" width="12" height="10" fill="${c}"/>` + txt(26, 17 + i * 16, l, { anchor: 'start', size: 10 }); });
  return s + '</g>';
}
function dailyChart(r, { weather = false } = {}) {
  const z = r.days.map(() => 0), pos = smooth(r.days.map(d => d.possible / 60)), ter = smooth(r.days.map(d => d.terrain / 60)), all = smooth(r.days.map(d => d.all / 60)), exp = smooth(r.days.map(d => d.expected / 60), 10);
  const { s: fr, y } = yearFrame(18, ' h', [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  let s = fr + areaBetween(ter, pos, y, C.terrain) + areaBetween(all, ter, y, C.objects);
  if (weather) s += areaBetween(exp, all, y, C.weather) + areaBetween(z, exp, y, C.sun);
  else s += areaBetween(z, all, y, C.sun);
  const items = [[C.terrain, __t("Durch das Gelände verloren")], [C.objects, __t("Durch nahe Objekte verloren")]];
  if (weather) items.push([C.weather, __t("Durch das Wetter verloren (Mittel)")], [C.sun, __t("Erwartete Sonnenstunden")]); else items.push([C.sun, __t("Direkte Sonne, klarer Himmel")]);
  return svg(YW, YH, s + legend(items));
}
function shareChart(r) {
  const one = r.days.map(() => 100), z = r.days.map(() => 0), ter = smooth(r.days.map(d => 100 * d.terrain / d.possible)), all = smooth(r.days.map(d => 100 * d.all / d.possible));
  const { s: fr, y } = yearFrame(100, ' %', [0, 20, 40, 60, 80, 100]);
  return svg(YW, YH, fr + areaBetween(ter, one, y, C.terrain) + areaBetween(all, ter, y, C.objects) + areaBetween(z, all, y, C.sun)
    + legend([[C.terrain, __t("Durch das Gelände verloren")], [C.objects, __t("Durch nahe Objekte verloren")], [C.sun, __t("Anteil des Tageslichts mit Sonne")]], YM.l + 10, YH - YM.b - 70));
}
function riseSetChart(r) {
  const h = k => smooth(r.days.map(d => (d[k] ?? 720) / 60), 1);
  const { s: fr, y } = yearFrame(24, ' h', [0, 4, 8, 12, 16, 20, 24]);
  const s = fr + areaBetween(h('rise'), h('set'), y, C.terrain) + areaBetween(h('tRise'), h('tSet'), y, C.objects) + areaBetween(h('aRise'), h('aSet'), y, C.sun);
  return svg(YW, YH, s + legend([[C.terrain, __t("Durch das Gelände verloren")], [C.objects, __t("Durch nahe Objekte verloren")], [C.sun, __t("Sonne sichtbar")]], YM.l + 10, YH - YM.b - 70));
}
function waterfallChart(r) {
  const t = r.sunTotals, maxV = Math.ceil(t.possibleH / 500) * 500, Wd = 1000, Hd = 380, m = { l: 60, r: 14, t: 14, b: 34 };
  const y = v => m.t + (1 - v / maxV) * (Hd - m.t - m.b), bw = 150, gap = (Wd - m.l - m.r - 5 * bw) / 6;
  const bars = [[__t("Tageslicht"), 0, t.possibleH, C.possible, false], [__t("Gelände"), t.terrainH, t.possibleH, C.terrain, true], [__t("Nahe Objekte"), t.allH, t.terrainH, C.objects, true], [__t("Wetter"), t.expectedH, t.allH, C.weather, true], [__t("Sonnenschein"), 0, t.expectedH, C.sun, false]];
  let s = `<rect x="${m.l}" y="${m.t}" width="${Wd - m.l - m.r}" height="${Hd - m.t - m.b}" fill="#fff"/>`;
  for (let v = 0; v <= maxV; v += 500) s += `<line x1="${m.l}" x2="${Wd - m.r}" y1="${f1(y(v))}" y2="${f1(y(v))}" stroke="${v ? C.grid : C.axis}"/>` + txt(m.l - 6, y(v) + 4, `${v.toLocaleString(loc())} h`, { anchor: 'end' });
  bars.forEach(([lab, lo, hi, col, neg], i) => {
    const x = m.l + gap + i * (bw + gap), hgt = Math.max(2, y(lo) - y(hi));
    s += `<rect x="${f1(x)}" y="${f1(y(hi))}" width="${bw}" height="${f1(hgt)}" fill="${col}" rx="3"/>` + txt(x + bw / 2, Hd - 12, lab, { bold: true });
    const val = `${neg ? '− ' : ''}${Math.round(hi - lo).toLocaleString(loc())} h`;
    s += txt(x + bw / 2, hgt > 22 ? y(hi) + hgt / 2 + 4 : y(hi) - 6, val, { size: 13, fill: col === C.objects && hgt > 22 ? '#fff' : C.ink, bold: true });
  });
  return svg(Wd, Hd, s);
}

// Monatliche Globalstrahlung (BFE): 30 Grad Sued-Dach und 90 Grad Sued-Fassade
function solarChart(a, b) {
  const Wd = 1000, Hd = 330, m = { l: 46, r: 14, t: 14, b: 30 }, maxV = Math.ceil(Math.max(...a.monthly, ...(b ? b.monthly : [0])) / 50) * 50;
  const y = v => m.t + (1 - v / maxV) * (Hd - m.t - m.b), slot = (Wd - m.l - m.r) / 12, bw = b ? slot * 0.34 : slot * 0.6;
  let s = `<rect x="${m.l}" y="${m.t}" width="${Wd - m.l - m.r}" height="${Hd - m.t - m.b}" fill="#fff"/>`;
  for (let v = 0; v <= maxV; v += 50) s += `<line x1="${m.l}" x2="${Wd - m.r}" y1="${f1(y(v))}" y2="${f1(y(v))}" stroke="${v ? C.grid : C.axis}"/>` + txt(m.l - 6, y(v) + 4, v, { anchor: 'end' });
  sun.MONTHS.forEach((mo, i) => {
    const x0 = m.l + i * slot + (slot - (b ? 2 * bw + 2 : bw)) / 2;
    s += `<rect x="${f1(x0)}" y="${f1(y(a.monthly[i]))}" width="${f1(bw)}" height="${f1(y(0) - y(a.monthly[i]))}" fill="${C.sun}" rx="2"/>` + txt(x0 + bw / 2, y(a.monthly[i]) - 4, a.monthly[i], { size: 9 });
    if (b) s += `<rect x="${f1(x0 + bw + 2)}" y="${f1(y(b.monthly[i]))}" width="${f1(bw)}" height="${f1(y(0) - y(b.monthly[i]))}" fill="${C.bands[1]}" rx="2"/>`;
    s += txt(m.l + i * slot + slot / 2, Hd - 10, mo);
  });
  const items = [[C.sun, __t("Dach 30° Süd, kWh/m²")]]; if (b) items.push([C.bands[1], __t("Fassade 90° Süd, kWh/m²")]);
  return svg(Wd, Hd, s + legend(items, m.l + 10, m.t + 8));
}

module.exports = { solarChart,  horizonChart, objectsChart, polarChart, dailyChart, shareChart, riseSetChart, waterfallChart, C };
