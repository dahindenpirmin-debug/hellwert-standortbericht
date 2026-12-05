'use strict';
// Firmendesign fuer White-Label-Berichte: Hauptfarbe, Akzentfarbe und Schrift je Firmenkonto.
// Wird nach dem Aufbau des Berichts auf das fertige HTML angewendet; ohne Angaben bleibt das Lagebild-Design.
const fs = require('fs'), path = require('path');
const FONTS = {
  barlow: { css: 'Barlow', pkg: 'barlow', file: 'barlow' },
  plex: { css: 'IBM Plex Sans', pkg: 'ibm-plex-sans', file: 'ibm-plex-sans' },
  montserrat: { css: 'Montserrat', pkg: 'montserrat', file: 'montserrat' },
  arial: { css: 'Arial', pkg: null }
};
const HEX = /^#[0-9a-f]{6}$/i;
// Eingaben pruefen; gibt null zurueck, wenn nichts Gueltiges gesetzt ist
function clean(t) {
  if (!t || typeof t !== 'object') return null;
  const o = {};
  if (typeof t.color === 'string' && HEX.test(t.color)) o.color = t.color.toLowerCase();
  if (typeof t.accent === 'string' && HEX.test(t.accent)) o.accent = t.accent.toLowerCase();
  if (typeof t.font === 'string' && FONTS[t.font]) o.font = t.font;
  return Object.keys(o).length ? o : null;
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (h, to, f) => hex(rgb(h).map((v, i) => v + (to[i] - v) * f));
const cache = {};
function fontFace(key) {
  const f = FONTS[key]; if (!f || !f.pkg) return '';
  if (cache[key] != null) return cache[key];
  let css = '';
  for (const w of [300, 400, 500, 600, 700]) {
    try { const b = fs.readFileSync(path.join(__dirname, '..', 'node_modules', '@fontsource', f.pkg, 'files', `${f.file}-latin-${w}-normal.woff2`)).toString('base64');
      css += `@font-face{font-family:"${f.css}";font-weight:${w};src:url(data:font/woff2;base64,${b}) format("woff2")}`; } catch { /* Schnitt fehlt: Browser waehlt den naechsten */ }
  }
  return (cache[key] = css);
}
function apply(html, theme) {
  const t = clean(theme); if (!t) return html;
  let h = html;
  if (t.color) {
    const c = t.color, [r, g, b] = rgb(c);
    h = h.replace(/linear-gradient\(160deg,#0b3d44,#0e5a63 55%,#2a7f86\)/g, `linear-gradient(160deg,${mix(c, [0, 0, 0], .3)},${c} 60%,${mix(c, [255, 255, 255], .14)})`)
      .replace(/#0e5a63/gi, c).replace(/rgba\(14,90,99/g, `rgba(${r},${g},${b}`)
      .replace(/#9db8bb/gi, mix(c, [255, 255, 255], .6)).replace(/#dde6e7/gi, mix(c, [255, 255, 255], .82)).replace(/#eef3f3/gi, mix(c, [255, 255, 255], .92));
  }
  h = h.replace(/border-left: 4px solid #f0a202; padding-left: 6mm/, `border-left: 4px solid ${t.accent || '#ffffff'}; padding-left: 6mm`);
  let extra = '.wlcover img{height:17mm;max-width:60mm}.logo.wl img{height:10mm}';
  if (t.font) {
    const f = FONTS[t.font];
    h = h.replace(/font-family: Inter, "Helvetica Neue", Helvetica, Arial, sans-serif/, `font-family: "${f.css}", "Helvetica Neue", Helvetica, Arial, sans-serif`);
    extra = fontFace(t.font) + extra + 'h2,h3{font-weight:700}.cover h1{font-weight:600}';
  }
  return h.replace('</style>', extra + '</style>');
}
module.exports = { apply, clean, FONTS: Object.keys(FONTS) };
