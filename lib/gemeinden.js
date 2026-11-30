'use strict';
// Gemeindeseiten «Lage in <Gemeinde>»: Kennzahlen am Ortszentrum aus Bundesdaten (content/gemeinden.json,
// erhoben mit scripts/gemeinden-collect.js). Je Gemeinde eine Seite in vier Sprachen, dazu Kantons- und Uebersichtsseiten.
const fs = require('fs'), path = require('path');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FILE = path.join(__dirname, '..', 'content', 'gemeinden.json');

const KT = { ZH: ['Zürich', 'Zurich', 'Zurigo', 'Zurich'], BE: ['Bern', 'Berne', 'Berna', 'Bern'], LU: ['Luzern', 'Lucerne', 'Lucerna', 'Lucerne'], UR: ['Uri', 'Uri', 'Uri', 'Uri'],
  SZ: ['Schwyz', 'Schwyz', 'Svitto', 'Schwyz'], OW: ['Obwalden', 'Obwald', 'Obvaldo', 'Obwalden'], NW: ['Nidwalden', 'Nidwald', 'Nidvaldo', 'Nidwalden'], GL: ['Glarus', 'Glaris', 'Glarona', 'Glarus'],
  ZG: ['Zug', 'Zoug', 'Zugo', 'Zug'], FR: ['Freiburg', 'Fribourg', 'Friburgo', 'Fribourg'], SO: ['Solothurn', 'Soleure', 'Soletta', 'Solothurn'], BS: ['Basel-Stadt', 'Bâle-Ville', 'Basilea Città', 'Basel-Stadt'],
  BL: ['Basel-Landschaft', 'Bâle-Campagne', 'Basilea Campagna', 'Basel-Landschaft'], SH: ['Schaffhausen', 'Schaffhouse', 'Sciaffusa', 'Schaffhausen'], AR: ['Appenzell Ausserrhoden', 'Appenzell Rhodes-Extérieures', 'Appenzello Esterno', 'Appenzell Ausserrhoden'],
  AI: ['Appenzell Innerrhoden', 'Appenzell Rhodes-Intérieures', 'Appenzello Interno', 'Appenzell Innerrhoden'], SG: ['St. Gallen', 'Saint-Gall', 'San Gallo', 'St. Gallen'], GR: ['Graubünden', 'Grisons', 'Grigioni', 'Graubünden'],
  AG: ['Aargau', 'Argovie', 'Argovia', 'Aargau'], TG: ['Thurgau', 'Thurgovie', 'Turgovia', 'Thurgau'], TI: ['Tessin', 'Tessin', 'Ticino', 'Ticino'], VD: ['Waadt', 'Vaud', 'Vaud', 'Vaud'],
  VS: ['Wallis', 'Valais', 'Vallese', 'Valais'], NE: ['Neuenburg', 'Neuchâtel', 'Neuchâtel', 'Neuchâtel'], GE: ['Genf', 'Genève', 'Ginevra', 'Geneva'], JU: ['Jura', 'Jura', 'Giura', 'Jura'] };
const LI = { de: 0, fr: 1, it: 2, en: 3 };
const ktName = (k, l) => (KT[k] || [k])[LI[l]] || k;

