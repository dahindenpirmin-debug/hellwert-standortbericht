'use strict';
// Nachversand: Berichte, deren E-Mail nicht hinausging (Mailserver nicht erreichbar, Adresse des Servers gesperrt),
// werden im Hintergrund erneut versucht, bis die Mail zugestellt ist. So geht keine Kundenmail verloren, wenn der
// Versand voruebergehend ausfaellt. Nur fertige Berichte mit E-Mail-Adresse, hoechstens 72 Stunden lang.
const fs = require('fs');
const cfg = require('./config'), orders = require('./orders'), { sendReportMail } = require('./mail');
const EVERY = 10 * 60 * 1000, MAX_AGE = 72 * 3600 * 1000;
let busy = false;

const pending = () => orders.list().filter(o => o.status === 'ready' && !o.mailed && o.mailError && o.email
  && Date.now() - new Date(o.paidAt || o.createdAt || 0).getTime() < MAX_AGE && fs.existsSync(orders.pdfPath(o.id)));

async function tick() {
  if (busy || !cfg.mailReady) return 0;
  busy = true; let sent = 0;
  try {
    for (const o of pending()) {
      try {
        if (await sendReportMail(o, orders.pdfPath(o.id), { expiresAt: orders.expiresAt(o) })) {
          orders.update(o.id, { mailed: true, mailedAt: new Date().toISOString(), mailError: null, mailRetries: (o.mailRetries || 0) + 1 });
          console.log('[mail] nachträglich zugestellt:', o.id, o.label); sent++;
        }
      } catch (e) {
        orders.update(o.id, { mailError: e.message, mailRetries: (o.mailRetries || 0) + 1 });
        break; // Versand geht weiterhin nicht: die uebrigen beim naechsten Durchgang
      }
    }
  } finally { busy = false; }
  return sent;
}
function start() { setTimeout(() => tick().catch(() => {}), 60000); setInterval(() => tick().catch(() => {}), EVERY).unref(); }
module.exports = { start, tick, pending };
