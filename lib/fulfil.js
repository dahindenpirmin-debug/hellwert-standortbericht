'use strict';
// Erzeugt den Bericht zu einer bezahlten Bestellung. Idempotent: laeuft pro Bestellung nur einmal.
const orders = require('./orders'), { analyze } = require('./analyze'), { buildHtml } = require('./report'), { htmlToPdf } = require('./pdf'), { sendReportMail } = require('./mail');
const { setLang, __t } = require('./i18n-rt');
const running = new Set();
let chain = Promise.resolve(); // Berichte nacheinander: schont die Geodienste (Fair Use) und den Speicher
function fulfil(id) {
  const o = orders.get(id);
  if (!o || !o.paid || o.status === 'ready' || running.has(id)) return;
  running.add(id); orders.update(id, { status: 'generating', progress: 1, step: 'In der Warteschlange', error: null });
  chain = chain.then(async () => {
    try {
      setLang(o.lang); // Texte (Fortschritt, Bericht) in der Bestellsprache
      if (o.kind) return await fulfilProdukt(o); // Nachbarschaftsbericht, Bieterdossier
      const r = await analyze({ label: o.label, E: o.E, N: o.N, floor: o.floor, onProgress: (p, s) => orders.update(id, { progress: p, step: s }) });
      r.lang = o.lang || 'de';
      // Fehlen Bauregeln fuer Gemeinde und Zone, im Admin-Bereich vormerken
      const br = r.baurecht;
      if (br?.needsRules) try { require('./baurecht').markOpen({ bfs: br.parcel?.bfs, municipality: br.parcel?.municipality, canton: br.parcel?.canton, zone: br.parcel?.zones?.[0]?.label, docs: br.parcel?.docs, orderId: id }); } catch (e) { console.error('Bauregeln vormerken', e.message); }
      r.orderId = `${__t('Nr.')} ${id.slice(0, 10).toUpperCase()}`;
      if (o.wl) r.wl = { ...o.wl, ref: o.ref || '' };
      orders.update(id, { progress: 80, step: 'PDF' });
      require('fs').writeFileSync(orders.pdfPath(id).replace(/\.pdf$/, '.data.json'), JSON.stringify(r));
      await htmlToPdf(buildHtml(r), orders.pdfPath(id));
      orders.update(id, { status: 'ready', progress: 100, step: 'Fertig', readyAt: new Date().toISOString(), failedLayers: r.failed });
      // Versand per E-Mail (Firmenauftraege ohne E-Mail werden im Portal abgeholt)
      const done = orders.get(id);
      try { if (await sendReportMail(done, orders.pdfPath(id), { expiresAt: orders.expiresAt(done) })) orders.update(id, { mailed: true, mailedAt: new Date().toISOString(), mailError: null }); }
      catch (e) { console.error('Mailversand', id, e.message); orders.update(id, { mailError: e.message }); }
    } catch (e) {
      console.error('Bericht fehlgeschlagen', id, e);
      orders.update(id, { status: 'failed', error: e.message });
    } finally { running.delete(id); setLang('de'); }
  });
}
// Weitere Produkte: eigene Datenerhebung und eigenes Layout, gleicher Ablauf (PDF, Status, Mail)
async function fulfilProdukt(o) {
  const id = o.id, mod = o.kind === 'nachbar' ? require('./nachbarschaft') : require('./steigerungen');
  orders.update(id, { progress: 20, step: 'Daten abrufen' });
  const r = o.kind === 'nachbar' ? await mod.report(o.params) : await mod.bieter(o.params);
  r.orderId = `Nr. ${id.slice(0, 10).toUpperCase()}`;
  orders.update(id, { progress: 80, step: 'PDF' });
  require('fs').writeFileSync(orders.pdfPath(id).replace(/\.pdf$/, '.data.json'), JSON.stringify(r));
  await htmlToPdf(mod.buildHtml(r), orders.pdfPath(id));
  orders.update(id, { status: 'ready', progress: 100, step: 'Fertig', readyAt: new Date().toISOString() });
  const done = orders.get(id);
  try { if (await sendReportMail(done, orders.pdfPath(id), { expiresAt: orders.expiresAt(done) })) orders.update(id, { mailed: true, mailedAt: new Date().toISOString(), mailError: null }); }
  catch (e) { console.error('Mailversand', id, e.message); orders.update(id, { mailError: e.message }); }
}
module.exports = { fulfil };
