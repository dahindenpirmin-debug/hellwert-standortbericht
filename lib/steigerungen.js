'use strict';
// Liegenschaftssteigerungen: Liste, Dossier je Objekt (welche Unterlagen es gibt, wo man sie bekommt, zustaendiges Amt),
// Anfrage ans Amt im Namen des Interessenten (nur nach dessen Bestaetigung per E-Mail), Abo mit Suchprofil und
// ein Bieterdossier als PDF, ausgerichtet auf den Zweck (Eigennutzung oder Anlage).
// Der Dienst gibt keine Amtsunterlagen wieder; er zeigt, was es gibt und wo man nachfragt.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cfg = require('./config');

const DAY = 864e5;
const KANTONE = { ZH: 'Zürich', BE: 'Bern', LU: 'Luzern', UR: 'Uri', SZ: 'Schwyz', OW: 'Obwalden', NW: 'Nidwalden', GL: 'Glarus', ZG: 'Zug', FR: 'Freiburg', SO: 'Solothurn', BS: 'Basel-Stadt', BL: 'Basel-Landschaft',
  SH: 'Schaffhausen', AR: 'Appenzell Ausserrhoden', AI: 'Appenzell Innerrhoden', SG: 'St. Gallen', GR: 'Graubünden', AG: 'Aargau', TG: 'Thurgau', TI: 'Tessin', VD: 'Waadt', VS: 'Wallis', NE: 'Neuenburg', GE: 'Genf', JU: 'Jura' };
const REGIONEN = { Zentralschweiz: ['LU', 'UR', 'SZ', 'OW', 'NW', 'ZG'], Zürich: ['ZH'], Mittelland: ['BE', 'SO', 'FR', 'AG'], Nordwestschweiz: ['BS', 'BL', 'AG', 'SO'], Ostschweiz: ['SG', 'TG', 'AR', 'AI', 'SH', 'GL', 'GR'],
  Romandie: ['VD', 'GE', 'NE', 'JU', 'FR', 'VS'], Tessin: ['TI'] };
const ARTEN = ['Einfamilienhaus', 'Wohnung', 'Mehrfamilienhaus', 'Grundstück', 'Gewerbe', 'Übrige'];
const ZWECK = { selbst: 'Eigennutzung', anlage: 'Kapitalanlage' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chf = n => n == null || n === '' ? 'folgt' : 'CHF ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
const dateCH = d => new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Zurich' });
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mailOk = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || '');

// --- Datenhaltung: Startbestand aus content/, Aenderungen im Datenverzeichnis ---
const F = n => path.join(cfg.dataDir, n), SEED = n => path.join(__dirname, '..', 'content', n);
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJ = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1)); };
function auctions() { const seed = readJ(SEED('steigerungen.json'), []), own = readJ(F('steigerungen.json'), {}); const m = new Map(seed.map(a => [a.id, a])); for (const a of Object.values(own)) m.set(a.id, { ...(m.get(a.id) || {}), ...a }); return [...m.values()]; }
const upcoming = () => auctions().filter(a => a.datum >= today() && a.status !== 'abgesagt').sort((a, b) => a.datum.localeCompare(b.datum));
const get = id => auctions().find(a => a.id === id) || null;
function upsert(list) {
  const own = readJ(F('steigerungen.json'), {}), known = new Set(auctions().map(a => a.id)); let added = 0, updated = 0;
  for (const x of list || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.datum || '') || !KANTONE[x.kanton]) continue;
    const id = x.id || slug(`${x.datum}-${x.kanton}-${x.gemeinde || ''}-${x.objektart || ''}-${x.schaetzwert || ''}`).slice(0, 80);
    known.has(id) ? updated++ : added++;
    own[id] = { ...(own[id] || {}), ...x, id, objektart: ARTEN.includes(x.objektart) ? x.objektart : 'Übrige', addedAt: own[id]?.addedAt || new Date().toISOString() };
  }
  writeJ(F('steigerungen.json'), own); return { added, updated };
}

// Aemter: Kontaktangaben nur aus geprueften Quellen (Website des Amts, SHAB). Ohne E-Mail gibt es keine automatische Anfrage.
function aemter() { const m = { ...readJ(SEED('aemter.json'), {}), ...readJ(F('aemter.json'), {}) }; return m; }
const amtKey = (name, kanton) => slug(`${kanton || ''}-${name || ''}`);
function amtOf(a) { const all = aemter(); return (a.amtKey && all[a.amtKey]) || (a.amt && all[amtKey(a.amt, a.kanton)]) || (a.amt ? { name: a.amt, kanton: a.kanton } : null); }
function amtSave(x) {
  if (!x?.name || !KANTONE[x.kanton]) throw new Error('Name und Kanton sind nötig.');
  if (x.email && !mailOk(x.email)) throw new Error('E-Mail-Adresse ungültig.');
  const own = readJ(F('aemter.json'), {}), key = amtKey(x.name, x.kanton), S = (v, n) => String(v || '').trim().slice(0, n);
  own[key] = { key, name: S(x.name, 140), kanton: x.kanton, strasse: S(x.strasse, 120), plzOrt: S(x.plzOrt, 80), telefon: S(x.telefon, 40), email: S(x.email, 160).toLowerCase(), web: /^https:\/\//.test(x.web || '') ? S(x.web, 200) : '',
    hinweis: S(x.hinweis, 300), quelle: S(x.quelle, 200), geprueftAm: today() };
  writeJ(F('aemter.json'), own); return own[key];
}

