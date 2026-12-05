'use strict';
// Grundstueck, Bauzone und Bauregeln.
// 1) OeREB-Kataster (alle Kantone, JSON-Auszug): Parzelle, Flaeche, Zonen mit Flaechenanteil, Empfindlichkeitsstufe,
//    ueberlagernde Festlegungen, Aenderungen mit Vorwirkung, Rechtsvorschriften (BZR).
// 2) Kanton Luzern: harmonisierter Zonenplan mit Kennzahlen (AZ/UeZ, Hoehen, Geschosse, Gebaeudelaenge).
// 3) Uebrige Kantone: Bauregeln je Gemeinde und Zone aus dem Register (Admin-Bereich, data/bauregeln.json).
//    Fehlt eine Gemeinde/Zone, wird sie in data/bauregeln-offen.json vorgemerkt.
const fs = require('fs'), path = require('path');
const cfg = require('./config'), geo = require('./geo');

const lc = o => Array.isArray(o) ? o.map(lc) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), lc(v)])) : o;
const T = (x, lang = 'de') => {
  if (x == null) return null;
  if (Array.isArray(x)) { const h = x.find(y => y.language === lang) || x.find(y => y.language === 'de') || x[0]; return h ? T(h.text ?? h, lang) : null; }
  if (typeof x === 'object') return T(x.localisedtext ?? x.text ?? null, lang);
  return String(x);
};
const num = v => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

// ---- OeREB-Auszug (JSON) lesen ----
function jsonUrl(pdfUrl, egrid, geometry = false) {
  if (!pdfUrl) return null;
  let u = pdfUrl.replace(/\/extract\/pdf\/?/i, '/extract/json/');
  if (!/GEOMETRY=/i.test(u)) u += (u.includes('?') ? '&' : '?') + `GEOMETRY=${geometry ? 'true' : 'false'}`;
  if (!/EGRID=/i.test(u) && egrid) u += `&EGRID=${egrid}`;
  return u;
}
// Welches Dokument ist das Bau- und Zonenreglement? Der OeREB-Auszug fuehrt daneben Zonenplaene, Teilaenderungen,
// Genehmigungen und Sondernutzungsplaene. Bewertung nach Titel: Reglement/Ordnung zaehlt, Plaene und Aenderungen nicht.
function docScore(title) {
  const t = String(title || '').toLowerCase(); if (!t) return -5;
  let s = 0;
  if (/bau-?\s*und\s*zonen(ordnung|reglement)|bau-?\s*und\s*nutzungsordnung|\b(bzo|bzr|bno|bnr)\b|baureglement|bauordnung|zonenreglement|zonenordnung|baugesetz|bauvorschriften|baurechtliche grundordnung|bau-?\s*und\s*zonenvorschriften|planungs-?\s*und\s*baureglement/.test(t)) s += 10;
  else if (/règlement.*(construction|communal|zones|urbanisme)|regolamento edilizio|norme di attuazione|règlement sur les constructions/.test(t)) s += 8;
  else if (/reglement|ordnung/.test(t)) s += 2;
  if (/änderung|ergänzung|nachtrag|genehmigung|beschluss|verfügung|reduktion|umsetzung|aufhebung|anpassung|festsetzung|\brrb\b|modification/.test(t)) s -= 8;
  else if (/teilrevision|révision partielle/.test(t)) s -= 4; // oft die nachgefuehrte Gesamtfassung, aber nach den Volltiteln
  if (/gestaltungsplan|überbauungsordnung|überbauungsplan|sondernutzung|quartierplan|bebauungsplan|baulinien|gewässerraum|waldgrenz|waldfeststellung|lärm|strassen|erschliessung|schutzverordnung|schutzzone|naturschutz|deponie|\bzpp\b|\bueo\b/.test(t)) s -= 10;
  if (/zonenplan|kulturlandplan|nutzungsplan\b|bauzonenplan|richtplan|\bplan\b(?!ungs)/.test(t) && !/reglement|ordnung|gesetz|vorschriften/.test(t)) s -= 9;
  if (/kanton|raumplanungsgesetz|\b(pbg|rpg|baug)\b|verordnung(?!.*gemeinde)/.test(t)) s -= 6;
  return s - Math.min(3, t.length / 60);
}
// Kandidaten in absteigender Eignung (nur Titel, die wie ein Reglement aussehen)
const rankDocs = docs => (docs || []).filter(d => d.url).map(d => ({ ...d, score: docScore(d.title) })).filter(d => d.score > 0).sort((a, b) => b.score - a.score);

