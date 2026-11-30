'use strict';
const cfg = require('./config');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const transport = () => require('nodemailer').createTransport(cfg.smtp);
const ascii = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
const fileName = o => `${cfg.brand}_${ascii(o.label)}.pdf`;
const date = iso => new Date(iso).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Zurich' });

// Bericht als PDF-Anhang plus Link. `to` ueberschreibt die Adresse (Admin: erneut senden an andere Adresse).
async function sendReportMail(order, pdfFile, { to, expiresAt } = {}) {
  const rcpt = to || order.email;
  if (!cfg.smtp || !rcpt) return false;
  const link = `${cfg.baseUrl}/bericht/${order.id}`;
  const until = expiresAt ? ` (gültig bis ${date(expiresAt)})` : '';
  const text = `Guten Tag\n\nVielen Dank für Ihre Bestellung. Ihr Lagebericht für ${order.label} (${order.floor}) ist im Anhang.\n\n`
    + `Sie können ihn auch hier herunterladen${until}:\n${link}\n\n`
    + `Fragen zum Bericht beantworten wir gerne: ${cfg.supportEmail}\n\nFreundliche Grüsse\n${cfg.brand} · ${cfg.company}\n${cfg.baseUrl}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16222b;max-width:560px">
<p style="font-size:20px;font-weight:700;color:#0e5a63;margin:0 0 16px">${esc(cfg.brand)}</p>
<p>Guten Tag</p>
<p>Vielen Dank für Ihre Bestellung. Ihr Lagebericht für <b>${esc(order.label)}</b> (${esc(order.floor)}) ist im Anhang.</p>
<p><a href="${link}" style="display:inline-block;background:#0e5a63;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:600">Bericht online abrufen</a></p>
<p style="color:#5b6b78;font-size:13px">Link${esc(until)}: <a href="${link}">${link}</a></p>
<p>Fragen zum Bericht beantworten wir gerne: <a href="mailto:${esc(cfg.supportEmail)}">${esc(cfg.supportEmail)}</a></p>
<p>Freundliche Grüsse<br>${esc(cfg.brand)} · ${esc(cfg.company)}</p></div>`;
  const info = await transport().sendMail({
    from: cfg.smtp.from, to: rcpt, replyTo: cfg.supportEmail,
    subject: `Ihr ${cfg.brand}-Bericht: ${order.label}`, text, html,
    attachments: [{ filename: fileName(order), path: pdfFile, contentType: 'application/pdf' }],
  });
  return info.messageId || true;
}

async function sendAccountMail(a) {
  if (!cfg.smtp || !a.email) return false;
  const link = `${cfg.baseUrl}/firma/${a.token}`;
  await transport().sendMail({ from: cfg.smtp.from, to: a.email, replyTo: cfg.supportEmail, subject: `Ihr ${cfg.brand}-Firmenkonto: ${a.company}`,
    text: `Guten Tag\n\nIhr Firmenkonto für ${a.company} ist eingerichtet. Über diesen persönlichen Link bestellen Sie Berichte, laden Ihr Logo hoch und finden Ihren API-Schlüssel:\n${link}\n\nBitte behandeln Sie den Link vertraulich, er ist zugleich Ihr Zugang.\n\nFreundliche Grüsse\n${cfg.brand}\n${cfg.supportEmail}` });
  return true;
}
module.exports = { sendReportMail, sendAccountMail, fileName };