// --- Dossier: was es gibt und wo man es bekommt ---
function dossier(a) {
  const amt = amtOf(a), spaet = addDays(a.datum, -10), t = today(), days = Math.round((Date.parse(a.datum) - Date.parse(t)) / DAY);
  const beimAmt = amt?.name ? `beim ${amt.name}` : 'beim zuständigen Betreibungs- oder Konkursamt';
  const docs = [
    { key: 'bedingungen', name: 'Steigerungsbedingungen', wo: beimAmt, wann: a.auflageAb ? `liegen auf ab ${dateCH(a.auflageAb)}` : `liegen spätestens ab ${dateCH(spaet)} auf (mind. 10 Tage vor der Steigerung, Art. 134 SchKG)`,
      wozu: 'Anzahlung, Zahlungsfrist, Sicherheiten und was der Ersteigerer übernimmt.', bereit: (a.auflageAb || spaet) <= t },
    { key: 'lasten', name: 'Lastenverzeichnis', wo: beimAmt, wann: 'liegt zusammen mit den Steigerungsbedingungen auf', wozu: 'Grundpfandrechte, Dienstbarkeiten und vorgemerkte Mietverträge, die auf dem Grundstück lasten.', bereit: (a.auflageAb || spaet) <= t },
    { key: 'schaetzung', name: 'Schätzung und Objektbeschrieb', wo: beimAmt, wann: 'auf Anfrage; nicht jedes Amt gibt das ganze Gutachten heraus', wozu: 'Zustand, Flächen, Baujahr und Herleitung des Schätzwerts.', bereit: true },
    { key: 'besichtigung', name: 'Besichtigung', wo: beimAmt, wann: a.besichtigung ? esc(a.besichtigung) : 'Termin und Anmeldung beim Amt erfragen', wozu: 'Meist gibt es nur einen Termin. Ohne Besichtigung bieten Sie auf ein Objekt, das Sie nicht kennen.', bereit: true },
    { key: 'grundbuch', name: 'Grundbuchauszug', wo: 'beim Grundbuchamt des Standorts', wann: 'jederzeit; Eigentümer und Dienstbarkeiten sind öffentlich, weitere Angaben mit Interessennachweis (Art. 970 ZGB)', wozu: 'Kontrolle der Parzelle, Fläche und Einträge.', bereit: true },
    { key: 'miete', name: 'Mietverhältnisse', wo: beimAmt, wann: 'auf Anfrage, falls das Objekt vermietet ist', wozu: 'Mietverträge gehen in der Regel auf den Ersteigerer über.', bereit: true },
  ];
  const flags = [], b = `${a.beschreibung || ''}`;
  if (/miteigentum|[½⅓¼]/i.test(b)) flags.push('Versteigert wird nur ein Miteigentumsanteil. Banken finanzieren solche Anteile selten, und die übrigen Miteigentümer reden mit.');
  if (/nutzniessung|wohnrecht/i.test(b)) flags.push('Das Objekt ist mit einer Nutzniessung oder einem Wohnrecht belastet. Solange sie besteht, können Sie es nicht selbst nutzen.');
  if (/rohbau/i.test(b)) flags.push('Rohbau: Baubewilligung, Baumängel und Fertigstellungskosten vor dem Bieten klären.');
  if (/landwirtschaft|bauernhof/i.test(b)) flags.push('Landwirtschaftliches Grundstück: der Erwerb braucht in der Regel eine Bewilligung nach dem bäuerlichen Bodenrecht (BGBB).');
  if (a.objektart === 'Wohnung') flags.push('Stockwerkeigentum: Reglement, Erneuerungsfonds und offene Beiträge bei der Verwaltung erfragen.');
  if (a.schaetzwert == null || a.schaetzwert === '') flags.push('Der Schätzwert ist noch nicht publiziert. Fragen Sie beim Amt danach.');
  return { auction: a, amt, days, docs, flags, kannAnfragen: !!amt?.email,
    fristen: [
      { was: 'Unterlagen anfordern und Besichtigung anmelden', wann: 'jetzt', datum: t },
      { was: 'Steigerungsbedingungen und Lastenverzeichnis liegen auf', wann: `spätestens ${dateCH(a.auflageAb || spaet)}`, datum: a.auflageAb || spaet },
      { was: 'Finanzierungszusage der Bank schriftlich vorliegend', wann: `empfohlen bis ${dateCH(addDays(a.datum, -5))}`, datum: addDays(a.datum, -5) },
      { was: `Steigerung${a.zeit ? `, ${a.zeit} Uhr` : ''}${a.ort ? `, ${a.ort}` : ''}`, wann: dateCH(a.datum), datum: a.datum },
      { was: 'Anzahlung am Steigerungstag, Restzahlung innert der Frist der Steigerungsbedingungen', wann: 'am Steigerungstag', datum: a.datum },
    ] };
}

