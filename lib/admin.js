'use strict';
// Admin-Bereich: Berichte suchen, herunterladen, erneut senden, Link verlaengern, neu erstellen.
// Zugang per HTTP-Basic-Auth (Benutzer beliebig, Passwort = ADMIN_PASSWORD). Ohne Passwort ist /admin gesperrt.
const express = require('express'), crypto = require('crypto'), fs = require('fs');
const cfg = require('./config'), orders = require('./orders'), accounts = require('./accounts');
const { sendReportMail, fileName } = require('./mail'), { fulfil } = require('./fulfil');

const fails = new Map(); // Fehlversuche pro IP (Schutz gegen Durchprobieren)
function auth(req, res, next) {
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex, nofollow');
  if (!cfg.adminPassword) return res.status(503).send('Admin-Bereich nicht eingerichtet (ADMIN_PASSWORD fehlt).');
  const f = fails.get(req.ip) || { n: 0, t: 0 };
  if (f.n >= 10 && Date.now() - f.t < 15 * 60e3) return res.status(429).send('Zu viele Fehlversuche. Bitte 15 Minuten warten.');
  const [type, b64] = String(req.headers.authorization || '').split(' ');
  const pass = type === 'Basic' && b64 ? Buffer.from(b64, 'base64').toString().split(':').slice(1).join(':') : '';
  const a = crypto.createHash('sha256').update(pass).digest(), b = crypto.createHash('sha256').update(cfg.adminPassword).digest();
  if (pass && crypto.timingSafeEqual(a, b)) { fails.delete(req.ip); return next(); }
  if (pass) fails.set(req.ip, { n: f.n + 1, t: Date.now() });
  res.set('WWW-Authenticate', `Basic realm="${cfg.brand} Admin", charset="UTF-8"`).status(401).send('Anmeldung erforderlich.');
}

const view = o => ({
  id: o.id, label: o.label, floor: o.floor, email: o.email, ref: o.ref || '', status: o.status, paid: !!o.paid, test: !!o.test, gratis: !!o.gratis,
  createdAt: o.createdAt, readyAt: o.readyAt || null, expiresAt: orders.expiresAt(o), expired: orders.expired(o),
  mailed: !!o.mailed, mailedAt: o.mailedAt || null, mailError: o.mailError || null, mailRetries: o.mailRetries || 0, error: o.error || null,
  company: o.accountId ? (o.wl?.name || 'Firmenkonto') : null, paymentIntent: o.paymentIntent || null,
  hasPdf: fs.existsSync(orders.pdfPath(o.id)),
});

