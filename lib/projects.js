'use strict';
const { __t } = require('./i18n-rt');
// Kapitel 7 «Planungen und Projekte»: was sich in der Umgebung veraendern wird.
// Quellen: Sachplaene und Projektierungszonen des Bundes (geo.admin.ch), OEREB-Kataster der Kantone,
// eine gepflegte Liste grosser Netz- und Infrastrukturprojekte (content/projekte.json).
const fs = require('fs'), path = require('path');
const geo = require('./geo');

// Layer: Thema, betroffene Einwirkung, Suchradius, Status-Hinweis aus der Layer-ID
const LAYERS = [
  { id: 'ch.bfe.sachplan-uebertragungsleitungen_kraft', topic: 'Hochspannungsleitung', impact: 'Strahlung (NIS), Landschaft', r: 5000 },
  { id: 'ch.bfe.sachplan-uebertragungsleitungen_anhoerung', topic: 'Hochspannungsleitung', impact: 'Strahlung (NIS), Landschaft', r: 5000, hearing: true },
  { id: 'ch.astra.sachplan-infrastruktur-strasse_kraft', topic: 'Nationalstrasse', impact: 'Lärm, Verkehr, Baustelle', r: 3000 },
  { id: 'ch.bav.sachplan-infrastruktur-schiene_kraft', topic: 'Bahn', impact: 'Lärm, Erschütterung, Baustelle', r: 3000 },
  { id: 'ch.bazl.sachplan-infrastruktur-luftfahrt_kraft', topic: 'Luftfahrt', impact: 'Fluglärm', r: 6000 },
  { id: 'ch.bazl.projektierungszonen-flughafenanlagen', topic: 'Flughafen (Projektierungszone)', impact: 'Fluglärm, Bauvorhaben', r: 3000 },
  { id: 'ch.vbs.sachplan-infrastruktur-militaer_kraft', topic: 'Militär', impact: 'Schiess- und Fluglärm', r: 5000 },
  { id: 'ch.vbs.sachplan-infrastruktur-militaer_anhoerung', topic: 'Militär', impact: 'Schiess- und Fluglärm', r: 5000, hearing: true },
  { id: 'ch.bav.sachplan-unterirdischer-guetertransport_kraft', topic: 'Cargo sous terrain', impact: 'Baustelle, Verkehr', r: 3000 },
  { id: 'ch.bav.sachplan-unterirdischer-guetertransport_anhoerung', topic: 'Cargo sous terrain', impact: 'Baustelle, Verkehr', r: 3000, hearing: true },
  { id: 'ch.bfe.windenergieanlagen', topic: 'Windenergie', impact: 'Lärm, Schattenwurf, Landschaft', r: 5000 },
  { id: 'ch.swisstopo.geologie-tiefengeothermie_projekte', topic: 'Tiefengeothermie', impact: 'Bohrung, Erschütterung', r: 5000 },
  { id: 'ch.bfe.sachplan-geologie-tiefenlager', topic: 'Geologisches Tiefenlager', impact: 'Grossbaustelle, Verkehr', r: 10000 },
  { id: 'ch.swisstopo.geologie-rohstoffe-kies_abbau_verarbeitung', topic: 'Kiesabbau', impact: 'Lärm, Staub, Lastwagen', r: 2000 },
  { id: 'ch.astra.baulinien-nationalstrassen', topic: 'Baulinie Nationalstrasse', impact: 'Bauvorhaben, Lärm', r: 300 },
  { id: 'ch.bav.kataster-belasteter-standorte-oev', topic: 'Belasteter Standort (Bahn)', impact: 'Boden, Altlast', r: 300 },
  { id: 'ch.bazl.kataster-belasteter-standorte-zivilflugplaetze', topic: 'Belasteter Standort (Flugplatz)', impact: 'Boden, Altlast', r: 300 },
  { id: 'ch.vbs.kataster-belasteter-standorte-militaer', topic: 'Belasteter Standort (Militär)', impact: 'Boden, Altlast', r: 300 },
];

const pick = (a, keys) => { for (const k of keys) if (a && a[k] != null && String(a[k]).trim()) return String(a[k]).trim(); return null; };

