#!/usr/bin/env python3
"""Zerlegt content/*.html in uebersetzbare Textsegmente (Text, Attribute, JS-Strings) und setzt Uebersetzungen wieder ein.
  extract <files...>            -> JSON {file: [segmente]} auf stdout
  apply <lang> <seg.json>       -> schreibt content/<lang>/<file> mit den uebersetzten Segmenten
"""
import re, sys, json, os
ROOT = os.path.join(os.path.dirname(__file__), '..', 'content')
WORD = re.compile(r'[A-Za-zÄÖÜäöüéèàç]{2,}')
TAG = re.compile(r'(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|<!--.*?-->|<[^>]+>)', re.S)
ATTR = re.compile(r'\b(alt|placeholder|title|aria-label|content)="([^"]*)"')
JSSTR = re.compile(r"('(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)")
def js_ok(lit):
    body = lit[1:-1]
    if body.startswith(('/', '#')) or '${cls' in body or '?E=' in body: return False
    vis = re.sub(r'\$\{[^}]*\}', ' ', re.sub(r'<[^>]*>', ' ', body))
    if lit[0] == '`':
        if not re.search(r'[A-Za-zÄÖÜäöüéèàç]{3,}', vis) or '${' in body and body.count('`') : pass
        if not re.search(r'[A-Za-zÄÖÜäöüéèàç]{3,}', vis): return False
    elif not WORD.search(body) or ' ' not in body.strip(): return False
    if re.match(r'^[\s/#.\-\w]*$', body) and '/' in body: return False  # Pfade
    if re.search(r'^(application/json|Content-Type|POST|GET)$', body): return False
    if re.search(r'(querySelector|getElementById|document\.|=>|\bfunction\b)', body): return False
    if body.startswith('<') and body.count('<') > 3 and not re.search(r'>[^<]*[A-Za-zÄÖÜäöü]{3,}[^<]*<', body): return False
    return True
def pieces(html):
    """liefert Liste von (kind, text) und Funktion zum Wiederaufbau"""
    out = []
    for part in TAG.split(html):
        if not part: continue
        if part.startswith('<script'):
            if 'application/ld+json' in part: out.append(('raw', part)); continue
            for sub in JSSTR.split(part):
                out.append(('js', sub) if JSSTR.fullmatch(sub) and js_ok(sub) else ('raw', sub))
        elif part.startswith('<style') or part.startswith('<!--'): out.append(('raw', part))
        elif part.startswith('<'):
            last = 0
            for m in ATTR.finditer(part):
                if WORD.search(m.group(2)) and not m.group(2).startswith(('width=', 'http')):
                    out.append(('raw', part[last:m.start(2)])); out.append(('attr', m.group(2))); last = m.end(2)
            out.append(('raw', part[last:]))
        else:
            m = re.match(r'^(\s*)(.*?)(\s*)$', part, re.S)
            if WORD.search(m.group(2)): out += [('raw', m.group(1)), ('text', m.group(2)), ('raw', m.group(3))]
            else: out.append(('raw', part))
    return out
cmd = sys.argv[1]
if cmd == 'extract':
    res = {}
    for f in sys.argv[2:]:
        html = open(os.path.join(ROOT, f), encoding='utf8').read()
        res[f] = [t for k, t in pieces(html) if k != 'raw']
    json.dump(res, sys.stdout, ensure_ascii=False, indent=1)
elif cmd == 'apply':
    lang, segf = sys.argv[2], sys.argv[3]
    tr = json.load(open(segf, encoding='utf8'))
    os.makedirs(os.path.join(ROOT, lang), exist_ok=True)
    for f, segs in tr.items():
        html = open(os.path.join(ROOT, f), encoding='utf8').read()
        ps = pieces(html); i = 0; out = []
        n = sum(1 for k, _ in ps if k != 'raw')
        if n != len(segs): sys.exit(f'{f}: {n} Segmente erwartet, {len(segs)} erhalten')
        for k, t in ps:
            if k == 'raw': out.append(t)
            else:
                s = segs[i]; i += 1
                if k == 'js' and s[0] != t[0]: s = t[0] + s.strip("'`") + t[0]
                out.append(s)
        open(os.path.join(ROOT, lang, f), 'w', encoding='utf8').write(''.join(out))
        print('ok', lang, f, len(segs))
