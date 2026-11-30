// Rendert einen Bericht neu aus gespeicherten Rohdaten (ohne erneute Abfragen):
// node scripts/render.js sample.data.json out.pdf [--projects] [--wl wl.json]
const fs = require('fs'), { buildHtml } = require('../lib/report'), pdf = require('../lib/pdf');
(async () => {
  const [inp, out] = process.argv.slice(2), r = JSON.parse(fs.readFileSync(inp, 'utf8'));
  if (process.argv.includes('--projects')) r.projects = await require('../lib/projects').projects(r.E, r.N);
  const L = process.argv.indexOf('--lang'); if (L > 0) r.lang = process.argv[L + 1];
  if (process.argv.includes('--no-wl')) delete r.wl;
  const w = process.argv.indexOf('--wl'); if (w > 0) r.wl = JSON.parse(fs.readFileSync(process.argv[w + 1], 'utf8'));
  fs.writeFileSync(out.replace(/\.pdf$/, '.html'), buildHtml(r));
  await pdf.htmlToPdf(buildHtml(r), out); await pdf.close(); console.log('geschrieben', out);
})().catch(e => { console.error(e); process.exit(1); });
