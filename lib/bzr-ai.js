'use strict';
// Liest die Bauvorschriften einer Zone automatisch aus dem Bau- und Zonenreglement (PDF) der Gemeinde.
// Claude API (Messages, PDF als Dokument). Aktiv mit ANTHROPIC_API_KEY oder Render-OIDC. Ergebnis wird je Gemeinde und Zone
// im Register gespeichert (data/bauregeln.json), damit jede Gemeinde nur einmal gelesen wird.
const cfg = require('./config');

const MAX_BYTES = 30 * 1024 * 1024;
// Schema 2: neben den Kennzahlen alles, was fuer die Projektierung zaehlt (Dichte auch dann, wenn keine Ziffer gilt,
// Hoehen, Abstaende, Dach/Attika, Nutzung, Parkierung, Planungspflicht).
const SCHEMA = 2;
// Fassung des Leseauftrags: ab 2 sind die allgemeinen Bauvorschriften Pflicht (Fassung 1 liess sie oft weg)
const PV = 2;
const num = d => ({ type: ['number', 'null'], description: d }), str = d => ({ type: ['string', 'null'], description: d });
const MASSE = {
  az: num('Ausnützungsziffer (AZ), Maximalwert'), uez: num('Überbauungsziffer (ÜZ), Maximalwert'),
  gfz: num('Geschossflächenziffer (GFZ bzw. GFZo oberirdisch), Maximalwert'), bmz: num('Baumassenziffer (BMZ) in m3/m2'),
  gruen: num('Grünflächenziffer, Mindestwert'), dichteMin: num('Mindestdichte / minimale Ausnützung (AZ, GFZ oder ÜZ), falls vorgeschrieben'),
  keineZiffer: { type: ['boolean', 'null'], description: 'true, wenn das Reglement für diese Zone ausdrücklich oder der Systematik nach KEINE Nutzungsziffer (AZ, GFZ, ÜZ, BMZ) festlegt' },
  hoehe: num('Gesamthöhe max. in m'), fassade: num('Fassadenhöhe max. in m (traufseitig, Fh tr)'), fassadeGiebel: num('Fassadenhöhe giebelseitig max. in m (Fh gi)'),
  first: num('Firsthöhe max. in m'), traufe: num('Traufhöhe / Gebäudehöhe max. in m (altrechtliche Messweise)'),
  geschosse: num('Vollgeschosse max.'), laenge: num('Gebäudelänge max. in m'), breite: num('Gebäudebreite bzw. -tiefe max. in m'),
  grenzKlein: num('kleiner Grenzabstand in m'), grenzGross: num('grosser Grenzabstand in m'), es: num('Lärmempfindlichkeitsstufe 1-4'),
  nutzung: str('Zulässige Nutzung in einem Satz (z.B. Wohnen und stilles Gewerbe; Wohnanteil min. 50 %)'),
  dach: str('Zonenspezifische Dachvorschrift (Dachform, Neigung), höchstens ein Satz'),
  sonder: str('Planungspflicht oder Sonderbestimmung der Zone (ZPP, Überbauungsordnung, Gestaltungsplan, Ortsbildschutz), höchstens ein Satz'),
  artikel: str('Artikel/Tabelle, aus denen die Werte stammen'), notes: str('Wichtige Fussnoten und Ausnahmen zu den Massen dieser Zone, höchstens zwei kurze Sätze'),
};
const ALLG = { type: 'object', description: 'PFLICHT. Vorschriften, die für alle Bauzonen gelten (je höchstens ein bis zwei kurze Sätze, mit Artikel). Jedes Feld füllen, zu dem das Reglement etwas sagt.', properties: {
  dichte: str('Wie das Reglement die bauliche Dichte regelt (welche Ziffer; oder nur über Abstände, Höhen, Gebäudelänge), ein Satz'),
  attika: str('Attika- und Dachgeschoss: wann zählt es nicht als Vollgeschoss, Rücksprung, zusätzliche Höhe'),
  dachAllg: str('Allgemeine Dachgestaltung (zulässige Dachformen, Neigung, Aufbauten)'),
  gebaeudeabstand: str('Gebäudeabstand'), strassenabstand: str('Strassenabstand / Baulinien'),
  anbauten: str('An- und Kleinbauten, unterirdische Bauten: Abstände und Masse'),
  parkierung: str('Abstellplätze für Fahrzeuge und Velos (Pflicht, Ersatzabgabe)'),
  bonus: str('Boni oder Zuschläge auf Nutzungsziffer oder Höhe (Energie, Arealüberbauung, Gestaltungsplan)'),
  umgebung: str('Umgebung: Grünflächen, Spielflächen, Terrainveränderungen'),
  messweise: str('Messweise und Begriffe (z.B. IVHB/BMBV; was zur anrechenbaren Geschossfläche zählt)'),
  erlass: str('Titel des Reglements mit Datum des Beschlusses bzw. der Genehmigung und Stand'),
} };
const REGELN = `Regeln:
- Verwende nur Werte, die ausdrücklich im Dokument stehen (auch Tabellen, Fussnoten und Anhänge). Rate nichts.
- Felder ohne Angabe im Dokument weglassen. Zahlen als Dezimalzahl mit Punkt (z.B. 0.35), Längen und Höhen in Metern.
- Maximalwerte in die Zahlenfelder; Mindestwerte nur in "dichteMin", "gruen" oder "notes".
- Legt das Reglement für eine Zone keine Nutzungsziffer fest (keine AZ, GFZ, ÜZ, BMZ), setze "keineZiffer": true. Das ist wichtig: Viele Reglemente, vor allem im Kanton Bern, begrenzen das Bauvolumen nur über Grenzabstände, Höhen, Geschosszahl und Gebäudelänge.
- "allgemein" ist Pflicht: Durchsuche das ganze Reglement gezielt nach den Vorschriften, die für alle Bauzonen gelten (bauliche Dichte, Attika und Dachgeschoss, Dachgestaltung, Gebäudeabstand, Strassenabstand, An- und Kleinbauten, Parkierung, Boni, Umgebung, Messweise, Titel und Datum des Reglements) und fülle jedes Feld, zu dem das Reglement etwas sagt. Zonenübergreifende Regeln gehören in "allgemein", nicht in "notes" oder "dach".
- "notes" höchstens zwei kurze, vollständige Sätze. Jedes Textfeld höchstens 300 Zeichen: das Wesentliche mit Zahlen, keine Aufzählung von Nebenfällen.
- Die Lärmempfindlichkeitsstufe ("es") angeben, wenn das Reglement sie der Zone zuordnet.
- Texte knapp und sachlich, mit Artikelnummer in Klammern, in der Sprache des Reglements.`;

