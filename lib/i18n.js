'use strict';
// Sprachen der Website. Deutsch liegt unter /, die anderen unter /fr, /it, /en.
// Seiteninhalte: content/<lang>/<name>.html (erzeugt mit scripts/i18n-seg.py), Rahmen und Metadaten hier.
const LANGS = ['de', 'fr', 'it', 'en'];
const META = {
  de: { html: 'de-CH', og: 'de_CH', name: 'Deutsch', locale: 'de-CH' },
  fr: { html: 'fr-CH', og: 'fr_CH', name: 'Français', locale: 'fr-CH' },
  it: { html: 'it-CH', og: 'it_CH', name: 'Italiano', locale: 'it-CH' },
  en: { html: 'en', og: 'en_GB', name: 'English', locale: 'en-GB' },
};
const prefix = l => (l === 'de' ? '' : `/${l}`);
const pick = (req) => { // Sprache aus Pfad oder Accept-Language
  const m = /^\/(fr|it|en)(\/|$)/.exec(req.path || ''); if (m) return m[1];
  return 'de';
};

const UI = {
  de: {
    skip: 'Zum Inhalt', home: 'Startseite', navMain: 'Hauptnavigation', tools: 'Gratis-Tools', knowledge: 'Wissen', business: 'Für Firmen', method: 'Methodik', order: 'Bericht bestellen',
    tagline: 'Standortberichte für jede Schweizer Adresse.', legal: 'Rechtliches', methodFull: 'Methodik und Datenquellen', terms: 'AGB', privacy: 'Datenschutz', imprint: 'Impressum',
    footNote: '{B} ist ein privates Angebot und steht in keiner Verbindung zu Bundesbehörden.', geoNote: 'Karten und Geodaten: © swisstopo und Bundesstellen (geo.admin.ch).',
    start: 'Start', crumbs: 'Brotkrumen', readMore: 'Weiterlesen →', open: 'Öffnen →', language: 'Sprache',
    toolsH1: 'Gratis-Tools für Kauf, Miete und Bau', toolsSub: 'Schnelle Antworten ohne Anmeldung. Für die vollständige Einordnung einer Adresse gibt es den Lagebericht.',
    ctaH: 'Die Zahlen für Ihre Adresse', ctaP: '{B} rechnet Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen und Naturgefahren für jede Schweizer Adresse. PDF in wenigen Minuten, CHF {P}.',
    reports: 'Berichte', choose: 'Wählen', perReport: 'pro Bericht', notFound: 'Diese Seite gibt es nicht. Hier ist die Startseite.',
    t: {
      home: ['Lagebericht für jede Schweizer Adresse: Sonnenstunden, Lärm, Bauprojekte – {B}', 'Lagebericht für Haus und Wohnung: Sonnenstunden und Sonneneinstrahlung, Lärm, Strahlung, Naturgefahren und geplante Bauprojekte, eingeordnet auf einer Seite. PDF in Minuten, CHF {P}.'],
      method: ['Methodik und Datenquellen – {B}', 'Wie der Standortbericht entsteht: Horizont aus swissALTI3D, Sonnenstand, Oberflächenmodell, Wetteranteil und alle Datenquellen des Bundes im Überblick.'],
      knowledge: ['Wissen: Lage, Sonnenstunden, Lärm und Bauprojekte – {B}', 'Praktische Anleitungen zu Besonnung, Lärm, Naturgefahren und Lage einer Immobilie in der Schweiz.'],
      business: ['{B} für Firmen: Standortberichte unter eigenem Logo, mit API', 'Für Makler, Banken, Schätzer und Versicherungen: Standortberichte unter eigenem Logo, Paketpreise ab CHF {MIN}, Sammelbestellung, API und Rohdaten.'],
      tools: ['Gratis-Tools für Immobilien und Lage – {B}', 'Gratis Lage-Check, Hypothekenrechner und Sonnenstand-Rechner für Kauf, Miete und Bau in der Schweiz.'],
      terms: ['Allgemeine Geschäftsbedingungen – {B}', 'AGB von Lagebild (HEMAPI AG): Leistung, Preise, Lieferung, Download-Link 30 Tage, Haftung, Nutzungsrechte.'],
      privacy: ['Datenschutzerklärung – {B}', 'Welche Daten Lagebild (HEMAPI AG) bearbeitet, wozu, wie lange und welche Rechte Sie haben.'],
      imprint: ['Impressum – {B}', 'Impressum: HEMAPI AG, Eichli 23, 6370 Stans, UID CHE-236.832.826.'],
      status: ['Ihr Bericht – {B}', 'Status und Download Ihres Berichts.'],
    },
    product: ['{B} Standortbericht', 'Standortbericht als PDF für eine Schweizer Adresse: Besonnung, Lärm, Anbindung, Quartier, Strahlungsquellen und Naturgefahren aus amtlichen Geodaten des Bundes.'],
  },
  fr: {
    skip: 'Aller au contenu', home: 'Accueil', navMain: 'Navigation principale', tools: 'Outils gratuits', knowledge: 'Guides', business: 'Entreprises', method: 'Méthode', order: 'Commander le rapport',
    tagline: 'Rapports de situation pour toute adresse en Suisse.', legal: 'Informations légales', methodFull: 'Méthode et sources des données', terms: 'CGV', privacy: 'Protection des données', imprint: 'Mentions légales',
    footNote: '{B} est une offre privée sans lien avec les autorités fédérales.', geoNote: 'Cartes et géodonnées : © swisstopo et offices fédéraux (geo.admin.ch).',
    start: 'Accueil', crumbs: "Fil d'Ariane", readMore: 'Lire la suite →', open: 'Ouvrir →', language: 'Langue',
    toolsH1: "Outils gratuits pour l'achat, la location et la construction", toolsSub: "Des réponses rapides sans inscription. Pour l'évaluation complète d'une adresse, il y a le rapport de situation.",
    ctaH: 'Les chiffres pour votre adresse', ctaP: "{B} calcule l'ensoleillement, le bruit, la desserte, le quartier, les sources de rayonnement et les dangers naturels pour toute adresse en Suisse. PDF en quelques minutes, CHF {P}.",
    reports: 'rapports', choose: 'Choisir', perReport: 'par rapport', notFound: "Cette page n'existe pas. Voici la page d'accueil.",
    t: {
      home: ["Rapport de situation pour toute adresse en Suisse : heures d'ensoleillement, bruit, projets de construction – {B}", "Rapport de situation pour maison et appartement : heures d'ensoleillement et rayonnement solaire, bruit, rayonnement, dangers naturels et projets de construction, évalués sur une seule page. PDF en quelques minutes, CHF {P}."],
      method: ['Méthode et sources des données – {B}', "Comment le rapport est calculé : horizon issu de swissALTI3D, position du soleil, modèle de surface, part météorologique et toutes les sources de données fédérales."],
      knowledge: ["Guides : situation, heures d'ensoleillement, bruit et projets de construction – {B}", "Guides pratiques sur l'ensoleillement, le bruit, les dangers naturels et la situation d'un bien immobilier en Suisse."],
      business: ['{B} pour les entreprises : rapports de situation sous votre logo, avec API', 'Pour courtiers, banques, experts et assurances : rapports sous votre propre logo, forfaits dès CHF {MIN} par rapport, commandes groupées, API et données brutes.'],
      tools: ['Outils gratuits pour l’immobilier et la situation – {B}', "Check de situation gratuit, calculateur hypothécaire et calculateur de position du soleil pour l'achat, la location et la construction en Suisse."],
      terms: ['Conditions générales de vente – {B}', 'CGV de Lagebild (HEMAPI AG) : prestation, prix, livraison, lien de téléchargement 30 jours, responsabilité, droits d’utilisation.'],
      privacy: ['Déclaration de protection des données – {B}', 'Quelles données Lagebild (HEMAPI AG) traite, dans quel but, pendant combien de temps et quels sont vos droits.'],
      imprint: ['Mentions légales – {B}', 'Mentions légales : HEMAPI AG, Eichli 23, 6370 Stans, IDE CHE-236.832.826.'],
      status: ['Votre rapport – {B}', 'Statut et téléchargement de votre rapport.'],
    },
    product: ['Rapport de situation {B}', "Rapport de situation en PDF pour une adresse en Suisse : ensoleillement, bruit, desserte, quartier, sources de rayonnement et dangers naturels issus des géodonnées officielles de la Confédération."],
  },
  it: {
    skip: 'Vai al contenuto', home: 'Pagina iniziale', navMain: 'Navigazione principale', tools: 'Strumenti gratuiti', knowledge: 'Guide', business: 'Per aziende', method: 'Metodo', order: 'Ordina il rapporto',
    tagline: 'Rapporti sulla posizione per ogni indirizzo in Svizzera.', legal: 'Note legali', methodFull: 'Metodo e fonti dei dati', terms: 'CG', privacy: 'Protezione dei dati', imprint: 'Colophon',
    footNote: '{B} è un servizio privato e non è legato alle autorità federali.', geoNote: 'Carte e geodati: © swisstopo e uffici federali (geo.admin.ch).',
    start: 'Inizio', crumbs: 'Percorso', readMore: 'Continua a leggere →', open: 'Apri →', language: 'Lingua',
    toolsH1: 'Strumenti gratuiti per acquisto, affitto e costruzione', toolsSub: "Risposte rapide senza registrazione. Per la valutazione completa di un indirizzo c'è il rapporto sulla posizione.",
    ctaH: 'I dati per il vostro indirizzo', ctaP: "{B} calcola soleggiamento, rumore, collegamenti, quartiere, fonti di radiazioni e pericoli naturali per ogni indirizzo in Svizzera. PDF in pochi minuti, CHF {P}.",
    reports: 'rapporti', choose: 'Scegli', perReport: 'per rapporto', notFound: 'Questa pagina non esiste. Ecco la pagina iniziale.',
    t: {
      home: ['Rapporto sulla posizione per ogni indirizzo in Svizzera: ore di sole, rumore, progetti edilizi – {B}', 'Rapporto sulla posizione per casa e appartamento: ore di sole e irraggiamento, rumore, radiazioni, pericoli naturali e progetti edilizi, valutati su una pagina. PDF in pochi minuti, CHF {P}.'],
      method: ['Metodo e fonti dei dati – {B}', "Come nasce il rapporto: orizzonte da swissALTI3D, posizione del sole, modello di superficie, quota meteorologica e tutte le fonti di dati della Confederazione."],
      knowledge: ['Guide: posizione, ore di sole, rumore e progetti edilizi – {B}', "Guide pratiche su soleggiamento, rumore, pericoli naturali e posizione di un immobile in Svizzera."],
      business: ['{B} per aziende: rapporti con il proprio logo, con API', 'Per agenti immobiliari, banche, periti e assicurazioni: rapporti con il proprio logo, pacchetti da CHF {MIN} per rapporto, ordini multipli, API e dati grezzi.'],
      tools: ['Strumenti gratuiti per immobili e posizione – {B}', 'Check della posizione gratuito, calcolatore ipotecario e calcolatore della posizione del sole per acquisto, affitto e costruzione in Svizzera.'],
      terms: ['Condizioni generali – {B}', 'CG di Lagebild (HEMAPI AG): prestazione, prezzi, consegna, link di download 30 giorni, responsabilità, diritti d’uso.'],
      privacy: ['Informativa sulla protezione dei dati – {B}', 'Quali dati tratta Lagebild (HEMAPI AG), a quale scopo, per quanto tempo e quali sono i vostri diritti.'],
      imprint: ['Colophon – {B}', 'Colophon: HEMAPI AG, Eichli 23, 6370 Stans, IDI CHE-236.832.826.'],
      status: ['Il vostro rapporto – {B}', 'Stato e download del vostro rapporto.'],
    },
    product: ['Rapporto sulla posizione {B}', "Rapporto in PDF per un indirizzo in Svizzera: soleggiamento, rumore, collegamenti, quartiere, fonti di radiazioni e pericoli naturali dai geodati ufficiali della Confederazione."],
  },
  en: {
    skip: 'Skip to content', home: 'Home', navMain: 'Main navigation', tools: 'Free tools', knowledge: 'Guides', business: 'For businesses', method: 'Method', order: 'Order report',
    tagline: 'Location reports for every Swiss address.', legal: 'Legal', methodFull: 'Method and data sources', terms: 'Terms', privacy: 'Privacy', imprint: 'Imprint',
    footNote: '{B} is a private service and is not affiliated with federal authorities.', geoNote: 'Maps and geodata: © swisstopo and federal offices (geo.admin.ch).',
    start: 'Home', crumbs: 'Breadcrumb', readMore: 'Read more →', open: 'Open →', language: 'Language',
    toolsH1: 'Free tools for buying, renting and building', toolsSub: 'Quick answers without sign-up. For a complete assessment of an address, there is the location report.',
    ctaH: 'The figures for your address', ctaP: '{B} calculates sunlight, noise, transport links, neighbourhood, radiation sources and natural hazards for any Swiss address. PDF within minutes, CHF {P}.',
    reports: 'reports', choose: 'Choose', perReport: 'per report', notFound: 'This page does not exist. Here is the home page.',
    t: {
      home: ['Location report for any Swiss address: sunshine hours, noise, building projects – {B}', 'Location report for houses and flats: sunshine hours and solar radiation, noise, radiation, natural hazards and planned building projects, assessed on a single page. PDF within minutes, CHF {P}.'],
      method: ['Method and data sources – {B}', 'How the report is calculated: horizon from swissALTI3D, sun position, surface model, weather share and all federal data sources at a glance.'],
      knowledge: ['Guides: location, sunshine hours, noise and building projects – {B}', 'Practical guides on sunlight, noise, natural hazards and the location of a property in Switzerland.'],
      business: ['{B} for businesses: location reports under your own logo, with API', 'For estate agents, banks, valuers and insurers: reports under your own logo, packages from CHF {MIN} per report, bulk orders, API and raw data.'],
      tools: ['Free tools for property and location – {B}', 'Free location check, mortgage calculator and sun position calculator for buying, renting and building in Switzerland.'],
      terms: ['Terms and conditions – {B}', 'Terms of Lagebild (HEMAPI AG): service, prices, delivery, 30-day download link, liability, rights of use.'],
      privacy: ['Privacy policy – {B}', 'What data Lagebild (HEMAPI AG) processes, why, for how long and what your rights are.'],
      imprint: ['Imprint – {B}', 'Imprint: HEMAPI AG, Eichli 23, 6370 Stans, UID CHE-236.832.826.'],
      status: ['Your report – {B}', 'Status and download of your report.'],
    },
    product: ['{B} location report', 'Location report as a PDF for a Swiss address: sunlight, noise, transport links, neighbourhood, radiation sources and natural hazards from official federal geodata.'],
  },
};

