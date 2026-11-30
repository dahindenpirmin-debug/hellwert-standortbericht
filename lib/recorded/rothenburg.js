'use strict';
// Aufgezeichneter Datensatz: Höchweid 23, 6023 Rothenburg. Alle Werte aus echten Antworten von
// api3.geo.admin.ch / wms.geo.admin.ch, abgerufen am 11.11.2026. Nichts ist geschaetzt.
// Nicht aufgezeichnet (im Bericht «nicht geladen»): Kartenbilder, Oberflaechenmodell, Distanzbaender.
const L = require('../layers');
const BASE = 510.8, E0 = 2662990.25, N0 = 1217361.5; // SearchServer (featureId 199859_0) / height

// Gelaendehorizont in 10-Grad-Schritten aus 36 Hoehenprofilen (profile.csv, swissALTI3D, je 200 Punkte bis 30 km,
// 150 m Raster). Ausgewertet: die ersten 1.4 km und alle Gelaendekanten (lokale Hoehenmaxima); groesster Hoehenwinkel
// ab Augenhoehe EG (510.8 + 1.6 m) mit Erdkruemmung und Standardrefraktion.
const HORIZON = { 0: 2.8, 10: 2.7, 20: 2.4, 30: 2.4, 40: 1.7, 50: 1.3, 60: 1.1, 70: 0.9, 80: 1.3, 90: 1.8, 100: 1.3, 110: 3.6,
  120: 2.1, 130: 2.1, 140: 3.5, 150: 3.1, 160: 3.1, 170: 3.2, 180: 4.8, 190: 5.8, 200: 4.6, 210: 2.9, 220: 2.3, 230: 3.8,
  240: 3.9, 250: 3.7, 260: 3.7, 270: 3.2, 280: 2.9, 290: 3.2, 300: 2.8, 310: 2.9, 320: 2.9, 330: 3.0, 340: 2.9, 350: 2.8 };

const lv95 = (x, y) => [x + 2000000, y + 1000000];
const pt = (x, y, attrs) => ({ id: 1, attrs, geometry: { type: 'Point', coordinates: lv95(x, y) } });
const inBox = (E, N, tol, x, y) => Math.abs(x + 2000000 - E) <= tol && Math.abs(y + 1000000 - N) <= tol;
const SOLAR_M = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
function solar(y, w, m, pv, pvw, pvm) {
  const a = { globalstrahlung_jahressumme_kwhm2: y, globalstrahlung_wintersumme_kwhm2: w, pvproduktion_jahressumme_kwhkwp: pv, pvproduktion_wintersumme_kwhkwp: pvw };
  SOLAR_M.forEach((n, i) => { a[`globalstrahlung_${n}_kwhm2`] = m[i]; a[`pvproduktion_${n}_kwhkwp`] = pvm[i]; });
  return [{ attrs: a }];
}
const line = (id, bezeichnung, pts) => ({ id, attrs: { bezeichnung, leitungtyp: 'Freileitung', spannung: 'S220kV' }, geometry: { type: 'LineString', coordinates: pts.map(([x, y]) => lv95(x, y)) } });
const NORTH = [[661992.6, 217599.8], [662252.9, 217478.2], [662527.2, 217349.8], [662752.6, 217256.9], [663007.1, 217148.0], [663270.6, 217035.6], [663528.3, 217083.2], [663770.6, 217172.8], [663952.5, 217334.2]];
const SOUTH = [[662026.5, 216385.2], [662376.6, 216519.6], [662701.5, 216672.9], [662973.6, 216801.3], [663240.1, 216917.7], [663546.6, 217047.8], [663791.1, 217151.7], [663969.7, 217311.5]];

