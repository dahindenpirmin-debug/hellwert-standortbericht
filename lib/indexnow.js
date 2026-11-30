'use strict';
// IndexNow: meldet neue/geaenderte Seiten an Bing, Yandex u.a. (ohne Konto).
// Der Schluessel ist oeffentlich (liegt als /<key>.txt auf der Website) und dient nur dem Besitznachweis.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cfg = require('./config');
const KEY = 'a7f3c1e94b2d4f6e8c0b5a1d9e3f7c21';
async function submit(urls, attempt = 1) {
  if (!/^https:\/\//.test(cfg.baseUrl) || !urls.length) return;
  const host = new URL(cfg.baseUrl).host, mark = path.join(cfg.dataDir, 'indexnow.json');
  const hash = crypto.createHash('sha1').update(urls.join('\n')).digest('hex');
  try { if (JSON.parse(fs.readFileSync(mark, 'utf8')).hash === hash) return; } catch { /* erstmals */ }
  for (let i = 0; i < urls.length; i += 9000) {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key: KEY, keyLocation: `${cfg.baseUrl}/${KEY}.txt`, urlList: urls.slice(i, i + 9000) }) });
    console.log('IndexNow', r.status, urls.slice(i, i + 9000).length, 'URLs');
    // Nach einem Deploy bedient Render anfangs noch die alte Instanz (ohne Schluesseldatei): spaeter erneut versuchen
    if (r.status >= 300) { if (attempt < 4) setTimeout(() => submit(urls, attempt + 1).catch(e => console.error('IndexNow', e.message)), 15 * 60e3).unref(); return; }
  }
  try { fs.mkdirSync(cfg.dataDir, { recursive: true }); fs.writeFileSync(mark, JSON.stringify({ hash, at: new Date().toISOString(), n: urls.length })); } catch { /* */ }
}
module.exports = { KEY, submit };
