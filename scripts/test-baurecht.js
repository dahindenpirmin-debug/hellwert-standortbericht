// Echttest Grundstueck/Bauzone/Bauregeln fuer eine Adresse (laeuft auf dem Server mit echtem Netz und API-Schluessel).
// node scripts/test-baurecht.js "Adresse, Ort"
'use strict';
const geo = require('../lib/geo'), { projects } = require('../lib/projects'), B = require('../lib/baurecht');
(async () => {
  const q = process.argv.slice(2).join(' ');
  const s = await geo.fetchJson(`https://api3.geo.admin.ch/rest/services/api/SearchServer?searchText=${encodeURIComponent(q)}&type=locations&origins=address&limit=1&sr=2056`);
  const a = s.results?.[0]?.attrs; if (!a) throw new Error('Adresse nicht gefunden');
  console.log('Adresse:', a.label.replace(/<[^>]+>/g, ''), a.y, a.x);
  const p = await projects(a.y, a.x); console.log('OeREB:', p.oereb?.canton, p.oereb?.commune, p.oereb?.egrid);
  const t0 = Date.now(); const r = await B.fetchAll(a.y, a.x, p.oereb);
  console.log('Dauer', Math.round((Date.now() - t0) / 1000), 's');
  console.log(JSON.stringify({ parcel: r.parcel && { nr: r.parcel.number, area: r.parcel.area, bfs: r.parcel.bfs, zones: r.parcel.zones, docs: r.parcel.docs?.slice(0, 2) }, rules: r.rules, potential: r.potential, failed: r.failed, error: r.error, aiError: r.aiError, aiNote: r.aiNote }, null, 1));
})().catch(e => { console.error('FEHLER', e.message); process.exit(1); });
