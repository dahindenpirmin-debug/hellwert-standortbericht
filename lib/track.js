'use strict';
// Besucherstatistik ohne Cookies und ohne gespeicherte IP-Adressen: gezaehlt werden Seitenaufrufe je Tag, Herkunft
// (verweisende Website), Kampagnen-Code und Ereignisse (Bestellung gestartet, bezahlt, Gratisbericht).
// "Besucher" = verschiedene Kombinationen aus IP und Browser pro Tag; dafuer wird nur ein Hash mit taeglich neuem
// Zufallswert im Arbeitsspeicher gehalten und nie gespeichert.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');
const FILE = () => path.join(cfg.dataDir, 'stats.json');
const BOT = /bot|crawl|spider|slurp|yandex|baidu|duckduck|facebookexternalhit|preview|monitor|uptime|curl|wget|python|node|axios|go-http|java\/|okhttp|headless|lighthouse|pingdom|scan|check|fetch|httpclient|^$/i;
const KEEP_DAYS = 400;
let data = null, dirty = false, salt = { day: '', v: '' }, seen = new Set();

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
function load() { if (data) return data; try { data = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { data = { days: {} }; } data.days = data.days || {}; return data; }
function day() { const d = today(), all = load().days; if (!all[d]) { all[d] = { v: 0, u: 0, p: {}, s: {}, c: {}, e: {} }; for (const k of Object.keys(all).sort().slice(0, -KEEP_DAYS)) delete all[k]; } return all[d]; }
const inc = (o, k, n = 1) => { if (Object.keys(o).length < 400 || k in o) o[k] = (o[k] || 0) + n; };
function flush() { if (!dirty || !data) return; dirty = false; try { fs.mkdirSync(cfg.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(data)); } catch {} }

// Pfade zusammenfassen, damit die Liste ueberschaubar bleibt
function group(p) {
  p = p.replace(/^\/(fr|it|en)(?=\/|$)/, '') || '/';
  if (/^\/gemeinden\/kanton-/.test(p)) return '/gemeinden/kanton-…';
  if (/^\/gemeinden\/./.test(p)) return '/gemeinden/…';
  if (/^\/bericht\//.test(p)) return '/bericht/…';
  if (/^\/firma\//.test(p)) return '/firma/…';
  return p.split('/').slice(0, 3).join('/').slice(0, 60);
}
function source(req) {
  let h = ''; try { h = new URL(req.get('referer') || '').hostname.replace(/^www\./, ''); } catch {}
  let own = ''; try { own = new URL(cfg.baseUrl).hostname.replace(/^www\./, ''); } catch {}
  if (!h) return 'direkt'; if (h === own || h === req.hostname) return null; // interner Klick: keine neue Herkunft
  if (/google\./.test(h)) return 'google'; if (/bing\.|msn\./.test(h)) return 'bing'; if (/duckduckgo/.test(h)) return 'duckduckgo';
  if (/linkedin|lnkd/.test(h)) return 'linkedin'; if (/facebook|instagram|fb\./.test(h)) return 'meta';
  return h.slice(0, 50);
}
function campaign(q) {
  const s = v => String(v || '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40);
  if (q.g) return `gratis:${s(q.g).toUpperCase()}`; if (q.p) return `partner:${s(q.p).toUpperCase()}`;
  if (q.gclid) return 'google-ads'; if (q.msclkid) return 'bing-ads';
  if (q.utm_source || q.utm_campaign) return `utm:${s(q.utm_source) || '-'}/${s(q.utm_campaign) || '-'}`;
  return null;
}
// Express-Middleware: zaehlt nur Seiten (HTML), keine Dateien, Schnittstellen, Admin-Aufrufe oder Bots
function mw(req, res, next) {
  try {
    if (req.method === 'GET' && !/^\/(api|admin|img|fonts|assets)\b|\.[a-z0-9]{2,5}$/i.test(req.path) && /text\/html/.test(req.get('accept') || '') && !BOT.test(req.get('user-agent') || '')) {
      const d = day(), t = today();
      if (salt.day !== t) { salt = { day: t, v: crypto.randomBytes(16).toString('hex') }; seen = new Set(); }
      const h = crypto.createHash('sha256').update(`${salt.v}|${req.ip}|${req.get('user-agent')}`).digest('base64').slice(0, 16);
      d.v++; if (!seen.has(h)) { seen.add(h); d.u++; }
      inc(d.p, group(req.path));
      const src = source(req); if (src) inc(d.s, src);
      const c = campaign(req.query || {}); if (c) { inc(d.c, c); if (req.query.g) { try { require('./akquise').visit(req.query.g); } catch {} } }
      dirty = true;
    }
  } catch {}
  next();
}
function event(name, n = 1) { try { inc(day().e, name, n); dirty = true; } catch {} }
function report(days = 30) {
  flush(); const all = load().days, keys = Object.keys(all).sort().slice(-days), sum = { v: 0, u: 0, p: {}, s: {}, c: {}, e: {} };
  for (const k of keys) { const d = all[k]; sum.v += d.v; sum.u += d.u; for (const f of ['p', 's', 'c', 'e']) for (const [a, n] of Object.entries(d[f] || {})) sum[f][a] = (sum[f][a] || 0) + n; }
  const top = (o, n = 15) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
  return { since: keys[0] || null, days: keys.map(k => ({ day: k, views: all[k].v, visitors: all[k].u, checkout: all[k].e?.checkout || 0, paid: all[k].e?.paid || 0, gratis: all[k].e?.gratis || 0 })).reverse(),
    total: { views: sum.v, visitors: sum.u, events: sum.e }, pages: top(sum.p), sources: top(sum.s), campaigns: top(sum.c, 60) };
}
setInterval(flush, 30000).unref();
process.on('SIGTERM', () => { flush(); process.exit(0); });
module.exports = { mw, event, report, flush, group, campaign };
