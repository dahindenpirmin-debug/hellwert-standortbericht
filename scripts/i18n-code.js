// Entwicklungswerkzeug: macht deutsche Texte in JS-Modulen uebersetzbar.
//   node scripts/i18n-code.js extract <babelDir> <file...>   -> listet Textmuster (JSON) auf stdout
//   node scripts/i18n-code.js wrap <babelDir> <file...>      -> ersetzt Literale durch __t("muster", [ausdruecke]) (in place)
// Muster: Template-Literal mit {0}, {1} ... an Stelle der ${...}-Ausdruecke.
const fs = require('fs'), path = require('path');
const [cmd, babelDir, ...files] = process.argv.slice(2);
const { parse } = require(path.join(babelDir, 'node_modules/@babel/parser'));
const traverse = require(path.join(babelDir, 'node_modules/@babel/traverse')).default;
const visible = s => s.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ');
function german(s) {
  if (/^(GeometryCollection|MultiPolygon|Polygon|Point|LineString|Erdbebenzone_SIA_261)$/.test(s)) return false;
  const v = visible(s);
  if (/^[\s\d.,:;%°'’()\-+–·/|→←×÷<>=?!]*$/.test(v)) return false;
  if (/^(https?:|ch\.|\/|#|data:|M\d|[a-z0-9_-]+\.(js|svg|png|json|html)$)/.test(v.trim())) return false;
  if (/[äöüÄÖÜ]/.test(v)) return true;
  if (/\b[A-ZÄÖÜ][a-zäöüß]{2,}/.test(v)) return true;
  if (/[a-zäöü]{3,}\s+[a-zäöü]{2,}/.test(v)) return true;
  return false;
}
const isT = p => p.type === 'CallExpression' && p.callee && p.callee.name === '__t';
const skipParent = p => isT(p) || p.type === 'TaggedTemplateExpression' || p.type === 'ImportDeclaration' || (p.type === 'CallExpression' && p.callee && p.callee.name === 'require');
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const ast = parse(src, { sourceType: 'script', ranges: true });
  const hits = [];
  traverse(ast, {
    VariableDeclarator(p) { if (p.node.id.name === 'CSS' || p.node.id.name === 'LOGO_WHITE' || p.node.id.name === 'MARK') p.skip(); },
    TemplateLiteral(p) {
      if (skipParent(p.parent) || (p.parent.type === 'ObjectProperty' && p.parent.key === p.node) || !p.getFunctionParent()) return;
      const pat = p.node.quasis.map((q, i) => q.value.cooked + (i < p.node.expressions.length ? `{${i}}` : '')).join('');
      if (german(p.node.quasis.map(q => q.value.cooked).join(' '))) hits.push({ node: p.node, pat, kind: 'tpl' });
    },
    StringLiteral(p) {
      if (skipParent(p.parent) || (p.parent.type === 'ObjectProperty' && p.parent.key === p.node) || !p.getFunctionParent()) return;
      if (german(p.node.value)) hits.push({ node: p.node, pat: p.node.value, kind: 'str' });
    },
  });
  if (cmd === 'extract') { for (const h of hits) console.log(JSON.stringify(h.pat)); continue; }
  // Ersetzen von innen nach aussen: Quelle eines Knotens mit allen inneren Ersetzungen
  const byStart = new Map(hits.map(h => [h.node.start, h]));
  const inner = (start, end) => { // Quelltext [start,end) mit Ersetzungen aller darin liegenden Treffer
    let out = '', pos = start;
    const kids = hits.filter(h => h.node.start >= start && h.node.end <= end && !(h.node.start === start && h.node.end === end))
      .sort((a, b) => a.node.start - b.node.start).filter((h, i, arr) => !arr.some(o => o !== h && o.node.start <= h.node.start && o.node.end >= h.node.end && o.node.start >= start && o.node.end <= end && !(o.node.start === h.node.start && o.node.end === h.node.end)));
    for (const k of kids) { out += src.slice(pos, k.node.start) + repl(k); pos = k.node.end; }
    return out + src.slice(pos, end);
  };
  const repl = h => h.kind === 'str' ? `__t(${JSON.stringify(h.pat)})` : `__t(${JSON.stringify(h.pat)}, [${h.node.expressions.map(e => inner(e.start, e.end)).join(', ')}])`;
  const out = inner(0, src.length);
  fs.writeFileSync(f, out); console.error('wrapped', f, hits.length);
}
