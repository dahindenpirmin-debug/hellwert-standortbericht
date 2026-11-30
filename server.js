'use strict';
const express = require('express'), path = require('path'), fs = require('fs');
const cfg = require('./lib/config'), geo = require('./lib/geo'), orders = require('./lib/orders');
const { fulfil } = require('./lib/fulfil'), { FLOORS } = require('./lib/analyze');
const stripe = cfg.stripeSecretKey ? require('stripe')(cfg.stripeSecretKey) : null;
const ascii = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

if (!stripe && !cfg.allowTestCheckout) console.warn('WARNUNG: STRIPE_SECRET_KEY fehlt – Bestellungen sind nicht möglich.');
if (cfg.allowTestCheckout) console.warn('WARNUNG: ALLOW_TEST_CHECKOUT=1 – Berichte werden OHNE Zahlung ausgeliefert. Nicht in Produktion verwenden.');

function markPaid(id, extra = {}) {
  const o = orders.get(id); if (!o) return;
  if (!o.paid) orders.update(id, { paid: true, paidAt: new Date().toISOString(), ...extra });
  fulfil(id);
}

// --- Stripe Webhook (braucht den unveraenderten Body, daher vor express.json) ---
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !cfg.stripeWebhookSecret) return res.status(503).send('Webhook nicht konfiguriert');
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], cfg.stripeWebhookSecret); }
  catch (e) { return res.status(400).send(`Signatur ungültig: ${e.message}`); }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object, id = s.metadata && s.metadata.orderId;
    if (id && s.payment_status === 'paid') markPaid(id, { email: s.customer_details?.email || undefined, paymentIntent: s.payment_intent });
  }
  res.json({ received: true });
});

app.use(express.json({ limit: '20kb' }));

// --- einfaches Rate-Limit pro IP ---
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const k = `${req.ip}|${req.path}`, now = Date.now(), h = (hits.get(k) || []).filter(t => now - t < windowMs);
    if (h.length >= max) return res.status(429).json({ error: 'Zu viele Anfragen. Bitte kurz warten.' });
    h.push(now); hits.set(k, h); next();
  };
}
setInterval(() => hits.clear(), 600000).unref();

app.get('/api/config', (req, res) => res.json({
  brand: cfg.brand, company: cfg.company, supportEmail: cfg.supportEmail, price: cfg.priceRappen / 100,
  floors: Object.keys(FLOORS), testMode: !stripe && cfg.allowTestCheckout, mock: cfg.mockGeo,
}));

app.get('/api/search', limit(40, 60000), async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (q.length < 3) return res.json([]);
  try { res.json(await geo.searchAddress(q)); } catch (e) { res.status(502).json({ error: 'Adresssuche zurzeit nicht erreichbar.' }); }
});

app.post('/api/checkout', limit(10, 600000), async (req, res) => {
  const { label, E, N, floor, email, waiver } = req.body || {};
  if (typeof label !== 'string' || label.length < 5 || label.length > 160 || !geo.inSwitzerland(+E, +N)) return res.status(400).json({ error: 'Bitte eine Adresse aus der Vorschlagsliste wählen.' });
  if (!(floor in FLOORS)) return res.status(400).json({ error: 'Ungültiges Stockwerk.' });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
  if (waiver !== true) return res.status(400).json({ error: 'Bitte bestätigen Sie die Bedingungen.' });
  const o = orders.create({ label: label.replace(/[<>]/g, '').replace(/ (\d{4}) /, ', $1 '), E: +E, N: +N, floor, email: email || null, waiverAt: new Date().toISOString() });
  const url = `${cfg.baseUrl}/bericht/${o.id}`;
  if (!stripe) {
    if (!cfg.allowTestCheckout) return res.status(503).json({ error: 'Zahlung zurzeit nicht verfügbar.' });
    markPaid(o.id, { test: true }); return res.json({ url });
  }
  try {
    const s = await stripe.checkout.sessions.create({
      mode: 'payment', locale: 'de', client_reference_id: o.id, metadata: { orderId: o.id },
      customer_email: email || undefined,
      line_items: [{ quantity: 1, price_data: { currency: cfg.currency, unit_amount: cfg.priceRappen,
        product_data: { name: `${cfg.brand} – Standortbericht`, description: `${o.label} (${floor})` } } }],
      payment_intent_data: { description: `${cfg.brand}: ${o.label}`, metadata: { orderId: o.id } },
      success_url: `${url}?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${cfg.baseUrl}/?abgebrochen=1`,
    });
    orders.update(o.id, { sessionId: s.id });
    res.json({ url: s.url });
  } catch (e) {
    console.error('Stripe', e.message); res.status(502).json({ error: 'Zahlung konnte nicht gestartet werden.' });
  }
});