// --- Anfrage ans Amt: erst nach Bestaetigung durch den Interessenten wird gesendet ---
const DOCS = { bedingungen: 'die Steigerungsbedingungen', lasten: 'das Lastenverzeichnis', schaetzung: 'die Schätzung mit Objektbeschrieb', miete: 'Angaben zu bestehenden Mietverhältnissen' };
function requestText(a, r) {
  const want = (r.docs || []).filter(k => DOCS[k]).map(k => DOCS[k]);
  const list = want.length > 1 ? `${want.slice(0, -1).join(', ')} und ${want.slice(-1)}` : want[0] || '';
  const obj = `${a.objektart}${a.gemeinde ? ` in ${a.gemeinde}` : ''} (${a.kanton})${a.shabNr ? `, SHAB-Meldung ${a.shabNr}` : ''}`;
  return `Guten Tag\n\nIch interessiere mich für die Grundstücksteigerung vom ${dateCH(a.datum)}: ${obj}.\n\n${list ? `Bitte senden Sie mir, sobald verfügbar, ${list}.` : ''}${r.besichtigung ? `${list ? ' ' : ''}Zudem möchte ich mich für die Besichtigung anmelden und bitte um Termin und Treffpunkt.` : ''}${r.bemerkung ? `\n\n${r.bemerkung}` : ''}\n\nMeine Kontaktdaten:\n${r.name}\n${r.strasse}\n${r.plzOrt}\nTelefon ${r.telefon}\n${r.email}\n\nBesten Dank und freundliche Grüsse\n${r.name}\n\n--\nDiese Anfrage wurde auf Wunsch von ${r.name} über ${cfg.brand} (${cfg.baseUrl.replace(/^https?:\/\//, '')}) übermittelt. Bitte antworten Sie direkt an ${r.email}.`;
}
function requestCreate(id, body) {
  const a = get(id), d = a && dossier(a), S = (v, n) => String(v || '').replace(/[<>\r]/g, '').trim().slice(0, n);
  if (!a || a.datum < today()) throw new Error('Diese Steigerung ist nicht mehr aktuell.');
  if (!d.kannAnfragen) throw new Error('Für dieses Amt ist keine E-Mail-Adresse hinterlegt. Bitte fragen Sie telefonisch oder per Post an.');
  const r = { name: S(body.name, 80), strasse: S(body.strasse, 100), plzOrt: S(body.plzOrt, 80), telefon: S(body.telefon, 30), email: S(body.email, 160).toLowerCase(),
    docs: (Array.isArray(body.docs) ? body.docs : []).filter(k => DOCS[k]), besichtigung: body.besichtigung === true, bemerkung: S(body.bemerkung, 300).replace(/https?:\/\/\S+/g, '') };
  if (r.name.length < 3 || r.strasse.length < 3 || r.plzOrt.length < 4 || r.telefon.length < 7 || !mailOk(r.email)) throw new Error('Bitte Name, Adresse, Telefon und E-Mail vollständig angeben.');
  if (!r.docs.length && !r.besichtigung) throw new Error('Bitte mindestens eine Unterlage oder die Besichtigung wählen.');
  if (body.consent !== true) throw new Error('Bitte bestätigen Sie, dass wir die Anfrage mit Ihren Kontaktdaten an das Amt senden dürfen.');
  const all = readJ(F('steigerung-anfragen.json'), {}), since = Date.now() - DAY;
  if (Object.values(all).filter(x => x.email === r.email && Date.parse(x.createdAt) > since).length >= 5) throw new Error('Mit dieser E-Mail-Adresse wurden heute bereits fünf Anfragen erstellt.');
  if (Object.values(all).some(x => x.email === r.email && x.auctionId === id && x.sentAt)) throw new Error('Für dieses Objekt haben Sie bereits eine Anfrage gesendet.');
  const token = crypto.randomBytes(18).toString('hex');
  all[token] = { token, auctionId: id, ...r, amtEmail: d.amt.email, amtName: d.amt.name, createdAt: new Date().toISOString(), consentAt: new Date().toISOString(), sentAt: null };
  writeJ(F('steigerung-anfragen.json'), all); return all[token];
}
const requestGet = token => readJ(F('steigerung-anfragen.json'), {})[token] || null;
const confirmMail = r => { const a = get(r.auctionId), link = `${cfg.baseUrl}/steigerungen/anfrage/${r.token}`;
  return { from: cfg.mailFrom, to: r.email, replyTo: cfg.supportEmail, subject: `Bitte bestätigen: Ihre Anfrage an das ${r.amtName}`,
    text: `Guten Tag ${r.name}\n\nSie möchten beim ${r.amtName} Unterlagen zur Steigerung vom ${dateCH(a.datum)} anfordern. Mit diesem Link bestätigen Sie die Anfrage; erst dann senden wir sie in Ihrem Namen ab:\n${link}\n\nSo lautet die Anfrage:\n\n${requestText(a, r).split('\n').map(l => '> ' + l).join('\n')}\n\nHaben Sie die Anfrage nicht selbst erstellt, ignorieren Sie diese Nachricht. Es wird nichts gesendet.\n\nFreundliche Grüsse\n${cfg.brand}` }; };
