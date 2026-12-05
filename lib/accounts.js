'use strict';
// Firmenkonten (B2B): Guthaben an Berichten, White-Label-Profil, Bestellliste.
// Das Token ist zugleich Zugang zur Firmenseite und API-Schluessel. Speicherung als JSON-Dateien.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');
const dir = path.join(cfg.dataDir, 'accounts');
fs.mkdirSync(dir, { recursive: true });
const valid = t => /^[a-f0-9]{40}$/.test(t);
const file = t => path.join(dir, `${t}.json`);

function create({ company, email, contact, logo, theme, credits }) {
  const token = crypto.randomBytes(20).toString('hex');
  const a = { token, company, email, contact: contact || '', logo: logo || null, theme: theme || null, credits: credits || 0, purchases: [], orders: [], createdAt: new Date().toISOString() };
  fs.writeFileSync(file(token), JSON.stringify(a, null, 2)); return a;
}
function get(t) { if (!valid(t) || !fs.existsSync(file(t))) return null; return JSON.parse(fs.readFileSync(file(t), 'utf8')); }
function save(a) { fs.writeFileSync(file(a.token), JSON.stringify(a, null, 2)); return a; }
function update(t, patch) { const a = get(t); if (!a) return null; Object.assign(a, patch); return save(a); }

// Gutschrift idempotent pro Zahlungsreferenz (Webhook und Statusabfrage koennen beide ausloesen)
function credit(t, { ref, credits, pkg, amount }) {
  const a = get(t); if (!a) return null;
  if (a.purchases.some(p => p.ref === ref)) return a;
  a.purchases.push({ ref, pkg, credits, amount, at: new Date().toISOString() });
  a.credits += credits; return save(a);
}
// Bucht n Berichte ab; false, wenn das Guthaben nicht reicht
function debit(t, n) {
  const a = get(t); if (!a || a.credits < n) return false;
  a.credits -= n; save(a); return true;
}
function addOrders(t, ids) { const a = get(t); if (!a) return null; a.orders.push(...ids); return save(a); }
// White-Label-Angaben, die in den Bericht kommen (Momentaufnahme pro Bestellung)
const wlOf = a => ({ name: a.company, contact: a.contact || '', logo: a.logo || null, theme: a.theme || null });

function list() { return fs.readdirSync(dir).filter(f => /^[a-f0-9]{40}\.json$/.test(f)).map(f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } }).filter(Boolean)
  .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')); }
module.exports = { create, get, update, credit, debit, addOrders, wlOf, valid, list };
