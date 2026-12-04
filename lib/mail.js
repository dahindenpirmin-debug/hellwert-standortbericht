'use strict';
const cfg = require('./config'), I = require('./i18n');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Verbindungsvarianten zum Mailserver. Scheitert schon der Verbindungsaufbau (der Server trennt beim TLS-Aufbau, ein
// Port oder IPv6 ist gesperrt), wird die naechste Variante versucht: anderer Port (465 SSL <-> 587 STARTTLS), dann
// dieselben Ports ueber IPv4. Dabei ist sicher noch nichts verschickt, es kann also keine doppelte Mail geben.
const BASE = { connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 120000 };
let lastGood = 0, ipv4Cache = null;
async function ipv4(host) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  if (ipv4Cache && ipv4Cache.host === host && Date.now() - ipv4Cache.ts < 600000) return ipv4Cache.ip;
  try { const a = await require('dns').promises.resolve4(host); ipv4Cache = { host, ip: a[0] || null, ts: Date.now() }; return ipv4Cache.ip; } catch { return null; }
}
async function variants() {
  const c = cfg.smtp, alt = c.port === 465 ? { port: 587, secure: false, requireTLS: true } : c.port === 587 ? { port: 465, secure: true } : null;
  const v = [{ name: `${c.host}:${c.port}`, opt: { ...c } }];
  if (alt) v.push({ name: `${c.host}:${alt.port}`, opt: { ...c, ...alt } });
  const ip = await ipv4(c.host);
  if (ip) { const tls = { ...(c.tls || {}), servername: c.host };
    v.push({ name: `${ip}:${c.port} (IPv4)`, opt: { ...c, host: ip, tls } });
    if (alt) v.push({ name: `${ip}:${alt.port} (IPv4)`, opt: { ...c, ...alt, host: ip, tls } }); }
  return v;
}
const CONN_ERR = e => e && (e.command === 'CONN' || ['ECONNECTION', 'EDNS', 'ECONNRESET', 'EAI_AGAIN', 'ESOCKET', 'ETIMEDOUT'].includes(e.code) && !e.response
  || /socket disconnected before secure TLS|Unexpected socket close|Greeting never received|Connection timeout/i.test(e.message || ''));
