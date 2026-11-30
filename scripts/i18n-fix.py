#!/usr/bin/env python3
"""Einzelwoerter in Scripts, die i18n-seg.py bewusst nicht extrahiert (keine Leerzeichen), je Sprache ersetzen."""
import os, sys
ROOT = os.path.join(os.path.dirname(__file__), '..', 'content')
FIX = {
 'tool-lage-check.html': {
  "{ g: 'gut', y: 'mittel', r: 'prüfen' }": {'fr': "{ g: 'bon', y: 'moyen', r: 'à vérifier' }", 'it': "{ g: 'buono', y: 'medio', r: 'da verificare' }", 'en': "{ g: 'good', y: 'medium', r: 'check' }"},
  ": 'keine',": {'fr': ": 'aucun',", 'it': ": 'nessuna',", 'en': ": 'none',"},
  "x.message || 'Fehler'": {'fr': "x.message || 'Erreur'", 'it': "x.message || 'Errore'", 'en': "x.message || 'Error'"},
  "tile('ÖV-Güteklasse',": {'fr': "tile('Niveau de desserte TP',", 'it': "tile('Classe di qualità TP',", 'en': "tile('Public transport class',"},
  "tile('Hochspannung',": {'fr': "tile('Haute tension',", 'it': "tile('Alta tensione',", 'en': "tile('Power lines',"},
 },
 'bericht.html': {
  "(o.step || 'Start') + '": {'fr': "Math.max(4, o.progress) + ' %", 'it': "Math.max(4, o.progress) + ' %", 'en': "Math.max(4, o.progress) + ' %"},
 },
 'tool-sonnenstand.html': {
  "['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW']": {'fr': "['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']", 'it': "['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']", 'en': "['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']"},
  "[['O', 90], ['SO', 135], ['S', 180], ['SW', 225], ['W', 270]]": {'fr': "[['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270]]", 'it': "[['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270]]", 'en': "[['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270]]"},
  "° um ${fmt(top.t)}": {'fr': "° à ${fmt(top.t)}", 'it': "° alle ${fmt(top.t)}", 'en': "° at ${fmt(top.t)}"},
 },
}
for lang in sys.argv[1:]:
  for f, reps in FIX.items():
    p = os.path.join(ROOT, lang, f)
    if not os.path.exists(p): continue
    s = open(p, encoding='utf8').read()
    for de, tr in reps.items():
      if de not in s: print('fehlt', lang, f, de[:40]); continue
      s = s.replace(de, tr[lang])
    open(p, 'w', encoding='utf8').write(s); print('ok', lang, f)
