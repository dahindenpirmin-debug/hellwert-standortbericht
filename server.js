'use strict';
const express = require('express'), path = require('path'), fs = require('fs');
const cfg = require('./lib/config'), geo = require('./lib/geo'), orders = require('./lib/orders');
const { fulfil } = require('./lib/fulfil'), { FLOORS } = require('./lib/analyze'), accounts = require('./lib/accounts');
const Stripe = require('stripe');
// Client-Instanz (API-Version folgt dem SDK). Schluessel nur aus der Umgebung, bevorzugt ein Restricted Key (rk_).
const stripe = cfg.stripeSecretKey ? new Stripe(cfg.stripeSecretKey, { appInfo: { name: 'Lagebild', url: cfg.baseUrl } }) : null;
// Kennzeichnung der Checkout-Flows im Stripe-Dashboard
const FLOW = { single: 'lagebild-einzelbericht-qkvhdzrm', pkg: 'lagebild-firmenpaket-wtnbxfle' };
const ascii = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const track = require('./lib/track'), akquise = require('./lib/akquise');
app.use(track.mw); // Besucherstatistik ohne Cookies
// Nur-Lese-Statistik mit Schluessel (im Code liegt nur dessen SHA-256): Seitenaufrufe, Herkunft, Kampagnen und
// je Gratis-Code nur Zaehler (keine Firmen, keine Adressen).
app.get('/api/stats', (req, res) => {
  const crypto = require('crypto'); let keys = [];
  try { keys = JSON.parse(fs.readFileSync(path.join(__dirname, 'content', 'stats-keys.json'), 'utf8')); } catch {}
  const h = crypto.createHash('sha256').update('lagebild-stats:' + String(req.query.k || '')).digest('hex');
  if (!req.query.k || !keys.includes(h)) return res.status(404).json({ error: 'not found' });
  res.set({ 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); // Abruf aus dem Dashboard (Schluessel bleibt Pflicht)
  const codes = akquise.list().map(x => ({ code: x.code, visits: x.visits || 0, firstVisitAt: x.firstVisitAt || null, lastVisitAt: x.lastVisitAt || null, usedAt: x.usedAt || null }));
  res.json({ ...track.report(Math.max(1, Math.min(400, +req.query.days || 30))), codes });
});

if (!stripe && !cfg.allowTestCheckout) console.warn('WARNUNG: STRIPE_SECRET_KEY fehlt – Bestellungen sind nicht möglich.');
if (cfg.allowTestCheckout) console.warn('WARNUNG: ALLOW_TEST_CHECKOUT=1 – Berichte werden OHNE Zahlung ausgeliefert. Nicht in Produktion verwenden.');

function creditPackage(token, pkgId, ref) {
  const pkg = cfg.packages.find(p => p.id === pkgId); if (!pkg) return null;
  return accounts.credit(token, { ref, credits: pkg.credits, pkg: pkg.id, amount: pkg.priceRappen / 100 });
}
function markPaid(id, extra = {}) {
  const o = orders.get(id); if (!o) return;
  if (!o.paid) { orders.update(id, { paid: true, paidAt: new Date().toISOString(), ...extra }); track.event(extra.gratis ? 'gratis' : extra.test ? 'test' : 'paid'); }
  fulfil(id);
}

// --- Stripe Webhook (braucht den unveraenderten Body, daher vor express.json) ---
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !cfg.stripeWebhookSecret) return res.status(503).send('Webhook nicht konfiguriert');
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], cfg.stripeWebhookSecret); }
  catch (e) { return res.status(400).send(`Signatur ungültig: ${e.message}`); }
  const obj = event.data.object;
  try { require('./lib/produkte').onStripe(event); } catch (e) { console.error('Abo-Webhook', e.message); }
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      // Erfuellung nur bei bezahlter Session (TWINT u. a. koennen verzoegert bestaetigen)
      if (obj.payment_status !== 'paid') break;
      if (obj.metadata?.orderId) markPaid(obj.metadata.orderId, { email: obj.customer_details?.email || undefined, paymentIntent: obj.payment_intent });
      if (obj.metadata?.accountId) creditPackage(obj.metadata.accountId, obj.metadata.pkg, obj.id);
      break;
    }
    case 'checkout.session.async_payment_failed':
      if (obj.metadata?.orderId) orders.update(obj.metadata.orderId, { paymentFailed: new Date().toISOString() });
      break;
    case 'invoice.paid':
      // Firmenpaket auf Rechnung: Gutschrift erst nach Zahlungseingang (idempotent pro Rechnung)
      if (obj.metadata?.kind === 'b2b_invoice' && obj.metadata.accountId) {
        creditPackage(obj.metadata.accountId, obj.metadata.pkg, obj.id);
        accounts.update(obj.metadata.accountId, { pendingInvoice: null });
      }
      break;
    case 'charge.refunded':
    case 'charge.dispute.created':
      console.warn('Stripe', event.type, obj.payment_intent || obj.id, '– Bestellung manuell pruefen');
      break;
  }
  res.json({ received: true });
});