// NW/OW (gis-daten.ch): LegendText ist nur der Ebenenname ("Grundnutzung Stans"); die eigentliche Zone steht in der
// Kartenlegende (Map.OtherLegend) beim Eintrag mit demselben TypeCode ("Gewerbezone 15, G15").
const specific = r => { const m = Array.isArray(r.map) ? r.map[0] : r.map, o = [].concat(m?.otherlegend || []).find(o => o.typecode && o.typecode === r.typecode); return o ? T(o.legendtext) : null; };
function parseExtract(raw) {
  const j = lc(typeof raw === 'string' ? JSON.parse(raw) : raw);
  const ex = j.extract || j.getextractbyidresponse?.extract; if (!ex) return null;
  const re = ex.realestate || {};
  // Einzelne Kantone liefern Listen mit nur einem Eintrag als Objekt statt als Liste
  const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
  const restr = arr(re.restrictiononlandownership).map(r => ({
    theme: r.theme?.code || '', sub: r.theme?.subcode || r.subtheme?.code || '', label: (specific(r) || T(r.legendtext) || T(r.localisedtext) || T(r.information) || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim(), layer: specific(r) ? T(r.legendtext) || '' : '',
    code: r.typecode || null, area: num(r.areashare), pct: num(r.partinpercent), length: num(r.lengthshare),
    geom: arr(r.geometry).map(g => g?.surface).filter(g => g?.coordinates),
    status: r.lawstatus?.code || null, docs: arr(r.legalprovisions).filter(d => (d.type?.code || '').toLowerCase() === 'legalprovision').map(d => ({ title: T(d.title), url: T(d.textatweb) || T(d.localisedtext) })),
  }));
  const isZone = r => /nutzungsplanung/i.test(r.theme) && !/vorwirkung/i.test(r.theme);
  const noOverlay = r => !/ueberlagernd|überlagernd|bauklasse|perimeter|plans? de site|inconstructible|plans? d.utilisation|gefahrenzone|gefahrengebiet|naturgefahr/i.test(r.sub + ' ' + r.theme + ' ' + r.label + ' ' + r.layer);
  const zr = restr.filter(r => isZone(r) && r.pct != null);
  let prim = zr.filter(r => /grundnutzung|primaire|nutzungszonen/i.test(r.theme + ' ' + r.sub + ' ' + r.layer) && noOverlay(r));
  if (!prim.length) prim = zr.filter(r => /^ch\.nutzungsplanung$/i.test(r.theme) && noOverlay(r));
  if (!prim.length) prim = zr.filter(noOverlay);
  // Ueberlagerungen, die manche Kantone im selben Thema fuehren (Ortsbildschutz, Bebauungsplan, Fundstaetten ...), sind keine Grundnutzung
  const OV = /ortsbildschutz|schutzzone|schutzgebiet|fundst(ä|ae)tt|arch(ä|ae)olog|bebauungsplan|gestaltungsplan|quartierplan|sondernutzungsplan|(ü|ue)berbauungs(ordnung|plan)|baulinie|gew(ä|ae)sserraum|grundwasserschutz|denkm(a|ä|ae)l|inventar|planungszone|pflicht$|schutzbereich|kantonaler nutzungsplan|h(ö|oe)here bauten|hochhaus(gebiet|zone)|gartenanlage/i;
  if (prim.some(r => !OV.test(r.label))) prim = prim.filter(r => !OV.test(r.label));
  if (!prim.length) prim = zr;
  // Grundnutzungen teilen die Parzelle auf: Eintraege, die ueber 100 % hinausgehen, sind ebenfalls Ueberlagerungen
  let cum = 0;
  // Bei gleichem Anteil zuerst Eintraege, die sich selbst als Zone bezeichnen (Kantone ohne Unterthemen, z.B. Aargau)
  const zw = r => /zone\b|zone \[|zone$/i.test(r.label) ? 1 : 0;
  const zones = prim.sort((a, b) => (b.pct || 0) - (a.pct || 0) || zw(b) - zw(a)).filter((r, i, a) => a.findIndex(x => x.label === r.label) === i)
    .filter((r, i) => { if (i > 0 && cum + (r.pct || 0) > 105) return false; cum += r.pct || 0; return true; });
  const overlays = restr.filter(r => isZone(r) && !zones.includes(r)).map(r => r.label).filter((v, i, a) => v && a.indexOf(v) === i);
  const es = restr.filter(r => /laermempfindlichkeit/i.test(r.theme)).sort((a, b) => (b.pct || 0) - (a.pct || 0)).map(r => ({ label: r.label, pct: r.pct }))
    .filter((r, i, a) => a.findIndex(x => x.label === r.label) === i);
  const vorwirkung = restr.filter(r => /vorwirkung/i.test(r.theme) || r.status === 'changeWithPreEffect' || r.status === 'changeWithoutPreEffect').map(r => r.label).filter((v, i, a) => v && a.indexOf(v) === i);
  const other = restr.filter(r => !isZone(r) && !/laermempfindlichkeit|vorwirkung/i.test(r.theme)).map(r => ({ theme: r.theme, label: r.label }))
    .filter((r, i, a) => r.label && a.findIndex(x => x.label === r.label) === i);
  const docs = []; for (const r of restr) for (const d of r.docs) if (d.url && !docs.some(x => x.url === d.url)) docs.push(d);
  docs.sort((a, b) => docScore(b.title) - docScore(a.title));
  return {
    limit: re.limit?.coordinates ? { type: re.limit.type || 'MultiPolygon', coordinates: re.limit.coordinates } : null, zoneGeom: zones[0]?.geom?.length ? zones[0].geom : null,
    number: re.number || null, egrid: re.egrid || null, area: num(re.landregistryarea), type: T(re.type?.text) || null,
    municipality: re.municipalityname || T(re.municipality) || null, bfs: num(re.municipalitycode || re.fosnr), canton: re.canton || null,
    zones: zones.map(({ label, code, area, pct, status }) => ({ label, code, area, pct, status })), overlays, es, vorwirkung, other, docs: docs.slice(0, 12),
  };
}

// ---- Kanton Luzern: Kennzahlen aus dem harmonisierten Zonenplan ----
const LU_ZONE_URL = 'https://svc.geo.lu.ch/geoshare2/rest/services/managed/WKOEREBX_COL_V2_MP/MapServer/870/query';
async function luRules(E, N) {
  const u = `${LU_ZONE_URL}?geometry=${E},${N}&geometryType=esriGeometryPoint&inSR=2056&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json`;
  const j = await geo.fetchJson(u, { retries: 1, timeoutMs: 20000 });
  const a = j?.features?.[0]?.attributes; if (!a) return null;
  const bauweise = { 1: 'offen', 2: 'geschlossen' }[a.BAUWEISE] || null;
  return rulesClean({ source: 'Kanton Luzern, harmonisierter Zonenplan', url: 'https://www.geo.lu.ch/map/oereb/', zone: a.ZONTYP_BEZ || null, abbr: a.ZONTYP_ABK || null,
    az: a.AZ, uez: a.UEZ1_MAX ?? a.UEZ1_AN, uezMin: a.UEZ1_MIN, gruen: a.GRUENFLZI, hoehe: a.GESHOE_MAX ?? a.GESHOE_AN, fassade: a.FAHOE_MAX, traufe: a.TRAUFHOEHE,
    geschosse: a.GESCHOSSZAHL, laenge: a.GEBLAENGE, breite: a.GEBBREITE, wohnanteil: a.WOHANT_MAX ?? a.WOHANT_AN, es: a.LAERMEMPF, bauweise,
    artikel: a.BZR_ARTIKEL, notes: [a.BZR_WEITERE, a.BEMERKUNG].filter(Boolean).join(' · ') || null, inKraft: a.DATEOFVALID ? new Date(a.DATEOFVALID).toISOString().slice(0, 10) : null });
}
const FIELDS = ['az', 'uez', 'uezMin', 'gruen', 'gfz', 'bmz', 'dichteMin', 'hoehe', 'fassade', 'fassadeGiebel', 'first', 'traufe', 'geschosse', 'laenge', 'breite', 'wohnanteil', 'es', 'grenzKlein', 'grenzGross'];
// Textangaben je Zone und allgemeine Vorschriften des Reglements (Schema 2, fuer die Projektierung)
const TEXTS = ['zone', 'abbr', 'notes', 'artikel', 'bauweise', 'confidence', 'nutzung', 'dach', 'sonder'];
const ALLG = ['dichte', 'attika', 'dachAllg', 'gebaeudeabstand', 'strassenabstand', 'anbauten', 'parkierung', 'bonus', 'umgebung', 'messweise', 'erlass'];
const SCHEMA = 2;
// Text auf eine Laenge kuerzen, ohne mitten im Satz abzubrechen
const clip = (t, n) => { t = String(t).trim(); if (t.length <= n) return t; const c = t.slice(0, n), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; ')); return i > n * 0.4 ? c.slice(0, i + 1) : c.replace(/\s+\S*$/, '') + ' …'; };
// Aktuell = Schema 2 und allgemeine Vorschriften vorhanden oder mit dem neuen Leseauftrag (Fassung 2) gesucht
const isCurrent = (schema, pv, hasAllg) => (schema || 1) >= SCHEMA && ((pv || 1) >= 2 || !!hasAllg);
const cleanAllg = a => { const o = {}; for (const k of ALLG) if (a && typeof a[k] === 'string' && a[k].trim()) o[k] = clip(a[k], 420); return Object.keys(o).length ? o : null; };
function rulesClean(r) {
  const o = { ...r }; for (const f of FIELDS) { const n = num(o[f]); if (n == null || n <= 0 || n >= 9999) delete o[f]; else o[f] = n; }
  for (const k of Object.keys(o)) if (o[k] == null || o[k] === '') delete o[k];
  if (o.keineZiffer !== true) delete o.keineZiffer;
  // gueltig auch ohne Zahl, wenn das Reglement ausdruecklich keine Nutzungsziffer kennt oder Textvorschriften vorliegen
  return FIELDS.some(f => f in o) || o.keineZiffer || o.nutzung || o.sonder ? o : null;
}

// ---- Register je Gemeinde (Admin) ----
const REG = () => path.join(cfg.dataDir, 'bauregeln.json'), OPEN = () => path.join(cfg.dataDir, 'bauregeln-offen.json');
const SEED = path.join(__dirname, '..', 'content', 'bauregeln.json');
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const writeJ = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1)); };
const keyOf = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function registry() { const seed = readJ(SEED), own = readJ(REG()); const out = { ...seed }; for (const [b, g] of Object.entries(own)) out[b] = { ...(seed[b] || {}), ...g, zones: { ...(seed[b]?.zones || {}), ...(g.zones || {}) } }; return out; }
function lookup(bfs, zoneLabel) {
  const g = registry()[String(bfs)]; if (!g) return null;
  const z = g.zones?.[keyOf(zoneLabel)]; if (!z) return null;
  return rulesClean({ source: z.auto ? 'Bau- und Zonenreglement der Gemeinde, automatisch ausgelesen' : (g.source || 'Bau- und Zonenreglement der Gemeinde'), url: g.url || null, stand: g.stand || null, ...z, zone: z.zone || zoneLabel,
    allgemein: cleanAllg(g.allgemein) });
}
function saveRule({ bfs, municipality, zoneLabel, source, url, stand, allgemein, ...vals }) {
  if (!bfs || !zoneLabel) throw new Error('Gemeinde (BFS) und Zone sind nötig.');
  const d = readJ(REG()), b = String(bfs); d[b] = d[b] || { municipality, zones: {} };
  if (municipality) d[b].municipality = municipality; if (source) d[b].source = source; if (url) d[b].url = url; if (stand) d[b].stand = stand;
  const z = {}; for (const f of FIELDS) if (vals[f] !== undefined && vals[f] !== '') z[f] = num(vals[f]);
  for (const f of TEXTS) if (vals[f]) z[f] = clip(vals[f], 420);
  if (vals.auto) z.auto = true; if (vals.keineZiffer === true) z.keineZiffer = true; if (vals.schema) z.schema = +vals.schema; if (vals.pv) z.pv = +vals.pv;
  const ag = cleanAllg(allgemein); if (ag) d[b].allgemein = ag;
  d[b].zones[keyOf(zoneLabel)] = { ...z, label: zoneLabel, savedAt: new Date().toISOString() }; writeJ(REG(), d);
  const o = readJ(OPEN()); delete o[`${b}|${keyOf(zoneLabel)}`]; writeJ(OPEN(), o);
  return d[b].zones[keyOf(zoneLabel)];
}
function saveCatalog({ bfs, municipality, canton, docUrl, zones, confidence, allgemein, schema, pv }) {
  const d = readJ(REG()), b = String(bfs); d[b] = d[b] || { municipality, zones: {} };
  Object.assign(d[b], { municipality: municipality || d[b].municipality, canton, url: docUrl, catalog: zones, catalogConfidence: confidence || null, catalogSchema: schema || 1, catalogPv: pv || 1, catalogAt: new Date().toISOString() });
  const ag = cleanAllg(allgemein); if (ag) d[b].allgemein = ag;
  // automatisch abgeleitete Zonen aus einem aelteren Katalog verwerfen: sie werden beim naechsten Auftrag neu zugeordnet
  for (const [k, z] of Object.entries(d[b].zones || {})) if (z.auto && (z.schema || 1) < (schema || 1)) delete d[b].zones[k];
  writeJ(REG(), d);
}
// Entfernt den Katalog einer Gemeinde samt den daraus automatisch abgeleiteten Zonen (von Hand erfasste bleiben)
function removeCatalog(bfs) {
  const d = readJ(REG()), b = String(bfs); if (!d[b]) return false;
  for (const k of ['catalog', 'catalogConfidence', 'catalogAt', 'catalogSchema', 'catalogPv', 'allgemein']) delete d[b][k];
  for (const [k, z] of Object.entries(d[b].zones || {})) if (z.auto) delete d[b].zones[k];
  if (!Object.keys(d[b].zones || {}).length) delete d[b];
  writeJ(REG(), d); return true;
}
const catalogOf = bfs => registry()[String(bfs)]?.catalog || null;
const catalogSchema = bfs => { const g = registry()[String(bfs)]; return g?.catalog ? g.catalogSchema || 1 : 0; };
const catalogCurrent = bfs => { const g = registry()[String(bfs)]; return !!g?.catalog && isCurrent(g.catalogSchema, g.catalogPv, cleanAllg(g.allgemein)); };
// Lokaler Abgleich OeREB-Bezeichnung <-> Katalog (Abkuerzung als eigenes Wort oder gleiche Bezeichnung)
function matchLocal(catalog, label) {
  const L = keyOf(label), words = new Set(String(label).toUpperCase().split(/[^A-Z0-9ÄÖÜ-]+/));
  const exact = catalog.findIndex(z => keyOf(z.zone) === L); if (exact >= 0) return exact;
  const ab = catalog.filter(z => z.abbr && words.has(String(z.abbr).toUpperCase())); if (ab.length === 1) return catalog.indexOf(ab[0]);
  const inc = catalog.filter(z => z.zone && (L.includes(keyOf(z.zone)) || keyOf(z.zone).includes(L)) && L.length > 4); if (inc.length === 1) return catalog.indexOf(inc[0]);
  return -1;
}
function markOpen({ bfs, municipality, canton, zone, docs, orderId }) {
  if (!bfs || !zone) return; const o = readJ(OPEN()), k = `${bfs}|${keyOf(zone)}`;
  const e = o[k] || { bfs, municipality, canton, zone, docs: docs || [], orders: [], firstAt: new Date().toISOString() };
  if (orderId && !e.orders.includes(orderId)) e.orders.push(orderId); e.lastAt = new Date().toISOString(); o[k] = e; writeJ(OPEN(), o);
}
const openList = () => Object.values(readJ(OPEN())).sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
const ownList = () => readJ(REG());

