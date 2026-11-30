'use strict';
// Zentrale Konfiguration. Alles Markenspezifische (Name, Preis, Absender) kommt aus der Umgebung.
const env = process.env;

module.exports = {
  brand: env.BRAND_NAME || 'Hellwert',
  brandDomain: env.BRAND_DOMAIN || 'hellwert.ch',
  company: env.COMPANY_NAME || 'Ihre Firma AG',
  supportEmail: env.SUPPORT_EMAIL || 'info@example.ch',
  priceRappen: parseInt(env.PRICE_RAPPEN || '2900', 10), // CHF 29.00
  currency: 'chf',
  baseUrl: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  port: parseInt(env.PORT || '3000', 10),
  dataDir: env.DATA_DIR || require('path').join(__dirname, '..', 'data'),

  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  // Nur fuer lokale Tests: Checkout ohne Stripe ueberspringen. In Produktion NIE setzen.
  allowTestCheckout: env.ALLOW_TEST_CHECKOUT === '1',
  // Offline-Modus: synthetische Geodaten statt geo.admin.ch (fuer Entwicklung/Tests).
  mockGeo: env.MOCK_GEO === '1',

  smtp: env.SMTP_HOST ? {
    host: env.SMTP_HOST, port: parseInt(env.SMTP_PORT || '587', 10),
    secure: env.SMTP_SECURE === '1',
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    from: env.MAIL_FROM || `"${env.BRAND_NAME || 'Hellwert'}" <${env.SUPPORT_EMAIL || 'info@example.ch'}>`,
  } : null,

  chromiumPath: env.CHROMIUM_PATH || '',
  geoConcurrency: parseInt(env.GEO_CONCURRENCY || '6', 10),
  userAgent: `${env.BRAND_NAME || 'Hellwert'}/0.1 (${env.SUPPORT_EMAIL || 'info@example.ch'})`,
};