const router = express.Router();
router.use(auth);
router.get('/', (req, res) => res.type('html').send(require('./site').adminPage()));
router.get('/api/orders', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const all = orders.list().filter(o => o.paid || q); // unbezahlte Abbrueche nur bei gezielter Suche
  const hit = q ? all.filter(o => [o.id, o.label, o.email, o.ref, o.paymentIntent, o.wl?.name].some(v => String(v || '').toLowerCase().includes(q))) : all;
  res.json({ total: hit.length, smtp: cfg.mailReady, linkDays: cfg.linkDays, orders: hit.slice(0, 300).map(view) });
});
router.get('/api/orders/:id/pdf', (req, res) => {
  const o = orders.get(req.params.id);
  if (!o || !fs.existsSync(orders.pdfPath(o.id))) return res.status(404).send('PDF nicht vorhanden.');
  res.download(orders.pdfPath(o.id), fileName(o));
});
// Diagnose: was die Analyse zu Grundstueck, Bauzone und Bauregeln ergeben hat (aus den gespeicherten Berichtsdaten)
router.get('/api/orders/:id/baurecht', (req, res) => {
  const o = orders.get(req.params.id); if (!o) return res.status(404).json({ error: 'Bestellung nicht gefunden.' });
  try { const r = JSON.parse(require('fs').readFileSync(orders.pdfPath(o.id).replace(/\.pdf$/, '.data.json'), 'utf8')), b = r.baurecht || {};
    res.type('json').send(JSON.stringify({ adresse: o.label, fehlgeschlagen: b.failed, kiFehler: b.aiError || null, kiHinweis: b.aiNote || null, kiDokument: b.aiDoc || null, error: b.error || null,
      parzelle: b.parcel, regeln: b.rules, potenzial: b.potential, baufeld: b.envelope ? { ...b.envelope, parcel: undefined, field: undefined, fieldG: undefined, zone: undefined } : null, website: b.web }, null, 1)); }
  catch (e) { res.status(404).json({ error: 'Keine Berichtsdaten gespeichert.' }); }
});
router.post('/api/orders/:id/resend', async (req, res) => {
  const o = orders.get(req.params.id), to = String(req.body?.email || '').trim();
  if (!o || o.status !== 'ready') return res.status(404).json({ error: 'Bericht nicht fertig.' });
  if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
  if (!cfg.mailReady) return res.status(503).json({ error: 'E-Mail-Versand nicht eingerichtet (RESEND_API_KEY oder SMTP fehlt in Render).' });
  try {
    await sendReportMail(o, orders.pdfPath(o.id), { to: to || o.email, expiresAt: orders.expiresAt(o) });
    orders.update(o.id, { mailed: true, mailedAt: new Date().toISOString(), mailError: null, ...(to && !o.email ? { email: to } : {}),
      resent: [...(o.resent || []), { to: to || o.email, at: new Date().toISOString() }] });
    res.json({ ok: true, to: to || o.email });
  } catch (e) { orders.update(o.id, { mailError: e.message }); res.status(502).json({ error: `Versand fehlgeschlagen: ${e.message}` }); }
});
router.post('/api/orders/:id/extend', (req, res) => {
  const o = orders.get(req.params.id); if (!o || !o.readyAt) return res.status(404).json({ error: 'Bericht nicht fertig.' });
  const expiresAt = new Date(Date.now() + cfg.linkDays * 864e5).toISOString();
  orders.update(o.id, { expiresAt }); res.json({ ok: true, expiresAt });
});
router.post('/api/orders/:id/regenerate', (req, res) => {
  const o = orders.get(req.params.id); if (!o || !o.paid) return res.status(404).json({ error: 'Bestellung nicht bezahlt.' });
  orders.update(o.id, { status: 'pending', progress: 0, error: null }); fulfil(o.id); res.json({ ok: true });
});
// Testbericht ohne Zahlung: Adresse wird im amtlichen Verzeichnis gesucht, Bericht normal erstellt (als Test markiert, zaehlt nicht als Umsatz)
router.post('/api/testreport', async (req, res) => {
  const q = String(req.body?.address || '').trim(), email = String(req.body?.email || '').trim(), lang = ['fr', 'it', 'en'].includes(req.body?.lang) ? req.body.lang : 'de';
  if (q.length < 5) return res.status(400).json({ error: 'Bitte Adresse mit Ort angeben.' });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
  try {
    const hit = (await require('./geo').searchAddress(q))[0];
    if (!hit) return res.status(404).json({ error: 'Adresse nicht gefunden. Bitte Strasse, Hausnummer und Ort angeben.' });
    const o = orders.create({ label: hit.label.replace(/[<>]/g, '').replace(/ (\d{4}) /, ', $1 '), E: +hit.E, N: +hit.N, floor: String(req.body?.floor || '') in require('./analyze').FLOORS ? String(req.body.floor) : 'EG', email: email || null, lang,
      paid: true, paidAt: new Date().toISOString(), test: true });
    fulfil(o.id); res.json({ ok: true, id: o.id, label: o.label });
  } catch (e) { res.status(502).json({ error: `Testbericht fehlgeschlagen: ${e.message}` }); }
});
router.get('/api/smtp-diag', async (req, res) => { try { res.type('json').send(JSON.stringify(await require('./mail').diagnose(), null, 1)); } catch (e) { res.status(500).json({ error: e.message }); } });
// Besucherstatistik und Akquise
router.get('/api/stats', (req, res) => res.json(require('./track').report(Math.max(1, Math.min(400, +req.query.days || 30)))));
router.get('/api/akquise', (req, res) => res.json(require('./akquise').list()));
router.post('/api/akquise/import', (req, res) => { try { res.json(require('./akquise').importList(req.body?.list)); } catch (e) { res.status(400).json({ error: e.message }); } });
router.post('/api/akquise/:code/sent', (req, res) => { const x = require('./akquise').markSent(req.params.code, req.body?.sent !== false); x ? res.json({ ok: true }) : res.status(404).json({ error: 'Unbekannter Code.' }); });
router.post('/api/akquise/:code/delete', (req, res) => res.json({ ok: require('./akquise').remove(req.params.code) }));
router.post('/api/testmail', async (req, res) => {
  const to = String(req.body?.email || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
  if (!cfg.mailReady) return res.status(503).json({ error: 'E-Mail-Versand nicht eingerichtet (RESEND_API_KEY oder SMTP fehlt in Render).' });
  try { await require('./mail').send({ from: cfg.mailFrom, to, replyTo: cfg.supportEmail, subject: `${cfg.brand}: Testmail`, text: `Der E-Mail-Versand von ${cfg.baseUrl} funktioniert.\n\n${cfg.brand}` }); res.json({ ok: true }); }
  catch (e) { res.status(502).json({ error: `Versand fehlgeschlagen: ${e.message}` }); }
});
router.get('/api/accounts', (req, res) => res.json(accounts.list().map(a => ({ token: a.token, company: a.company, email: a.email, credits: a.credits,
  orders: a.orders.length, purchases: a.purchases.length, createdAt: a.createdAt, pendingInvoice: !!a.pendingInvoice }))));

// Empfehlungspartner: Liste mit bezahlten Einzelberichten und Provision je Monat
router.get('/api/partners', (req, res) => {
  const P = require('./partners'), all = require('./orders').list().filter(o => o.partner && o.paid && !o.test && !o.gratis);
  res.json({ enabled: cfg.partnerProgram, base: cfg.baseUrl, partners: P.list().map(p => {
    const os = all.filter(o => o.partner === p.code), months = {};
    for (const o of os) { const m = (o.paidAt || o.createdAt).slice(0, 7); months[m] = (months[m] || 0) + 1; }
    return { ...p, orders: os.length, revenue: os.length * cfg.priceRappen / 100, commission: Math.round(os.length * cfg.priceRappen * p.rate / 100) / 100, months };
  }) });
});
router.post('/api/partners', (req, res) => { try { res.json(require('./partners').add(req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); } });
router.post('/api/partners/:code/active', (req, res) => { try { res.json(require('./partners').setActive(req.params.code, req.body?.active)); } catch (e) { res.status(400).json({ error: e.message }); } });

// Bauregeln je Gemeinde und Zone (fuer Kantone ohne maschinenlesbare Kennzahlen)
router.get('/api/bzr-batch', (req, res) => res.json(require('./bzr-batch').status()));
router.get('/api/bzr-batch/last', (req, res) => res.type('json').send(JSON.stringify(require('./bzr-batch').last(), null, 1)));
router.post('/api/bzr-batch/start', (req, res) => { const b = +(req.body?.budget) || 190;
  require('./bzr-batch').run({ budget: Math.min(b, 1000), parallel: Math.max(1, Math.min(3, +(req.body?.parallel) || 1)) }).catch(() => {}); res.json({ ok: true }); });
router.post('/api/bzr-batch/stop', (req, res) => { require('./bzr-batch').stop(); res.json({ ok: true }); });
router.get('/api/bauregeln', (req, res) => { const B = require('./baurecht'); res.json({ open: B.openList(), saved: B.ownList(), fields: B.FIELDS }); });
router.post('/api/bauregeln', (req, res) => { try { res.json(require('./baurecht').saveRule(req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); } });

module.exports = { router, auth };
