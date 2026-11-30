'use strict';
// Offizielle Website je Gemeinde (BFS-Nr. -> URL) aus Wikidata (P771 Gemeindenummer, P856 offizielle Website).
// Eine Abfrage fuer alle Gemeinden, 30 Tage auf der Disk zwischengespeichert. Faellt die Abfrage aus, fehlt nur der Link.
const fs = require('fs'), path = require('path');
const cfg = require('./config');
const FILE = path.join(cfg.dataDir, 'gemeinde-web.json'), MAX_AGE = 30 * 864e5;
const URL_ = 'https://query.wikidata.org/sparql?query=' + encodeURIComponent('SELECT ?bfs ?web WHERE { ?g wdt:P771 ?bfs; wdt:P856 ?web. }');
let mem = null, pending = null;

function parse(j) {
  const m = {};
  for (const b of j?.results?.bindings || []) {
    const k = String(b.bfs?.value || '').replace(/^0+/, ''), u = b.web?.value;
    if (!k || !/^https?:\/\/[^\s"<>]+$/i.test(u || '')) continue;
    // mehrere Eintraege (Sprachfassungen): die kuerzeste Adresse ist die Startseite; https bevorzugen
    if (!m[k] || u.length < m[k].length || (u.length === m[k].length && /^https:/.test(u))) m[k] = u;
  }
  return m;
}
function load() {
  if (mem) return mem;
  try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { mem = { ts: 0, items: {} }; }
  return mem;
}
async function refresh() {
  if (pending) return pending;
  pending = (async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(URL_, { signal: ctl.signal, headers: { Accept: 'application/sparql-results+json', 'User-Agent': cfg.userAgent } });
      if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
      const items = parse(await res.json());
      if (Object.keys(items).length < 1500) throw new Error('Wikidata: unvollständige Antwort');
      mem = { ts: Date.now(), items };
      try { fs.writeFileSync(FILE, JSON.stringify(mem)); } catch {}
    } catch (e) { console.warn('[gemeinde-web]', e.message); } finally { clearTimeout(t); pending = null; }
    return mem;
  })();
  return pending;
}
// Liefert die Website oder null. Wartet hoechstens `waitMs`, wenn noch nichts geladen ist.
async function lookup(bfs, waitMs = 6000) {
  if (!bfs) return null;
  const c = load();
  if (Date.now() - (c.ts || 0) > MAX_AGE) {
    const p = refresh();
    if (!Object.keys(c.items || {}).length) await Promise.race([p, new Promise(r => setTimeout(r, waitMs))]);
  }
  return load().items?.[String(bfs)] || null;
}
const warm = () => { if (Date.now() - (load().ts || 0) > MAX_AGE) setTimeout(() => refresh().catch(() => {}), 15000); };
module.exports = { lookup, refresh, warm, parse };
