'use strict';
// Offline-Betrieb (MOCK_GEO=1): liefert ausschliesslich aufgezeichnete Antworten der echten Dienste.
// Je Adresse eine Datei in lib/recorded/. Es wird nichts geschaetzt oder ergaenzt.
const SETS = [require('./recorded/obbuergen'), require('./recorded/rothenburg')];
const LUZ = require('./recorded/luz');
const pick = (E, N) => SETS.map(s => ({ s, d: Math.hypot(s.E0 - E, s.N0 - N) })).sort((a, b) => a.d - b.d)[0];
function set(E, N) { const p = pick(E, N); if (p.d > 50) throw new Error('Für diese Adresse liegt kein aufgezeichneter Datensatz vor (Offline-Betrieb).'); return p.s; }
module.exports = {
  search: q => SETS.filter(s => q.length >= 3 && (s.keywords.test(q) || s.label.toLowerCase().startsWith(q.toLowerCase()))).map(s => ({ label: s.label, E: s.E0, N: s.N0, lat: s.lat, lon: s.lon })),
  height: (E, N) => set(E, N).height(),
  horizon: (E, N) => set(E, N).horizon(),
  nearObjects: (E, N) => set(E, N).nearObjects(),
  identify: (layer, E, N, tol) => set(E, N).identify(layer, E, N, tol),
  featureInfo: (layer, E, N) => set(E, N).featureInfo(layer),
  nbcnStations: () => [LUZ.station],
  nbcnMonthly: abbr => abbr === 'LUZ' ? LUZ.series : null,
};
