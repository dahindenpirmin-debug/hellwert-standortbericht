'use strict';
// Zentrale Konfiguration. Alles Markenspezifische (Name, Preis, Absender) kommt aus der Umgebung.
const env = process.env;

module.exports = {
  brand: env.BRAND_NAME || 'Lagebild',
  brandDomain: env.BRAND_DOMAIN || 'lagebild-schweiz.ch',
  company: env.COMPANY_NAME || 'Ihre Firma AG',
  supportEmail: env.SUPPORT_EMAIL || 'info@example.ch',
  priceRappen: parseInt(env.PRICE_RAPPEN || '2900', 10), // CHF 29.00
  currency: 'chf',
  nachbarPriceRappen: parseInt(env.NACHBAR_PRICE_RAPPEN || '1900', 10),   // Nachbarschaftsbericht
  bieterPriceRappen: parseInt(env.BIETER_PRICE_RAPPEN || '2900', 10),     // Bieterdossier zu einer Steigerung
  // Steigerungs-Abo: Stripe-Preis-IDs (wiederkehrend). Ohne IDs gibt es nur den 14-taegigen Testzugang.
  aboPrices: { basis: env.STEIG_PRICE_BASIS || '', plus: env.STEIG_PRICE_PLUS || '', profi: env.STEIG_PRICE_PROFI || '' },
  shabImport: env.SHAB_IMPORT === '1',
  // Claude API: API-Schluessel oder Render-OIDC
  anthropicKey: !!(env.ANTHROPIC_API_KEY || (env.ANTHROPIC_FEDERATION_RULE_ID && env.ANTHROPIC_ORGANIZATION_ID)), bzrModel: env.BZR_MODEL || 'claude-sonnet-5-5', mapModel: env.MAP_MODEL || 'claude-haiku-5-5',
  partnerProgram: env.PARTNER_PROGRAM === '1', partnerRate: +(env.PARTNER_RATE || 20),
  linkDays: parseInt(env.LINK_DAYS || '30', 10),         // Gueltigkeit Download-Link Einzelbericht
  adminPassword: env.ADMIN_PASSWORD || '',               // Zugang /admin (leer = Admin-Bereich gesperrt)
  invoiceDays: parseInt(env.INVOICE_DAYS || '30', 10),   // Zahlungsfrist Firmenpakete auf Rechnung
  // Firmenpakete (B2B): Anzahl Berichte und Preis in Rappen. Ueberschreibbar mit PACKAGES='10:22000,50:90000,200:280000'
  packages: (env.PACKAGES || '10:22000,50:90000,200:280000').split(',').map(x => { const [n, p] = x.split(':').map(Number); return { id: `p${n}`, credits: n, priceRappen: p }; }),
  baseUrl: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  port: parseInt(env.PORT || '3000', 10),
  dataDir: env.DATA_DIR || require('path').join(__dirname, '..', 'data'),

  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  // Nur fuer lokale Tests: Checkout ohne Stripe ueberspringen. In Produktion NIE setzen.
  allowTestCheckout: env.ALLOW_TEST_CHECKOUT === '1',
  // Offline-Modus: synthetische Geodaten statt geo.admin.ch (fuer Entwicklung/Tests).
  mockGeo: env.MOCK_GEO === '1',

  // E-Mail-Versand: bevorzugt ueber die HTTPS-Schnittstelle eines Versanddienstes (RESEND_API_KEY). SMTP direkt vom
  // Server scheitert, wenn die ausgehende Adresse des Hosters auf einer Sperrliste steht (Hostpoint: "550 ... is blacklisted").
  resendKey: env.RESEND_API_KEY || null,
  mailFrom: env.MAIL_FROM || `"${env.BRAND_NAME || 'Lagebild'}" <${env.SUPPORT_EMAIL || 'info@example.ch'}>`,
  get mailReady() { return !!(this.resendKey || this.smtp); },
  smtp: env.SMTP_HOST ? {
    host: env.SMTP_HOST, port: parseInt(env.SMTP_PORT || '587', 10),
    secure: env.SMTP_SECURE === '1',
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    from: env.MAIL_FROM || `"${env.BRAND_NAME || 'Lagebild'}" <${env.SUPPORT_EMAIL || 'info@example.ch'}>`,
  } : null,

  outboundProxy: env.PDF_PROXY || '',
  chromiumPath: env.CHROMIUM_PATH || '',
  geoConcurrency: parseInt(env.GEO_CONCURRENCY || '6', 10),
  userAgent: `${env.BRAND_NAME || 'Lagebild'}/0.1 (${env.SUPPORT_EMAIL || 'info@example.ch'})`,
};
