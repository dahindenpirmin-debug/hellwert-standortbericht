// Vorab-Erfassung: liest die Bau- und Zonenreglemente der grössten Deutschschweizer Gemeinden (alle Zonen je Gemeinde)
// und speichert sie im Register. Fortsetzbar (bereits erfasste Gemeinden werden übersprungen).
//   node scripts/bzr-batch.js --budget 190 --parallel 3
// Läuft auf dem Server (Render-Shell); im Hintergrund:  nohup node scripts/bzr-batch.js --budget 190 > data/bzr-batch.log 2>&1 &
'use strict';
const fs = require('fs'), path = require('path');
const cfg = require('../lib/config'), geo = require('../lib/geo'), B = require('../lib/baurecht'), AI = require('../lib/bzr-ai');
const { projects } = require('../lib/projects');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BUDGET = +arg('budget', 190), PAR = +arg('parallel', 3), LIMIT = +arg('limit', 5000);
// Sonnet 5.5: USD 2 je Mio. Input-Tokens, USD 10 je Mio. Output-Tokens
const PRICE_IN = +arg('price-in', 2) / 1e6, PRICE_OUT = +arg('price-out', 10) / 1e6;
// Luzern fehlt bewusst: Kennzahlen kommen dort aus dem kantonalen Zonenplan
const DE = ['ZH', 'UR', 'SZ', 'OW', 'NW', 'GL', 'ZG', 'SO', 'BS', 'BL', 'SH', 'AR', 'AI', 'SG', 'AG', 'TG'], MIXED = ['BE', 'FR', 'VS', 'GR'];
const STATE = path.join(cfg.dataDir, 'bzr-batch-state.json');
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FR_IT = /règlement|reglement communal|plan d.affectation|regolamento|piano regolatore|norme di attuazione|\bloi\b|\blegge\b/i;

(async () => {
  if (!cfg.anthropicKey) throw new Error('Kein ANTHROPIC_API_KEY gesetzt.');
  const st = readJ(STATE); st.spent = st.spent || 0; st.done = st.done || {};
  const save = () => fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
  const gem = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'gemeinden.json'), 'utf8')).items)
    .filter(g => g.c && (DE.includes(g.kt) || MIXED.includes(g.kt)))
    .sort((a, b) => (b.dw || 0) - (a.dw || 0)).slice(0, LIMIT);
  // Fehler aus frueheren Laeufen werden erneut versucht, Uebersprungene nicht
  const todo = gem.filter(g => (!st.done[g.bfs] || st.done[g.bfs].error) && !B.catalogOf(g.bfs));
  console.log(`${new Date().toISOString()} Gemeinden: ${gem.length}, offen: ${todo.length}, bisher USD ${st.spent.toFixed(2)}, Budget USD ${BUDGET}`);
  let stop = false, n = 0;
  await geo.pool(todo, PAR, async g => {
    if (stop || st.spent >= BUDGET) { stop = true; return; }
    const tag = `${g.name} (${g.kt}, ${g.dw || '?'} Whg.)`;
    try {
      // Ortszentrum und drei Nachbarpunkte (falls das Zentrum auf Strasse oder Gewässer liegt)
      let parcel = null, docs = [];
      for (const [dE, dN] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]]) {
        const p = await projects(g.c.E + dE, g.c.N + dN);
        const raw = p.oereb?.pdf ? await geo.fetchJson(B.jsonUrl(p.oereb.pdf, p.oereb.egrid), { retries: 1, timeoutMs: 30000 }).catch(() => null) : null;
        parcel = raw ? B.parseExtract(raw) : null; docs = parcel?.docs || [];
        if (docs.some(d => /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|zonenordnung/i.test(d.title || ''))) break;
      }
      const doc = docs.find(d => /bau.*(zonen|ordnung)|zonenreglement|bauordnung|baureglement|zonenordnung/i.test(d.title || '')) || null;
      if (!doc) { st.done[g.bfs] = { skip: 'kein deutsches Reglement im OeREB', docs: docs.slice(0, 2).map(d => d.title) }; console.log('übersprungen', tag, '– kein Reglement'); return save(); }
      if (MIXED.includes(g.kt) && FR_IT.test(doc.title || '')) { st.done[g.bfs] = { skip: 'französisch/italienisch' }; console.log('übersprungen', tag, '– Sprache'); return save(); }
      let res;
      for (let i = 0; i < 4; i++) {
        try { res = await AI.readCatalog({ docUrl: doc.url, municipality: parcel?.municipality || g.name, canton: g.kt }); break; }
        catch (e) { if (/429|rate|overloaded|529/i.test(e.message) && i < 3) { console.log('warte (Rate-Limit)', tag); await sleep(60000 * (i + 1)); } else throw e; }
      }
      const u = res.usage || {}, cost = (u.input_tokens || 0) * PRICE_IN + (u.output_tokens || 0) * PRICE_OUT;
      st.spent += cost;
      if (res.zones.length) B.saveCatalog({ bfs: g.bfs, municipality: parcel?.municipality || g.name, canton: g.kt, docUrl: doc.url, zones: res.zones, confidence: res.confidence });
      st.done[g.bfs] = { zones: res.zones.length, cost: +cost.toFixed(3), confidence: res.confidence, stop: res.stop };
      console.log(`${++n}. ${tag}: ${res.zones.length} Zonen, ${res.confidence}, USD ${cost.toFixed(2)} (total ${st.spent.toFixed(2)})`);
    } catch (e) {
      if (e.usage) st.spent += (e.usage.input_tokens || 0) * PRICE_IN + (e.usage.output_tokens || 0) * PRICE_OUT;
      st.done[g.bfs] = { error: e.message.slice(0, 200) }; console.log('Fehler', tag, e.message.slice(0, 160)); if (/credit|balance|billing/i.test(e.message)) stop = true; }
    save();
  });
  console.log(`${new Date().toISOString()} fertig. Erfasst in diesem Lauf: ${n}, Kosten total USD ${st.spent.toFixed(2)}${stop ? ' (Budget/Guthaben erreicht)' : ''}`);
})().catch(e => { console.error('FEHLER', e.message); process.exit(1); });