function inRing(ring, E, N) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > N) !== (yj > N) && E < (xj - xi) * (N - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function dist(g, E, N) {
  if (!g) return Infinity;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : g.rings ? [g.rings] : [];
  if (polys.some(p => p[0] && inRing(p[0], E, N))) return 0;
  const segs = c => { let m = Infinity; for (let i = 0; i < c.length; i++) { const [x1, y1] = c[i], [x2, y2] = c[Math.min(i + 1, c.length - 1)]; const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((E - x1) * dx + (N - y1) * dy) / l)) : 0; m = Math.min(m, Math.hypot(E - x1 - t * dx, N - y1 - t * dy)); } return m; };
  const walk = c => !c || !c.length ? Infinity : typeof c[0] === 'number' ? Math.hypot(c[0] - E, c[1] - N) : typeof c[0][0] === 'number' ? segs(c) : Math.min(...c.map(walk));
  if (g.type === 'GeometryCollection') return Math.min(...g.geometries.map(x => dist(x, E, N)));
  if (g.coordinates) return walk(g.coordinates);
  if (typeof g.x === 'number') return Math.hypot(g.x - E, g.y - N);
  if (g.paths || g.rings) return walk(g.paths || g.rings);
  return Infinity;
}

// Gepflegte Projektliste (Netzbetreiber, Kantone): Treffer ueber die Gemeinde
function registry() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'projekte.json'), 'utf8')).projects || []; } catch { return []; }
}
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w]/g, '');

async function oereb(E, N) {
  const res = await geo.identify('ch.swisstopo-vd.stand-oerebkataster', E, N, 0);
  if (!Array.isArray(res) || !res.length) return null;
  const a = (res.find(x => x.attrs.egris_egrid) || res[0]).attrs;
  return { commune: a.gemeindename || a.label || null, bfs: a.bfs_nr || null, canton: a.kanton || null, egrid: a.egris_egrid || null,
    pdf: a.oereb_extract_pdf || null, viewer: a.url_oereb || null, status: a.oereb_status_de || null,
    office: a.firmenname ? { name: a.firmenname, phone: a.telefon || null, email: a.email || null } : null };
}

async function projects(E, N) {
  const out = { items: [], failed: [], oereb: null, curated: [] };
  const results = await geo.pool(LAYERS, 4, async L => {
    const res = await geo.identify(L.id, E, N, L.r, { geometry: true, limit: 50 });
    if (!Array.isArray(res)) { out.failed.push(L.id); return []; }
    return res.map(f => {
      const a = f.attrs || {};
      const name = pick(a, ['objname_de', 'facname_de', 'name', 'bezeichnung', 'projektname', 'standort', 'label', 'betrieb']) || L.topic;
      const status = L.hearing ? __t("in Anhörung (Entwurf)") : pick(a, ['facstatus_text_de', 'planningstatus_de', 'status_de', 'status', 'stand']) || null;
      return { layer: L.id, topic: L.topic, impact: L.impact, name, status, dist: Math.round(dist(f.geometry, E, N)),
        doc: pick(a, ['doc_web', 'url', 'link', 'objektblatt']), docTitle: pick(a, ['doc_title']), since: pick(a, ['validfrom'])?.slice(0, 10) || null };
    }).filter(x => x.dist <= L.r);
  });
  // gleiche Vorhaben (mehrere Teilflaechen) zusammenfassen, naechste Distanz behalten
  const seen = new Map();
  for (const it of results.flat()) {
    const k = `${it.topic}|${(it.name.match(/^Nr\.\s*\d+/) || [it.name])[0]}`, p = seen.get(k);
    if (!p) { seen.set(k, { ...it, statuses: it.status ? [it.status] : [] }); continue; }
    if (it.status && !p.statuses.includes(it.status)) p.statuses.push(it.status);
    if (it.name.length > p.name.length) p.name = it.name;
    if (it.dist < p.dist) p.dist = it.dist;
    if (!p.doc && it.doc) { p.doc = it.doc; p.docTitle = it.docTitle; }
  }
  for (const p of seen.values()) {
    p.hearing = p.statuses.some(s => /Anhörung/.test(s));
    p.status = p.statuses.join(' · ') || 'festgesetzt';
  }
  out.items = [...seen.values()].sort((a, b) => a.dist - b.dist).slice(0, 25);
  try { out.oereb = await oereb(E, N); } catch { out.failed.push('oereb'); }
  const commune = norm(out.oereb?.commune);
  const today = new Date().toISOString().slice(0, 10);
  out.curated = registry().filter(p => commune && (p.municipalities || []).some(m => norm(m) === commune))
    .map(p => ({ ...p, consultationOpen: !!(p.consultation && p.consultation.from <= today && today <= p.consultation.to) }));
  return out;
}

module.exports = { projects, LAYERS };