// Gratis-Tools: [short, title, desc] je Sprache
const TOOLS_T = {
  '/tools/lage-check': {
    de: ['Lage-Check gratis', 'Lage-Check gratis: Lärm, ÖV, Radon und Hochspannung für jede Adresse', 'Gratis Lage-Check für jede Schweizer Adresse: Strassenlärm, ÖV-Güteklasse, Radon und Distanz zur nächsten Hochspannungsleitung in Sekunden.'],
    fr: ['Check de situation gratuit', 'Check de situation gratuit : bruit, transports publics, radon et haute tension pour toute adresse', "Check de situation gratuit pour toute adresse en Suisse : bruit routier, niveau de desserte TP, radon et distance à la ligne à haute tension la plus proche, en quelques secondes."],
    it: ['Check della posizione gratuito', 'Check della posizione gratuito: rumore, trasporti pubblici, radon e alta tensione per ogni indirizzo', "Check gratuito per ogni indirizzo in Svizzera: rumore stradale, classe di qualità dei trasporti pubblici, radon e distanza dalla linea ad alta tensione più vicina, in pochi secondi."],
    en: ['Free location check', 'Free location check: noise, public transport, radon and power lines for any address', 'Free location check for any Swiss address: road noise, public transport quality class, radon and distance to the nearest high-voltage line, in seconds.'],
  },
  '/tools/hypothekenrechner': {
    de: ['Hypothekenrechner', 'Hypothekenrechner Schweiz: Tragbarkeit und Eigenkapital berechnen', 'Hypothekenrechner: Tragbarkeit, Belehnung, harte Eigenmittel und Amortisation nach den Regeln der Schweizer Banken. Gratis und ohne Anmeldung.'],
    fr: ['Calculateur hypothécaire', 'Calculateur hypothécaire Suisse : calculer la capacité financière et les fonds propres', "Calculateur hypothécaire : capacité financière, taux d'avance, fonds propres durs et amortissement selon les règles des banques suisses. Gratuit et sans inscription."],
    it: ['Calcolatore ipotecario', 'Calcolatore ipotecario Svizzera: sostenibilità e capitale proprio', "Calcolatore ipotecario: sostenibilità, anticipo, fondi propri effettivi e ammortamento secondo le regole delle banche svizzere. Gratuito e senza registrazione."],
    en: ['Mortgage calculator', 'Swiss mortgage calculator: affordability and equity', 'Mortgage calculator: affordability, loan-to-value, hard equity and amortisation according to Swiss bank rules. Free and without sign-up.'],
  },
  '/tools/sonnenstand': {
    de: ['Sonnenstand-Rechner', 'Sonnenstand berechnen: Sonnenaufgang, Sonnenhöhe und Richtung für jede Adresse', 'Sonnenstand-Rechner für die Schweiz: Sonnenaufgang, Sonnenuntergang, Tageslänge, Sonnenhöhe und Himmelsrichtung für jede Adresse und jedes Datum.'],
    fr: ['Position du soleil', 'Calculer la position du soleil : lever, hauteur et direction pour toute adresse', 'Calculateur de position du soleil pour la Suisse : lever et coucher du soleil, durée du jour, hauteur et direction du soleil pour toute adresse et toute date.'],
    it: ['Posizione del sole', 'Calcolare la posizione del sole: alba, altezza e direzione per ogni indirizzo', 'Calcolatore della posizione del sole per la Svizzera: alba, tramonto, durata del giorno, altezza e direzione del sole per ogni indirizzo e ogni data.'],
    en: ['Sun position calculator', 'Sun position calculator: sunrise, sun height and direction for any address', 'Sun position calculator for Switzerland: sunrise, sunset, day length, sun height and compass direction for any address and date.'],
  },
};

