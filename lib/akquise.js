'use strict';
// Akquise: Liste der angeschriebenen Firmen mit persoenlichem Link fuer einen Gratisbericht (?g=CODE).
// Je Code ist genau ein Bericht kostenlos. Gemessen wird: Mail gesendet, Link geoeffnet, Bericht bezogen.
// Die Liste liegt nur auf dem Server (Datenverzeichnis), nicht im oeffentlichen Programmcode.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');
const FILE = () => path.join(cfg.dataDir, 'akquise.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return {}; } };
const write = d => { fs.mkdirSync(cfg.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(d, null, 1)); };
const norm = c => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O, 1/I
const newCode = d => { for (;;) { const c = Array.from(crypto.randomBytes(8), b => ALPHA[b % ALPHA.length]).join(''); if (!d[c]) return c; } };
const S = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const link = code => `${cfg.baseUrl}/?g=${code}`;
// Vorab vergebene Codes: im Programmcode liegen nur ihre SHA-256-Werte (keine Firmen, keine Adressen).
// So gelten die Links sofort, auch bevor die Liste im Admin geladen ist; der Eintrag entsteht beim ersten Aufruf.
const hash = c => crypto.createHash('sha256').update('lagebild-gratis:' + c).digest('hex');
let SEED = null;
const seeded = c => { if (!SEED) { try { SEED = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'gratis-codes.json'), 'utf8'))); } catch { SEED = new Set(); } } return c.length === 12 && SEED.has(hash(c)); };
function ensure(d, c) { if (d[c]) return d[c]; if (!seeded(c)) return null; d[c] = { code: c, createdAt: new Date().toISOString(), visits: 0, firma: 'Code ' + c, email: '', text: '' }; return d[c]; }

// Liste uebernehmen; bestehende Eintraege (gleiche E-Mail) behalten Code und Verlauf, Text und Angaben werden aktualisiert
function importList(arr) {
  if (!Array.isArray(arr)) throw new Error('Erwartet wird eine Liste.');
  const d = read(); let added = 0, updated = 0;
  for (const x of arr) {
    const email = S(x.email, 160).toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
    const given = norm(x.code);
    let code = given && (d[given] || seeded(given)) ? given : Object.keys(d).find(c => d[c].email === email);
    if (code && d[code]) updated++; else { code = code || newCode(d); d[code] = { code, createdAt: new Date().toISOString(), visits: 0 }; added++; }
    Object.assign(d[code], { email, firma: S(x.firma, 120), person: S(x.person, 120), segment: S(x.segment, 60), ort: S(x.ort, 80), web: S(x.web, 200), grund: S(x.grund, 400),
      betreff: S(x.betreff, 200), text: S(x.text, 6000) });
  }
  write(d); return { added, updated, total: Object.keys(d).length };
}
const get = code => { const d = read(), c = norm(code); if (d[c]) return d[c]; const x = ensure(d, c); if (x) write(d); return x; };
const list = () => Object.values(read()).map(x => ({ ...x, link: link(x.code), mail: (x.text || '').replace(/\{LINK\}/g, link(x.code)) }));
function patch(code, fn) { const d = read(), c = norm(code); if (!ensure(d, c)) return null; fn(d[c]); write(d); return d[c]; }
const markSent = (code, on) => patch(code, x => { x.sentAt = on ? new Date().toISOString() : null; });
const visit = code => patch(code, x => { x.visits = (x.visits || 0) + 1; x.firstVisitAt = x.firstVisitAt || new Date().toISOString(); x.lastVisitAt = new Date().toISOString(); });
const redeem = (code, orderId) => patch(code, x => { x.usedAt = new Date().toISOString(); x.orderId = orderId; });
const remove = code => { const d = read(), c = norm(code); if (!d[c]) return false; delete d[c]; write(d); return true; };
const usable = code => { const x = get(code); return !!x && !x.usedAt; };
module.exports = { hash, importList, get, list, markSent, visit, redeem, remove, usable, link, norm };
