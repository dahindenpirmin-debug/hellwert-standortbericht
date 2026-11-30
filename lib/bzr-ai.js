'use strict';
// Liest die Bauvorschriften einer Zone automatisch aus dem Bau- und Zonenreglement (PDF) der Gemeinde.
// Claude API (Messages, PDF als Dokument). Aktiv nur mit ANTHROPIC_API_KEY. Ergebnis wird je Gemeinde und Zone
// im Register gespeichert (data/bauregeln.json), damit jede Gemeinde nur einmal gelesen wird.
const cfg = require('./config');

const MAX_BYTES = 30 * 1024 * 1024;
const PROMPT = (m, k, z, c) => `Du bist Fachperson für Schweizer Baurecht. Das angehängte Dokument ist ein kommunales Bau- und Zonenreglement (bzw. eine Bauordnung) der Gemeinde ${m} (Kanton ${k}).

Ein Grundstück liegt gemäss ÖREB-Kataster in der Zone: «${z}»${c ? ` (Code ${c})` : ''}.

Aufgabe: Finde im Dokument die Zone, die dieser Bezeichnung entspricht, und lies ihre Bauvorschriften aus. Verwende nur Werte, die ausdrücklich im Dokument stehen (auch in Tabellen oder Anhängen). Rate nichts. Wenn ein Wert fehlt, setze null. Zahlen als Dezimalzahl mit Punkt (z.B. 0.35), Längen und Höhen in Metern.

Antworte ausschliesslich mit einem JSON-Objekt in genau diesem Format:
{"found": true|false, "zone": "Bezeichnung der Zone im Reglement", "abbr": "Abkürzung, z.B. W2", "az": Ausnützungsziffer|null, "uez": Überbauungsziffer|null, "gfz": Geschossflächenziffer|null, "bmz": Baumassenziffer in m3/m2|null, "gruen": Grünflächenziffer|null, "hoehe": Gesamthöhe max. in m|null, "fassade": Fassadenhöhe max. in m|null, "traufe": Traufhöhe in m|null, "geschosse": Vollgeschosse max.|null, "laenge": Gebäudelänge max. in m|null, "breite": Gebäudebreite max. in m|null, "grenzKlein": kleiner Grenzabstand in m|null, "grenzGross": grosser Grenzabstand in m|null, "es": Lärmempfindlichkeitsstufe als Zahl 1-4|null, "artikel": "Artikel/Tabelle, aus denen die Werte stammen", "notes": "höchstens zwei kurze Sätze zu wichtigen Sonderregeln (z.B. Bonus, Dachgeschoss, Gestaltungsplanpflicht)", "confidence": "hoch"|"mittel"|"tief"}

Wenn die Zone im Dokument nicht eindeutig zu finden ist, antworte {"found": false, "confidence": "tief"} und nenne in "notes" kurz den Grund.`;

async function download(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': cfg.userAgent } });
    if (!res.ok) throw new Error(`Reglement HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('Reglement zu gross');
    if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Reglement ist kein PDF');
    return buf;
  } finally { clearTimeout(t); }
}

async function readRules({ docUrl, municipality, canton, zoneLabel, zoneCode }) {
  if (!cfg.anthropicKey) return null;
  const pdf = await download(docUrl);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 180000);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: cfg.bzrModel, max_tokens: 1200, messages: [{ role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') } },
        { type: 'text', text: PROMPT(municipality || '?', canton || '?', zoneLabel, zoneCode) }] }] }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(`Claude API ${res.status}: ${j?.error?.message || ''}`.trim());
    const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('Antwort ohne JSON');
    const out = JSON.parse(m[0]);
    return { ...out, usage: j.usage || null };
  } finally { clearTimeout(t); }
}
module.exports = { readRules };
