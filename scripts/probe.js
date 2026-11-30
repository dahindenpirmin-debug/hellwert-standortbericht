// Zeigt die Rohantworten aller Sachabfragen fuer eine Adresse. Hilft, Attributnamen in lib/analyze.js
// nachzufuehren, falls eine Kennzahl als "n. v." erscheint:  npm run probe -- "Bundesplatz 3 Bern"
const geo = require('../lib/geo'), L = require('../lib/layers');
(async () => {
  const hit = (await geo.searchAddress(process.argv[2] || 'Bundesplatz 3 Bern'))[0];
  if (!hit) throw new Error('Adresse nicht gefunden');
  console.log(hit);
  for (const [k, id] of Object.entries(L)) {
    if (k === 'base') continue;
    const a = await geo.identify(id, hit.E, hit.N, 0), b = await geo.identify(id, hit.E, hit.N, 300), c = await geo.featureInfo(id, hit.E, hit.N);
    const show = r => r.error ? `FEHLER ${r.error}` : r.length ? JSON.stringify(r[0].attrs).slice(0, 400) : '(leer)';
    console.log(`\n== ${k}  ${id}\n  identify 0 m:   ${show(a)}\n  identify 300 m: ${show(b)} [${b.length ?? '-'}]\n  featureInfo:    ${show(c)}`);
  }
})().catch(e => { console.error(e); process.exit(1); });
