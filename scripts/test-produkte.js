'use strict';
// Pruefungen fuer Nachbarschaftsbericht und Steigerungen. Aufruf: node scripts/test-produkte.js [live|shab]
//   ohne Argument: Rechenlogik und Ablauf mit Testdaten (kein Netz)
//   live: echte Registerabfrage fuer eine Adresse      shab: Import gegen das Amtsblattportal (nur lesen, nichts speichern)
const assert = require('assert'), os = require('os'), fs = require('fs'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lb-'));
const mode = process.argv[2];
if (mode !== 'live') process.env.MOCK_GEO = '1';
const nb = require('../lib/nachbarschaft'), st = require('../lib/steigerungen');
(async () => {
  if (mode === 'shab') { const r = await fetch('https://amtsblattportal.ch/api/v1/publications/xml?publicationStates=PUBLISHED&subRubrics=SB01&includeContent=true&pageRequest.page=0&pageRequest.size=5', { headers: { Accept: 'application/xml' } });
    const x = await r.text(); console.log(r.status, x.slice(0, 1500)); console.log(st.parseShab(x)); return; }
  if (mode === 'live') { const geo = require('../lib/geo'), a = (await geo.searchAddress(process.argv[3] || 'Flecken 30 Rothenburg'))[0];
    const r = await nb.report({ label: a.label, E: a.E, N: a.N, radius: 300, zweck: 'kauf' }); console.log(r.scan.counts, r.scan.context, r.insights); return; }
  // Nachbarschaft
  const s = await nb.scan(2663000, 1216000, 300);
  assert.deepStrictEqual([s.counts.projektiert, s.counts.bewilligt, s.counts.imBau], [1, 1, 1]);
  const mfh = s.projects[0]; assert.strictEqual(mfh.what, 'Mehrfamilienhaus'); assert.strictEqual(mfh.dist, 150); assert.strictEqual(mfh.dir, 'Südwesten'); assert.strictEqual(mfh.level, 3);
  assert.ok(s.projects.find(p => p.what === 'Velounterstand').minor);
  for (const z of Object.keys(nb.ZWECK)) { const r = await nb.report({ label: 'Testweg 1, 6000 Luzern', E: 2663000, N: 1216000, zweck: z }); assert.ok(r.insights.todo.length >= 2); assert.ok(nb.buildHtml(r).includes('Das Wichtigste')); }
  // Baualarm: erster Lauf merkt sich den Stand, zweiter meldet nur Neues
  const w = nb.watchCreate({ email: 'a@example.ch', label: 'Testweg 1', E: 2663000, N: 1216000 }); nb.watchConfirm(w.token);
  const sent = []; await nb.checkWatches({ send: async m => sent.push(m) }); assert.strictEqual(sent.length, 0);
  // Steigerungen
  assert.ok(st.auctions().length > 100);
  st.upsert([{ id: 't1', datum: st.today().replace(/^\d{4}/, y => +y + 1), kanton: 'LU', gemeinde: 'Testwil', objektart: 'Einfamilienhaus', beschreibung: 'Einfamilienhaus, ½-Miteigentum', schaetzwert: 900000, amt: 'Betreibungsamt Testwil' }]);
  let d = st.dossier(st.get('t1')); assert.strictEqual(d.kannAnfragen, false); assert.ok(d.flags[0].includes('Miteigentumsanteil')); assert.strictEqual(d.docs.length, 6);
  assert.throws(() => st.requestCreate('t1', {}), /keine E-Mail/);
  st.amtSave({ name: 'Betreibungsamt Testwil', kanton: 'LU', email: 'amt@example.ch', telefon: '041 000 00 00' });
  const body = { name: 'Anna Muster', strasse: 'Weg 1', plzOrt: '6000 Luzern', telefon: '079 000 00 00', email: 'anna@example.ch', docs: ['bedingungen', 'lasten'], besichtigung: true, consent: true };
  assert.throws(() => st.requestCreate('t1', { ...body, consent: false }), /bestätigen Sie/);
  const rq = st.requestCreate('t1', body); assert.ok(st.confirmMail(rq).text.includes(rq.token));
  const out = []; let c = await st.requestConfirm(rq.token, { send: async m => out.push(m) });
  assert.ok(c.ok); assert.strictEqual(out[0].to, 'amt@example.ch'); assert.strictEqual(out[0].replyTo, 'anna@example.ch'); assert.strictEqual(out[0].cc, 'anna@example.ch'); assert.ok(out[0].text.includes('Lastenverzeichnis'));
  c = await st.requestConfirm(rq.token, { send: async m => out.push(m) }); assert.ok(c.already); assert.strictEqual(out.length, 1); // nie doppelt
  assert.throws(() => st.requestCreate('t1', body), /bereits eine Anfrage/);
  // Abo
  const abo = st.aboCreate({ email: 'b@example.ch', region: 'Zentralschweiz', arten: ['Einfamilienhaus'] }); assert.ok(!st.aboLive(abo)); st.aboConfirm(abo.token); assert.ok(st.aboLive(st.aboGet(abo.token)));
  assert.ok(st.matches(st.get('t1'), abo)); assert.ok(!st.matches({ kanton: 'ZH', objektart: 'Einfamilienhaus' }, abo));
  // Rechner
  const m1 = st.maxSelbst({ eigenmittel: 300000, einkommen: 180000 }); assert.strictEqual(m1.byEquity, 1304000); assert.ok(m1.max <= m1.byEquity && m1.max <= m1.byIncome);
  const m2 = st.maxAnlage({ mietertrag: 60000, zielrendite: 4, sanierung: 100000 }); assert.strictEqual(m2.wert, 1500000); assert.strictEqual(m2.max, 1359000);
  const b = await st.bieter({ id: 't1', zweck: 'anlage', eingaben: { mietertrag: 60000, zielrendite: 4 } }); assert.ok(st.buildHtml(b).includes('Höchstgebot'));
  // SHAB-Parser mit einem Muster
  const px = st.parseShab('<bulk><publication><meta><id>abc-1</id><publicationNumber>SB01-0000001</publicationNumber><cantons>LU</cantons><registrationOffice><displayName>Betreibungsamt X</displayName><street>Gasse</street><streetNumber>1</streetNumber><swissZipCode>6000</swissZipCode><town>Luzern</town></registrationOffice></meta><content><auction><date>2027-03-01</date><time>14:00:00</time><location>Saal</location></auction><auctionObjects>Einfamilienhaus, Schätzwert CHF 850\'000</auctionObjects></content></publication></bulk>');
  assert.deepStrictEqual([px[0].datum, px[0].kanton, px[0].objektart, px[0].schaetzwert, px[0].amt], ['2027-03-01', 'LU', 'Einfamilienhaus', 850000, 'Betreibungsamt X']);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
