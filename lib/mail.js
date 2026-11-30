'use strict';
const cfg = require('./config'), I = require('./i18n');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const transport = () => require('nodemailer').createTransport({ connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 120000, ...cfg.smtp });
// Versand mit Wiederholung. Wiederholt wird nur, wenn schon der Verbindungsaufbau scheitert (der Mailserver trennt
// gelegentlich beim TLS-Aufbau); dann ist sicher noch nichts verschickt, es kann also keine doppelte Mail geben.
const CONN_ERR = e => e && (e.command === 'CONN' || ['ECONNECTION', 'EDNS', 'ECONNRESET', 'EAI_AGAIN'].includes(e.code)
  || /socket disconnected before secure TLS|Unexpected socket close|Greeting never received|Connection timeout/i.test(e.message || ''));
async function send(mail, { tries = 4, waitMs = 3000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await transport().sendMail(mail); }
    catch (e) { last = e; if (!CONN_ERR(e) || i === tries - 1) break; console.warn(`[mail] Verbindung zum Mailserver fehlgeschlagen (Versuch ${i + 1}/${tries}): ${e.message}`); await new Promise(r => setTimeout(r, waitMs * (i + 1))); }
  }
  throw last;
}
const ascii = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
const fileName = o => `${cfg.brand}_${ascii(o.label)}.pdf`;
// Logo als eingebettetes Bild (cid): wird in Outlook ohne «Bilder herunterladen» angezeigt
const LOGO = { filename: 'lagebild.png', path: require('path').join(__dirname, '..', 'public', 'img', 'logo-mail.png'), cid: 'lagebild-logo', contentDisposition: 'inline' };
const date = (iso, loc = 'de-CH') => new Date(iso).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Zurich' });

// Bericht als PDF-Anhang plus Link. `to` ueberschreibt die Adresse (Admin: erneut senden an andere Adresse).
async function sendReportMail(order, pdfFile, { to, expiresAt } = {}) {
  const rcpt = to || order.email;
  if (!cfg.smtp || !rcpt) return false;
  const lang = I.LANGS.includes(order.lang) ? order.lang : 'de', M = I.MSG[lang], f = s => I.fill(s, { B: cfg.brand, L: order.label, F: I.floorName(order.floor, lang), D: expiresAt ? date(expiresAt, I.META[lang].locale) : '' });
  const link = `${cfg.baseUrl}${I.prefix(lang)}/bericht/${order.id}`;
  const until = expiresAt ? ` (${f(M.mailValid)})` : '';
  const text = `${M.mailHello}\n\n${f(M.mailBody)}\n\n${M.mailLink}${until}:\n${link}\n\n${M.mailQ}\n\n${M.mailBye}\n${cfg.brand}\n${cfg.baseUrl}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16222b;max-width:560px">
<p style="margin:0 0 20px"><a href="${cfg.baseUrl}"><img src="cid:lagebild-logo" width="180" height="38" alt="${esc(cfg.brand)}" style="display:block;border:0;width:180px;height:38px"></a></p>
<p>${esc(M.mailHello)}</p>
<p>${esc(f(M.mailBody))}</p>
<p><a href="${link}" style="display:inline-block;background:#0e5a63;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:600">${esc(M.mailBtn)}</a></p>
<p style="color:#5b6b78;font-size:13px">Link${esc(until)}: <a href="${link}">${link}</a></p>
<p>${esc(M.mailQ)}</p>
<p>${esc(M.mailBye)}<br>${esc(cfg.brand)}</p></div>`;
  const info = await send({
    from: cfg.smtp.from, to: rcpt, replyTo: cfg.supportEmail,
    subject: f(M.mailSubj), text, html,
    attachments: [LOGO, { filename: fileName(order), path: pdfFile, contentType: 'application/pdf' }],
  });
  return info.messageId || true;
}

async function sendAccountMail(a) {
  if (!cfg.smtp || !a.email) return false;
  const link = `${cfg.baseUrl}/firma/${a.token}`;
  await send({ from: cfg.smtp.from, to: a.email, replyTo: cfg.supportEmail, subject: `Ihr ${cfg.brand}-Firmenkonto: ${a.company}`,
    text: `Guten Tag\n\nIhr Firmenkonto für ${a.company} ist eingerichtet. Über diesen persönlichen Link bestellen Sie Berichte, laden Ihr Logo hoch und finden Ihren API-Schlüssel:\n${link}\n\nBitte behandeln Sie den Link vertraulich, er ist zugleich Ihr Zugang.\n\nBei Fragen antworten Sie einfach auf diese E-Mail.\n\nFreundliche Grüsse\n${cfg.brand}` });
  return true;
}
module.exports = { sendReportMail, sendAccountMail, fileName, send };