// Logo-Upload im Firmenprofil braucht mehr Platz als die uebrigen Anfragen
app.use((req, res, next) => (/^\/api\/b2b\/[a-f0-9]{40}\/profile$|^\/admin\/api\/akquise\/import$/.test(req.path) ? express.json({ limit: '500kb' }) : express.json({ limit: '60kb' }))(req, res, next));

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

// Gratis-Code pruefen (fuer den Hinweis im Bestellformular)
app.get('/api/gratis/:code', limit(30, 600000), (req, res) => { const x = akquise.get(req.params.code); res.json({ ok: !!x && !x.usedAt, used: !!x?.usedAt }); });
app.post('/api/checkout', limit(10, 600000), async (req, res) => {
  const { label, E, N, floor, email, waiver } = req.body || {}, lang = ['fr', 'it', 'en'].includes(req.body?.lang) ? req.body.lang : 'de', M = require('./lib/i18n').MSG[lang];
  if (typeof label !== 'string' || label.length < 5 || label.length > 160 || !geo.inSwitzerland(+E, +N)) return res.status(400).json({ error: M.pick });
  if (!(floor in FLOORS)) return res.status(400).json({ error: 'Ungültiges Stockwerk.' });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
  if (waiver !== true) return res.status(400).json({ error: M.waiver });
  const pt = req.body?.partner ? require('./lib/partners').get(req.body.partner) : null;
  const o = orders.create({ label: label.replace(/[<>]/g, '').replace(/ (\d{4}) /, ', $1 '), E: +E, N: +N, floor, email: email || null, lang, waiverAt: new Date().toISOString(), ...(pt && pt.active ? { partner: pt.code } : {}) });
  const url = `${cfg.baseUrl}${lang === 'de' ? '' : '/' + lang}/bericht/${o.id}`;
  track.event('checkout');
  // Persoenlicher Gratis-Code aus der Akquise (?g=CODE): ein Bericht ohne Zahlung, danach ist der Code verbraucht
  if (req.body?.voucher) {
    if (!akquise.usable(req.body.voucher)) return res.status(409).json({ error: M.voucherUsed || 'Dieser Gratis-Code wurde bereits eingelöst.' });
    akquise.redeem(req.body.voucher, o.id);
    markPaid(o.id, { gratis: true, voucher: akquise.norm(req.body.voucher) }); return res.json({ url });
  }
  if (!stripe) {
    if (!cfg.allowTestCheckout) return res.status(503).json({ error: M.payOff });
    markPaid(o.id, { test: true }); return res.json({ url });
  }
  try {
    const s = await stripe.checkout.sessions.create({
      mode: 'payment', locale: lang, client_reference_id: o.id, metadata: { orderId: o.id },
      integration_identifier: FLOW.single,
      managed_payments: { enabled: false }, adaptive_pricing: { enabled: false }, // nur CHF, keine Fremdwaehrung   // HEMAPI AG verkauft selbst (kein Merchant of Record, kein 3.5%-Aufschlag)
      customer_email: email || undefined,
      // Beleg als Rechnungs-PDF (Firmen brauchen ihn fuer die Spesen/Buchhaltung)
      invoice_creation: { enabled: true, invoice_data: { description: `${cfg.brand}: Standortbericht ${o.label}`, metadata: { orderId: o.id },
        footer: `${cfg.company} · ${cfg.supportEmail}` } },
      line_items: [{ quantity: 1, price_data: { currency: cfg.currency, unit_amount: cfg.priceRappen,
        product_data: { name: `${cfg.brand} – ${M.product}`, description: `${o.label} (${floor})` } } }],
      payment_intent_data: { description: `${cfg.brand}: ${o.label}`, metadata: { orderId: o.id } },
      success_url: `${url}?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${cfg.baseUrl}${lang === 'de' ? '' : '/' + lang}/?abgebrochen=1`,
    });
    orders.update(o.id, { sessionId: s.id });
    res.json({ url: s.url });
  } catch (e) {
    console.error('Stripe', e.message); res.status(502).json({ error: M.payFail });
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
  res.json({ label: o.label, floor: require('./lib/i18n').floorName(o.floor, o.lang), paid: !!o.paid, status: o.status, progress: o.progress, step: o.step, email: o.email, mailed: !!o.mailed,
    expiresAt: orders.expiresAt(o), expired: orders.expired(o) });
});
app.post('/api/order/:id/retry', limit(5, 600000), (req, res) => {
  const o = orders.get(req.params.id);
  if (!o || !o.paid) return res.status(404).json({ error: 'Bestellung nicht gefunden.' });
  if (o.status === 'failed') { orders.update(o.id, { status: 'pending' }); fulfil(o.id); }
  res.json({ ok: true });
});
const pdfName = o => `${ascii(o.wl?.name || cfg.brand)}_${ascii(o.label)}.pdf`;
app.get('/api/order/:id/pdf', (req, res) => {
  const o = orders.get(req.params.id);
  if (!o || !o.paid || o.status !== 'ready' || !fs.existsSync(orders.pdfPath(o.id))) return res.status(404).send('Bericht nicht verfügbar.');
  if (orders.expired(o)) return res.status(410).type('html').send(`<p style="font-family:sans-serif;max-width:560px;margin:60px auto">Dieser Download-Link ist abgelaufen (gültig ${cfg.linkDays} Tage). Den Bericht haben Sie zusätzlich per E-Mail erhalten. Benötigen Sie ihn erneut, schreiben Sie an <a href="mailto:${cfg.supportEmail}">${cfg.supportEmail}</a>.</p>`);
  res.download(orders.pdfPath(o.id), pdfName(o));
});

// Rohdaten und Datenprotokoll des Berichts (alle Werte und Abfragen als JSON)
app.get('/api/order/:id/data', (req, res) => {
  const o = orders.get(req.params.id), f = o && orders.pdfPath(o.id).replace(/\.pdf$/, '.data.json');
  // nur fuer Firmenkonten (Portal); Privatkunden erhalten nur das PDF
  if (!o || !o.accountId || !o.paid || o.status !== 'ready' || !fs.existsSync(f)) return res.status(404).send('Daten nicht verfügbar.');
  res.download(f, `${ascii(cfg.brand)}_${ascii(o.label)}_Daten.json`);
});


// ===================== Firmenkunden (B2B) =====================
const chf = r => (r / 100).toLocaleString('de-CH', { minimumFractionDigits: 0 });
// --- Gratis-Lage-Check (Lead-Magnet): wenige Kennzahlen, Cache pro Adresse ---
const qcCache = new Map();
app.get('/api/quickcheck', limit(15, 600000), async (req, res) => {
  const E = +req.query.E, N = +req.query.N;
  if (!geo.inSwitzerland(E, N)) return res.status(400).json({ error: 'Bitte eine Adresse aus der Vorschlagsliste wählen.' });
  const k = `${Math.round(E / 10)}|${Math.round(N / 10)}`;
  try {
    if (!qcCache.has(k)) { qcCache.set(k, await require('./lib/analyze').quickCheck(E, N)); if (qcCache.size > 5000) qcCache.delete(qcCache.keys().next().value); }
    res.set('Cache-Control', 'private, max-age=3600').json(qcCache.get(k));
  } catch (e) { qcCache.delete(k); res.status(502).json({ error: 'Die Geodienste antworten gerade nicht. Bitte später erneut versuchen.' }); }
});

app.get('/api/b2b/packages', (req, res) => res.json(cfg.packages.map(p => ({ ...p, price: p.priceRappen / 100, perReport: +(p.priceRappen / 100 / p.credits).toFixed(2) }))));

// Stripe-Kunde pro Firmenkonto (fuer Rechnungen mit Firmenname und Adresse)
async function stripeCustomer(a, billing = {}) {
  const data = { name: a.company, email: a.email, preferred_locales: ['de-CH', 'de'], metadata: { accountId: a.token } };
  if (billing.line1 && billing.postal && billing.city) data.address = { line1: billing.line1, postal_code: billing.postal, city: billing.city, country: 'CH' };
  if (a.stripeCustomer) { await stripe.customers.update(a.stripeCustomer, data); return a.stripeCustomer; }
  const c = await stripe.customers.create(data, { idempotencyKey: `cust-${a.token}` });
  accounts.update(a.token, { stripeCustomer: c.id }); return c.id;
}
// Paket auf Rechnung (Stripe Invoicing): Rechnung per E-Mail, zahlbar innert 30 Tagen per Karte, TWINT oder Ueberweisung
async function packageInvoice(a, pkg, billing) {
  const customer = await stripeCustomer(a, billing);
  const meta = { kind: 'b2b_invoice', accountId: a.token, pkg: pkg.id };
  const inv = await stripe.invoices.create({
    customer, collection_method: 'send_invoice', days_until_due: cfg.invoiceDays, currency: cfg.currency, metadata: meta,
    description: `${cfg.brand}: ${pkg.credits} Standortberichte für ${a.company}`,
    footer: `${cfg.company} · ${cfg.supportEmail} · Die Berichte werden nach Zahlungseingang gutgeschrieben.`,
  });
  await stripe.invoiceItems.create({ customer, invoice: inv.id, currency: cfg.currency, amount: pkg.priceRappen,
    description: `${cfg.brand} – Paket ${pkg.credits} Berichte (CHF ${(pkg.priceRappen / 100 / pkg.credits).toFixed(2)} pro Bericht)` });
  const fin = await stripe.invoices.finalizeInvoice(inv.id);
  await stripe.invoices.sendInvoice(fin.id);
  accounts.update(a.token, { pendingInvoice: fin.id });
  return fin.hosted_invoice_url;
}

async function packageCheckout(a, pkgId, pay = 'card', billing = {}) {
  const pkg = cfg.packages.find(p => p.id === pkgId);
  if (!pkg) throw Object.assign(new Error('Unbekanntes Paket.'), { status: 400 });
  const back = `${cfg.baseUrl}/firma/${a.token}`;
  if (!stripe) {
    if (!cfg.allowTestCheckout) throw Object.assign(new Error('Zahlung zurzeit nicht verfügbar.'), { status: 503 });
    creditPackage(a.token, pkg.id, `test-${Date.now()}`); return back;
  }
  if (pay === 'invoice') return packageInvoice(a, pkg, billing);
  const s = await stripe.checkout.sessions.create({
    mode: 'payment', locale: 'de', customer_email: a.email, client_reference_id: a.token, integration_identifier: FLOW.pkg, managed_payments: { enabled: false }, adaptive_pricing: { enabled: false }, // nur CHF, keine Fremdwaehrung
    metadata: { accountId: a.token, pkg: pkg.id }, invoice_creation: { enabled: true, invoice_data: { description: `${cfg.brand}: ${pkg.credits} Standortberichte für ${a.company}`, metadata: { accountId: a.token } } },
    line_items: [{ quantity: 1, price_data: { currency: cfg.currency, unit_amount: pkg.priceRappen,
      product_data: { name: `${cfg.brand} – Paket ${pkg.credits} Berichte`, description: `White-Label, Sammelbestellung, API · CHF ${(pkg.priceRappen / 100 / pkg.credits).toFixed(2)} pro Bericht` } } }],
    success_url: `${back}?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${back}?abgebrochen=1`,
  });
  accounts.update(a.token, { pendingSession: s.id }); return s.url;
}

app.post('/api/b2b/signup', limit(5, 600000), async (req, res) => {
  const { company, email, contact, pkg, terms, pay, billing } = req.body || {};
  if (typeof company !== 'string' || company.trim().length < 2 || company.length > 120) return res.status(400).json({ error: 'Bitte den Firmennamen angeben.' });
  if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' });
  if (terms !== true) return res.status(400).json({ error: 'Bitte bestätigen Sie die AGB.' });
  const a = accounts.create({ company: company.trim().replace(/[<>]/g, ''), email: email.trim(), contact: String(contact || '').slice(0, 160).replace(/[<>]/g, '') });
  try { await require('./lib/mail').sendAccountMail(a); } catch (e) { console.error('Mail Firmenkonto', e.message); }
  try { res.json({ url: await packageCheckout(a, pkg, pay, cleanBilling(billing)), token: a.token, invoice: pay === 'invoice' }); }
  catch (e) { console.error('Stripe Paket', e.message); res.status(e.status || 502).json({ error: e.status ? e.message : 'Zahlung konnte nicht gestartet werden.', token: a.token }); }
});

// Firmenkonto vorbereiten (Akquise): Konto mit Logo, Design und geschenktem Guthaben anlegen, ohne Mail und ohne Zahlung.
// Nur mit Schluessel; im Code liegt nur dessen SHA-256-Wert (content/grant-keys.json).
app.post('/api/b2b/provision', limit(20, 600000), (req, res) => {
  const b = req.body || {}, crypto = require('crypto'); let keys = [];
  try { keys = JSON.parse(fs.readFileSync(path.join(__dirname, 'content', 'grant-keys.json'), 'utf8')); } catch {}
  const h = crypto.createHash('sha256').update('lagebild-grant:' + String(b.k || '')).digest('hex');
  if (!b.k || !keys.includes(h)) return res.status(404).json({ error: 'not found' });
  if (typeof b.company !== 'string' || b.company.trim().length < 2 || b.company.length > 120) return res.status(400).json({ error: 'Firmenname fehlt.' });
  if (b.logo != null && (typeof b.logo !== 'string' || !/^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(b.logo) || b.logo.length > 450000)) return res.status(400).json({ error: 'Logo bitte als PNG, JPG oder SVG bis 300 KB.' });
  const credits = Math.max(0, Math.min(20, parseInt(b.credits, 10) || 0));
  const a = accounts.create({ company: b.company.trim().replace(/[<>]/g, ''), email: typeof b.email === 'string' ? b.email.trim().slice(0, 160) : '', contact: String(b.contact || '').slice(0, 160).replace(/[<>]/g, ''),
    logo: b.logo || null, theme: require('./lib/wltheme').clean(b.theme), credits });
  if (credits) accounts.update(a.token, { purchases: [{ ref: 'geschenk', pkg: 'geschenk', credits, amount: 0, at: new Date().toISOString() }] });
  res.json({ token: a.token, url: `${cfg.baseUrl}/firma/${a.token}`, credits });
});

const cleanBilling = b => { if (!b || typeof b !== 'object') return {}; const c = v => String(v || '').slice(0, 100).replace(/[<>]/g, '').trim();
  return { line1: c(b.line1), postal: c(b.postal).slice(0, 10), city: c(b.city) }; };

// Konto laden; prueft offene Zahlungen direkt bei Stripe (falls der Webhook verspaetet ist)
async function loadAccount(token) {
  let a = accounts.get(token); if (!a) return null;
  if (a.pendingSession && stripe) {
    try { const s = await stripe.checkout.sessions.retrieve(a.pendingSession); if (s.payment_status === 'paid') { creditPackage(token, s.metadata.pkg, s.id); accounts.update(token, { pendingSession: null }); } } catch { /* spaeter */ }
  }
  if (a.pendingInvoice && stripe) {
    try { const i = await stripe.invoices.retrieve(a.pendingInvoice); if (i.status === 'paid') { creditPackage(token, i.metadata.pkg, i.id); accounts.update(token, { pendingInvoice: null }); }
      else if (i.status === 'void' || i.status === 'uncollectible') accounts.update(token, { pendingInvoice: null });
      else accounts.update(token, { openInvoiceUrl: i.hosted_invoice_url }); } catch { /* spaeter */ }
  }
  return accounts.get(token);
}
const orderView = id => { const o = orders.get(id); return o && { id, label: o.label, floor: o.floor, ref: o.ref || '', status: o.status, progress: o.progress, createdAt: o.createdAt,
  pdf: o.status === 'ready' ? `/api/order/${id}/pdf` : null, data: o.status === 'ready' ? `/api/order/${id}/data` : null, page: `/bericht/${id}` }; };

app.get('/api/b2b/:token', limit(120, 60000), async (req, res) => {
  const a = await loadAccount(req.params.token); if (!a) return res.status(404).json({ error: 'Firmenkonto nicht gefunden.' });
  res.json({ company: a.company, email: a.email, contact: a.contact, logo: a.logo, theme: a.theme || null, credits: a.credits, purchases: a.purchases,
    openInvoice: a.pendingInvoice ? (a.openInvoiceUrl || true) : null,
    orders: a.orders.slice().reverse().slice(0, 500).map(orderView).filter(Boolean), testMode: !stripe && cfg.allowTestCheckout });
});
app.post('/api/b2b/:token/profile', limit(20, 600000), (req, res) => {
  const a = accounts.get(req.params.token); if (!a) return res.status(404).json({ error: 'Firmenkonto nicht gefunden.' });
  const { company, contact, logo, theme } = req.body || {}, patch = {};
  if (theme !== undefined) patch.theme = require('./lib/wltheme').clean(theme);
  if (typeof company === 'string' && company.trim().length >= 2) patch.company = company.trim().slice(0, 120).replace(/[<>]/g, '');
  if (typeof contact === 'string') patch.contact = contact.slice(0, 160).replace(/[<>]/g, '');
  if (logo === null) patch.logo = null;
  else if (typeof logo === 'string') {
    if (!/^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 450000) return res.status(400).json({ error: 'Logo bitte als PNG, JPG oder SVG bis 300 KB.' });
    patch.logo = logo;
  }
  accounts.update(a.token, patch); res.json({ ok: true });
});
app.post('/api/b2b/:token/topup', limit(10, 600000), async (req, res) => {
  const a = accounts.get(req.params.token); if (!a) return res.status(404).json({ error: 'Firmenkonto nicht gefunden.' });
  const b = req.body || {};
  try { res.json({ url: await packageCheckout(a, b.pkg, b.pay, cleanBilling(b.billing)), invoice: b.pay === 'invoice' }); }
  catch (e) { console.error('Stripe Paket', e.message); res.status(e.status || 502).json({ error: e.status ? e.message : 'Zahlung konnte nicht gestartet werden.' }); }
});

// Bestellung ueber Guthaben: einzelne Adressen (mit Koordinaten) oder eine Liste als Text
async function resolveItems(body) {
  const out = [], missing = [], floor0 = body.floor in FLOORS ? body.floor : 'EG';
  for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 200)) {
    const floor = it.floor in FLOORS ? it.floor : floor0, ref = String(it.ref || '').slice(0, 60).replace(/[<>]/g, '');
    if (typeof it.label === 'string' && geo.inSwitzerland(+it.E, +it.N)) { out.push({ label: it.label.replace(/[<>]/g, '').replace(/ (\d{4}) /, ', $1 '), E: +it.E, N: +it.N, floor, ref }); continue; }
    const q = String(it.address || '').trim().slice(0, 140);
    if (q.length < 5) { missing.push(q || '(leer)'); continue; }
    try { const hit = (await geo.searchAddress(q))[0]; if (hit) out.push({ label: hit.label.replace(/ (\d{4}) /, ', $1 '), E: hit.E, N: hit.N, floor, ref }); else missing.push(q); }
    catch { missing.push(q); }
  }
  return { out, missing };
}
async function orderWithCredits(a, body) {
  const { out, missing } = await resolveItems(body || {});
  if (!out.length) return { status: 400, body: { error: 'Keine gültige Adresse gefunden.', missing } };
  if (!accounts.debit(a.token, out.length)) return { status: 402, body: { error: `Guthaben reicht nicht: ${out.length} Berichte bestellt, ${a.credits} verfügbar.`, missing } };
  const wl = accounts.wlOf(a), ids = [];
  for (const it of out) {
    const o = orders.create({ ...it, email: null, accountId: a.token, wl, paid: true, paidAt: new Date().toISOString(), viaCredits: true });
    ids.push(o.id); fulfil(o.id);
  }
  accounts.addOrders(a.token, ids);
  return { status: 200, body: { created: ids.map(orderView), missing, credits: accounts.get(a.token).credits } };
}
app.post('/api/b2b/:token/reports', limit(30, 600000), async (req, res) => {
  const a = accounts.get(req.params.token); if (!a) return res.status(404).json({ error: 'Firmenkonto nicht gefunden.' });
  const r = await orderWithCredits(a, req.body); res.status(r.status).json(r.body);
});

