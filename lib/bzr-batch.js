'use strict';
// Vorab-Erfassung der Bau- und Zonenreglemente (alle Zonen je Gemeinde), laeuft im Webserver-Prozess im Hintergrund.
// Start: Admin-Seite ("Bauregeln vorab erfassen") oder Umgebungsvariable BZR_BATCH_BUDGET (startet nach jedem Neustart
// automatisch weiter, bis das Budget erreicht ist). Fortsetzbar; Zustand in $DATA_DIR/bzr-batch-state.json.
const fs = require('fs'), path = require('path');
const cfg = require('./config'), geo = require('./geo'), B = require('./baurecht'), AI = require('./bzr-ai');
const { projects } = require('./projects');

const DE = ['ZH', 'UR', 'SZ', 'OW', 'NW', 'GL', 'ZG', 'SO', 'BS', 'BL', 'SH', 'AR', 'AI', 'SG', 'AG', 'TG'], MIXED = ['BE', 'FR', 'VS', 'GR'];
const STATE = path.join(cfg.dataDir, 'bzr-batch-state.json'), LOG = path.join(cfg.dataDir, 'bzr-batch.log');
const FR_IT = /règlement|reglement communal|plan d.affectation|regolamento|piano regolatore|norme di attuazione|\bloi\b|\blegge\b/i;
const BZR = /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|zonenordnung/i;
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let running = false, stopReq = false, current = null;

function log(msg) { const l = `${new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Zurich' })} ${msg}`; console.log('[bzr-batch]', msg); try { fs.appendFileSync(LOG, l + '\n'); } catch {} }

function status() {
  const st = readJ(STATE), d = Object.values(st.done || {});
  let tail = []; try { tail = fs.readFileSync(LOG, 'utf8').trim().split('\n').slice(-25); } catch {}
  return { running, current, budget: st.budget || null, spent: +(st.spent || 0).toFixed(2), ok: d.filter(x => x.zones != null).length,
    zones: d.reduce((s, x) => s + (x.zones || 0), 0), skipped: d.filter(x => x.skip).length, errors: d.filter(x => x.error).length, tail };
}

async function run({ budget = 190, parallel = 1, limit = 5000, priceIn = 2, priceOut = 10 } = {}) {
  if (running) return false;
  if (!cfg.anthropicKey) { log('Kein ANTHROPIC_API_KEY gesetzt.'); return false; }
  running = true; stopReq = false;
  const PIN = priceIn / 1e6, POUT = priceOut / 1e6;
  const st = readJ(STATE); st.spent = st.spent || 0; st.done = st.done || {}; st.budget = budget; st.active = true; st.parallel = parallel;
  const save = () => { try { fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); } catch {} };
  const gem = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'gemeinden.json'), 'utf8')).items)
    .filter(g => g.c && (DE.includes(g.kt) || MIXED.includes(g.kt))).sort((a, b) => (b.dw || 0) - (a.dw || 0)).slice(0, limit);
  const todo = gem.filter(g => (!st.done[g.bfs] || st.done[g.bfs].error) && !B.catalogOf(g.bfs));
  log(`Start: ${gem.length} Gemeinden, offen ${todo.length}, bisher USD ${st.spent.toFixed(2)}, Budget USD ${budget}, parallel ${parallel}`);
  let n = 0, errRow = 0, stop = false;
  try {
    await geo.pool(todo, parallel, async g => {
      if (stop || stopReq || st.spent >= budget) { stop = true; return; }
      const tag = `${g.name} (${g.kt}, ${g.dw || '?'} Whg.)`; current = tag;
      try {
        let parcel = null, docs = [];
        for (const [dE, dN] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]]) {
          const p = await projects(g.c.E + dE, g.c.N + dN);
          const raw = p.oereb?.pdf ? await geo.fetchJson(B.jsonUrl(p.oereb.pdf, p.oereb.egrid), { retries: 1, timeoutMs: 30000 }).catch(() => null) : null;
          parcel = raw ? B.parseExtract(raw) : null; docs = parcel?.docs || [];
          if (docs.some(d => BZR.test(d.title || ''))) break;
        }
        const doc = docs.find(d => BZR.test(d.title || '')) || null;
        if (!doc) { st.done[g.bfs] = { skip: 'kein Reglement im OeREB', docs: docs.slice(0, 2).map(d => d.title) }; log(`übersprungen ${tag} – kein Reglement`); return save(); }
        if (MIXED.includes(g.kt) && FR_IT.test(doc.title || '')) { st.done[g.bfs] = { skip: 'französisch/italienisch' }; log(`übersprungen ${tag} – Sprache`); return save(); }
        let res;
        for (let i = 0; i < 4; i++) {
          try { res = await AI.readCatalog({ docUrl: doc.url, municipality: parcel?.municipality || g.name, canton: g.kt }); break; }
          catch (e) { if (/429|rate.?limit|overloaded|529/i.test(e.message) && i < 3) { log(`warte (Rate-Limit) ${tag}`); await sleep(60000 * (i + 1)); } else throw e; }
        }
        const u = res.usage || {}, cost = (u.input_tokens || 0) * PIN + (u.output_tokens || 0) * POUT;
        st.spent += cost; errRow = 0;
        if (res.zones.length) B.saveCatalog({ bfs: g.bfs, municipality: parcel?.municipality || g.name, canton: g.kt, docUrl: doc.url, zones: res.zones, confidence: res.confidence });
        st.done[g.bfs] = { zones: res.zones.length, cost: +cost.toFixed(3), confidence: res.confidence, stop: res.stop };
        log(`${++n}. ${tag}: ${res.zones.length} Zonen, ${res.confidence}, USD ${cost.toFixed(2)} (total ${st.spent.toFixed(2)})`);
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
module.exports = { run, stop, status, autostart };