// Status; prueft die Zahlung zusaetzlich direkt bei Stripe (falls der Webhook verspaetet ist)
app.get('/api/order/:id', limit(120, 60000), async (req, res) => {
  let o = orders.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Bestellung nicht gefunden.' });
  if (!o.paid && stripe && o.sessionId) {
    try { const s = await stripe.checkout.sessions.retrieve(o.sessionId); if (s.payment_status === 'paid') markPaid(o.id, { email: s.customer_details?.email || o.email }); } catch { /* spaeter erneut */ }
  } else if (o.paid && o.status !== 'ready') fulfil(o.id);
  o = orders.get(o.id);
  res.json({ label: o.label, floor: o.floor, paid: !!o.paid, status: o.status, progress: o.progress, step: o.step, email: o.email, mailed: !!o.mailed });
});
app.post('/api/order/:id/retry', limit(5, 600000), (req, res) => {
  const o = orders.get(req.params.id);
  if (!o || !o.paid) return res.status(404).json({ error: 'Bestellung nicht gefunden.' });
  if (o.status === 'failed') { orders.update(o.id, { status: 'pending' }); fulfil(o.id); }
  res.json({ ok: true });
});
app.get('/api/order/:id/pdf', (req, res) => {
  const o = orders.get(req.params.id);
  if (!o || !o.paid || o.status !== 'ready' || !fs.existsSync(orders.pdfPath(o.id))) return res.status(404).send('Bericht nicht verfügbar.');
  res.download(orders.pdfPath(o.id), `${ascii(cfg.brand)}_${ascii(o.label)}.pdf`);
});

// Rohdaten und Datenprotokoll des Berichts (alle Werte und Abfragen als JSON)
app.get('/api/order/:id/data', (req, res) => {
  const o = orders.get(req.params.id), f = o && orders.pdfPath(o.id).replace(/\.pdf$/, '.data.json');
  if (!o || !o.paid || o.status !== 'ready' || !fs.existsSync(f)) return res.status(404).send('Daten nicht verfügbar.');
  res.download(f, `${ascii(cfg.brand)}_${ascii(o.label)}_Daten.json`);
});

// --- Seiten (serverseitig gerendert, siehe lib/site.js) ---
const site = require('./lib/site');
const pub = path.join(__dirname, 'public');
const html = (res, body, maxAge = 3600) => res.set('Cache-Control', `public, max-age=${maxAge}`).type('html').send(body);
for (const p of Object.keys(site.pages)) app.get(p, (req, res) => html(res, site.pages[p]()));
app.get('/bericht/:id', (req, res) => orders.valid(req.params.id) ? res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').type('html').send(site.statusPage()) : res.status(404).send('Nicht gefunden'));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(site.sitemap()));
app.get('/robots.txt', (req, res) => res.type('text/plain').send(site.robots()));
app.get('/llms.txt', (req, res) => res.type('text/plain; charset=utf-8').send(site.llms()));
app.use(express.static(pub, { maxAge: '7d' }));
app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use((req, res) => res.status(404).type('html').send(site.pages['/']().replace('<main id="main">', '<main id="main"><p class="banner" style="margin:16px auto;max-width:800px">Diese Seite gibt es nicht. Hier ist die Startseite.</p>').replace('<link rel="canonical"', '<meta name="robots" content="noindex"><link rel="canonical"')));

if (require.main === module) app.listen(cfg.port, () => console.log(`${cfg.brand} läuft auf ${cfg.baseUrl} (Port ${cfg.port})`));
module.exports = app;