// --- API v1 (Bearer-Token = Firmenkonto) ---
function apiAuth(req, res, next) {
  const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, '').trim(), a = accounts.get(t);
  if (!a) return res.status(401).json({ error: 'Ungültiger API-Schlüssel.' });
  req.account = a; next();
}
const apiOrder = (req, res) => { const o = orders.get(req.params.id); if (!o || o.accountId !== req.account.token) { res.status(404).json({ error: 'Bericht nicht gefunden.' }); return null; } return o; };
app.get('/api/v1/account', limit(60, 60000), apiAuth, (req, res) => res.json({ company: req.account.company, credits: req.account.credits }));
app.post('/api/v1/reports', limit(60, 600000), apiAuth, async (req, res) => {
  const b = req.body || {}, items = Array.isArray(b.reports) ? b.reports : [b];
  const r = await orderWithCredits(req.account, { items: items.map(x => ({ address: x.address, label: x.label, E: x.E, N: x.N, floor: x.floor, ref: x.reference || x.ref })), floor: b.floor });
  res.status(r.status === 200 ? 202 : r.status).json(r.body);
});
app.get('/api/v1/reports/:id', limit(240, 60000), apiAuth, (req, res) => { const o = apiOrder(req, res); if (!o) return; const v = orderView(o.id);
  res.json({ ...v, pdf: v.pdf && cfg.baseUrl + v.pdf, data: v.data && cfg.baseUrl + v.data, page: cfg.baseUrl + v.page }); });
