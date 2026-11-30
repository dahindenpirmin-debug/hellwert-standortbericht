'use strict';
// Liest die Bauvorschriften einer Zone automatisch aus dem Bau- und Zonenreglement (PDF) der Gemeinde.
// Claude API (Messages, PDF als Dokument). Aktiv mit ANTHROPIC_API_KEY oder Render-OIDC. Ergebnis wird je Gemeinde und Zone
// im Register gespeichert (data/bauregeln.json), damit jede Gemeinde nur einmal gelesen wird.
const cfg = require('./config');

const MAX_BYTES = 30 * 1024 * 1024;
const PROMPT = (m, k, z, c) => `Du bist Fachperson für Schweizer Baurecht. Das angehängte Dokument ist ein kommunales Bau- und Zonenreglement (bzw. eine Bauordnung) der Gemeinde ${m} (Kanton ${k}).

Ein Grundstück liegt gemäss ÖREB-Kataster in der Zone: «${z}»${c ? ` (Code ${c})` : ''}.

Aufgabe: Finde im Dokument die Zone, die dieser Bezeichnung entspricht, und lies ihre Bauvorschriften aus. Verwende nur Werte, die ausdrücklich im Dokument stehen (auch in Tabellen oder Anhängen). Rate nichts. Wenn ein Wert fehlt, setze null. Zahlen als Dezimalzahl mit Punkt (z.B. 0.35), Längen und Höhen in Metern.

Das Ergebnis hat genau dieses Format (JSON-Objekt):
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

// Antwort ueber ein Werkzeug (gueltiges JSON); antwortet das Modell doch mit Text, wird das JSON daraus gelesen.
// tool_choice 'tool'/'any' unterstuetzt das Modell nicht, daher 'auto' plus Anweisung im Prompt.
async function ask({ model, maxTokens, timeout, pdf, prompt, tool }) {
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  // SDK waehlt die Anmeldung selbst: ANTHROPIC_API_KEY oder Render-OIDC (ANTHROPIC_FEDERATION_RULE_ID, ANTHROPIC_ORGANIZATION_ID, ...)
  const client = new Anthropic({ timeout, maxRetries: 2 });
  const j = await client.messages.create({ model, max_tokens: maxTokens, tools: [tool], tool_choice: { type: 'auto' }, messages: [{ role: 'user', content: [
    { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') } },
    { type: 'text', text: `${prompt}\n\nGib das Ergebnis über das Werkzeug «${tool.name}» zurück.` }] }] });
  const fail = msg => { const e = new Error(msg); e.usage = j.usage; return e; };
  if (j.stop_reason === 'max_tokens') throw fail('Antwort zu lang (max_tokens)');
  let out = (j.content || []).find(c => c.type === 'tool_use')?.input;
  if (!out || typeof out !== 'object') {
    const m = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').match(/\{[\s\S]*\}/);
    try { out = m ? JSON.parse(m[0]) : null; } catch { out = null; }
  }
  if (!out) throw fail(`Antwort ohne verwertbares JSON (${j.stop_reason})`);
  return { out, usage: j.usage || null, stop: j.stop_reason };
}

const N = { type: ['number', 'null'] }, S = { type: ['string', 'null'] };
const MASSE = { az: N, uez: N, gfz: N, bmz: N, gruen: N, hoehe: N, fassade: N, traufe: N, geschosse: N, laenge: N, breite: N, grenzKlein: N, grenzGross: N, es: N, artikel: S, notes: S };
const RULE_TOOL = { name: 'zonenregeln', description: 'Gibt die Bauvorschriften der gesuchten Zone zurueck.',
  input_schema: { type: 'object', properties: { found: { type: 'boolean' }, zone: S, abbr: S, ...MASSE, confidence: { type: 'string', enum: ['hoch', 'mittel', 'tief'] } }, required: ['found', 'confidence'] } };

async function readRules({ docUrl, municipality, canton, zoneLabel, zoneCode }) {
  if (!cfg.anthropicKey) return null;
  const pdf = await download(docUrl);
  const r = await ask({ model: cfg.bzrModel, maxTokens: 2000, timeout: 180000, pdf, prompt: PROMPT(municipality || '?', canton || '?', zoneLabel, zoneCode), tool: RULE_TOOL });
  return { ...r.out, found: r.out.found === true, usage: r.usage };
}

// ---- Katalog: alle Bauzonen eines Reglements in einem Durchgang (fuer die Vorab-Erfassung ganzer Gemeinden) ----
const CAT_PROMPT = (m, k) => `Du bist Fachperson für Schweizer Baurecht. Das angehängte Dokument ist das Bau- und Zonenreglement (bzw. die Bauordnung) der Gemeinde ${m} (Kanton ${k}).

