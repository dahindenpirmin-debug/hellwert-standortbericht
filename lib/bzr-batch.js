'use strict';
// Vorab-Erfassung der Bau- und Zonenreglemente (alle Zonen je Gemeinde), laeuft im Webserver-Prozess im Hintergrund.
// Start: Admin-Seite ("Bauregeln vorab erfassen") oder Umgebungsvariable BZR_BATCH_BUDGET (startet nach jedem Neustart
// automatisch weiter, bis das Budget erreicht ist). Fortsetzbar; Zustand in $DATA_DIR/bzr-batch-state.json.
const fs = require('fs'), path = require('path');
const cfg = require('./config'), geo = require('./geo'), B = require('./baurecht'), AI = require('./bzr-ai');
const { projects } = require('./projects');

const DE = ['ZH', 'LU', 'UR', 'SZ', 'OW', 'NW', 'GL', 'ZG', 'SO', 'BS', 'BL', 'SH', 'AR', 'AI', 'SG', 'AG', 'TG'], MIXED = ['BE', 'FR', 'VS', 'GR'];
const STATE = path.join(cfg.dataDir, 'bzr-batch-state.json'), LOG = path.join(cfg.dataDir, 'bzr-batch.log'), LAST = path.join(cfg.dataDir, 'bzr-batch-last.json');
const FR_IT = /règlement|reglement communal|plan d.affectation|regolamento|piano regolatore|norme di attuazione|\bloi\b|\blegge\b/i;
const BZR = /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|zonenordnung/i;
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let running = false, stopReq = false, current = null;
// Fassung der Dokumentwahl (2 = Bewertung der Titel statt erster Treffer, zweiter Kandidat)
const DV = 2;

// Punkte, die sicher in der Gemeinde liegen: Wohngebaeude aus dem eidg. Gebaeude- und Wohnungsregister (Gemeindenummer exakt).
// Frueher diente das Ortszentrum aus dem Ortsnamenverzeichnis; gleichnamige Weiler anderer Gemeinden (Au in St. Gallen,
// Allmendingen bei Thun) fuehrten dabei zum Reglement der falschen Gemeinde.
async function pointsIn(bfs) {
  const j = await geo.fetchJson(`${geo.API}/rest/services/api/MapServer/find?layer=ch.bfs.gebaeude_wohnungs_register&searchField=ggdenr&searchText=${bfs}&returnGeometry=true&sr=2056&contains=false`, { retries: 2, timeoutMs: 30000 });
  const all = (j.results || []).filter(x => +x.attributes?.ggdenr === +bfs && +x.attributes?.gstat === 1004 && x.geometry?.x && x.geometry?.y);
  const res = all.filter(x => [1020, 1030].includes(+x.attributes.gkat)), src = res.length >= 5 ? res : all;
  const n = Math.min(6, src.length), out = [];
  for (let i = 0; i < n; i++) { const g = src[Math.floor(i * src.length / n)].geometry; out.push([Math.round(g.x), Math.round(g.y)]); }
  return out;
}
// Aktuelle Gemeindenummer an einem Punkt (Gemeindegrenzen swisstopo)
async function bfsAt(E, N) {
  const j = await geo.fetchJson(`${geo.API}/rest/services/api/MapServer/identify?geometryType=esriGeometryPoint&geometry=${E},${N}&imageDisplay=1,1,96&mapExtent=${E - 1},${N - 1},${E + 1},${N + 1}&tolerance=0&layers=all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill&returnGeometry=false&sr=2056`, { retries: 2, timeoutMs: 20000 });
  const a = (j.results || []).map(x => x.attributes).find(a => a.is_current_jahr && a.objektart === 0) || (j.results || []).map(x => x.attributes).find(a => a.is_current_jahr);
  return a ? +a.gde_nr : null;
}
// Einmalige Bereinigung der Ergebnisse aus der ersten Fassung: Kataloge, die am falschen Ort erhoben wurden oder nur
// "tiefe" Sicherheit haben, werden entfernt; "kein Reglement" wird mit den neuen Punkten nochmals versucht.
async function cleanup(st, byBfs, save) {
  let removed = 0, retry = 0, open = 0;
  for (const [bfs, e] of Object.entries(st.done)) {
    if (e.v === 2) continue;
    if (e.skip && /kein/.test(e.skip)) { delete st.done[bfs]; retry++; continue; }
    if (e.zones == null) continue;
    const g = byBfs.get(+bfs); let ok = false;
    if (!g?.c) { e.v = 2; continue; }
    try { ok = (await bfsAt(g.c.E, g.c.N)) === +bfs; } catch { open++; continue; } // Abfrage ausgefallen: beim naechsten Lauf nochmals
    if (!ok) { B.removeCatalog(bfs); delete st.done[bfs]; removed++; log(`bereinigt: ${g?.name || bfs} – am falschen Ort erhoben, wird neu gelesen`); }
    else if (e.confidence === 'tief') { B.removeCatalog(bfs); e.saved = false; e.v = 2; removed++; log(`bereinigt: ${g.name} – Sicherheit tief, Katalog verworfen`); }
    else e.v = 2;
  }
  st.v2 = !open; save();
  if (removed || retry) log(`Bereinigung: ${removed} Kataloge entfernt, ${retry} Gemeinden ohne Reglement werden nochmals versucht`);
}