app.get('/api/v1/reports/:id/pdf', apiAuth, (req, res) => { const o = apiOrder(req, res); if (!o) return;
  if (o.status !== 'ready') return res.status(409).json({ error: 'Bericht noch nicht fertig.', status: o.status, progress: o.progress });
  res.download(orders.pdfPath(o.id), `${ascii(o.wl?.name || cfg.brand)}_${ascii(o.label)}.pdf`); });
app.get('/api/v1/reports/:id/data', apiAuth, (req, res) => { const o = apiOrder(req, res); if (!o) return;
  if (o.status !== 'ready') return res.status(409).json({ error: 'Bericht noch nicht fertig.', status: o.status });
  res.type('application/json').send(fs.readFileSync(orders.pdfPath(o.id).replace(/\.pdf$/, '.data.json'))); });

// --- Nachbarschaftsbericht/Baualarm und Steigerungen (lib/produkte.js) ---
require('./lib/produkte').mount(app, { stripe, markPaid, limit });

// --- Seiten (serverseitig gerendert, siehe lib/site.js) ---
const site = require('./lib/site');
const pub = path.join(__dirname, 'public');
const html = (res, body, maxAge = 300) => res.set('Cache-Control', `public, max-age=${maxAge}`).type('html').send(body);
for (const p of Object.keys(site.pages)) app.get(p, (req, res) => html(res, site.pages[p]()));
app.get('/firma/:token', (req, res) => accounts.valid(req.params.token) ? res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').type('html').send(site.accountPage()) : res.status(404).send('Nicht gefunden'));
app.get(['/bericht/:id', '/:lang(fr|it|en)/bericht/:id'], (req, res) => orders.valid(req.params.id) ? res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').type('html').send(site.statusPage(req.params.lang || 'de')) : res.status(404).send('Not found'));
app.use('/admin', require('./lib/admin').router);
// taeglich: Berichte aelter als 12 Monate loeschen (Datenschutzerklaerung)
setInterval(() => { try { orders.purgeOld(); } catch (e) { console.error('Aufraeumen', e.message); } }, 864e5).unref();
setTimeout(() => { try { orders.purgeOld(); } catch { /* */ } }, 60e3).unref();
app.get('/api/gemeinden', (req, res) => { const l = ['fr', 'it', 'en'].includes(req.query.l) ? req.query.l : 'de'; res.set('Cache-Control', 'public, max-age=86400').json(require('./lib/gemeinden').searchList(l)); });
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(site.sitemap()));
const indexnow = require('./lib/indexnow');
app.get(`/${indexnow.KEY}.txt`, (req, res) => res.type('text/plain').send(indexnow.KEY));
setTimeout(() => indexnow.submit([...site.sitemap().matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])).catch(e => console.error('IndexNow', e.message)), 90e3).unref();
app.get('/robots.txt', (req, res) => res.type('text/plain').send(site.robots()));
app.get('/llms.txt', (req, res) => res.type('text/plain; charset=utf-8').send(site.llms()));
app.use(express.static(pub, { maxAge: '7d' }));
app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use((req, res) => res.status(404).type('html').send(site.notFoundPage(require('./lib/i18n').pick(req))));

if (require.main === module) { app.listen(cfg.port, () => console.log(`${cfg.brand} läuft auf ${cfg.baseUrl} (Port ${cfg.port})`)); require('./lib/bzr-batch').autostart(); require('./lib/gemeinde-web').warm(); require('./lib/mail-retry').start(); }
module.exports = app;
