// Prueft die Inline-Scripts aller uebersetzten Seiten auf Syntaxfehler
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0;
for (const l of ['fr', 'it', 'en']) {
  const d = path.join(__dirname, '..', 'content', l); if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) {
    const html = fs.readFileSync(path.join(d, f), 'utf8');
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      try { new vm.Script(m[1].replace(/\bawait\b/g, '')); } catch (e) { bad++; console.log('FEHLER', l, f, e.message); }
    }
  }
}
console.log(bad ? `${bad} Fehler` : 'alle Scripts ok');
process.exit(bad ? 1 : 0);
