// Vorab-Erfassung von der Kommandozeile (Alternative zur Admin-Seite):  node scripts/bzr-batch.js --budget 190 --parallel 1
'use strict';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
require('../lib/bzr-batch').run({ budget: +arg('budget', 190), parallel: +arg('parallel', 1), limit: +arg('limit', 5000) })
  .catch(e => { console.error('FEHLER', e.message); process.exit(1); });
