'use strict';
// Aufgezeichneter Datensatz fuer den Offline-Betrieb (MOCK_GEO=1): Widenrain 21, 6363 Obbuergen.
// Jeder Wert stammt aus einer echten Antwort der genannten Dienste, abgerufen am 10./11.11.2026.
// Nichts ist geschaetzt oder erfunden. Was sich hier nicht aufzeichnen liess, fehlt und wird im Bericht
// als «nicht geladen» ausgewiesen: Kartenbilder, Oberflaechenmodell (nahe Objekte), Distanzbaender des Panoramas.
const L = require('../layers');
const BASE = 749.4, E0 = 2670387.5, N0 = 1204115.75; // SearchServer / height

// Gelaendehorizont in 10-Grad-Schritten: groesster Hoehenwinkel je Richtung aus 41 Hoehenprofilen
// (api3.geo.admin.ch/rest/services/profile.csv, swissALTI3D; Nahbereich 20 m, sonst 40-100 m Raster, bis 12-18 km),
// bezogen auf die Gelaendehoehe am Adresspunkt (749.4 m), ohne Erdkruemmung.
const HORIZON = { 0: 22.7, 10: 15.4, 20: 9.9, 30: 6.0, 40: 4.0, 50: 5.3, 60: 5.2, 70: 3.8, 80: 8.3, 90: 7.9, 100: 7.7, 110: 10.6,
  120: 13.5, 130: 16.6, 140: 17.6, 150: 18.5, 160: 17.9, 170: 17.6, 180: 16.1, 190: 12.8, 200: 8.9, 210: 3.5, 220: 3.0,
  230: 3.0, 240: 4.8, 250: 9.3, 260: 13.8, 270: 17.6, 280: 21.3, 290: 24.9, 300: 27.8, 310: 29.6, 320: 30.9, 330: 30.9,
  340: 30.3, 350: 28.1 };

// MeteoSchweiz, Klimamessnetz NBCN, Station Luzern (LUZ): homogene Monatssummen der Sonnenscheindauer in Minuten
// (Spalte shs000m0 aus data.geo.admin.ch/ch.meteoschweiz.ogd-nbcn/luz/ogd-nbcn_luz_m.csv), Jan-Dez je Jahr.


const pt = (x, y, attrs) => ({ id: attrs.featureId ?? 1, attrs, geometry: { type: 'Point', coordinates: [x, y] } });
const SOLAR_M = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
function solar(y, w, m, pv, pvw, pvm) {
  const a = { globalstrahlung_jahressumme_kwhm2: y, globalstrahlung_wintersumme_kwhm2: w, pvproduktion_jahressumme_kwhkwp: pv, pvproduktion_wintersumme_kwhkwp: pvw };
  SOLAR_M.forEach((n, i) => { a[`globalstrahlung_${n}_kwhm2`] = m[i]; a[`pvproduktion_${n}_kwhkwp`] = pvm[i]; });
  return [{ attrs: a }];
}
const inBox = (E, N, tol, x, y) => Math.abs(x - E) <= tol && Math.abs(y - N) <= tol;

