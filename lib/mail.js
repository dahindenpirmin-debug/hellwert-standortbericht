'use strict';
const cfg = require('./config');
async function sendReportMail(order, pdfFile) {
  if (!cfg.smtp || !order.email) return false;
  const t = require('nodemailer').createTransport(cfg.smtp);
  const link = `${cfg.baseUrl}/bericht/${order.id}`;
  await t.sendMail({
    from: cfg.smtp.from, to: order.email, subject: `Ihr ${cfg.brand}-Bericht: ${order.label}`,
    text: `Guten Tag\n\nVielen Dank für Ihre Bestellung. Ihr Bericht für ${order.label} ist im Anhang.\n\nSie können ihn auch jederzeit hier abrufen:\n${link}\n\nFreundliche Grüsse\n${cfg.brand}\n${cfg.supportEmail}`,
    attachments: [{ filename: `${cfg.brand}-${order.label.normalize('NFKD').replace(/[^\w]+/g, '_')}.pdf`, path: pdfFile }],
  });
  return true;
}
module.exports = { sendReportMail };
