'use strict';
// Laufzeit-Uebersetzung fuer den PDF-Bericht. Deutsch ist die Quellsprache: __t("Muster {0}", [wert]).
// Woerterbuecher: i18n/report-<sprache>.json ({ "deutsches Muster": "Uebersetzung" }).
// Berichte werden nacheinander erzeugt (fulfil.js), daher genuegt eine prozessweite Sprache.
const fs = require('fs'), path = require('path');
const dicts = {}; let LANG = 'de';
const LOCALE = { de: 'de-CH', fr: 'fr-CH', it: 'it-CH', en: 'en-GB' };
function load(l) {
  if (!dicts[l]) { try { dicts[l] = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'i18n', `report-${l}.json`), 'utf8')); } catch { dicts[l] = {}; } }
  return dicts[l];
}
function __t(pat, args) {
  const s = LANG === 'de' ? pat : LANG === 'xx' ? `⟦${pat}⟧` : (load(LANG)[pat] ?? pat);
  return args ? s.replace(/\{(\d+)\}/g, (m, i) => (i < args.length ? String(args[i] ?? '') : m)) : s;
}
const setLang = l => { LANG = ['fr', 'it', 'en', 'xx'].includes(l) ? l : 'de'; };
const getLang = () => LANG;
const loc = () => LOCALE[LANG] || 'de-CH';
// Liste, deren Texte erst beim Zugriff uebersetzt werden (fuer Konstanten auf Modulebene)
const lazy = arr => new Proxy(arr, { get: (t, k) => (typeof k === 'string' && /^\d+$/.test(k) && typeof t[k] === 'string' ? __t(t[k]) : t[k]) });
const date = d => new Date(d).toLocaleDateString(loc());
module.exports = { __t, setLang, getLang, loc, lazy, date };