// Bestaetigung: Mail ans Amt, Antwortadresse und Kopie ist der Interessent. Idempotent.
async function requestConfirm(token, { send = require('./mail').send } = {}) {
  const all = readJ(F('steigerung-anfragen.json'), {}), r = all[token];
  if (!r) return { ok: false, error: 'Anfrage nicht gefunden.' };
  if (r.sentAt) return { ok: true, already: true, r };
  if (Date.now() - Date.parse(r.createdAt) > 7 * DAY) return { ok: false, error: 'Der Link ist abgelaufen. Bitte erstellen Sie die Anfrage neu.' };
  const a = get(r.auctionId); if (!a || a.datum < today()) return { ok: false, error: 'Diese Steigerung ist nicht mehr aktuell.' };
  await send({ from: cfg.mailFrom, to: r.amtEmail, cc: r.email, replyTo: r.email, subject: `Grundstücksteigerung vom ${dateCH(a.datum)}${a.gemeinde ? `, ${a.gemeinde}` : ''}: Anfrage Unterlagen`, text: requestText(a, r) });
  all[token].sentAt = new Date().toISOString(); writeJ(F('steigerung-anfragen.json'), all);
  return { ok: true, r: all[token] };
}

// --- Abo: Suchprofil, Bestaetigung per E-Mail, Meldung bei neuen passenden Steigerungen ---
const matches = (a, p) => (!p.kantone?.length || p.kantone.includes(a.kanton)) && (!p.arten?.length || p.arten.includes(a.objektart)) && (!p.maxPreis || !a.schaetzwert || +a.schaetzwert <= p.maxPreis);
function aboCreate({ email, region, kantone, arten, maxPreis }) {
  if (!mailOk(email)) throw new Error('E-Mail-Adresse ungültig.');
  const kt = [...new Set([...(REGIONEN[region] || []), ...(Array.isArray(kantone) ? kantone : [])])].filter(k => KANTONE[k]);
  const all = readJ(F('steigerung-abos.json'), {}), token = crypto.randomBytes(18).toString('hex');
  const dup = Object.values(all).find(x => x.email === email.toLowerCase() && !x.endedAt);
  if (dup) { Object.assign(dup, { kantone: kt, arten: (arten || []).filter(x => ARTEN.includes(x)), maxPreis: +maxPreis > 0 ? +maxPreis : null }); writeJ(F('steigerung-abos.json'), all); return dup; }
  all[token] = { token, email: email.toLowerCase(), kantone: kt, arten: (arten || []).filter(x => ARTEN.includes(x)), maxPreis: +maxPreis > 0 ? +maxPreis : null, createdAt: new Date().toISOString(), confirmedAt: null, trialEndsAt: null, plan: null, sent: [] };
  writeJ(F('steigerung-abos.json'), all); return all[token];
}
function aboPatch(token, fn) { const all = readJ(F('steigerung-abos.json'), {}); if (!all[token]) return null; fn(all[token]); writeJ(F('steigerung-abos.json'), all); return all[token]; }
const aboConfirm = token => aboPatch(token, x => { if (!x.confirmedAt) { x.confirmedAt = new Date().toISOString(); x.trialEndsAt = new Date(Date.now() + 14 * DAY).toISOString(); } });
const aboActivate = (token, plan, ref) => aboPatch(token, x => { x.plan = plan || 'basis'; x.stripeRef = ref || null; x.activatedAt = new Date().toISOString(); x.endedAt = null; });
const aboEnd = token => aboPatch(token, x => { x.endedAt = new Date().toISOString(); x.plan = null; });
const aboGet = token => readJ(F('steigerung-abos.json'), {})[token] || null;
const aboList = () => Object.values(readJ(F('steigerung-abos.json'), {}));
const aboLive = x => x.confirmedAt && !x.endedAt && (x.plan || (x.trialEndsAt && Date.parse(x.trialEndsAt) > Date.now()));
// Taeglicher Lauf: je Abo die neuen passenden Steigerungen in einer Mail
async function notify({ send = require('./mail').send } = {}) {
  const up = upcoming(), out = { abos: 0, mailed: 0, errors: 0 };
  for (const x of aboList().filter(aboLive)) {
    out.abos++;
    const neu = up.filter(a => matches(a, x) && !x.sent.includes(a.id));
    if (!neu.length || !cfg.mailReady) continue;
    const lines = neu.slice(0, 25).map(a => `${dateCH(a.datum)} · ${a.kanton}${a.gemeinde ? ` ${a.gemeinde}` : ''} · ${a.beschreibung || a.objektart} · Schätzwert ${chf(a.schaetzwert)}\n  Dossier: ${cfg.baseUrl}/steigerungen/${a.id}`).join('\n\n');
    try {
      await send({ from: cfg.mailFrom, to: x.email, replyTo: cfg.supportEmail, subject: `${neu.length} neue Steigerung${neu.length > 1 ? 'en' : ''} zu Ihrer Suche`,
        text: `Guten Tag\n\nZu Ihrer Suche sind neue Liegenschaftssteigerungen angekündigt:\n\n${lines}\n\nIm Dossier sehen Sie, welche Unterlagen es gibt, bis wann sie aufliegen und wie Sie das Amt erreichen.${x.plan ? '' : `\n\nIhr Testzugang läuft bis ${dateCH(x.trialEndsAt)}.`}\n\nFreundliche Grüsse\n${cfg.brand}\n\nSuche ändern oder Abo beenden: ${cfg.baseUrl}/steigerungen/abo/${x.token}` });
      aboPatch(x.token, y => { y.sent = [...new Set([...y.sent, ...neu.map(a => a.id)])].slice(-2000); y.lastMailAt = new Date().toISOString(); }); out.mailed++;
    } catch (e) { out.errors++; console.error('Steigerungs-Abo', e.message); }
  }
  return out;
}