// Hinweise aus der Zonenbezeichnung (z.B. «Wohnzone bis 11m», «W2», «AZ 0.4»)
function fromLabel(label) {
  const s = String(label || ''), o = {};
  const h = s.match(/bis\s*(\d{1,2}(?:[.,]\d)?)\s*m\b/i); if (h) o.hoeheKlasse = num(h[1]);
  const az = s.match(/\bAZ\s*[:=]?\s*(\d[.,]\d+)/i); if (az) o.az = num(az[1]);
  const uz = s.match(/\b(?:ÜZ|UEZ|UZ)\s*[:=]?\s*(\d[.,]\d+)/i); if (uz) o.uez = num(uz[1]);
  const w = s.match(/\b[WK]\s?(\d)\b|(\d)-geschossig/i); if (w) o.geschosse = num(w[1] || w[2]);
  return Object.keys(o).length ? o : null;
}

// Bebauungspotenzial: grobe Rechnung aus Flaeche und Kennzahlen
// Arbeits-, Gewerbe- und Industriezonen: Geschosshoehen sind nicht typisiert, daher keine Geschosszahl aus der Hoehe schaetzen
const WORK = { test: z => /arbeit|industrie|gewerbe|activit|artisan|industri|lavorativ/i.test(z) && !/wohn|misch|kern|dorf|zentrum|habitat|mixte|residenz|abitativ/i.test(z) };
function potential(p, r, hint) {
  if (!p) return null;
  const zoneArea = p.zones?.[0]?.area || p.area; if (!zoneArea) return null;
  const out = { zoneArea };
  let geschosse = null, src = null;
  if (r?.geschosse) { geschosse = r.geschosse; src = 'regel'; }
  else if (r?.hoehe && !WORK.test(`${r.zone || ''} ${p.zones?.[0]?.label || ''}`)) { geschosse = Math.max(1, Math.floor((r.hoehe - 1) / 3)); src = 'hoehe'; }
  else if (hint?.geschosse) { geschosse = hint.geschosse; src = 'label'; }
  else if (r?.fassade && !WORK.test(`${r.zone || ''} ${p.zones?.[0]?.label || ''}`)) { geschosse = Math.max(1, Math.floor(r.fassade / 3)); src = 'hoehe'; }
  else if (hint?.hoeheKlasse) { geschosse = Math.max(1, Math.floor((hint.hoeheKlasse - 1) / 3)); src = 'hoehe'; }
  if (geschosse) { out.geschosse = geschosse; out.geschosseQuelle = src; out.geschosseGeschaetzt = src === 'hoehe'; }
  const az = r?.az ?? hint?.az, uez = r?.uez ?? hint?.uez;
  if (az) { out.gf = Math.round(zoneArea * az); if (geschosse) out.perFloor = Math.round(zoneArea * az / geschosse); }
  if (r?.gfz) out.gfGfz = Math.round(zoneArea * r.gfz);
  if (r?.bmz) out.volume = Math.round(zoneArea * r.bmz);
  if (uez) { out.footprint = Math.round(zoneArea * uez); if (geschosse) out.gfFromUez = Math.round(zoneArea * uez * geschosse); }
  return out;
}