Aufgabe: Liste alle Bauzonen (Wohn-, Misch-, Kern-, Zentrums-, Arbeits-, Gewerbe-, Industrie-, Zonen für öffentliche Nutzungen u.ä.) mit ihren baupolizeilichen Massen auf. Verwende nur Werte, die ausdrücklich im Dokument stehen (auch Tabellen und Anhänge). Rate nichts; fehlende Werte = null. Zahlen mit Punkt, Längen und Höhen in Metern. Maximalwerte in die Felder, Mindestwerte nur in "notes".

Das Ergebnis hat genau dieses Format (JSON):
{"zones":[{"zone":"Bezeichnung","abbr":"Abkürzung","az":null,"uez":null,"gfz":null,"bmz":null,"gruen":null,"hoehe":null,"fassade":null,"traufe":null,"geschosse":null,"laenge":null,"breite":null,"grenzKlein":null,"grenzGross":null,"es":null,"artikel":"Fundstelle","notes":"höchstens ein kurzer Satz zu Sonderregeln"}],"confidence":"hoch"|"mittel"|"tief"}`;

const CAT_TOOL = { name: 'zonenkatalog', description: 'Gibt alle Bauzonen des Reglements mit ihren Massen zurueck.',
  input_schema: { type: 'object', properties: { zones: { type: 'array', items: { type: 'object', properties: { zone: { type: 'string' }, abbr: S, ...MASSE }, required: ['zone'] } },
    confidence: { type: 'string', enum: ['hoch', 'mittel', 'tief'] } }, required: ['zones'] } };

async function readCatalog({ docUrl, municipality, canton }) {
  if (!cfg.anthropicKey) return null;
  const pdf = await download(docUrl);
  const r = await ask({ model: cfg.bzrModel, maxTokens: 20000, timeout: 600000, pdf, prompt: CAT_PROMPT(municipality || '?', canton || '?'), tool: CAT_TOOL });
  return { zones: Array.isArray(r.out.zones) ? r.out.zones.filter(z => z && z.zone) : [], confidence: r.out.confidence || null, usage: r.usage, stop: r.stop };
}

// Ordnet eine OeREB-Zonenbezeichnung einer Zone aus dem Katalog zu (kleines Textmodell, ohne PDF)
async function mapZone(catalog, label, code) {
  if (!cfg.anthropicKey || !catalog?.length) return -1;
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  const client = new Anthropic({ timeout: 60000, maxRetries: 2 });
  const list = catalog.map((z, i) => `${i}: ${z.zone}${z.abbr ? ` (${z.abbr})` : ''}`).join('\n');
  const j = await client.messages.create({ model: cfg.mapModel, max_tokens: 20, messages: [{ role: 'user', content:
    `Zonen eines Schweizer Bau- und Zonenreglements:\n${list}\n\nWelche Nummer entspricht der Zone «${label}»${code ? ` (Code ${code})` : ''} aus dem ÖREB-Kataster? Antworte nur mit der Nummer oder -1, wenn keine eindeutig passt.` }] });
  const n = parseInt((j.content || []).map(c => c.text || '').join('').trim(), 10);
  return Number.isInteger(n) && n >= 0 && n < catalog.length ? n : -1;
}
module.exports = { readRules, readCatalog, mapZone };
