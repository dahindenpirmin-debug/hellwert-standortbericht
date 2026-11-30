// Erzeugt Beispielgrafik und Social-Media-Bild: node scripts/assets.js  (MOCK_GEO=1 fuer die aufgezeichneten Beispieldaten)
const fs = require('fs'), cfg = require('../lib/config'), { analyze } = require('../lib/analyze'), ch = require('../lib/charts');
(async () => {
  const r = await analyze({ label: 'Beispiel', E: 2670387.5, N: 1204115.75 });
  fs.writeFileSync('public/img/beispiel-horizont.svg', ch.horizonChart(r, { paths: true }));
  const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const mark = fs.readFileSync('public/img/icon.svg', 'utf8');
  await p.setContent(`<body style="margin:0;width:1200px;height:630px;background:linear-gradient(150deg,#0b3d44,#0e5a63 60%,#2a7f86);color:#fff;font-family:Inter,Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 90px;box-sizing:border-box">
    <div style="display:flex;align-items:center;gap:22px"><div style="width:92px;height:92px">${mark}</div><div style="font-size:76px;font-weight:700;letter-spacing:-3px">${cfg.brand.toLowerCase()}</div></div>
    <div style="font-size:54px;font-weight:300;line-height:1.15;margin-top:44px;max-width:900px">Der Lagebericht für jede Schweizer Adresse.</div>
    <div style="font-size:26px;opacity:.85;margin-top:26px">Standortbericht für jede Schweizer Adresse · Sonnenstunden · Lärm · Strahlung · Naturgefahren · Bauprojekte</div></body>`);
  await p.screenshot({ path: 'public/img/og.png' }); await b.close();
  console.log('Grafiken geschrieben');
})();