module.exports = {
  E0, N0,
  label: 'Widenrain 21 6363 Obbürgen', lat: 46.984375, lon: 8.363845, keywords: /widenrain|obb/i,
  height: () => BASE,
  horizon: () => ({ table: { ...HORIZON }, step: 10, profiles: 41, detail: 'Horizonttabelle in 10°-Schritten aus 41 Profilen bis 12–18 km, bezogen auf die Geländehöhe' }),
  nearObjects: () => ({ horizon: {}, available: false, reason: 'Oberflächenmodell im Offline-Betrieb nicht aufgezeichnet' }),

  identify(layer, E, N, tol) {
    const near = (x, y, attrs) => inBox(E, N, tol, x, y) ? [pt(x, y, attrs)] : [];
    switch (layer) {
      case L.solar30: return solar(1503, 483, [63, 81, 135, 168, 183, 186, 182, 163, 138, 96, 58, 50], 1191, null, [54, 69, 110, 134, 142, 142, 138, 124, 108, 78, 49, 43]);
      case L.solar90: return solar(1049, 468, [76, 79, 110, 110, 96, 88, 90, 95, 102, 86, 59, 58], 857, 389, [63, 66, 91, 90, 78, 71, 72, 75, 82, 70, 50, 49]);
      case L.reachCar: return [{ attrs: { oev_reisezeit_z: 127, oev_no_z: 26101201, strasse_reisezeit_z: 63, strasse_no_z: 26101201 } }];
      case L.stops: return near(2670277, 1203864, { tuabkuerzung: 'PAG', betriebspunkttyp_de: 'Haltestelle', verkehrsmittel_de: 'Bus', name: 'Obbürgen, alte Post', label: 'Obbürgen, alte Post' });
      case L.ptClass: return [{ attrs: { klasse_de: 'D - geringe Erschliessung', label: 'D - geringe Erschliessung' } }];
      case L.zones: return [{ attrs: { name: 'Stansstad', ch_code_hn: 11, kt_kz: 'NW', bfs_no: 1510, ch_bez_d: 'Wohnzonen', label: 'Stansstad' } }];
      case L.bln: return [{ attrs: { bln_name: 'Vierwaldstättersee mit Kernwald, Bürgenstock und Rigi', bln_obj: 1606, bln_fl: 3964.093, subareaname: 'Bürgenstock' } }];
      case L.population: return [[7, 2010], [6, 2015], [6, 2020], [5, 2022], [5, 2023], [5, 2024], [4, 2025]].map(([number, i_year]) => ({ attrs: { number, i_year, reli: 67032041 } }));
      case L.accidents: return [
        ...near(2670360, 1204021, { accidenttype_de: 'Abbiegeunfall', accidentyear: 2024, severitycategory_de: 'Unfall mit Leichtverletzten', roadtype_de: 'Nebenstrasse' }),
        ...near(2670359, 1204020, { accidenttype_de: 'Überholunfall oder Fahrstreifenwechsel', accidentyear: 2019, severitycategory_de: 'Unfall mit Leichtverletzten', roadtype_de: 'Nebenstrasse' })];
      case L.gwr: return tol > 0 ? [pt(E0, N0, { egid: '101236898', strname_deinr: 'Widenrain 21', ggdename: 'Stansstad', gdekt: 'NW', egrid: 'CH893479020575', lparz: '1122', gbez: 'Wohnhaus, Verbindungsbau', gkat: 1020, gklas: 1110,
        gbauj: 2005, garea: 106, gastw: 2, ganzwhg: 1, gwaerzh1: 7430, genh1: 7530, gwaerzw1: 7630, genw1: 7530, gexpdat: '09.11.2026', warea: [180], wazim: [5], label: 'Widenrain 21' })] : [];
      case L.antennas: return [
        ...near(2671535, 1205510, { station: 'Swisscom BHBU', typ_de: 'Indoor ≤ 6 Werp', power_de: 'Leistungsklasse : sehr klein (bis 6 W)', techno_de: 'Technologie 4G' }),
        ...near(2668903, 1203608, { station: 'Swisscom STST', typ_de: 'Outdoor > 6 Werp', power_de: 'Leistungsklasse : klein (bis 500 W)', techno_de: 'Technologie 4G,5G', bewilligung_de: 'Standortdatenblatt 2020-03-24', agw_de: 'Anlagegrenzwert 5.0 V/m' }),
        ...near(2671235, 1205367, { station: 'Swisscom BPAR', typ_de: 'Outdoor ≤ 6 Werp', power_de: 'Leistungsklasse : sehr klein (bis 6 W)', techno_de: 'Technologie 4G' }),
        ...near(2671635, 1205515, { station: 'Swisscom BHPA', typ_de: 'Indoor ≤ 6 Werp', power_de: 'Leistungsklasse : sehr klein (bis 6 W)', techno_de: 'Technologie 4G' })];
      case L.broadcast: return near(2674524, 1205712, { name: 'ENNETBUERGEN MATTGRAT', code: 'ENMA', power: '400 W', service: 'RADIO,RADIO,RADIO', program: 'Radio Central,Radio Pilatus,Sunshine Radio', freqchan: '101.8 MHz,93.9 MHz,91.3 MHz', label: 'ENMA' });
      case L.power: // Teilstueck 7787 der 50-kV-Kabelleitung, Stuetzpunkte unveraendert (LV03 + 2'000'000 / 1'000'000)
        return tol >= 2012 ? [{ id: 7787, attrs: { bezeichnung: 'UW Fadenbrücke - Muffe UW Rotzwinkel', eigentuemer: 'Kantonales Elektrizitätswerk Nidwalden', stromnetztyp: 'Allgemeinstrom', leitungtyp: 'Kabelleitung', spannung: 'S50kV', frequenz: 'F50Hz' },
          geometry: { type: 'LineString', coordinates: [[670281.7, 202106.3], [670340.3, 202105.1], [670371.9, 202104.6], [670405.7, 202104.1], [670433.5, 202103.6], [670460.0, 202103.1], [670489.6, 202102.2], [670491.7, 202102.1], [670493.8, 202101.9], [670495.9, 202101.7], [670499.3, 202101.4]].map(([x, y]) => [x + 2000000, y + 1000000]) } }] : [];
      case L.radon: return [{ attrs: { probability_prozent: 4, confidence: 5097.21, label: 4 } }];
      // Leere Antworten (am Standort bzw. im Suchradius kein Objekt): ISOS, KGS, Notfallschutzzonen, Fluglaerm
      default: return [];
    }
  },
  // WMS GetFeatureInfo am Punkt. Leere Antwort («Search returned no results»): Bahnlaerm Tag/Nacht, Lawinen,
  // Aquaprotect, Oberflaechenabfluss.
  featureInfo(layer) {
    const v = { [L.roadDay]: '56', [L.roadNight]: '43.5', [L.mobile4g]: '3', [L.mobile5g]: '2', [L.fibre]: '4', [L.coax]: '4' }[layer];
    if (v) return [{ attrs: { value: v } }];
    if (layer === L.quake) return [{ attrs: { Erdbebenzone_SIA_261: 'Z2' } }];
    if (layer === L.debris) return [{ attrs: { id: '10539', bgdi_id: '73293' } }];
    return [];
  },
};
