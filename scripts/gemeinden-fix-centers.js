// Prueft das Ortszentrum jeder Gemeinde gegen die amtlichen Gemeindegrenzen und erhebt falsch verortete Gemeinden neu
// (Zentrum aus dem Gebaeuderegister, Kennzahlen, Wohnungszahl).   node scripts/gemeinden-fix-centers.js [--check]
'use strict';
const fs = require('fs'), path = require('path');
const geo = require('../lib/geo');
const { bfsAt, gwrCenter, dwOf, metrics } = require('./gemeinden-lib');
const OUT = path.join(__dirname, '..', 'content', 'gemeinden.json'), checkOnly = process.argv.includes('--check');
(async () => {
  const db = JSON.parse(fs.readFileSync(OUT, 'utf8')), all = Object.values(db.items), bad = [];
  // falsch: Zentrum ausserhalb der Gemeinde, oder Schweizer Gemeinde ohne Wohnungszahl (Zentrum im See)
  await geo.pool(all, 8, async g => { if (!g.c || (await bfsAt(g.c.E, g.c.N)) !== g.bfs || (g.kt && g.dw == null)) bad.push(g); });
  console.log('geprüft', all.length, '| falsch verortet', bad.length);
  if (checkOnly || !bad.length) return;
  let ok = 0;
  await geo.pool(bad, 3, async g => {
    try {
      const c = await gwrCenter(g.bfs); if (!c) return console.log('kein Gebäude', g.name);
      if ((await bfsAt(c.E, c.N)) !== g.bfs) return console.log('Zentrum weiterhin falsch', g.name);
      const m = await metrics(c), dw = await dwOf(g.bfs, c);
      Object.assign(db.items[g.bfs], { c, m, dw }); ok++;
      console.log(`${g.name} (${g.kt}): ${c.E}/${c.N}, ${m.alt} m ü. M., ${dw} Whg.`);
    } catch (e) { console.log('Fehler', g.name, e.message); }
  });
  db.updated = new Date().toISOString().slice(0, 10); fs.writeFileSync(OUT, JSON.stringify(db));
  console.log('neu erhoben', ok, 'von', bad.length);
})().catch(e => { console.error(e); process.exit(1); });
