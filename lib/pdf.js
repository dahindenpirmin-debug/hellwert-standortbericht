'use strict';
// HTML -> PDF mit Chromium (Playwright). Ein Browser fuer den ganzen Prozess.
const cfg = require('./config');
let browserP = null;
function browser() {
  if (!browserP) {
    const { chromium } = require('playwright');
    browserP = chromium.launch(cfg.chromiumPath ? { executablePath: cfg.chromiumPath } : {}).catch(e => { browserP = null; throw e; });
  }
  return browserP;
}
async function htmlToPdf(html, outPath) {
  const b = await browser(), page = await b.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load', timeout: 120000 });
    // Kartenbilder abwarten; einzelne Ausfaelle duerfen den Bericht nicht verhindern
    await page.evaluate(() => Promise.all(Array.from(document.images).map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 45000); }))));
    await page.evaluate(() => document.querySelectorAll('img').forEach(i => { if (!i.naturalWidth) i.style.display = 'none'; }));
    await page.pdf({ path: outPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  } finally { await page.close(); }
}
async function close() { if (browserP) { (await browserP).close(); browserP = null; } }
module.exports = { htmlToPdf, close };