// Ratgeber: [short, title, desc] je Sprache
const ART_T = {
  'lagebericht-immobilie': {
    fr: ['Rapport de situation immobilier', "Rapport de situation pour un bien immobilier : ce qu'il doit contenir et à quoi il sert", "Soleil, bruit, rayonnement, dangers naturels et projets planifiés : ce qu'un rapport de situation pour une maison ou un appartement doit contenir et quand il en vaut la peine."],
    it: ['Rapporto sulla posizione', 'Rapporto sulla posizione di un immobile: cosa deve contenere e a cosa serve', 'Sole, rumore, radiazioni, pericoli naturali e progetti pianificati: cosa deve contenere un rapporto sulla posizione per casa o appartamento e quando conviene.'],
    en: ['Property location report', 'Location report for a property: what it should contain and why you need it', 'Sunlight, noise, radiation, natural hazards and planned projects: what a location report for a house or flat should contain and when it is worth it.'],
  },
  'sonnenstunden-berechnen': {
    fr: ["Calculer les heures d'ensoleillement", "Calculer les heures d'ensoleillement d'une adresse : combien sont suffisantes ?", "Combien d'heures de soleil par an sont bonnes ? Comparaison avec un site dégagé, soleil d'hiver selon EN 17037 et méthode de calcul."],
    it: ['Calcolare le ore di sole', 'Calcolare le ore di sole di un indirizzo: quante sono buone?', "Quante ore di sole all'anno sono buone? Confronto con una posizione libera, sole invernale secondo EN 17037 e come si calcola il soleggiamento."],
    en: ['Calculating sunshine hours', 'Calculating the sunshine hours of an address: how many are good?', 'How many sunshine hours per year are good? Comparison with an open site, winter sun according to EN 17037 and how sunlight is calculated.'],
  },
  'sonneneinstrahlung-dach-solar': {
    fr: ['Rayonnement solaire du toit', "Rayonnement solaire et potentiel photovoltaïque : ce qu'un toit produit en Suisse", "Rayonnement solaire en kWh par m², orientation, inclinaison et ombrage : comment estimer le potentiel solaire d'un toit en Suisse."],
    it: ['Irraggiamento del tetto', 'Irraggiamento solare e potenziale fotovoltaico: cosa produce un tetto in Svizzera', 'Irraggiamento in kWh per m², orientamento, inclinazione e ombreggiamento: come stimare il potenziale solare di un tetto in Svizzera.'],
    en: ['Solar radiation on the roof', 'Solar radiation and solar potential: what a roof yields in Switzerland', 'Solar radiation in kWh per m², orientation, pitch and shading: how to estimate the solar potential of a roof in Switzerland.'],
  },
  'hochspannung-mobilfunk-grenzwerte': {
    fr: ['Haute tension et téléphonie mobile', 'Ligne à haute tension et antenne de téléphonie mobile à proximité : valeurs limites et distances', "Valeurs limites ORNI pour les lignes à haute tension et la téléphonie mobile en Suisse, distances typiques et où obtenir des valeurs contraignantes."],
    it: ['Alta tensione e telefonia mobile', 'Linea ad alta tensione e antenna di telefonia mobile vicine: valori limite e distanze', "Valori limite ORNI per linee ad alta tensione e telefonia mobile in Svizzera, distanze tipiche e dove ottenere valori vincolanti."],
    en: ['Power lines and mobile masts', 'Power line or mobile mast nearby: limits and distances', 'NIS ordinance limits for high-voltage lines and mobile networks in Switzerland, typical distances and where to get binding values.'],
  },
  'bauprojekte-nachbarschaft-pruefen': {
    fr: ['Vérifier les projets de construction', 'Vérifier les projets de construction dans le voisinage : plans sectoriels, extrait RDPPF et demandes de permis', "Comment savoir ce qui est prévu autour d'un bien : plans sectoriels de la Confédération, extrait RDPPF, demandes de permis de construire et aménagement local."],
    it: ['Verificare i progetti edilizi', 'Verificare i progetti edilizi nel vicinato: piani settoriali, estratto RDPP e domande di costruzione', "Come scoprire cosa è pianificato intorno a un immobile: piani settoriali della Confederazione, estratto RDPP, domande di costruzione e pianificazione locale."],
    en: ['Checking building projects', 'Checking building projects in the neighbourhood: sectoral plans, PLR extract and planning applications', 'How to find out what is planned around a property: federal sectoral plans, PLR cadastre extract, planning applications and local zoning.'],
  },
  'hypothek-tragbarkeit-lage': {
    fr: ['Hypothèque et capacité financière', 'Hypothèque et capacité financière : comment calculent les banques suisses', "Fonds propres, fonds propres durs, taux théorique et capacité financière : les règles des banques suisses avec un exemple de calcul et un calculateur."],
    it: ['Ipoteca e sostenibilità', 'Ipoteca e sostenibilità: come calcolano le banche svizzere', 'Fondi propri, fondi propri effettivi, tasso teorico e sostenibilità: le regole delle banche svizzere con esempio di calcolo e calcolatore.'],
    en: ['Mortgage and affordability', 'Mortgage and affordability: how Swiss banks calculate', 'Equity, hard equity, imputed interest rate and affordability: the rules of Swiss banks with a worked example and calculator.'],
  },
  'besonnung-wohnung-pruefen': {
    fr: ["Vérifier l'ensoleillement", "Vérifier l'ensoleillement d'un appartement : heures de soleil, horizon et soleil d'hiver", "Combien d'heures de soleil a un appartement ? Comment vérifier l'ensoleillement, l'horizon et le soleil d'hiver selon EN 17037 avant d'acheter ou de louer."],
    it: ['Verificare il soleggiamento', 'Verificare il soleggiamento di un appartamento: ore di sole, orizzonte e sole invernale', "Quante ore di sole ha un appartamento? Come verificare soleggiamento, orizzonte e sole invernale secondo EN 17037 prima di acquistare o affittare."],
    en: ['Checking sunlight', 'Checking the sunlight of a flat: sunshine hours, horizon and winter sun', 'How many hours of sun does a flat get? How to check sunlight, horizon and winter sun according to EN 17037 before buying or renting.'],
  },
  'laermgrenzwerte-schweiz': {
    fr: ['Valeurs limites de bruit', "Valeurs limites de bruit en Suisse : valeur de planification, valeur limite d'immission, valeur d'alarme", "Les valeurs limites de l'ordonnance sur la protection contre le bruit pour les zones d'habitation en dB(A), leur signification et comment vérifier le bruit à une adresse."],
    it: ['Valori limite del rumore', "Valori limite del rumore in Svizzera: valore di pianificazione, valore limite d'immissione, valore d'allarme", "I valori limite dell'ordinanza contro l'inquinamento fonico per le zone residenziali in dB(A), cosa significano e come verificare il rumore a un indirizzo."],
    en: ['Noise limits', 'Noise limits in Switzerland: planning value, immission limit, alarm value', 'The limits of the Noise Abatement Ordinance for residential zones in dB(A), what they mean and how to check the noise at an address.'],
  },
  'naturgefahren-hauskauf': {
    fr: ['Vérifier les dangers naturels', "Vérifier les dangers naturels avant d'acheter : carte des dangers, radon, séismes", "Carte des dangers, coulées de boue, crues, radon et zone sismique : quelles cartes existent, ce que signifient les couleurs et à qui s'adresser."],
    it: ['Verificare i pericoli naturali', "Verificare i pericoli naturali prima dell'acquisto: carta dei pericoli, radon, terremoti", "Carta dei pericoli, colate detritiche, piene, radon e zona sismica: quali carte esistono, cosa significano i colori e a chi rivolgersi."],
    en: ['Checking natural hazards', 'Checking natural hazards before buying: hazard map, radon, earthquakes', 'Hazard map, debris flows, floods, radon and seismic zone: which maps exist, what the colours mean and whom to ask.'],
  },
  'checkliste-lage-immobilie': {
    fr: ['Check-list situation', "Check-list situation : 12 points à vérifier avant d'acheter ou de louer", "La situation ne se rénove pas. Douze points de contrôle, du soleil d'hiver au bruit, aux transports publics, à la zone à bâtir et aux dangers naturels."],
    it: ['Checklist posizione', "Checklist posizione: 12 punti da verificare prima di acquistare o affittare", "La posizione non si può ristrutturare. Dodici punti di controllo, dal sole invernale al rumore, ai trasporti pubblici, alla zona edificabile e ai pericoli naturali."],
    en: ['Location checklist', 'Location checklist: 12 points to check before buying or renting', 'You cannot renovate the location. Twelve checkpoints from winter sun to noise and public transport to building zone and natural hazards.'],
  },
};