module.exports = {
  E0, N0, label: 'Höchweid 23 6023 Rothenburg', lat: 47.1042594909668, lon: 8.268462181091309, keywords: /h(ö|oe)chweid|rothenburg/i,
  height: () => BASE,
  horizon: () => ({ table: { ...HORIZON }, step: 10, profiles: 36, detail: 'Horizonttabelle in 10°-Schritten aus 36 Profilen bis 30 km, ab Augenhöhe EG' }),
  nearObjects: () => ({ horizon: {}, available: false, reason: 'Oberflächenmodell im Offline-Betrieb nicht aufgezeichnet' }),

  identify(layer, E, N, tol) {
    const near = (x, y, attrs) => inBox(E, N, tol, x, y) ? [pt(x, y, attrs)] : [];
    switch (layer) {
      case L.solar30: return solar(1319, 413, [52, 71, 117, 145, 153, 162, 170, 151, 125, 86, 48, 39], 1047, 347, [45, 61, 96, 116, 119, 124, 128, 116, 97, 70, 41, 34]);
      case L.solar90: return solar(903, 388, [59, 71, 92, 94, 79, 78, 84, 87, 93, 75, 48, 43], 741, 326, [50, 60, 76, 77, 65, 63, 67, 69, 74, 62, 41, 37]);
      case L.reachCar: return [{ attrs: { oev_reisezeit_z: 91, oev_no_z: 26101201, strasse_reisezeit_z: 54, strasse_no_z: 26101201, label: 104001005 } }];
      case L.stops: return [...near(662949, 216925, { name: 'Rothenburg, Lindau', verkehrsmittel_de: 'Bus', betriebspunkttyp_de: 'Haltestelle' }),
        ...near(662650, 217053, { name: 'Rothenburg, Bertiswil', verkehrsmittel_de: 'Bus', betriebspunkttyp_de: 'Haltestelle' })];
      case L.ptClass: return [{ attrs: { klasse_de: 'C - mittelmässige Erschliessung', label: 'C - mittelmässige Erschliessung' } }];
      case L.zones: return [{ attrs: { name: 'Rothenburg', ch_code_hn: 11, kt_kz: 'LU', bfs_no: 1040, kt_no: 3, flaeche: 6589.0, ch_bez_d: 'Wohnzonen', label: 'Rothenburg' } }];
      case L.population: return [[62, 1990], [57, 2000], [43, 2010], [44, 2011], [44, 2012], [44, 2013], [45, 2014], [50, 2015], [52, 2016], [52, 2017], [54, 2018], [52, 2019], [53, 2020], [50, 2021], [52, 2022], [46, 2023], [47, 2024], [47, 2025]]
        .map(([number, i_year]) => ({ attrs: { number, i_year, reli: 66292173 } }));
      case L.gwr: return tol > 0 ? [pt(662990.4, 217361.5, { egid: '199859', strname_deinr: 'Höchweid 23', ggdename: 'Rothenburg', gdekt: 'LU', egrid: 'CH128322503590', lparz: '1483', gebnr: '1015', gkat: 1020, gklas: 1110,
        gbauj: 1989, garea: 104, gastw: 2, ganzwhg: 1, gschutzr: 1, gebf: 190, gwaerzh1: 7430, genh1: 7542, gwaerdath1: '04.06.2024', gwaerzw1: 7630, genw1: 7542, gexpdat: '09.11.2026', warea: [181], wazim: [5], label: 'Höchweid 23' })] : [];
      case L.antennas: return near(663200, 217020, { station: 'Swisscom ROCN', typ_de: 'Outdoor > 6 Werp', power_de: "Leistungsklasse : mittel (bis 5'000 W)", techno_de: 'Technologie 4G,5G' });
      case L.broadcast: return [...near(666086, 212639, { name: 'LUZERN SCHLOSSBERG', code: 'LUSLSRG', power: '290 W', service: 'DAB+' }),
        ...near(663375, 210721, { name: 'KRIENS SONNENBERG', code: 'KRSO', power: '2 kW', service: 'RADIO,RADIO' }), ...near(664512, 210410, { name: 'KRIENS GIGELIWALD', code: 'KRGI', power: '590 W', service: 'DAB+' })];
      case L.power: // 220-kV-Freileitungen (Stuetzpunkte im Umkreis von 1 km unveraendert); naechster Abstand rund 190 m
        return tol >= 190 ? [line(10467, '220 kV Bickigen-Mettlen', NORTH), line(10912, '220 kV Mettlen-Willisau', NORTH), line(10741, '220 kV Littau-Mettlen', SOUTH), line(10453, '220 kV Innertkirchen-Mettlen', SOUTH)] : [];
      case L.radon: return [{ attrs: { probability_prozent: 4, confidence: 2459.23, label: 4 } }];
      // Leere Antworten: BLN, ISOS (300 m), KGS (300 m), Notfallschutzzonen, Fluglaerm, Unfaelle (200 m)
      default: return [];
    }
  },
  // Leere Antworten am Punkt: Bahnlaerm Tag/Nacht, Hangmuren, Lawinen, Aquaprotect, Oberflaechenabfluss
  featureInfo(layer) {
    const v = { [L.roadDay]: '32.6', [L.roadNight]: '22.7', [L.mobile4g]: '3', [L.mobile5g]: '3', [L.fibre]: '4', [L.coax]: '4' }[layer];
    if (v) return [{ attrs: { value: v } }];
    if (layer === L.quake) return [{ attrs: { Erdbebenzone_SIA_261: 'Z1a' } }];
    return [];
  },
};
