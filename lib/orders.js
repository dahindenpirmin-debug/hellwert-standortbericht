'use strict';
// Bestellungen als JSON-Dateien (keine Datenbank noetig). Die Bestell-ID ist zugleich das Zugriffsgeheimnis.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');
const dir = path.join(cfg.dataDir, 'orders');
fs.mkdirSync(dir, { recursive: true });
const valid = id => /^[a-f0-9]{32}$/.test(id);
const file = id => path.join(dir, `${id}.json`);
const pdfPath = id => path.join(dir, `${id}.pdf`);
function create(data) {
  const id = crypto.randomBytes(16).toString('hex');
  const o = { id, status: 'pending', progress: 0, step: '', createdAt: new Date().toISOString(), ...data };
  fs.writeFileSync(file(id), JSON.stringify(o, null, 2)); return o;
}
function get(id) { if (!valid(id) || !fs.existsSync(file(id))) return null; return JSON.parse(fs.readFileSync(file(id), 'utf8')); }
function update(id, patch) { const o = get(id); if (!o) return null; Object.assign(o, patch); fs.writeFileSync(file(id), JSON.stringify(o, null, 2)); return o; }
module.exports = { create, get, update, pdfPath, valid };