const FAQ_T = {
  fr: [
    ["Qu'est-ce qu'un rapport de situation ?", "Un rapport de situation résume pour une adresse ce qui caractérise sa situation : heures d'ensoleillement, bruit, desserte, quartier, rayonnement, dangers naturels et projets planifiés à proximité. {B} le calcule automatiquement à partir des données officielles de la Confédération sous forme de PDF d'environ 35 pages ; la page 2 évalue sept thèmes avec un code couleur."],
    ["Combien d'heures de soleil sont bonnes ?", "Les stations de mesure dégagées du Plateau enregistrent environ 1500 à 1800 heures de soleil par an. Le rapport compare votre adresse à un site dégagé au même endroit : au-delà de 75 %, la situation est considérée comme ensoleillée, en dessous de 55 % plutôt ombragée."],
    ['Le rapport montre-t-il les projets de construction prévus ?', "Oui. Le chapitre 7 liste les projets des plans sectoriels de la Confédération dans les environs, les grands projets recensés dans la commune avec les consultations en cours et renvoie à l'extrait RDPPF officiel de la parcelle. Les demandes de permis privées ne sont publiées nulle part avant leur mise à l'enquête ; le rapport indique les bonnes questions à poser au service des constructions."],
    ["Comment l'ensoleillement d'une adresse est-il calculé ?", "L'horizon est déterminé dans 120 directions jusqu'à 50 km à partir du modèle altimétrique swissALTI3D. La position du soleil est calculée pour chaque jour de l'année toutes les 2 minutes. Les bâtiments et arbres dans un rayon de 100 m proviennent du modèle de surface swissSURFACE3D. La part météorologique provient des sommes mensuelles mesurées 1991–2020 de la station climatologique de MétéoSuisse la plus proche."],
    ['Pour quelles adresses le rapport est-il disponible ?', "Pour toute adresse du répertoire officiel des adresses de bâtiments de Suisse, du quartier urbain au hameau de montagne."],
    ["D'où proviennent les données ?", "De swisstopo, de l'Office fédéral de l'environnement, de l'Office fédéral de l'énergie, de l'OFCOM, de l'Office fédéral du développement territorial, de l'OFROU, de l'Office fédéral de la statistique, de l'Office fédéral de la santé publique et de l'IFSN, via les géoservices de geo.admin.ch."],
    ['Quelle est la précision du calcul du soleil ?', "Les heures du premier et du dernier rayon de soleil sont généralement exactes à quelques minutes près. Les arbres sont considérés comme opaques, les constructions prévues ne sont pas prises en compte et les montagnes au-delà de la frontière manquent dans le modèle altimétrique."],
    ['Le rapport remplace-t-il une expertise ou la carte des dangers ?', "Non. Il s'agit d'une estimation fondée sur des modèles, à titre d'information générale. Font foi la carte des dangers du canton, le plan de zones de la commune et l'avis de spécialistes."],
    ['Combien coûte le rapport et en combien de temps est-il disponible ?', "CHF {P} par adresse en paiement unique, sans compte ni abonnement. Le rapport est calculé directement après le paiement et disponible en PDF en quelques minutes."],
    ['Puis-je vérifier les chiffres ?', "Oui. Chaque rapport contient un protocole de données avec la valeur brute, le jeu de données et le lien vers la requête effectuée pour chaque indicateur. Rien n'est estimé : si une source ne fournit pas de valeur, le rapport l'indique."],
    ['Puis-je transmettre le rapport ?', "Oui, sans modification, à votre banque, à vos conseillers ou à vos partenaires contractuels pour le site concerné."],
  ],
  it: [
    ["Che cos'è un rapporto sulla posizione?", "Un rapporto sulla posizione riassume per un singolo indirizzo ciò che caratterizza la posizione: ore di sole, rumore, collegamenti, quartiere, radiazioni, pericoli naturali e progetti pianificati nei dintorni. {B} lo calcola automaticamente dai dati ufficiali della Confederazione come PDF di circa 35 pagine; la pagina 2 valuta sette temi con un semaforo."],
    ['Quante ore di sole sono buone?', "Le stazioni di misura libere dell'Altopiano registrano circa 1500–1800 ore di sole all'anno. Il rapporto confronta il vostro indirizzo con una posizione libera nello stesso luogo: oltre il 75 % è considerato soleggiato, sotto il 55 % piuttosto ombreggiato."],
    ['Il rapporto mostra i progetti edilizi pianificati?', "Sì. Il capitolo 7 elenca i progetti dei piani settoriali della Confederazione nei dintorni, i grandi progetti nel comune con le consultazioni in corso e rimanda all'estratto RDPP ufficiale del fondo. Le domande di costruzione private non sono pubblicate prima della pubblicazione ufficiale; il rapporto indica le domande giuste da porre all'ufficio tecnico."],
    ["Come si calcola il soleggiamento di un indirizzo?", "Dal modello altimetrico swissALTI3D si determina l'orizzonte in 120 direzioni fino a 50 km. Su di esso si calcola la posizione del sole per ogni giorno dell'anno ogni 2 minuti. Edifici e alberi nel raggio di 100 m provengono dal modello di superficie swissSURFACE3D. La quota meteorologica proviene dalle somme mensili misurate 1991–2020 della stazione climatologica di MeteoSvizzera più vicina."],
    ['Per quali indirizzi è disponibile il rapporto?', "Per ogni indirizzo del registro ufficiale degli indirizzi degli edifici della Svizzera, dal quartiere urbano al villaggio di montagna."],
    ['Da dove provengono i dati?', "Da swisstopo, dall'Ufficio federale dell'ambiente, dall'Ufficio federale dell'energia, dall'UFCOM, dall'Ufficio federale dello sviluppo territoriale, dall'USTRA, dall'Ufficio federale di statistica, dall'Ufficio federale della sanità pubblica e dall'IFSN, tramite i geoservizi di geo.admin.ch."],
    ['Quanto è preciso il calcolo del sole?', "Gli orari del primo e dell'ultimo sole sono di norma precisi a pochi minuti. Gli alberi sono considerati opachi, le costruzioni pianificate non sono incluse e le montagne oltre il confine mancano nel modello altimetrico."],
    ['Il rapporto sostituisce una perizia o la carta dei pericoli?', "No. È una stima basata su modelli a scopo informativo. Fanno stato la carta dei pericoli del cantone, il piano delle zone del comune e il parere di specialisti."],
    ['Quanto costa il rapporto e quanto tempo ci vuole?', "CHF {P} per indirizzo con pagamento unico, senza conto e senza abbonamento. Il rapporto è calcolato subito dopo il pagamento ed è disponibile in PDF in pochi minuti."],
    ['Posso verificare i dati?', "Sì. Ogni rapporto contiene un protocollo dei dati con valore grezzo, set di dati e link alla richiesta eseguita per ogni indicatore. Nulla è stimato: se una fonte non fornisce un valore, il rapporto lo indica."],
    ['Posso inoltrare il rapporto?', "Sì, senza modifiche, alla vostra banca, ai consulenti o ai partner contrattuali per il luogo in questione."],
  ],
  en: [
    ['What is a location report?', 'A location report summarises what defines the location of a single address: sunshine hours, noise, transport links, neighbourhood, radiation, natural hazards and planned projects nearby. {B} produces it automatically from official federal data as a PDF of about 35 pages; page 2 rates seven topics with a traffic-light system.'],
    ['How many sunshine hours are good?', 'Open measuring stations on the Swiss Plateau record about 1,500 to 1,800 hours of sunshine per year. The report compares your address with an open site at the same location: above 75 % counts as sunny, below 55 % as rather shady.'],
    ['Does the report show planned building projects?', 'Yes. Chapter 7 lists projects from the federal sectoral plans in the surrounding area, recorded major projects in the municipality with ongoing public consultations, and links to the official PLR cadastre extract for the plot. Private planning applications are not published anywhere before public notice; the report lists the right questions to ask the building authority.'],
    ['How is the sunlight of an address calculated?', 'The horizon is determined in 120 directions up to 50 km away from the swissALTI3D elevation model. The sun position is calculated for every day of the year at 2-minute intervals. Buildings and trees within 100 m come from the swissSURFACE3D surface model. The weather share is based on the measured monthly totals 1991–2020 of the nearest MeteoSwiss climate station.'],
    ['Which addresses are covered?', 'Every address in the official Swiss register of building addresses, from city districts to mountain hamlets.'],
    ['Where does the data come from?', 'From swisstopo, the Federal Office for the Environment, the Federal Office of Energy, OFCOM, the Federal Office for Spatial Development, FEDRO, the Federal Statistical Office, the Federal Office of Public Health and ENSI, retrieved via the geo.admin.ch geoservices.'],
    ['How accurate is the sun calculation?', 'Times for the first and last sun are typically accurate to within a few minutes. Trees are treated as opaque, planned buildings are not included, and mountains beyond the national border are missing from the elevation model.'],
    ['Does the report replace an expert opinion or the hazard map?', 'No. It is a model-based estimate for general information. The cantonal hazard map, the municipal zoning plan and the advice of specialists are binding.'],
    ['What does the report cost and how quickly is it ready?', 'CHF {P} per address as a one-off payment, with no account and no subscription. The report is calculated right after payment and is ready as a PDF within minutes.'],
    ['Can I check the figures?', 'Yes. Every report contains a data log with the raw value, data set and a link to the query used for each indicator. Nothing is estimated: if a source returns no value, the report says so.'],
    ['Can I pass the report on?', 'Yes, unchanged, to your bank, advisers or contracting parties for the location concerned.'],
  ],
};