// --- Import aus dem Amtsblattportal (SHAB): Rubriken SB01 (betreibungsamtlich) und KK08 (konkursamtlich) ---
// Die Antwort ist XML. Gelesen wird fehlertolerant; was sich nicht zuordnen laesst, bleibt als Publikationstext im Dossier.
// Nur aktiv mit SHAB_IMPORT=1. Vor dem ersten produktiven Lauf mit `node scripts/test-produkte.js shab` gegen die echte Schnittstelle pruefen.
const tag = (x, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`).exec(x || ''); return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : ''; };
function artVon(text) { const t = text.toLowerCase();
  return /mehrfamilien|wohn- und gesch|immeuble locatif|plurifamiliare/.test(t) ? 'Mehrfamilienhaus' : /stockwerk|wohnung|appartement|ppe\b|appartamento/.test(t) ? 'Wohnung' : /einfamilien|wohnhaus|villa|maison|casa /.test(t) ? 'Einfamilienhaus'
    : /gewerbe|industrie|restaurant|hotel|büro|commercial/.test(t) ? 'Gewerbe' : /bauland|parzelle|grundstück|terrain|fondo|wiese|wald/.test(t) ? 'Grundstück' : 'Übrige'; }
function parseShab(xml) {
  return (xml.match(/<(?:\w+:)?publication[\s>][\s\S]*?<\/(?:\w+:)?publication>/g) || []).map(p => {
    const meta = /<meta>[\s\S]*?<\/meta>/.exec(p)?.[0] || p, office = /<registrationOffice>[\s\S]*?<\/registrationOffice>/.exec(meta)?.[0] || '';
    const auc = /<auction>[\s\S]*?<\/auction>/.exec(p)?.[0] || '', objekte = tag(p, 'auctionObjects') || tag(p, 'description');
    const datum = (tag(auc, 'date') || '').slice(0, 10), kanton = tag(meta, 'cantons') || tag(office, 'canton');
    const preis = /sch[aä]tz\w*[^0-9]{0,40}(?:CHF|Fr\.?)\s*([\d'’.\s]{4,})/i.exec(objekte)?.[1];
    return { id: `shab-${tag(meta, 'id').slice(0, 36) || tag(meta, 'publicationNumber')}`, shabNr: tag(meta, 'publicationNumber'), datum, zeit: tag(auc, 'time').slice(0, 5), ort: tag(auc, 'location'), kanton: kanton.slice(0, 2).toUpperCase(),
      gemeinde: tag(office, 'town'), objektart: artVon(objekte), beschreibung: objekte.slice(0, 160), text: objekte.slice(0, 3000), schaetzwert: preis ? +preis.replace(/[^\d]/g, '') || null : null,
      amt: tag(office, 'displayName'), amtAdresse: [`${tag(office, 'street')} ${tag(office, 'streetNumber')}`.trim(), `${tag(office, 'swissZipCode')} ${tag(office, 'town')}`.trim()].filter(Boolean).join(', '),
      auflageAb: (tag(p, 'entryStart') || '').slice(0, 10) || null, link: tag(meta, 'id') ? `https://www.shab.ch/#!/search/publications/detail/${tag(meta, 'id')}` : '', quelle: 'SHAB' };
  }).filter(a => a.datum && a.kanton);
}
async function importShab({ days = 3, fetchImpl = fetch } = {}) {
  const start = new Date(Date.now() - days * DAY).toISOString().slice(0, 10), found = [];
  for (let page = 0; page < 10; page++) {
    const u = `https://amtsblattportal.ch/api/v1/publications/xml?publicationStates=PUBLISHED&subRubrics=SB01&subRubrics=KK08&publicationDate.start=${start}&includeContent=true&pageRequest.page=${page}&pageRequest.size=100`;
    const res = await fetchImpl(u, { headers: { Accept: 'application/xml', 'User-Agent': cfg.userAgent }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`Amtsblattportal ${res.status}`);
    const got = parseShab(await res.text()); found.push(...got);
    if (got.length < 100) break;
  }
  // Aemter aus der Publikation vormerken (Name und Adresse; E-Mail wird von Hand ergaenzt)
  const own = readJ(F('aemter.json'), {}), seed = readJ(SEED('aemter.json'), {});
  for (const a of found) { const k = amtKey(a.amt, a.kanton); if (a.amt && !own[k] && !seed[k]) own[k] = { key: k, name: a.amt, kanton: a.kanton, strasse: a.amtAdresse.split(', ')[0] || '', plzOrt: a.amtAdresse.split(', ')[1] || '', telefon: '', email: '', web: '', quelle: 'SHAB', geprueftAm: today() }; }
  writeJ(F('aemter.json'), own);
  return { found: found.length, ...upsert(found) };
}

// --- Bieterdossier (PDF): Rechner und Checklisten je Zweck ---
// Eigennutzung: Faustregeln der Banken (20 % Eigenmittel, kalkulatorischer Zins 5 %, Unterhalt 1 %, Amortisation der 2. Hypothek in 15 Jahren, Wohnkosten hoechstens ein Drittel des Einkommens)
function maxSelbst({ eigenmittel, einkommen, nebenkostenPct = 3 }) {
  if (!(eigenmittel > 0) || !(einkommen > 0)) return null;
  const cost = P => { const em = eigenmittel - P * nebenkostenPct / 100, hypo = P - em; return hypo * 0.05 + P * 0.01 + Math.max(0, hypo - P * 2 / 3) / 15; };
  const byEquity = eigenmittel / (0.2 + nebenkostenPct / 100);
  let lo = 0, hi = byEquity * 5; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; cost(mid) <= einkommen / 3 ? lo = mid : hi = mid; }
  const max = Math.min(byEquity, lo);
  return { max: Math.floor(max / 1000) * 1000, byEquity: Math.floor(byEquity / 1000) * 1000, byIncome: Math.floor(lo / 1000) * 1000, limit: byEquity <= lo ? 'Eigenmittel' : 'Einkommen', hypothek: Math.round(max * 0.8), kostenJahr: Math.round(cost(max)) };
}
// Anlage: Hoechstgebot = Mietertrag / Zielrendite, abzueglich Sanierung und Erwerbsnebenkosten
function maxAnlage({ mietertrag, zielrendite = 4, sanierung = 0, nebenkostenPct = 3 }) {
  if (!(mietertrag > 0) || !(zielrendite > 0)) return null;
  const wert = mietertrag / (zielrendite / 100), max = (wert - sanierung) / (1 + nebenkostenPct / 100);
  return { max: Math.max(0, Math.floor(max / 1000) * 1000), wert: Math.round(wert), sanierung, nebenkosten: Math.round(Math.max(0, max) * nebenkostenPct / 100) };
}
function bieter({ id, zweck = 'selbst', eingaben = {} }) {
  const a = get(id); if (!a) throw new Error('Steigerung nicht gefunden.');
  if (!ZWECK[zweck]) zweck = 'selbst';
  const d = dossier(a), n = k => +eingaben[k] > 0 ? +eingaben[k] : 0;
  const calc = zweck === 'anlage' ? maxAnlage({ mietertrag: n('mietertrag'), zielrendite: n('zielrendite') || 4, sanierung: n('sanierung') }) : maxSelbst({ eigenmittel: n('eigenmittel'), einkommen: n('einkommen') });
  const sw = +a.schaetzwert || null, points = [];
  points.push(`Steigerung am ${dateCH(a.datum)}, in ${d.days} Tagen. ${d.days < 14 ? 'Die Zeit ist knapp: Unterlagen und Finanzierung haben jetzt Vorrang.' : 'Fordern Sie die Unterlagen jetzt an, damit die Bank genug Zeit hat.'}`);
  if (calc && sw) points.push(calc.max >= sw ? `Ihr Höchstgebot nach dieser Rechnung liegt bei ${chf(calc.max)} und damit ${chf(calc.max - sw)} über dem Schätzwert des Amts.` : `Ihr Höchstgebot nach dieser Rechnung liegt bei ${chf(calc.max)}, das sind ${chf(sw - calc.max)} unter dem Schätzwert. Der Zuschlag geht oft über dem Schätzwert weg.`);
  else if (calc) points.push(`Ihr Höchstgebot nach dieser Rechnung liegt bei ${chf(calc.max)}.`);
  if (zweck === 'selbst' && calc) points.push(`Begrenzend ist bei Ihnen: ${calc.limit}. Die Bank belehnt den tieferen Wert aus Zuschlagspreis und eigener Schätzung; liegt ihr Wert tiefer, brauchen Sie mehr Eigenmittel.`);
  if (d.flags[0]) points.push(d.flags[0]);
  points.push('Bei einer Zwangsversteigerung gibt es keine Gewährleistung für Mängel (Art. 234 OR). Was Sie vor dem Zuschlag nicht prüfen, tragen Sie selbst.');
  const todo = zweck === 'anlage'
    ? ['Mietverträge, Mietzinse und Leerstände beim Amt erfragen. Vorgemerkte und gewöhnliche Mietverträge gehen in der Regel über.', 'Im Lastenverzeichnis prüfen, welche Pfandrechte und Dienstbarkeiten Sie übernehmen.', 'Sanierungsbedarf bei der Besichtigung schätzen lassen (Dach, Heizung, Fassade) und in die Rechnung einsetzen.', 'Höchstgebot vor dem Termin festlegen und im Saal nicht überschreiten.', 'Zahlungsnachweis und, bei Gesellschaften, Handelsregisterauszug und Vollmacht mitbringen.']
    : ['Mit der Bank jetzt sprechen: sie braucht Schätzung, Lastenverzeichnis und Steigerungsbedingungen und eine eigene Bewertung.', 'Besichtigung wahrnehmen, am besten mit einer Fachperson für den Bauzustand.', 'Klären, ob das Objekt bewohnt ist und wann es frei wird. Eine Räumung kann Monate dauern.', 'Höchstgebot vor dem Termin festlegen und im Saal nicht überschreiten.', 'Ausweis, Zahlungsnachweis für die Anzahlung und bei Ehepaaren die Vollmacht des Partners mitbringen.'];
  return { kind: 'steigerung', label: `Steigerung ${a.gemeinde || KANTONE[a.kanton]} vom ${dateCH(a.datum).replace(/^\S+\s/, '')}`, zweck, eingaben, calc, dossier: d, points, todo };
}
function buildHtml(r) {
  const d = r.dossier, a = d.auction, c = r.calc, e = r.eingaben, amt = d.amt;
  const row = (k, v) => `<tr><td class="m">${k}</td><td><b>${v}</b></td></tr>`;
  const rech = !c ? '<p class="m">Ohne Ihre Zahlen wurde kein Höchstgebot berechnet.</p>' : r.zweck === 'anlage'
    ? `<table>${row('Mietertrag pro Jahr (Ihre Angabe)', chf(e.mietertrag))}${row('Zielrendite brutto', `${(+e.zielrendite || 4).toFixed(1)} %`)}${row('Ertragswert', chf(c.wert))}${row('Sanierung (Ihre Angabe)', chf(c.sanierung))}${row('Erwerbsnebenkosten, Annahme 3 %', chf(c.nebenkosten))}<tr class="sum"><td>Höchstgebot</td><td>${chf(c.max)}</td></tr></table>`
    : `<table>${row('Eigenmittel (Ihre Angabe)', chf(e.eigenmittel))}${row('Bruttoeinkommen pro Jahr (Ihre Angabe)', chf(e.einkommen))}${row('Möglich nach Eigenmitteln (20 % plus 3 % Nebenkosten)', chf(c.byEquity))}${row('Möglich nach Tragbarkeit (Zins 5 %, Unterhalt 1 %)', chf(c.byIncome))}${row('Kalkulatorische Wohnkosten pro Jahr', chf(c.kostenJahr))}<tr class="sum"><td>Höchstgebot</td><td>${chf(c.max)}</td></tr></table>`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Bieterdossier ${esc(r.label)}</title><style>
@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#16222b;font-size:10.5pt;line-height:1.45;margin:0}
h1{font-size:21pt;margin:0 0 4px;line-height:1.15}h2{font-size:13.5pt;margin:20px 0 8px;color:#0e5a63;break-after:avoid}.m{color:#52606c;font-size:9.5pt}
.head{border-bottom:3px solid #0e5a63;padding-bottom:12px;margin-bottom:14px;display:grid;grid-template-columns:1fr auto;gap:16px;align-items:end}.eyebrow{font-size:9pt;letter-spacing:.08em;font-weight:700;color:#0e5a63}
.count{border:1.5px solid #d99a06;background:#fff4d9;border-radius:8px;padding:6px 12px;text-align:center;font-size:9pt}.count b{display:block;font-size:22pt;line-height:1;color:#8a6100}
.key{background:#f3f7f7;border-left:4px solid #0e5a63;border-radius:6px;padding:12px 16px}.key ul,.todo ol,.flags ul{margin:0;padding-left:18px}.key li,.todo li{margin:5px 0}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}table{width:100%;border-collapse:collapse;font-size:9.5pt}td,th{text-align:left;padding:6px;border-bottom:1px solid #dfe5ea;vertical-align:top}th{font-size:8.5pt;color:#52606c}
tr.sum td{font-weight:700;font-size:12pt;border-top:2px solid #0e5a63;border-bottom:0;color:#0e5a63}.box{border:1px solid #dfe5ea;border-radius:8px;padding:12px 16px}.flags{border:1.5px solid #c8553d;border-radius:8px;padding:10px 16px;margin-top:12px}
.ok{color:#2d7148;font-weight:700}.wait{color:#8a6100;font-weight:700}.foot{margin-top:18px;border-top:1px solid #dfe5ea;padding-top:8px;font-size:8.5pt;color:#52606c}tr{break-inside:avoid}</style></head><body>
<div class="head"><div><div class="eyebrow">${esc(cfg.brand.toUpperCase())} · BIETERDOSSIER · ${esc(ZWECK[r.zweck].toUpperCase())}</div><h1>${esc(a.beschreibung || a.objektart)}</h1>
<div class="m">${esc([a.gemeinde, KANTONE[a.kanton]].filter(Boolean).join(', '))} · Schätzwert des Amts ${chf(a.schaetzwert)} · Stand ${dateCH(today())} · ${esc(r.orderId || '')}</div></div><div class="count"><b>${d.days}</b>Tage bis zur<br>Steigerung</div></div>
<div class="key"><b>Das Wichtigste für Sie</b><ul>${r.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
${d.flags.length > 1 ? `<div class="flags"><b>Besonderheiten dieses Objekts</b><ul>${d.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
<div class="two"><div><h2>Ihr Höchstgebot</h2>${rech}<p class="m">Faustrechnung nach den üblichen Regeln der Banken. Handänderungssteuer und Gebühren sind je Kanton verschieden und hier pauschal angenommen. Die Rechnung ersetzt keine Finanzierungszusage.</p></div>
<div><h2>Fristenplan</h2><table>${d.fristen.map(f => `<tr><td class="m" style="white-space:nowrap">${esc(f.wann)}</td><td>${esc(f.was)}</td></tr>`).join('')}</table></div></div>
<h2>Unterlagen: was es gibt und wo Sie es bekommen</h2><table><thead><tr><th>Unterlage</th><th>Wo</th><th>Wann</th><th>Wozu Sie sie brauchen</th></tr></thead><tbody>
${d.docs.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.wo)}</td><td>${x.wann}</td><td class="m">${esc(x.wozu)}</td></tr>`).join('')}</tbody></table>
<div class="two"><div><h2>Zuständiges Amt</h2><div class="box">${amt ? `<b>${esc(amt.name)}</b><br>${[amt.strasse, amt.plzOrt].filter(Boolean).map(esc).join(', ')}${amt.telefon ? `<br>Telefon ${esc(amt.telefon)}` : ''}${amt.email ? `<br>${esc(amt.email)}` : ''}${amt.web ? `<br>${esc(amt.web)}` : ''}${amt.hinweis ? `<br><span class="m">${esc(amt.hinweis)}</span>` : ''}${!amt.email && !amt.telefon ? '<br><span class="m">Kontaktangaben in der amtlichen Publikation.</span>' : ''}` : 'Das zuständige Amt steht in der amtlichen Publikation (SHAB oder kantonales Amtsblatt).'}
${a.link ? `<br><span class="m">Quelle der Angaben: ${esc(a.link)}</span>` : ''}</div></div>
<div><h2>Ihre nächsten Schritte</h2><div class="box todo"><ol>${r.todo.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div></div></div>
<h2>Gut zu wissen</h2><table><tbody>
<tr><td><b>Zahlung</b></td><td>Anzahlung und Zahlungsfrist stehen in den Steigerungsbedingungen. Beträge über CHF 100’000 werden nicht bar, sondern über eine Bank bezahlt (Art. 136 SchKG).</td></tr>
<tr><td><b>Lasten</b></td><td>Was im Lastenverzeichnis steht und nicht aus dem Erlös gedeckt wird, übernehmen Sie zusätzlich zum Gebot oder es wird angerechnet. Lesen Sie die Bedingungen dazu genau.</td></tr>
<tr><td><b>Doppelaufruf</b></td><td>Lasten, die einem Pfandrecht im Rang nachgehen, können dazu führen, dass das Grundstück mit und ohne diese Last ausgerufen wird (Art. 142 SchKG).</td></tr>
<tr><td><b>Personen im Ausland</b></td><td>Für den Erwerb gelten Einschränkungen (Lex Koller). Vor der Steigerung abklären.</td></tr></tbody></table>
<div class="foot"><b>Grundlagen und Grenzen.</b> Termin, Objekt und Schätzwert stammen aus der amtlichen Publikation (${esc(a.quelle || 'SHAB')}). Dieses Dossier gibt keine Unterlagen des Amts wieder und ist keine Rechts-, Steuer- oder Anlageberatung.
Termine können verschoben oder abgesagt werden; massgebend sind die Publikation und die Steigerungsbedingungen des Amts. ${esc(cfg.brand)} · ${esc(cfg.baseUrl.replace(/^https?:\/\//, ''))}</div></body></html>`;
}

module.exports = { KANTONE, REGIONEN, ARTEN, ZWECK, auctions, upcoming, get, upsert, aemter, amtOf, amtSave, amtKey, dossier, requestCreate, requestGet, requestConfirm, requestText, confirmMail,
  aboCreate, aboConfirm, aboActivate, aboEnd, aboGet, aboList, aboLive, matches, notify, parseShab, importShab, maxSelbst, maxAnlage, bieter, buildHtml, chf, dateCH, today };
