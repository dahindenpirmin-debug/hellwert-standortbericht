// Prueft alle Layer-IDs und Dienste gegen geo.admin.ch: npm run check-layers
const geo = require('../lib/geo'), L = require('../lib/layers');
(async () => {
  let bad = 0;
  for (const [k, id] of Object.entries(L)) {
    try { await geo.fetchJson(`${geo.API}/rest/services/ech/MapServer/${id}/legend?lang=de`, { retries: 0 }); console.log('ok    ', k.padEnd(11), id); }
    catch (e) { bad++; console.log('FEHLER', k.padEnd(11), id, e.message); }
  }
  const p = await geo.profile(2600000, 1200000, 2600500, 1200000, 5).catch(e => e.message);
  console.log('Profil:', Array.isArray(p) && p.length ? 'ok' : p);
  const s = await geo.searchAddress('Bundesplatz 3 Bern').catch(e => e.message);
  console.log('Suche: ', Array.isArray(s) && s.length ? `ok (${s[0].label})` : s);
  process.exit(bad ? 1 : 0);
})();