// Luzern: Zahlen des Kantons gehen vor, das Reglement ergaenzt fehlende Masse und alle Textvorschriften
function mergeLu(lu, det) {
  if (!det) return lu;
  const m = { ...det, ...lu, allgemein: det.allgemein || null, notes: lu.notes || det.notes || null,
    source: 'Kanton Luzern, harmonisierter Zonenplan; ergänzt aus dem Bau- und Zonenreglement der Gemeinde' };
  if (lu.az != null || lu.uez != null) delete m.keineZiffer;
  for (const k of Object.keys(m)) if (m[k] == null) delete m[k];
  return m;
}
const NONBUILD = /landwirtschaft|wald|nichtbau|übriges gebiet|uebriges gebiet|strasse|verkehr|gewässer|gewaesser|agricole|forêt|agricola|bosco/i;
const BZR_RE = /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|règlement.*(construction|communal|zones)|regolamento edilizio|norme di attuazione/i;
const pickDoc = docs => rankDocs(docs)[0] || null;
async function fetchAll(E, N, oe) {
  const out = { parcel: null, rules: null, hint: null, potential: null, failed: [] };
  if (oe?.pdf) {
    // Mit Geometrie (Parzellenform fuer das Baufeld); manche Kantone liefern damit mehrere MB, daher Rueckfall ohne Geometrie
    try { const raw = await geo.fetchJson(jsonUrl(oe.pdf, oe.egrid, true), { retries: 0, timeoutMs: 45000 }); out.parcel = parseExtract(raw); } catch (e) { out.parcel = null; }
    if (!out.parcel) try { const raw = await geo.fetchJson(jsonUrl(oe.pdf, oe.egrid), { retries: 1, timeoutMs: 30000 }); out.parcel = parseExtract(raw); }
    catch (e) { out.failed.push('oereb-json'); out.error = e.message; }
  }
  const canton = out.parcel?.canton || oe?.canton, bfs = out.parcel?.bfs || oe?.bfs, zone = out.parcel?.zones?.[0]?.label;
  // Kanton Luzern: Kennzahlen aus dem harmonisierten Zonenplan des Kantons; die Vorschriften fuer die Planung
  // (Abstaende, Dach, Attika, Parkierung ...) kommen wie ueberall aus dem Reglement der Gemeinde und werden unten ergaenzt.
  let lu = null;
  if (canton === 'LU') { try { lu = await luRules(E, N); } catch { out.failed.push('lu-zonenplan'); } }
  if (!out.rules && bfs && zone) out.rules = lookup(bfs, zone);
  // Automatisch gelesene Angaben nach altem Schema (nur Kennzahlen) werden einmal neu gelesen; scheitert das, bleiben sie gueltig
  let stale = null;
  if (out.rules?.auto && !isCurrent(out.rules.schema, out.rules.pv, out.rules.allgemein) && cfg.anthropicKey) { stale = out.rules; out.rules = null; }
  const build = !!(bfs && zone && !NONBUILD.test(zone));
  // Bezeichnung fuer die Suche im Reglement: in Luzern nennt der Kataster die harmonisierte Zone ("Wohnzone bis 11m"),
  // das Reglement die Gemeindezone ("2-geschossige Wohnzone"); beide mitgeben.
  const aiLabel = lu?.zone && keyOf(lu.zone) !== keyOf(zone) ? `${lu.zone}${lu.abbr ? ` (${lu.abbr})` : ''}; im ÖREB-Kataster als «${zone}» geführt` : zone;
  const fromCatalog = async () => {
    const cat = catalogOf(bfs); if (!cat?.length) return;
    let i = matchLocal(cat, zone); if (i < 0 && lu?.zone) i = matchLocal(cat, lu.zone);
    if (i < 0 && cfg.anthropicKey) { try { i = await require('./bzr-ai').mapZone(cat, aiLabel, out.parcel?.zones?.[0]?.code); } catch (e) { out.failed.push('zonen-zuordnung'); } }
    if (i >= 0) { saveRule({ bfs, municipality: out.parcel?.municipality, zoneLabel: zone, auto: true, confidence: registry()[String(bfs)]?.catalogConfidence, schema: catalogSchema(bfs), pv: registry()[String(bfs)]?.catalogPv || 1, ...cat[i] }); out.rules = lookup(bfs, zone); }
  };
  // Gemeinde vorab erfasst (Katalog aller Zonen, aktuelles Schema): passende Zone zuordnen
  if (!out.rules && build && catalogCurrent(bfs)) await fromCatalog();
  // Noch keine Regeln: Reglement automatisch lesen (Claude API) und fuer kuenftige Auftraege speichern
  if (!out.rules && build && cfg.anthropicKey) {
    const doc = pickDoc(out.parcel?.docs);
    if (!doc) out.aiNote = 'kein Reglement unter den Dokumenten des Auszugs';
    if (doc) {
      try {
        const ai = await require('./bzr-ai').readRules({ docUrl: doc.url, municipality: out.parcel?.municipality, canton, zoneLabel: aiLabel, zoneCode: out.parcel?.zones?.[0]?.code });
        out.aiDoc = doc.title || doc.url;
        if (ai?.found) {
          saveRule({ bfs, municipality: out.parcel?.municipality, zoneLabel: zone, url: doc.url, auto: true, ...ai });
          out.rules = lookup(bfs, zone);
        } else out.aiNote = ai?.notes || 'Zone im Reglement nicht gefunden';
      } catch (e) { out.failed.push('bzr-ki'); out.aiError = e.message; }
    }
  }
  // Rueckfall: aelterer Katalog bzw. frueher gelesene Kennzahlen
  if (!out.rules && build && catalogSchema(bfs) > 0 && !catalogCurrent(bfs)) await fromCatalog();
  if (!out.rules && stale) out.rules = stale;
  if (lu) out.rules = mergeLu(lu, out.rules);
  // Website der Gemeinde (fuer den Verweis auf die Bauverwaltung); fehlt sie, entfaellt nur der Link
  out.bfs = bfs || null; out.municipality = out.parcel?.municipality || null;
  out.web = await require('./gemeinde-web').lookup(bfs).catch(() => null);
  out.hint = fromLabel(zone);
  out.potential = potential(out.parcel, out.rules, out.hint);
  // Baufeld aus Parzellenform und Grenzabstaenden. Liegt nur ein Teil der Parzelle in der Bauzone, wird das Baufeld
  // auf diesen Teil beschraenkt (Zonengeometrie aus dem Auszug); fehlt sie, entfaellt die Rechnung.
  try {
    const lim = out.parcel?.limit, z0 = out.parcel?.zones?.[0], x0 = lim?.coordinates?.flat(3)?.[0], whole = z0?.pct == null || z0.pct >= 95;
    if (lim && out.rules?.grenzKlein && build && (whole || out.parcel.zoneGeom) && x0 > 2400000 && x0 < 2900000)
      out.envelope = require('./envelope').compute(lim, out.rules, { landArea: out.parcel.area, zoneGeom: whole ? null : out.parcel.zoneGeom, zoneArea: z0?.area });
  } catch (e) { out.failed.push('baufeld'); }
  if (out.parcel) delete out.parcel.zoneGeom;
  if (out.parcel) delete out.parcel.limit;
  out.needsRules = !out.rules && !!zone && !NONBUILD.test(zone);
  return out;
}
module.exports = { docScore, rankDocs, pickDoc, saveCatalog, removeCatalog, catalogOf, catalogSchema, catalogCurrent, SCHEMA, ALLG, TEXTS, matchLocal, fetchAll, parseExtract, jsonUrl, lookup, saveRule, markOpen, openList, ownList, fromLabel, potential, FIELDS, keyOf };
