'use strict';
// Baufeld aus Parzellenform und Grenzabstaenden: die Flaeche, die nach Abzug der Grenzabstaende ueberbaubar bleibt,
// und daraus eine geometrische Obergrenze fuer Geschossflaeche und Bauvolumen. Ersetzt keine Nutzungsziffer, zeigt aber,
// was die Parzelle hergibt, wenn das Reglement nur Abstaende, Hoehen und Gebaeudemasse kennt.
// Koordinaten LV95 in Metern; gerechnet wird in Millimetern (ganzzahlig, Clipper).
const C = require('clipper-lib');
const S = 1000;
const toPath = ring => ring.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }));
const area = paths => paths.reduce((s, p) => s + C.Clipper.Area(p), 0) / (S * S);

// GeoJSON-artige Geometrie (Polygon/MultiPolygon) -> Clipper-Pfade, Aussenringe positiv, Loecher negativ orientiert
function toPaths(limit) {
  if (!limit?.coordinates) return [];
  const polys = /multi/i.test(limit.type || '') ? limit.coordinates : [limit.coordinates], out = [];
  for (const poly of polys) (poly || []).forEach((ring, i) => {
    if (!Array.isArray(ring) || ring.length < 4) return;
    const p = C.Clipper.CleanPolygon(toPath(ring), 2); if (p.length < 3) return;
    if (C.Clipper.Orientation(p) !== (i === 0)) p.reverse();
    out.push(p);
  });
  return out;
}
// Nach innen versetzen (d in Metern). Runde Verbindung = exakter Abstand, auch an einspringenden Ecken.
function inset(paths, d) {
  const co = new C.ClipperOffset(2, 0.01 * S), sol = new C.Paths();
  co.AddPaths(paths, C.JoinType.jtRound, C.EndType.etClosedPolygon);
  co.Execute(sol, -d * S);
  return sol.map(p => C.Clipper.CleanPolygon(p, 5)).filter(p => p.length >= 3);
}
function intersect(a, b) {
  const c = new C.Clipper(), sol = new C.Paths();
  c.AddPaths(a, C.PolyType.ptSubject, true); c.AddPaths(b, C.PolyType.ptClip, true);
  c.Execute(C.ClipType.ctIntersection, sol, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return sol;
}
const shift = (paths, dx, dy) => paths.map(p => p.map(q => ({ X: q.X + Math.round(dx * S), Y: q.Y + Math.round(dy * S) })));

// Kleinstes umschliessendes Rechteck (ueber die Kanten der konvexen Huelle): Laenge, Breite, Richtung der Laengsachse
function hull(pts) {
  const p = [...pts].sort((a, b) => a.X - b.X || a.Y - b.Y), cr = (o, a, b) => (a.X - o.X) * (b.Y - o.Y) - (a.Y - o.Y) * (b.X - o.X), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function obb(paths) {
  const h = hull(paths.flat()); if (h.length < 3) return null;
  let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], len = Math.hypot(b.X - a.X, b.Y - a.Y); if (!len) continue;
    const ux = (b.X - a.X) / len, uy = (b.Y - a.Y) / len; let mnU = Infinity, mxU = -Infinity, mnV = Infinity, mxV = -Infinity;
    for (const q of h) { const u = q.X * ux + q.Y * uy, v = -q.X * uy + q.Y * ux; mnU = Math.min(mnU, u); mxU = Math.max(mxU, u); mnV = Math.min(mnV, v); mxV = Math.max(mxV, v); }
    const w = mxU - mnU, d = mxV - mnV;
    if (!best || w * d < best.w * best.d) best = { w, d, ux, uy };
  }
  if (!best) return null;
  const long = best.w >= best.d;
  return { length: Math.max(best.w, best.d) / S, width: Math.min(best.w, best.d) / S, ax: long ? [best.ux, best.uy] : [-best.uy, best.ux] };
}
const rings = paths => paths.map(p => p.map(q => [+(q.X / S).toFixed(2), +(q.Y / S).toFixed(2)]));

// limit: Parzellengeometrie; rules: { grenzKlein, grenzGross, geschosse, fassade, hoehe, laenge }
function compute(limit, rules, { landArea, zoneGeom, zoneArea } = {}) {
  const kA = +rules?.grenzKlein; if (!(kA > 0) || kA > 30) return null;
  const parcel = toPaths(limit); if (!parcel.length) return null;
  const pa = area(parcel); if (!(pa > 20)) return null;
  // Plausibilitaet: Geometrie muss zur Grundbuchflaeche passen (sonst falsche Parzelle oder Teilflaeche)
  if (landArea && Math.abs(pa - landArea) / landArea > 0.08) return null;
  let field = inset(parcel, kA), zone = null;
  // Nur ein Teil der Parzelle liegt in der Bauzone: Baufeld auf diesen Teil beschraenken
  if (zoneGeom?.length) {
    const zp = []; for (const g of zoneGeom) zp.push(...toPaths(g));
    zone = intersect(parcel, zp); const za = area(zone);
    if (!(za > 5) || (zoneArea && Math.abs(za - zoneArea) / zoneArea > 0.1)) return null; // Zonengeometrie passt nicht zur Flaechenangabe
    field = intersect(field, zone);
  }
  const fa = area(field);
  const out = { parcelArea: Math.round(pa), kA, area: Math.round(fa), parcel: rings(parcel), field: rings(field), parts: field.filter(p => C.Clipper.Area(p) > 0).length };
  if (zone) { out.zone = rings(zone); out.zoneArea = Math.round(area(zone)); }
  if (fa < 1) { out.area = 0; return out; }
  const box = obb(field); if (box) { out.length = +box.length.toFixed(1); out.width = +box.width.toFixed(1); }
  // Grosser Grenzabstand auf einer Laengsseite: Baufeld quer zur Laengsachse um die Differenz verschieben und schneiden;
  // von beiden Seiten gilt die guenstigere.
  const gA = +rules?.grenzGross;
  if (gA > kA && box) {
    const d = gA - kA, [ax, ay] = box.ax, nx = -ay, ny = ax;
    const a1 = intersect(field, shift(field, nx * d, ny * d)), a2 = intersect(field, shift(field, -nx * d, -ny * d));
    const best = area(a1) >= area(a2) ? a1 : a2;
    out.gA = gA; out.areaG = Math.max(0, Math.round(area(best))); out.fieldG = rings(best);
  }
  const base = out.areaG != null ? out.areaG : out.area;
  if (rules.geschosse > 0) { out.geschosse = +rules.geschosse; out.gf = Math.round(base * rules.geschosse); }
  const h = +rules.fassade || +rules.hoehe; if (h > 0) { out.hoehe = h; out.volume = Math.round(base * h); }
  if (rules.laenge > 0 && out.length > rules.laenge + 0.5) out.laengeMax = +rules.laenge;
  return out;
}
module.exports = { compute, toPaths, inset, area };