// Versand ueber die HTTPS-Schnittstelle von Resend (api.resend.com). Unabhaengig von SMTP-Ports und von der ausgehenden
// Adresse des Servers. Der Idempotency-Key verhindert doppelte Mails, wenn ein Versuch wiederholt wird.
async function sendResend(mail) {
  const fs = require('fs'), arr = v => (Array.isArray(v) ? v : [v]).filter(Boolean);
  const body = { from: mail.from, to: arr(mail.to), subject: mail.subject, ...(mail.html ? { html: mail.html } : {}), ...(mail.text ? { text: mail.text } : {}),
    ...(mail.replyTo ? { reply_to: mail.replyTo } : {}), ...(mail.cc ? { cc: arr(mail.cc) } : {}),
    attachments: (mail.attachments || []).map(a => ({ filename: a.filename, content: (a.content ? Buffer.from(a.content) : fs.readFileSync(a.path)).toString('base64'),
      ...(a.contentType ? { content_type: a.contentType } : {}), ...(a.cid ? { content_id: a.cid } : {}) })) };
  if (!body.attachments.length) delete body.attachments;
  const key = require('crypto').randomUUID(); let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(60000),
        headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) return { messageId: j.id || true, response: `Resend ${j.id || ''}`.trim() };
      last = new Error(`Resend ${res.status}: ${j.message || j.error || j.name || 'Fehler'}`);
      if (res.status !== 429 && res.status < 500) throw last; // Fehler in der Anfrage (Absender nicht bestaetigt, Schluessel falsch): nicht wiederholen
    } catch (e) { if (e === last && !/^Resend (429|5)/.test(e.message)) throw e; last = e; }
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  throw last;
}
async function send(mail, { passes = 2, waitMs = 4000 } = {}) {
  if (cfg.resendKey) return sendResend(mail);
  const nm = require('nodemailer'), vs = await variants(); let last;
  const order = [...vs.keys()].sort((a, b) => (a === lastGood ? -1 : b === lastGood ? 1 : a - b));
  for (let p = 0; p < passes; p++) {
    for (const i of order) {
      try { const info = await nm.createTransport({ ...BASE, ...vs[i].opt }).sendMail(mail); if (i !== lastGood) console.warn(`[mail] Versand über ${vs[i].name}`); lastGood = i; return info; }
      catch (e) { last = e; if (!CONN_ERR(e)) throw e; console.warn(`[mail] Verbindung ${vs[i].name} fehlgeschlagen: ${e.message}`); }
    }
    if (p < passes - 1) await new Promise(r => setTimeout(r, waitMs));
  }
  if (last) last.message = `${last.message} (alle Verbindungswege versucht: ${vs.map(v => v.name).join(', ')})`;
  throw last;
}
// Diagnose fuer den Admin-Bereich: Namensaufloesung und Verbindungsaufbau je Variante, ohne Mail zu senden
async function diagnose() {
  if (cfg.resendKey) {
    const out = { weg: 'Resend (HTTPS)', absender: cfg.mailFrom };
    try { const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${cfg.resendKey}` }, signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({}));
      out.status = r.status; out.domains = (j.data || []).map(d => ({ name: d.name, status: d.status, region: d.region })); if (!r.ok) { // Schluessel mit "Sending access" duerfen die Domainliste nicht lesen: das ist kein Fehler des Versands
        if (/restricted|only send/i.test(`${j.name || ''} ${j.message || ''}`)) out.hinweis = 'Schlüssel nur für den Versand: Domain-Status hier nicht abrufbar. Massgebend ist die Testmail.';
        else out.fehler = j.message || j.name || 'Fehler'; } }
    catch (e) { out.fehler = e.message; }
    return out;
  }
  if (!cfg.smtp) return { error: 'E-Mail-Versand nicht eingerichtet' };
  const dns = require('dns').promises, net = require('net'), tls = require('tls'), host = cfg.smtp.host, out = { host, port: cfg.smtp.port, secure: !!cfg.smtp.secure, user: cfg.smtp.auth?.user ? 'gesetzt' : 'fehlt' };
  out.a = await dns.resolve4(host).catch(e => `Fehler ${e.code}`); out.aaaa = await dns.resolve6(host).catch(e => `Fehler ${e.code}`);
  out.ausgehendeIp = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(6000) }).then(r => r.text()).catch(() => null);
  const probe = (h, port, secure) => new Promise(res => { const t0 = Date.now(); let done = false, banner = '';
    const fin = r => { if (done) return; done = true; try { s.destroy(); } catch {} res({ ziel: `${h}:${port}`, ms: Date.now() - t0, ...r }); };
    const s = secure ? tls.connect({ host: h, port, servername: host, timeout: 10000 }, () => { /* TLS steht, auf Begruessung warten */ }) : net.connect({ host: h, port, timeout: 10000 });
    s.on('data', d => { banner += d.toString(); if (/\n/.test(banner)) fin({ ok: true, antwort: banner.trim().slice(0, 80) }); });
    s.on('timeout', () => fin({ ok: false, fehler: 'Zeitüberschreitung' })); s.on('error', e => fin({ ok: false, fehler: `${e.code || ''} ${e.message}`.trim() })); s.on('close', () => fin({ ok: false, fehler: 'Verbindung vom Server geschlossen' })); });
  const targets = [host, ...(Array.isArray(out.a) ? out.a.slice(0, 1) : []), ...(Array.isArray(out.aaaa) ? out.aaaa.slice(0, 1) : [])];
  out.tests = []; for (const h of targets) for (const [port, sec] of [[465, true], [587, false]]) out.tests.push(await probe(h, port, sec));
  return out;
}
const ascii = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
const fileName = o => `${cfg.brand}_${ascii(o.label)}.pdf`;
// Logo als eingebettetes Bild (cid): wird in Outlook ohne «Bilder herunterladen» angezeigt
const LOGO = { filename: 'lagebild.png', path: require('path').join(__dirname, '..', 'public', 'img', 'logo-mail.png'), cid: 'lagebild-logo', contentType: 'image/png', contentDisposition: 'inline' };
const date = (iso, loc = 'de-CH') => new Date(iso).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Zurich' });

// Bericht als PDF-Anhang plus Link. `to` ueberschreibt die Adresse (Admin: erneut senden an andere Adresse).
async function sendReportMail(order, pdfFile, { to, expiresAt } = {}) {
  const rcpt = to || order.email;
  if (!cfg.mailReady || !rcpt) return false;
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
    from: cfg.mailFrom, to: rcpt, replyTo: cfg.supportEmail,
    subject: f(M.mailSubj), text, html,
    attachments: [LOGO, { filename: fileName(order), path: pdfFile, contentType: 'application/pdf' }],
  });
  return info.messageId || true;
}

async function sendAccountMail(a) {
  if (!cfg.mailReady || !a.email) return false;
  const link = `${cfg.baseUrl}/firma/${a.token}`;
  await send({ from: cfg.mailFrom, to: a.email, replyTo: cfg.supportEmail, subject: `Ihr ${cfg.brand}-Firmenkonto: ${a.company}`,
    text: `Guten Tag\n\nIhr Firmenkonto für ${a.company} ist eingerichtet. Über diesen persönlichen Link bestellen Sie Berichte, laden Ihr Logo hoch und finden Ihren API-Schlüssel:\n${link}\n\nBitte behandeln Sie den Link vertraulich, er ist zugleich Ihr Zugang.\n\nBei Fragen antworten Sie einfach auf diese E-Mail.\n\nFreundliche Grüsse\n${cfg.brand}` });
  return true;
}
module.exports = { sendReportMail, sendAccountMail, fileName, send, diagnose };
