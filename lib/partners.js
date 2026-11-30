'use strict';
// Empfehlungspartner (Makler, Berater): Code im Link ?p=CODE, Provision pro bezahltem Einzelbericht.
const fs = require('fs'), path = require('path'), cfg = require('./config');
const FILE = () => path.join(cfg.dataDir, 'partners.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return {}; } };
const write = d => { fs.mkdirSync(cfg.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(d, null, 1)); };
const norm = c => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
const get = code => { const c = norm(code); return c ? read()[c] || null : null; };
function add({ code, name, email, rate }) {
  const c = norm(code); if (c.length < 3) throw new Error('Code: mindestens 3 Zeichen (A–Z, 0–9, -).');
  if (!name) throw new Error('Name fehlt.');
  const d = read(); if (d[c]) throw new Error('Code existiert bereits.');
  d[c] = { code: c, name: String(name).slice(0, 120), email: String(email || '').slice(0, 160), rate: Math.max(0, Math.min(50, +rate || cfg.partnerRate)), createdAt: new Date().toISOString(), active: true };
  write(d); return d[c];
}
function setActive(code, active) { const d = read(), c = norm(code); if (!d[c]) throw new Error('Unbekannter Code.'); d[c].active = !!active; write(d); return d[c]; }
const list = () => Object.values(read());
module.exports = { get, add, list, setActive, norm };