function log(msg) { const l = `${new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Zurich' })} ${msg}`; console.log('[bzr-batch]', msg); try { fs.appendFileSync(LOG, l + '\n'); } catch {} }

function status() {
  const st = readJ(STATE), d = Object.values(st.done || {});
  let tail = []; try { tail = fs.readFileSync(LOG, 'utf8').trim().split('\n').slice(-25); } catch {}
  return { running, current, parallel: st.parallel || 1, budget: st.budget || null, spent: +(st.spent || 0).toFixed(2), ok: d.filter(x => x.zones != null && x.saved !== false).length,
    zones: d.reduce((s, x) => s + (x.saved !== false ? x.zones || 0 : 0), 0), skipped: d.filter(x => x.skip).length, errors: d.filter(x => x.error).length, tail };
}

async function run({ budget = 190, parallel = 1, limit = 5000, priceIn = 2, priceOut = 10 } = {}) {
  if (running) return false;
  if (!cfg.anthropicKey) { log('Kein ANTHROPIC_API_KEY gesetzt.'); return false; }
  running = true; stopReq = false;
  const PIN = priceIn / 1e6, POUT = priceOut / 1e6;
  const st = readJ(STATE); st.spent = st.spent || 0; st.done = st.done || {}; st.budget = budget; st.active = true; st.parallel = parallel;
  const save = () => { try { fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); } catch {} };
  const alle = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'gemeinden.json'), 'utf8')).items);
  const gem = alle
    .filter(g => g.c && (DE.includes(g.kt) || MIXED.includes(g.kt))).sort((a, b) => (b.dw || 0) - (a.dw || 0)).slice(0, limit);
  if (!st.v2) { try { await cleanup(st, new Map(alle.map(g => [g.bfs, g])), save); } catch (e) { log('Bereinigung fehlgeschlagen: ' + e.message); } }
  // offen: noch nie gelesen, Fehler, oder nach altem Schema gelesen (nur Kennzahlen, ohne Angaben fuer die Projektierung)
  const todo = gem.filter(g => { const e = st.done[g.bfs];
    if (!e || e.error) return !B.catalogCurrent(g.bfs);
    // schon gelesen: nochmals nur, wenn der Katalog nicht aktuell ist und der neue Leseauftrag (Fassung 2) noch nicht lief
    // Dokumentwahl verbessert (DV): frueher nicht Gespeichertes und "kein Reglement" nochmals versuchen
    if ((e.dv || 1) < DV && (e.saved === false || /kein Reglement/.test(e.skip || ''))) return true;
    return e.zones != null && !((e.pv || 1) >= 2) && !B.catalogCurrent(g.bfs); });
  log(`Start: ${gem.length} Gemeinden, offen ${todo.length}, bisher USD ${st.spent.toFixed(2)}, Budget USD ${budget}, parallel ${parallel}`);
  let n = 0, errRow = 0, stop = false;
  try {
    await geo.pool(todo, parallel, async g => {
      if (stop || stopReq || st.spent >= budget) { stop = true; return; }
      const tag = `${g.name} (${g.kt}, ${g.dw || '?'} Whg.)`; current = tag;
      try {
        let parcel = null, docs = [];
        const pts = await pointsIn(g.bfs);
        if (!pts.length) { st.done[g.bfs] = { skip: 'keine Gebäude im Register', v: 2 }; log(`übersprungen ${tag} – keine Gebäude gefunden`); return save(); }
        for (const [E, N] of pts) {
          const p = await projects(E, N);
          if (p.oereb?.bfs && +p.oereb.bfs !== +g.bfs) continue; // Punkt liegt nicht in dieser Gemeinde
          const raw = p.oereb?.pdf ? await geo.fetchJson(B.jsonUrl(p.oereb.pdf, p.oereb.egrid), { retries: 1, timeoutMs: 30000 }).catch(() => null) : null;
          const pc = raw ? B.parseExtract(raw) : null;
          if (pc?.bfs && +pc.bfs !== +g.bfs) continue; // Sicherheitsnetz: Auszug gehoert zu einer anderen Gemeinde
          parcel = pc; docs = parcel?.docs || [];
          if (B.rankDocs(docs).length) break;
        }
        const cands = B.rankDocs(docs).slice(0, 2); let doc = cands[0] || null;
        if (!doc) { st.done[g.bfs] = { skip: 'kein Reglement im OeREB', docs: docs.slice(0, 4).map(d => d.title), v: 2, dv: DV }; log(`übersprungen ${tag} – kein Reglement${docs.length ? ` [${docs.slice(0, 2).map(d => (d.title || '').slice(0, 40)).join(' | ')}]` : ''}`); return save(); }
        if (MIXED.includes(g.kt) && FR_IT.test(doc.title || '')) { st.done[g.bfs] = { skip: 'französisch/italienisch', v: 2, dv: DV }; log(`übersprungen ${tag} – Sprache`); return save(); }
        // Bis zu zwei Kandidaten: liefert der beste Titel nichts Brauchbares, den zweiten versuchen
        let res = null; const usage = { input_tokens: 0, output_tokens: 0 };
        for (const cand of cands) {
          let r;
          for (let i = 0; i < 4; i++) {
            try { r = await AI.readCatalog({ docUrl: cand.url, municipality: parcel?.municipality || g.name, canton: g.kt }); break; }
            catch (e) { if (e.usage) { st.spent += (e.usage.input_tokens || 0) * PIN + (e.usage.output_tokens || 0) * POUT; e.usage = null; }
              if (/429|rate.?limit|overloaded|529/i.test(e.message) && i < 3) { log(`warte (Rate-Limit) ${tag}`); await sleep(60000 * (i + 1)); } else if (cand === cands[cands.length - 1] && !res) throw e; else { log(`Kandidat nicht lesbar ${tag} [${(cand.title || '').slice(0, 40)}]: ${e.message.slice(0, 60)}`); break; } }
          }
          if (!r) continue;
          usage.input_tokens += r.usage?.input_tokens || 0; usage.output_tokens += r.usage?.output_tokens || 0;
          const good = r.zones.length >= 2 && r.confidence !== 'tief';
          if (!res || good || r.zones.length > res.zones.length) { res = r; doc = cand; }
          if (good) break;
        }
        if (!res) throw new Error('Reglement nicht lesbar');
        res.usage = usage;
        const u = res.usage || {}, cost = (u.input_tokens || 0) * PIN + (u.output_tokens || 0) * POUT;
        st.spent += cost; errRow = 0;
        // Nur verlaessliche Kataloge speichern; bei "tief" liest der Bericht die Zone beim Auftrag einzeln
        const keep = res.zones.length > 0 && res.confidence !== 'tief';
        if (keep) B.saveCatalog({ bfs: g.bfs, municipality: parcel?.municipality || g.name, canton: g.kt, docUrl: doc.url, zones: res.zones, confidence: res.confidence, allgemein: res.allgemein, schema: res.schema, pv: res.pv });
        try { fs.writeFileSync(LAST, JSON.stringify({ gemeinde: g.name, kanton: g.kt, reglement: doc.title, url: doc.url, confidence: res.confidence, allgemein: res.allgemein, zones: res.zones }, null, 1)); } catch {}
        st.done[g.bfs] = { zones: res.zones.length, cost: +cost.toFixed(3), confidence: res.confidence, stop: res.stop, saved: keep, doc: (doc.title || '').slice(0, 80), v: 2, dv: DV, s: res.schema || 1, pv: res.pv || 1, allg: !!res.allgemein };
        log(`${++n}. ${tag}: ${res.zones.length} Zonen${res.allgemein ? ' + allg.' : ''}, ${res.confidence || '?'}${keep ? '' : ` – nicht gespeichert [${(doc.title || '').slice(0, 50)}]`}, USD ${cost.toFixed(2)} (total ${st.spent.toFixed(2)})`);
      } catch (e) {
        if (e.usage) st.spent += (e.usage.input_tokens || 0) * PIN + (e.usage.output_tokens || 0) * POUT;
        st.done[g.bfs] = { error: e.message.slice(0, 200) }; log(`Fehler ${tag} ${e.message.slice(0, 160)}`);
        if (/credit|balance|billing/i.test(e.message)) { stop = true; log('Guthaben aufgebraucht – Stopp.'); }
        // Systematischer Fehler (z.B. falscher API-Aufruf): nach 6 Fehlern in Folge anhalten statt alle Gemeinden durchzugehen
        if (/^4\d\d /.test(e.message) && ++errRow >= 6) { stop = true; log('6 API-Fehler in Folge – Stopp, bitte prüfen.'); }
      }
      save();
    });
  } finally { running = false; current = null; st.active = false; save(); } // nur ein Abbruch durch Neustart laesst active=true stehen
  log(`fertig. Erfasst in diesem Lauf: ${n}, Kosten total USD ${st.spent.toFixed(2)}${stop || stopReq ? ' (angehalten)' : ''}`);
  return true;
}

function stop() { stopReq = true; }
const last = () => readJ(LAST);
// Nach einem Neustart (Deploy) laeuft ein unterbrochener Lauf automatisch weiter. Unterbrochen = ueber die Admin-Seite
// gestartet (st.budget gesetzt) und nicht regulaer beendet (active noch gesetzt bzw. letzte Logzeile ohne "fertig").
function interrupted(st) {
  if (st.active) return true;
  if (st.active === false || !st.budget) return false;
  try { return !/ fertig\. /.test(fs.readFileSync(LOG, 'utf8').trim().split('\n').pop() || ''); } catch { return false; }
}
function autostart() {
  const st = readJ(STATE), env = +process.env.BZR_BATCH_BUDGET || 0, b = env || (interrupted(st) ? st.budget : 0);
  if (!b || (st.spent || 0) >= b) return false;
  setTimeout(() => { log('Neustart – Lauf wird fortgesetzt'); run({ budget: b, parallel: st.parallel || 1 }).catch(e => log('FEHLER ' + e.message)); }, +process.env.BZR_BATCH_DELAY || 20000);
  return true;
}
module.exports = { run, stop, status, autostart, last };