// Texte fuer das Bestell-Script (public/app.js), Checkout-Fehler und E-Mails
const MSG = {
  de: { pick: 'Bitte wählen Sie die Adresse aus der Vorschlagsliste.', waiver: 'Bitte bestätigen Sie die Bedingungen.', cancelled: 'Die Zahlung wurde abgebrochen. Ihre Angaben können Sie erneut absenden.', picked: '✓ Adresse aus dem amtlichen Verzeichnis gewählt', error: 'Fehler',
    payFail: 'Zahlung konnte nicht gestartet werden.', payOff: 'Zahlung zurzeit nicht verfügbar.', product: 'Standortbericht',
    mailSubj: 'Ihr {B}-Bericht: {L}', mailHello: 'Guten Tag', mailBody: 'Vielen Dank für Ihre Bestellung. Ihr Lagebericht für {L} ({F}) ist im Anhang.', mailLink: 'Sie können ihn auch hier herunterladen', mailValid: 'gültig bis {D}', mailBtn: 'Bericht online abrufen', mailQ: 'Bei Fragen zum Bericht antworten Sie einfach auf diese E-Mail.', mailBye: 'Freundliche Grüsse' },
  fr: { pick: "Veuillez choisir l'adresse dans la liste de suggestions.", waiver: 'Veuillez confirmer les conditions.', cancelled: 'Le paiement a été annulé. Vous pouvez renvoyer vos données.', picked: '✓ Adresse choisie dans le répertoire officiel', error: 'Erreur',
    payFail: "Le paiement n'a pas pu être lancé.", payOff: 'Le paiement est momentanément indisponible.', product: 'Rapport de situation',
    mailSubj: 'Votre rapport {B} : {L}', mailHello: 'Bonjour', mailBody: 'Merci pour votre commande. Votre rapport de situation pour {L} ({F}) se trouve en pièce jointe.', mailLink: 'Vous pouvez aussi le télécharger ici', mailValid: "valable jusqu'au {D}", mailBtn: 'Ouvrir le rapport en ligne', mailQ: 'Pour toute question sur le rapport, répondez simplement à cet e-mail.', mailBye: 'Meilleures salutations' },
  it: { pick: "Scegliete l'indirizzo dall'elenco dei suggerimenti.", waiver: 'Confermate le condizioni.', cancelled: 'Il pagamento è stato annullato. Potete inviare nuovamente i vostri dati.', picked: '✓ Indirizzo scelto dal registro ufficiale', error: 'Errore',
    payFail: 'Non è stato possibile avviare il pagamento.', payOff: 'Pagamento momentaneamente non disponibile.', product: 'Rapporto sulla posizione',
    mailSubj: 'Il vostro rapporto {B}: {L}', mailHello: 'Buongiorno', mailBody: 'Grazie per il vostro ordine. Il rapporto sulla posizione per {L} ({F}) è in allegato.', mailLink: 'Potete scaricarlo anche qui', mailValid: 'valido fino al {D}', mailBtn: 'Apri il rapporto online', mailQ: 'Per domande sul rapporto basta rispondere a questa e-mail.', mailBye: 'Cordiali saluti' },
  en: { pick: 'Please choose the address from the list of suggestions.', waiver: 'Please confirm the terms.', cancelled: 'The payment was cancelled. You can submit your details again.', picked: '✓ Address chosen from the official register', error: 'Error',
    payFail: 'The payment could not be started.', payOff: 'Payment is currently unavailable.', product: 'Location report',
    mailSubj: 'Your {B} report: {L}', mailHello: 'Hello', mailBody: 'Thank you for your order. Your location report for {L} ({F}) is attached.', mailLink: 'You can also download it here', mailValid: 'valid until {D}', mailBtn: 'Open report online', mailQ: 'If you have questions about the report, simply reply to this email.', mailBye: 'Kind regards' },
};
const FLOORS = {
  fr: { 'EG': 'rez-de-chaussée', '1. OG': '1er étage', '2. OG': '2e étage', '3. OG': '3e étage', '4. OG': '4e étage', '5. OG': '5e étage' },
  it: { 'EG': 'pianterreno', '1. OG': '1° piano', '2. OG': '2° piano', '3. OG': '3° piano', '4. OG': '4° piano', '5. OG': '5° piano' },
  en: { 'EG': 'ground floor', '1. OG': '1st floor', '2. OG': '2nd floor', '3. OG': '3rd floor', '4. OG': '4th floor', '5. OG': '5th floor' },
};
const floorName = (f, l) => (FLOORS[l] && FLOORS[l][f]) || f;
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
module.exports = { floorName, LANGS, META, UI, TOOLS_T, ART_T, FAQ_T, MSG, prefix, pick, fill };