const T = {
  de: {
    base: 'gemeinden', hubT: 'Lage aller Schweizer Gemeinden: Sonne, Lärm, ÖV und Naturgefahren', hubD: 'Sonnenstunden, Strassenlärm, ÖV-Güteklasse, Radon und Erdbebenzone für alle {N} Gemeinden der Schweiz, aus den Daten des Bundes.',
    hubH: 'Lage in allen Schweizer Gemeinden', hubP: 'Kennzahlen am Ortszentrum jeder Gemeinde aus den Geodaten des Bundes. Für eine einzelne Adresse rechnet der Lagebericht Sonne, Lärm und Gefahren genau.',
    ktT: 'Gemeinden im Kanton {K}: Lage, Sonne und Lärm', ktD: 'Alle {N} Gemeinden im Kanton {K} mit Sonnenstunden, Lärm, ÖV-Güteklasse und Radon am Ortszentrum.', ktH: 'Gemeinden im Kanton {K}', cantons: 'Kantone', search: 'Gemeinde suchen …', munis: 'Gemeinden',
    title: 'Lage in {G}: Sonnenstunden, Lärm, ÖV und Naturgefahren', desc: '{G} ({KT}): {S} Sonnenstunden pro Jahr, ÖV-Güteklasse {P}, Radon {R} und Erdbebenzone {Q} am Ortszentrum. Daten des Bundes, Stand {D}.',
    h1: 'Lage in {G}', crumbs: 'Gemeinden', kanton: 'Kanton {K}', atCenter: 'Werte am Ortszentrum ({LAT}, {LON}, {A} m ü. M.).',
    kSun: 'Sonnenschein pro Jahr', kSunS: 'freie Lage, Station {ST}', kWin: 'Sonne im Dezember', kWinS: 'Stunden, freie Lage', kAlt: 'Höhe Ortszentrum', kAltS: 'm ü. M.',
    kPt: 'ÖV-Güteklasse', kPtS: 'am Ortszentrum, A sehr gut bis D gering', kPtNone: 'keine', kRoad: 'Strassenlärm Tag', kRoadS: 'am Ortszentrum', kQuiet: 'unter 40 dB',
    kRadon: 'Radon', kRadonS: 'Wahrscheinlichkeit über 300 Bq/m³', kQuake: 'Erdbebenzone', kQuakeS: 'SIA 261, 1a gering bis 3b hoch', kSolar: 'Solarertrag Dach', kSolarS: 'kWh/m² pro Jahr, 30° Süd',
    kCar: 'Auto zu den Zentren', kCarS: 'Minuten, Verkehrsmodell des Bundes', kPtMin: 'ÖV zu den Zentren', kPtMinS: 'Minuten', kPow: 'Nächste Hochspannung', kPowS: 'Luftlinie vom Ortszentrum',
    far: 'Die Station liegt {KM} km entfernt und {DH} m {UD} als das Ortszentrum; die Werte sind nur grob übertragbar.', up: 'höher', down: 'tiefer', chartH: 'Sonnenschein nach Monat', chartP: 'Gemessene Sonnenscheindauer der Station {ST} ({KM} km, {SA} m ü. M.), Mittel 1991–2020. Berge, Gebäude und Bäume an einer bestimmten Adresse verkürzen diese Werte, im Winter oft um Stunden.',
    cmpSunL: 'Weniger Sonnenschein als {X} % der Schweizer Gemeinden (gemessen an der nächsten Station).', cmpAltL: 'Tiefer gelegen als {X} % der Gemeinden.', cmpPtL: 'ÖV-Anbindung am Ortszentrum schwächer als in {X} % der Gemeinden.', cmpCarL: 'Mit dem Auto länger in ein grosses Zentrum als {X} % der Gemeinden.', cmpH: 'Im Vergleich', cmpSun: 'Sonniger als {X} % der Schweizer Gemeinden (gemessen an der nächsten Station).', cmpAlt: 'Höher gelegen als {X} % der Gemeinden.', cmpPt: 'ÖV-Anbindung am Ortszentrum besser als in {X} % der Gemeinden.', cmpCar: 'Mit dem Auto schneller in einem grossen Zentrum als {X} % der Gemeinden.',
    whyH: 'Warum jede Adresse in {G} anders ist', whyP: 'Die Werte oben gelten für das Ortszentrum. Schon wenige hundert Meter weiter können Hang, Nachbarhaus oder Hauptstrasse alles ändern: Eine Wohnung am Nordhang verliert im Winter Stunden an Sonne, eine Parzelle an der Kantonsstrasse ist deutlich lauter. Der Lagebericht rechnet für Ihre Adresse und Ihr Stockwerk die Sonne an jedem Tag des Jahres, Lärm, Anbindung, Strahlung, Naturgefahren und geplante Projekte.',
    cta: 'Lagebericht für eine Adresse in {G}', ctaB: 'Bericht bestellen · CHF {P}', check: 'Gratis Lage-Check', nearH: 'Gemeinden in der Nähe', srcH: 'Quellen', src: 'MeteoSchweiz (Klimamessnetz NBCN, Norm 1991–2020), swisstopo (swissNAMES3D, swissALTI3D), BAFU (sonBASE, Gefährdungszonen), ARE (ÖV-Güteklassen, Verkehrsmodell), BAG (Radonkarte), BFE (Solarenergie, Anlagen über 36 kV). Stand {D}.',
    intro: { sunny: '{G} gehört zu den sonnigeren Gemeinden der Schweiz', avg: '{G} liegt bei der Sonnenscheindauer im Schweizer Mittelfeld', dull: '{G} liegt in einer Region mit eher wenig Sonnenschein', high: 'auf {A} m ü. M.', mid: 'auf {A} m ü. M.', ptGood: 'Das Ortszentrum ist mit dem ÖV sehr gut erschlossen (Klasse {P}).', ptMid: 'Das Ortszentrum hat ÖV-Güteklasse {P}.', ptNone: 'Am Ortszentrum besteht keine ÖV-Güteklasse; ohne Auto ist man eingeschränkt.', quiet: 'Am Ortszentrum ist es mit {R} dB Strassenlärm am Tag ruhig.', loud: 'Am Ortszentrum misst das Lärmmodell {R} dB am Tag, über dem Planungswert für Wohnzonen.', medium: 'Der Strassenlärm am Ortszentrum liegt bei {R} dB am Tag.' },
    dec: 'Dez',
  },
  fr: {
    base: 'gemeinden', hubT: 'Situation de toutes les communes suisses: soleil, bruit, TP et dangers naturels', hubD: "Heures d'ensoleillement, bruit routier, classe de desserte TP, radon et zone sismique pour les {N} communes de Suisse, selon les données de la Confédération.",
    hubH: 'La situation dans toutes les communes suisses', hubP: "Indicateurs au centre de chaque commune, issus des géodonnées de la Confédération. Pour une adresse précise, le rapport de situation calcule exactement soleil, bruit et dangers.",
    ktT: 'Communes du canton de {K}: situation, soleil et bruit', ktD: "Les {N} communes du canton de {K} avec heures d'ensoleillement, bruit, desserte TP et radon au centre de la localité.", ktH: 'Communes du canton de {K}', cantons: 'Cantons', search: 'Rechercher une commune …', munis: 'communes',
    title: "Situation à {G}: heures d'ensoleillement, bruit, TP et dangers naturels", desc: "{G} ({KT}): {S} heures de soleil par an, classe de desserte TP {P}, radon {R} et zone sismique {Q} au centre. Données de la Confédération, état {D}.",
    h1: 'Situation à {G}', crumbs: 'Communes', kanton: 'Canton de {K}', atCenter: 'Valeurs au centre de la localité ({LAT}, {LON}, {A} m d’alt.).',
    kSun: 'Ensoleillement par an', kSunS: 'site dégagé, station {ST}', kWin: 'Soleil en décembre', kWinS: 'heures, site dégagé', kAlt: 'Altitude du centre', kAltS: "m d'altitude",
    kPt: 'Classe de desserte TP', kPtS: 'au centre, A très bonne à D faible', kPtNone: 'aucune', kRoad: 'Bruit routier jour', kRoadS: 'au centre', kQuiet: 'moins de 40 dB',
    kRadon: 'Radon', kRadonS: 'probabilité de plus de 300 Bq/m³', kQuake: 'Zone sismique', kQuakeS: 'SIA 261, 1a faible à 3b élevé', kSolar: 'Rendement solaire toit', kSolarS: 'kWh/m² par an, 30° sud',
    kCar: 'Voiture vers les centres', kCarS: 'minutes, modèle de transport fédéral', kPtMin: 'TP vers les centres', kPtMinS: 'minutes', kPow: 'Haute tension la plus proche', kPowS: 'à vol d’oiseau depuis le centre',
    far: 'La station se trouve à {KM} km et {DH} m plus {UD} que le centre; les valeurs ne sont transposables que grossièrement.', up: 'haut', down: 'bas', chartH: 'Ensoleillement par mois', chartP: "Durée d'ensoleillement mesurée à la station {ST} ({KM} km, {SA} m d'alt.), moyenne 1991–2020. Les montagnes, bâtiments et arbres réduisent ces valeurs à une adresse donnée, en hiver souvent de plusieurs heures.",
    cmpSunL: 'Moins ensoleillée que {X} % des communes suisses (selon la station la plus proche).', cmpAltL: 'Plus basse que {X} % des communes.', cmpPtL: 'Desserte TP au centre plus faible que dans {X} % des communes.', cmpCarL: 'En voiture, plus loin d’un grand centre que {X} % des communes.', cmpH: 'En comparaison', cmpSun: 'Plus ensoleillée que {X} % des communes suisses (selon la station la plus proche).', cmpAlt: 'Plus haute que {X} % des communes.', cmpPt: 'Desserte TP au centre meilleure que dans {X} % des communes.', cmpCar: 'En voiture, plus rapidement dans un grand centre que {X} % des communes.',
    whyH: 'Pourquoi chaque adresse à {G} est différente', whyP: "Les valeurs ci-dessus valent pour le centre de la localité. Quelques centaines de mètres plus loin, une pente, un voisin ou une route principale peuvent tout changer: un appartement sur un versant nord perd des heures de soleil en hiver, une parcelle au bord d'une route cantonale est nettement plus bruyante. Le rapport de situation calcule pour votre adresse et votre étage le soleil chaque jour de l'année, le bruit, la desserte, le rayonnement, les dangers naturels et les projets prévus.",
    cta: 'Rapport de situation pour une adresse à {G}', ctaB: 'Commander · CHF {P}', check: 'Lage-Check gratuit', nearH: 'Communes voisines', srcH: 'Sources', src: 'MétéoSuisse (réseau NBCN, norme 1991–2020), swisstopo (swissNAMES3D, swissALTI3D), OFEV (sonBASE, zones de danger), ARE (classes de desserte, modèle de transport), OFSP (carte du radon), OFEN (énergie solaire, installations de plus de 36 kV). État {D}.',
    intro: { sunny: '{G} fait partie des communes les plus ensoleillées de Suisse', avg: "{G} se situe dans la moyenne suisse pour l'ensoleillement", dull: '{G} se trouve dans une région plutôt peu ensoleillée', high: "à {A} m d'altitude", mid: "à {A} m d'altitude", ptGood: 'Le centre est très bien desservi par les transports publics (classe {P}).', ptMid: 'Le centre a la classe de desserte TP {P}.', ptNone: "Le centre n'a pas de classe de desserte TP; sans voiture, on est limité.", quiet: 'Au centre, le bruit routier de jour est faible avec {R} dB.', loud: 'Au centre, le modèle indique {R} dB de jour, au-dessus de la valeur de planification pour les zones d’habitation.', medium: 'Le bruit routier au centre est de {R} dB de jour.' },
    dec: 'déc.',
  },
  it: {
    base: 'gemeinden', hubT: 'Posizione di tutti i Comuni svizzeri: sole, rumore, TP e pericoli naturali', hubD: 'Ore di sole, rumore stradale, classe di qualità TP, radon e zona sismica per tutti i {N} Comuni della Svizzera, dai dati della Confederazione.',
    hubH: 'La posizione in tutti i Comuni svizzeri', hubP: 'Indicatori al centro di ogni Comune dai geodati della Confederazione. Per un singolo indirizzo, il rapporto calcola con precisione sole, rumore e pericoli.',
    ktT: 'Comuni del Cantone {K}: posizione, sole e rumore', ktD: 'Tutti i {N} Comuni del Cantone {K} con ore di sole, rumore, classe TP e radon al centro.', ktH: 'Comuni del Cantone {K}', cantons: 'Cantoni', search: 'Cerca un Comune …', munis: 'Comuni',
    title: 'Posizione a {G}: ore di sole, rumore, TP e pericoli naturali', desc: '{G} ({KT}): {S} ore di sole all’anno, classe di qualità TP {P}, radon {R} e zona sismica {Q} al centro. Dati della Confederazione, stato {D}.',
    h1: 'Posizione a {G}', crumbs: 'Comuni', kanton: 'Cantone {K}', atCenter: 'Valori al centro del paese ({LAT}, {LON}, {A} m s.l.m.).',
    kSun: 'Soleggiamento all’anno', kSunS: 'sito libero, stazione {ST}', kWin: 'Sole in dicembre', kWinS: 'ore, sito libero', kAlt: 'Altitudine del centro', kAltS: 'm s.l.m.',
    kPt: 'Classe di qualità TP', kPtS: 'al centro, da A molto buona a D bassa', kPtNone: 'nessuna', kRoad: 'Rumore stradale giorno', kRoadS: 'al centro', kQuiet: 'meno di 40 dB',
    kRadon: 'Radon', kRadonS: 'probabilità oltre 300 Bq/m³', kQuake: 'Zona sismica', kQuakeS: 'SIA 261, da 1a bassa a 3b alta', kSolar: 'Resa solare tetto', kSolarS: 'kWh/m² all’anno, 30° sud',
    kCar: 'Auto verso i centri', kCarS: 'minuti, modello del traffico federale', kPtMin: 'TP verso i centri', kPtMinS: 'minuti', kPow: 'Alta tensione più vicina', kPowS: 'in linea d’aria dal centro',
    far: 'La stazione si trova a {KM} km e {DH} m più {UD} del centro; i valori sono trasferibili solo approssimativamente.', up: 'in alto', down: 'in basso', chartH: 'Soleggiamento per mese', chartP: 'Durata del soleggiamento misurata alla stazione {ST} ({KM} km, {SA} m s.l.m.), media 1991–2020. Montagne, edifici e alberi riducono questi valori a un dato indirizzo, in inverno spesso di ore.',
    cmpSunL: 'Meno soleggiato del {X} % dei Comuni svizzeri (secondo la stazione più vicina).', cmpAltL: 'Più in basso del {X} % dei Comuni.', cmpPtL: 'Collegamento TP al centro più debole che nel {X} % dei Comuni.', cmpCarL: 'In auto più lontano da un grande centro del {X} % dei Comuni.', cmpH: 'A confronto', cmpSun: 'Più soleggiato del {X} % dei Comuni svizzeri (secondo la stazione più vicina).', cmpAlt: 'Più in alto del {X} % dei Comuni.', cmpPt: 'Collegamento TP al centro migliore che nel {X} % dei Comuni.', cmpCar: 'In auto più rapidamente in un grande centro del {X} % dei Comuni.',
    whyH: 'Perché ogni indirizzo a {G} è diverso', whyP: 'I valori sopra valgono per il centro del paese. Già poche centinaia di metri più in là un pendio, un edificio vicino o una strada principale possono cambiare tutto: un appartamento su un versante nord perde ore di sole in inverno, una particella lungo una strada cantonale è nettamente più rumorosa. Il rapporto calcola per il Suo indirizzo e il Suo piano il sole di ogni giorno dell’anno, il rumore, i collegamenti, le radiazioni, i pericoli naturali e i progetti previsti.',
    cta: 'Rapporto sulla posizione per un indirizzo a {G}', ctaB: 'Ordinare · CHF {P}', check: 'Lage-Check gratuito', nearH: 'Comuni vicini', srcH: 'Fonti', src: 'MeteoSvizzera (rete NBCN, norma 1991–2020), swisstopo (swissNAMES3D, swissALTI3D), UFAM (sonBASE, zone di pericolo), ARE (classi di qualità TP, modello del traffico), UFSP (carta del radon), UFE (energia solare, impianti oltre 36 kV). Stato {D}.',
    intro: { sunny: '{G} è tra i Comuni più soleggiati della Svizzera', avg: '{G} si situa nella media svizzera per il soleggiamento', dull: '{G} si trova in una regione piuttosto poco soleggiata', high: 'a {A} m s.l.m.', mid: 'a {A} m s.l.m.', ptGood: 'Il centro è servito molto bene dai trasporti pubblici (classe {P}).', ptMid: 'Il centro ha la classe di qualità TP {P}.', ptNone: 'Il centro non ha una classe di qualità TP; senza auto si è limitati.', quiet: 'Al centro il rumore stradale diurno è basso, {R} dB.', loud: 'Al centro il modello indica {R} dB di giorno, sopra il valore di pianificazione per le zone residenziali.', medium: 'Il rumore stradale al centro è di {R} dB di giorno.' },
    dec: 'dic',
  },
  en: {
    base: 'gemeinden', hubT: 'Location data for every Swiss municipality: sun, noise, transport and hazards', hubD: 'Sunshine hours, road noise, public transport class, radon and seismic zone for all {N} Swiss municipalities, from federal data.',
    hubH: 'Location data for every Swiss municipality', hubP: 'Indicators at the centre of each municipality from federal geodata. For a single address, the location report calculates sun, noise and hazards precisely.',
    ktT: 'Municipalities in the canton of {K}: location, sun and noise', ktD: 'All {N} municipalities in the canton of {K} with sunshine hours, noise, public transport class and radon at the centre.', ktH: 'Municipalities in the canton of {K}', cantons: 'Cantons', search: 'Find a municipality …', munis: 'municipalities',
    title: 'Living in {G}: sunshine hours, noise, transport and natural hazards', desc: '{G} ({KT}): {S} hours of sunshine per year, public transport class {P}, radon {R} and seismic zone {Q} at the centre. Federal data, as of {D}.',
    h1: 'Location: {G}', crumbs: 'Municipalities', kanton: 'Canton of {K}', atCenter: 'Values at the village centre ({LAT}, {LON}, {A} m a.s.l.).',
    kSun: 'Sunshine per year', kSunS: 'open site, station {ST}', kWin: 'Sun in December', kWinS: 'hours, open site', kAlt: 'Elevation of centre', kAltS: 'm a.s.l.',
    kPt: 'Public transport class', kPtS: 'at the centre, A very good to D low', kPtNone: 'none', kRoad: 'Road noise by day', kRoadS: 'at the centre', kQuiet: 'below 40 dB',
    kRadon: 'Radon', kRadonS: 'probability above 300 Bq/m³', kQuake: 'Seismic zone', kQuakeS: 'SIA 261, 1a low to 3b high', kSolar: 'Solar yield, roof', kSolarS: 'kWh/m² per year, 30° south',
    kCar: 'Car to the centres', kCarS: 'minutes, federal transport model', kPtMin: 'Public transport to the centres', kPtMinS: 'minutes', kPow: 'Nearest high voltage', kPowS: 'straight line from the centre',
    far: 'The station is {KM} km away and {DH} m {UD} than the centre; the values transfer only roughly.', up: 'higher', down: 'lower', chartH: 'Sunshine by month', chartP: 'Measured sunshine duration at station {ST} ({KM} km, {SA} m a.s.l.), average 1991–2020. Mountains, buildings and trees reduce these values at a given address, in winter often by hours.',
    cmpSunL: 'Less sunshine than {X} % of Swiss municipalities (based on the nearest station).', cmpAltL: 'Lower than {X} % of municipalities.', cmpPtL: 'Public transport at the centre weaker than in {X} % of municipalities.', cmpCarL: 'Further from a major centre by car than {X} % of municipalities.', cmpH: 'By comparison', cmpSun: 'Sunnier than {X} % of Swiss municipalities (based on the nearest station).', cmpAlt: 'Higher than {X} % of municipalities.', cmpPt: 'Public transport at the centre better than in {X} % of municipalities.', cmpCar: 'Faster to a major centre by car than {X} % of municipalities.',
    whyH: 'Why every address in {G} is different', whyP: 'The values above apply to the village centre. A few hundred metres away, a slope, a neighbouring building or a main road can change everything: a flat on a north-facing slope loses hours of sun in winter, a plot on a cantonal road is much louder. The location report calculates for your address and floor the sun on every day of the year, noise, transport, radiation, natural hazards and planned projects.',
    cta: 'Location report for an address in {G}', ctaB: 'Order report · CHF {P}', check: 'Free location check', nearH: 'Nearby municipalities', srcH: 'Sources', src: 'MeteoSwiss (NBCN climate network, norm 1991–2020), swisstopo (swissNAMES3D, swissALTI3D), FOEN (sonBASE, hazard zones), ARE (public transport classes, transport model), FOPH (radon map), SFOE (solar energy, installations above 36 kV). As of {D}.',
    intro: { sunny: '{G} is one of the sunnier municipalities in Switzerland', avg: '{G} is about average in Switzerland for sunshine', dull: '{G} lies in a region with relatively little sunshine', high: 'at {A} m above sea level', mid: 'at {A} m above sea level', ptGood: 'The centre is very well served by public transport (class {P}).', ptMid: 'The centre has public transport class {P}.', ptNone: 'The centre has no public transport class; without a car you are limited.', quiet: 'At the centre, daytime road noise is low at {R} dB.', loud: 'At the centre the noise model shows {R} dB by day, above the planning value for residential zones.', medium: 'Road noise at the centre is {R} dB by day.' },
    dec: 'Dec',
  },
};
const MON = { de: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'], fr: ['jan', 'fév', 'mar', 'avr', 'mai', 'jun', 'jul', 'aoû', 'sep', 'oct', 'nov', 'déc'],
  it: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const slugify = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (v, l) => v == null ? '–' : Math.round(v).toLocaleString(l === 'de' ? 'de-CH' : l === 'fr' ? 'fr-CH' : l === 'it' ? 'it-CH' : 'en-GB');

let DATA = null;
function load() {
  if (DATA) return DATA;
  let raw; try { raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { DATA = { list: [], updated: null }; return DATA; }
  const list = Object.values(raw.items).filter(g => g.m && g.c).map(g => ({ ...g, base: g.name.replace(/\s*\([A-Z]{2}\)$/, ''), slug: `${slugify(g.name)}-${g.kt.toLowerCase()}` }));
  // Rangfolgen fuer den Vergleich
  const pct = (key, hiGood = true) => { const v = list.map(key).filter(x => x != null).sort((a, b) => a - b);
    for (const g of list) { const x = key(g); g.rank = g.rank || {}; g.rank[key.name] = x == null ? null : Math.round(100 * (hiGood ? v.filter(y => y < x).length : v.filter(y => y > x).length) / v.length); } };
  const sun = g => g.m.sun?.year ?? null, alt = g => g.m.alt, pt = g => ({ A: 4, B: 3, C: 2, D: 1 }[g.m.pt] ?? 0), car = g => g.m.carMin;
  pct(sun); pct(alt); pct(pt); pct(car, false);
  for (const g of list) g.near = list.filter(o => o !== g).map(o => [o, Math.hypot(o.c.E - g.c.E, o.c.N - g.c.N)]).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([o, d]) => [o, d]);
  DATA = { list, updated: raw.updated, bySlug: new Map(list.map(g => [g.slug, g])) };
  return DATA;
}

function chart(g, l) {
  const m = g.m.sun?.month; if (!m) return '';
  const W = 640, H = 220, pad = 30, bw = (W - pad * 2) / 12, mx = Math.max(260, ...m);
  const bars = m.map((v, i) => { const h = (H - 54) * v / mx, x = pad + i * bw + 5, y = H - 30 - h;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 10).toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="${i === 11 || i < 2 ? 'w' : ''}"/><text x="${(x + (bw - 10) / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" class="v">${v}</text><text x="${(x + (bw - 10) / 2).toFixed(1)}" y="${H - 12}" class="m">${MON[l][i]}</text>`; }).join('');
  return `<svg class="gchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T[l].chartH)}"><line x1="${pad}" x2="${W - pad}" y1="${H - 30}" y2="${H - 30}" class="ax"/>${bars}</svg>`;
}

function intro(g, l) {
  const t = T[l].intro, v = { G: esc(g.base), A: num(g.m.alt, l), P: g.m.pt, R: g.m.road != null ? Math.round(g.m.road) : '' };
  const s = g.rank.sun == null ? null : g.rank.sun >= 66 ? 'sunny' : g.rank.sun >= 33 ? 'avg' : 'dull';
  const parts = [];
  if (s) parts.push((fill(t[s], v) + (g.m.alt != null ? ' ' + fill(t.mid, v) : '') + '.').replace(/\.\.$/, '.'));
  parts.push(g.m.pt === 'A' || g.m.pt === 'B' ? fill(t.ptGood, v) : g.m.pt ? fill(t.ptMid, v) : t.ptNone);
  if (g.m.road != null) parts.push(fill(g.m.road < 45 ? t.quiet : g.m.road > 55 ? t.loud : t.medium, v));
  return parts.join(' ');
}

const tile = (l, v, s) => `<div class="gt"><span class="l">${esc(l)}</span><b>${v}</b><small>${esc(s)}</small></div>`;

function page(g, l, ctx) {
  const t = T[l], L = ctx.prefix(l), G = `${g.base} (${g.kt})`, D = ctx.updated(DATA.updated, l), P = ctx.price;
  const m = g.m, sunY = m.sun?.year;
  const tiles = [
    m.sun && tile(t.kSun, `${num(sunY, l)} h`, fill(t.kSunS, { ST: m.sun.st })),
    m.sun && tile(t.kWin, `${m.sun.month[11]} h`, t.kWinS),
    tile(t.kPt, m.pt || t.kPtNone, t.kPtS),
    tile(t.kRoad, m.road == null || m.road < 40 ? t.kQuiet : `${Math.round(m.road)} dB`, t.kRoadS),
    tile(t.kRadon, m.radon == null ? '–' : `${m.radon} %`, t.kRadonS),
    tile(t.kQuake, m.quake || '–', t.kQuakeS),
    m.solar && tile(t.kSolar, num(m.solar, l), t.kSolarS),
    m.carMin != null && tile(t.kCar, `${m.carMin} min`, t.kCarS),
    m.ptMin != null && tile(t.kPtMin, `${m.ptMin} min`, t.kPtMinS),
    m.power != null && tile(t.kPow, m.power >= 1000 ? `${(m.power / 1000).toFixed(1)} km` : `${m.power} m`, t.kPowS),
  ].filter(Boolean).join('');
  // Vergleich: bei tiefem Rang umgekehrt formuliert (Anteil der Gemeinden, die besser liegen)
  const inv = (key, txt, hiTxt, cond = true) => { const x = g.rank[key]; if (x == null || !cond) return null; return x >= 50 ? fill(hiTxt, { X: x }) : fill(txt, { X: 100 - x }); };
  const cmp = [inv('sun', t.cmpSunL, t.cmpSun), inv('alt', t.cmpAltL, t.cmpAlt), inv('pt', t.cmpPtL, t.cmpPt, !!g.m.pt), inv('car', t.cmpCarL, t.cmpCar)].filter(Boolean);
  const dh = m.sun && m.alt != null ? m.alt - m.sun.stAlt : 0;
  const far = m.sun && (m.sun.km > 20 || Math.abs(dh) > 400) ? fill(t.far, { KM: m.sun.km, DH: num(Math.abs(dh), l), UD: dh < 0 ? t.up : t.down }) : '';
  const near = g.near.map(([o, d]) => `<a href="${L}/gemeinden/${o.slug}">${esc(o.base)} <small>${o.kt} · ${(d / 1000).toFixed(0)} km</small></a>`).join('');
  const body = `<article class="gwrap">
<nav class="crumbs" aria-label="${esc(ctx.tx(l, 'crumbs'))}"><a href="${L}/">${esc(ctx.tx(l, 'start'))}</a> › <a href="${L}/gemeinden">${esc(t.crumbs)}</a> › <a href="${L}/gemeinden/kanton-${g.kt.toLowerCase()}">${esc(fill(t.kanton, { K: ktName(g.kt, l) }))}</a></nav>
<h1>${esc(fill(t.h1, { G }))}</h1>
<p class="lead">${intro(g, l)}</p>
<p class="gnote">${esc(fill(t.atCenter, { LAT: g.c.lat.toFixed(4), LON: g.c.lon.toFixed(4), A: num(m.alt, l) }))}</p>
<div class="gtiles">${tiles}</div>
${m.sun ? `<section><h2>${esc(t.chartH)}</h2>${chart(g, l)}<p class="gnote">${esc(fill(t.chartP, { ST: m.sun.st, KM: m.sun.km, SA: num(m.sun.stAlt, l) }))}${far ? ' ' + esc(far) : ''}</p></section>` : ''}
${cmp.length ? `<section><h2>${esc(t.cmpH)}</h2><ul class="gcmp">${cmp.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
<aside class="cta"><h2>${esc(fill(t.whyH, { G: g.base }))}</h2><p>${esc(fill(t.whyP, { G: g.base }))}</p><p class="gbtn"><a class="btn" href="${L}/#bestellen">${esc(fill(t.ctaB, { P }))}</a> <a class="btn ghost" href="${L}/tools/lage-check">${esc(t.check)}</a></p></aside>
<section><h2>${esc(t.nearH)}</h2><div class="gnear">${near}</div></section>
<p class="gnote"><b>${esc(t.srcH)}:</b> ${esc(fill(t.src, { D }))}</p>
</article>`;
  return { title: fill(t.title, { G }),
    desc: fill(t.desc, { G: g.base, KT: g.kt, S: num(sunY, l), P: m.pt || t.kPtNone, R: m.radon == null ? '–' : `${m.radon} %`, Q: m.quake || '–', D }),
    body, schema: [ctx.crumbs(l, [[ctx.tx(l, 'start'), '/'], [t.crumbs, '/gemeinden'], [fill(t.kanton, { K: ktName(g.kt, l) }), `/gemeinden/kanton-${g.kt.toLowerCase()}`], [g.base, `/gemeinden/${g.slug}`]]),
      { '@type': 'Place', name: g.base, address: { '@type': 'PostalAddress', addressLocality: g.base, addressRegion: g.kt, addressCountry: 'CH' }, geo: { '@type': 'GeoCoordinates', latitude: +g.c.lat.toFixed(5), longitude: +g.c.lon.toFixed(5), elevation: m.alt } }] };
}

function cantonPage(k, l, ctx) {
  const t = T[l], L = ctx.prefix(l), list = DATA.list.filter(g => g.kt === k).sort((a, b) => a.base.localeCompare(b.base, 'de'));
  const K = ktName(k, l);
  const rows = list.map(g => `<tr><td><a href="${L}/gemeinden/${g.slug}">${esc(g.base)}</a></td><td>${num(g.m.sun?.year, l)}</td><td>${g.m.pt || '–'}</td><td>${g.m.road == null || g.m.road < 40 ? '&lt; 40' : Math.round(g.m.road)}</td><td>${g.m.radon ?? '–'}</td><td>${num(g.m.alt, l)}</td></tr>`).join('');
  const head = [t.crumbs, `${t.kSun} (h)`, t.kPt, `${t.kRoad} (dB)`, `${t.kRadon} (%)`, `${t.kAlt} (m)`];
  return { title: `${fill(t.ktT, { K })}`, desc: fill(t.ktD, { K, N: list.length }),
    body: `<section class="band"><nav class="crumbs" aria-label="${esc(ctx.tx(l, 'crumbs'))}"><a href="${L}/">${esc(ctx.tx(l, 'start'))}</a> › <a href="${L}/gemeinden">${esc(t.crumbs)}</a></nav><h1>${esc(fill(t.ktH, { K }))}</h1><p class="sub">${esc(fill(t.ktD, { K, N: list.length }))}</p>
<input class="gsearch" type="search" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" oninput="const q=this.value.toLowerCase();document.querySelectorAll('.gtable tbody tr').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q))">
<div class="gtable-wrap"><table class="gtable"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`,
    schema: [ctx.crumbs(l, [[ctx.tx(l, 'start'), '/'], [t.crumbs, '/gemeinden'], [K, `/gemeinden/kanton-${k.toLowerCase()}`]])] };
}

function hubPage(l, ctx) {
  const t = T[l], L = ctx.prefix(l), ks = Object.keys(KT).filter(k => DATA.list.some(g => g.kt === k));
  const all = DATA.list.slice().sort((a, b) => a.base.localeCompare(b.base, 'de'));
  return { title: t.hubT, desc: fill(t.hubD, { N: num(DATA.list.length, l) }),
    body: `<section class="band"><nav class="crumbs" aria-label="${esc(ctx.tx(l, 'crumbs'))}"><a href="${L}/">${esc(ctx.tx(l, 'start'))}</a> › ${esc(t.crumbs)}</nav><h1>${esc(t.hubH)}</h1><p class="sub">${esc(t.hubP)}</p>
<input class="gsearch" type="search" list="glist" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" onchange="const o=[...document.querySelectorAll('#glist option')].find(x=>x.value===this.value);if(o)location.href=o.dataset.u">
<datalist id="glist">${all.map(g => `<option value="${esc(g.base)} (${g.kt})" data-u="${L}/gemeinden/${g.slug}">`).join('')}</datalist>
<h2 style="margin-top:28px">${esc(t.cantons)}</h2><div class="gkt">${ks.map(k => `<a href="${L}/gemeinden/kanton-${k.toLowerCase()}"><b>${k}</b><span>${esc(ktName(k, l))}</span><small>${DATA.list.filter(g => g.kt === k).length} ${esc(t.munis)}</small></a>`).join('')}</div></section>`,
    schema: [ctx.crumbs(l, [[ctx.tx(l, 'start'), '/'], [t.crumbs, '/gemeinden']])] };
}

// Seiten registrieren: add(pfad, () => html)
function register(add, l, ctx) {
  load(); if (!DATA.list.length) return;
  add('/gemeinden', () => { const p = hubPage(l, ctx); return ctx.layout({ lang: l, pathname: '/gemeinden', ...p }); });
  for (const k of Object.keys(KT)) if (DATA.list.some(g => g.kt === k)) add(`/gemeinden/kanton-${k.toLowerCase()}`, () => { const p = cantonPage(k, l, ctx); return ctx.layout({ lang: l, pathname: `/gemeinden/kanton-${k.toLowerCase()}`, ...p }); });
  for (const g of DATA.list) add(`/gemeinden/${g.slug}`, () => { const p = page(g, l, ctx); return ctx.layout({ lang: l, pathname: `/gemeinden/${g.slug}`, ...p }); });
}
// Block fuer die Startseite: Gemeindesuche mit Verweis auf die Uebersicht
const HOME = { de: ['Wie ist die Lage in Ihrer Gemeinde?', 'Sonnenstunden, ÖV, Lärm und Radon am Ortszentrum aller {N} Schweizer Gemeinden.', 'Alle Gemeinden ansehen'],
  fr: ['Quelle est la situation dans votre commune?', 'Heures de soleil, TP, bruit et radon au centre des {N} communes suisses.', 'Voir toutes les communes'],
  it: ['Com’è la posizione nel Suo Comune?', 'Ore di sole, TP, rumore e radon al centro di tutti i {N} Comuni svizzeri.', 'Vedere tutti i Comuni'],
  en: ['What is the location like in your municipality?', 'Sunshine hours, public transport, noise and radon at the centre of all {N} Swiss municipalities.', 'See all municipalities'] };
function homeBlock(l, L) {
  load(); if (!DATA.list.length) return '';
  const [h, p, b] = HOME[l];
  return `<section class="band" id="gemeinden"><h2>${esc(h)}</h2><p class="sub">${esc(p.replace('{N}', num(DATA.list.length, l)))}</p>
<input class="gsearch" type="search" list="glist-home" placeholder="${esc(T[l].search)}" aria-label="${esc(T[l].search)}" onchange="const o=[...document.querySelectorAll('#glist-home option')].find(x=>x.value===this.value);if(o)location.href=o.dataset.u">
<datalist id="glist-home"></datalist>
<script>(()=>{const i=document.querySelector('#gemeinden .gsearch');let done=0;i.addEventListener('focus',async()=>{if(done++)return;try{const r=await fetch('/api/gemeinden?l=${l}');const a=await r.json();document.getElementById('glist-home').innerHTML=a.map(x=>'<option value="'+x[0].replace(/"/g,'&quot;')+'" data-u="'+x[1]+'">').join('')}catch(e){}})})();</script>
<p style="margin-top:14px"><a class="more" href="${L}/gemeinden">${esc(b)} →</a></p></section>\n`;
}
const count = () => load().list.length;
const searchList = l => { load(); const L = l === 'de' ? '' : '/' + l; return DATA.list.slice().sort((a, c) => a.base.localeCompare(c.base, 'de')).map(g => [`${g.base} (${g.kt})`, `${L}/gemeinden/${g.slug}`]); };
module.exports = { register, count, load, T, homeBlock, searchList };