const PROMPT = (m, k, z, c) => `Du bist Fachperson für Schweizer Baurecht. Das angehängte Dokument ist ein kommunales Bau- und Zonenreglement (bzw. eine Bauordnung) der Gemeinde ${m} (Kanton ${k}).

Ein Grundstück liegt gemäss ÖREB-Kataster in der Zone: «${z}»${c ? ` (Code ${c})` : ''}.

Aufgabe: Finde im Dokument die Zone, die dieser Bezeichnung entspricht, und lies alles aus, was eine Architektin oder ein Architekt für die Projektierung auf diesem Grundstück braucht: die baupolizeilichen Masse der Zone und unter "allgemein" die Vorschriften, die für alle Bauzonen gelten.

${REGELN}
- Ist die Zone im Dokument nicht eindeutig zu finden, setze "found": false, "confidence": "tief" und nenne in "notes" kurz den Grund.`;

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
async function ask({ model, maxTokens, timeout, pdf, prompt, tool, retries = 2 }) {
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  // SDK waehlt die Anmeldung selbst: ANTHROPIC_API_KEY oder Render-OIDC (ANTHROPIC_FEDERATION_RULE_ID, ANTHROPIC_ORGANIZATION_ID, ...)
  const client = new Anthropic({ timeout, maxRetries: retries });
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

const CONF = { type: 'string', enum: ['hoch', 'mittel', 'tief'], description: 'Wie sicher die Werte aus dem Dokument gelesen wurden' };
const RULE_TOOL = { name: 'zonenregeln', description: 'Gibt die Bauvorschriften der gesuchten Zone zurueck.',
  input_schema: { type: 'object', properties: { found: { type: 'boolean' }, zone: str('Bezeichnung der Zone im Reglement'), abbr: str('Abkürzung, z.B. W2'), ...MASSE, allgemein: ALLG, confidence: CONF }, required: ['found', 'confidence', 'allgemein'] } };

async function readRules({ docUrl, municipality, canton, zoneLabel, zoneCode }) {
  if (!cfg.anthropicKey) return null;
  const pdf = await download(docUrl);
  const r = await ask({ model: cfg.bzrModel, maxTokens: 4000, timeout: 240000, retries: 5, pdf, prompt: PROMPT(municipality || '?', canton || '?', zoneLabel, zoneCode), tool: RULE_TOOL });
  return { ...r.out, found: r.out.found === true, schema: SCHEMA, pv: PV, usage: r.usage };
}

// ---- Katalog: alle Bauzonen eines Reglements in einem Durchgang (fuer die Vorab-Erfassung ganzer Gemeinden) ----
const CAT_PROMPT = (m, k) => `Du bist Fachperson für Schweizer Baurecht. Das angehängte Dokument ist das Bau- und Zonenreglement (bzw. die Bauordnung) der Gemeinde ${m} (Kanton ${k}).

Aufgabe: Liste alle Bauzonen (Wohn-, Misch-, Kern-, Dorf-, Zentrums-, Arbeits-, Gewerbe-, Industrie-, Zonen für öffentliche Nutzungen u.ä.) mit allem auf, was eine Architektin oder ein Architekt für die Projektierung braucht: je Zone die baupolizeilichen Masse, unter "allgemein" die Vorschriften, die für alle Bauzonen gelten.

${REGELN}`;

const CAT_TOOL = { name: 'zonenkatalog', description: 'Gibt alle Bauzonen des Reglements mit ihren Massen und die allgemeinen Bauvorschriften zurueck.',
  input_schema: { type: 'object', properties: { zones: { type: 'array', items: { type: 'object', properties: { zone: { type: 'string' }, abbr: str('Abkürzung, z.B. W2'), ...MASSE }, required: ['zone'] } },
    allgemein: ALLG, confidence: CONF }, required: ['zones', 'allgemein'] } };

async function readCatalog({ docUrl, municipality, canton }) {
  if (!cfg.anthropicKey) return null;
  const pdf = await download(docUrl);
  const r = await ask({ model: cfg.bzrModel, maxTokens: 20000, timeout: 600000, pdf, prompt: CAT_PROMPT(municipality || '?', canton || '?'), tool: CAT_TOOL });
  return { zones: Array.isArray(r.out.zones) ? r.out.zones.filter(z => z && z.zone) : [], allgemein: r.out.allgemein && typeof r.out.allgemein === 'object' ? r.out.allgemein : null,
    confidence: r.out.confidence || null, schema: SCHEMA, pv: PV, usage: r.usage, stop: r.stop };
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
module.exports = { readRules, readCatalog, mapZone, SCHEMA, PV };
