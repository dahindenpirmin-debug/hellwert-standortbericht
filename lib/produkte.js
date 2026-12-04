'use strict';
// Seiten und Schnittstellen fuer Nachbarschaftsbericht/Baualarm und Steigerungen (nur deutsch).
// Bezahlte PDF-Berichte laufen ueber die bestehende Bestellstrecke: Bestellung mit `kind`, Stripe Checkout, lib/fulfil.js.
const express = require('express');
const cfg = require('./config'), geo = require('./geo'), orders = require('./orders'), site = require('./site'), track = require('./track');
const nb = require('./nachbarschaft'), st = require('./steigerungen'), D = require('./berichtdesign');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const price = r => (r % 100 === 0 ? `${r / 100}.–` : (r / 100).toFixed(2));
const mailOk = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || '');

const CSS = `<style>
.px{max-width:1100px;margin:0 auto;padding:clamp(28px,5vw,56px) clamp(16px,5vw,40px)}.px h1{font-size:clamp(1.8rem,4vw,2.6rem);line-height:1.12;margin:8px 0 12px}.px h2{font-size:1.35rem;margin:34px 0 10px}
.px .lead{font-size:1.1rem;color:var(--ink2);max-width:62ch}.px .box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin-top:16px}
.px .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}.px label{display:block;font-size:.88rem;color:var(--ink2);margin:10px 0 4px}
.px input[type=text],.px input[type=email],.px input[type=number],.px input[type=tel],.px select,.px textarea{width:100%;font:inherit;font-size:1rem;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink)}
.px .row{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.px .row>*{flex:1 1 160px}.px .chk{display:flex;gap:9px;align-items:flex-start;font-size:.92rem;margin:8px 0;color:var(--ink)}.px .chk input{margin-top:4px}
.px .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:14px 0}.px .kpi{border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:.88rem;color:var(--ink2)}.px .kpi b{display:block;font-size:1.7rem;color:var(--ink);line-height:1.15}
.px table{width:100%;border-collapse:collapse;font-size:.93rem}.px th,.px td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top}.px th{font-size:.82rem;color:var(--ink2)}.px .scroll{overflow-x:auto}
.px .pill{display:inline-block;border-radius:99px;padding:2px 9px;font-size:.8rem;font-weight:700;color:#fff;white-space:nowrap}.px .m{color:var(--ink2);font-size:.88rem}.px .msg{margin-top:12px;padding:10px 12px;border-radius:9px;background:#e8f4ec;color:#1f5a37;font-size:.93rem}.px .msg.err{background:#fbe9e4;color:#8f3322}
.px .hits{list-style:none;margin:4px 0 0;padding:0;border:1px solid var(--line);border-radius:9px;overflow:hidden}.px .hits li{padding:9px 12px;cursor:pointer;border-bottom:1px solid var(--line)}.px .hits li:hover{background:var(--bg)}
.px .count{float:right;border:1.5px solid #d99a06;background:#fff4d9;color:#8a6100;border-radius:10px;padding:6px 12px;text-align:center;font-size:.8rem;margin:0 0 10px 14px}.px .count b{display:block;font-size:1.7rem;line-height:1}
.px [hidden]{display:none!important}.px .split{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:20px;align-items:start}@media(max-width:760px){.px .split{grid-template-columns:minmax(0,1fr)}}
.px .thumb{display:block;width:132px;height:88px;object-fit:cover;border-radius:6px;background:#e6eaee}.px .maplink{font-size:.85rem;margin-top:6px}.px .cap{font-size:.82rem;color:var(--ink2);margin-top:4px}
${D.AERIAL_CSS.replace(/7pt/g, '11px').replace(/8\.5pt/g, '.85rem')}.px .nw{white-space:nowrap}.px a.obj{font-weight:600;color:var(--ink)}
</style>`;
// Kleine Helfer fuer die Seiten: JSON senden, Meldung zeigen
const JS = `<script>
const $=s=>document.querySelector(s),post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Das hat nicht geklappt. Bitte später erneut versuchen.');return j};
const say=(el,t,err)=>{el.hidden=false;el.className='msg'+(err?' err':'');el.textContent=t};
</script>`;
const page = (o) => site.layout({ single: true, ...o, body: `${CSS}<div class="px">${o.body}</div>${JS}${o.script || ''}` });

// --- Seite Nachbarschaft ---
const nachbarPage = () => page({ pathname: '/nachbarschaft', title: `Nachbarschaftsbericht und Baualarm – ${cfg.brand}`, desc: 'Was wird rund um Ihre Adresse gebaut? Projektierte, bewilligte und laufende Bauvorhaben aus dem Gebäuderegister, mit Einordnung und nächsten Schritten.',
  body: `<nav class="crumbs"><a href="/">Start</a> › Nachbarschaft</nav><h1>Was wird nebenan gebaut?</h1>
<p class="lead">Der Nachbarschaftsbericht zeigt projektierte, bewilligte und laufende Bauvorhaben rund um eine Adresse, ordnet ein, was sie für Sie bedeuten, und sagt, was jetzt zu tun ist. Der Baualarm meldet neue Vorhaben per E-Mail.</p>
<div class="box"><label for="q">Adresse</label><input id="q" type="text" autocomplete="off" placeholder="z. B. Dorfstrasse 3, Grosswangen"><ul class="hits" id="hits" hidden></ul>
<div class="row"><div><label for="r">Umkreis</label><select id="r"><option value="150">150 m</option><option value="300" selected>300 m</option><option value="500">500 m</option></select></div>
<div><label for="z">Wofür brauchen Sie den Bericht?</label><select id="z"><option value="eigentum">Ich wohne hier oder bin Eigentümer</option><option value="kauf">Ich möchte hier kaufen</option><option value="verkauf">Ich verkaufe oder vermittle</option></select></div>
<div><button class="btn" id="go" disabled>Kostenlos prüfen</button></div></div><div class="msg" id="m1" hidden></div></div>
<div id="res" hidden><h2 id="rh"></h2><div class="kpis" id="kp"></div><div class="split"><div id="lb"></div><div><div class="scroll"><table id="tb"></table></div><p class="m" id="note"></p><p class="m">Im Luftbild: Ihre Adresse in der Mitte, Bauvorhaben als Punkte (gelb projektiert, rot bewilligt, violett im Bau). Luftbild und Karte: Bund, swisstopo.</p></div></div>
<div class="grid"><div class="box"><h3>Ganzer Bericht als PDF, CHF ${price(cfg.nachbarPriceRappen)}</h3><p class="m">Alle Vorhaben mit Adresse, Grösse und Einordnung, Lageplan, grosse Planungen, Erneuerungspotenzial der Nachbarschaft und Ihre nächsten Schritte.</p>
<label for="e1">E-Mail für die Zustellung</label><input id="e1" type="email" autocomplete="email"><label class="chk"><input type="checkbox" id="w1"><span>Ich verlange die sofortige Erstellung und nehme zur Kenntnis, dass damit kein Widerrufsrecht besteht (<a href="/agb">AGB</a>).</span></label>
<button class="btn" id="buy">Bericht bestellen</button><div class="msg" id="m2" hidden></div></div>
<div class="box"><h3>Baualarm für diese Adresse</h3><p class="m">Wir prüfen das Register täglich und schreiben Ihnen, sobald ein neues Vorhaben erscheint oder sich ein Stand ändert. In der Startphase kostenlos, jederzeit abbestellbar.</p>
<label for="e2">E-Mail</label><input id="e2" type="email" autocomplete="email"><label class="chk"><input type="checkbox" id="w2"><span>Ich möchte Meldungen zu dieser Adresse erhalten (<a href="/datenschutz">Datenschutz</a>).</span></label>
<button class="btn ghost" id="watch">Baualarm einschalten</button><div class="msg" id="m3" hidden></div></div></div></div>
<h2>Woher die Angaben stammen</h2><p class="m">Bauvorhaben: eidgenössisches Gebäude- und Wohnungsregister, täglich nachgeführt. Ein Vorhaben erscheint, sobald die Gemeinde es erfasst. Umbauten ohne neues Gebäude, Antennen und Zonenplanänderungen sind nicht enthalten. Massgebend sind die Baupublikation und die Pläne bei der Gemeinde.</p>`,
  script: `<script>
let sel=null,t;const q=$('#q'),hits=$('#hits');
q.addEventListener('input',()=>{sel=null;$('#go').disabled=true;clearTimeout(t);t=setTimeout(async()=>{if(q.value.trim().length<3){hits.hidden=true;return}
  const a=await fetch('/api/search?q='+encodeURIComponent(q.value)).then(r=>r.json()).catch(()=>[]);hits.replaceChildren(...(Array.isArray(a)?a:[]).slice(0,6).map(x=>{const li=document.createElement('li');li.textContent=x.label;li.onclick=()=>{sel=x;q.value=x.label;hits.hidden=true;$('#go').disabled=false};return li}));hits.hidden=!hits.children.length},250)});
const COL={projektiert:'#d99a06',bewilligt:'#c8553d','im Bau':'#7a3b8f'};
$('#go').onclick=async()=>{const m=$('#m1');say(m,'Register wird abgefragt …');try{
  const d=await fetch('/api/nachbarschaft/scan?E='+sel.E+'&N='+sel.N+'&r='+$('#r').value).then(r=>r.ok?r.json():r.json().then(j=>{throw new Error(j.error)}));m.hidden=true;$('#res').hidden=false;
  $('#rh').textContent=d.total?d.total+' Bauvorhaben im Umkreis von '+d.radius+' m':'Kein Bauvorhaben im Umkreis von '+d.radius+' m erfasst';
  $('#kp').replaceChildren(...[['projektiert',d.counts.projektiert],['bewilligt',d.counts.bewilligt],['im Bau',d.counts.imBau],['mit hoher Bedeutung',d.counts.hoch]].map(([l,v])=>{const k=document.createElement('div');k.className='kpi';const b=document.createElement('b');b.textContent=v;k.append(b,l);return k}));
  $('#lb').innerHTML=d.luftbild;const tb=$('#tb');tb.replaceChildren();d.top.forEach((p,i)=>{const tr=tb.insertRow();tr.insertCell().textContent=i+1;const c1=tr.insertCell();const s=document.createElement('span');s.className='pill';s.style.background=COL[p.status];s.textContent=p.status;c1.append(s);tr.insertCell().textContent=p.what;tr.insertCell().textContent=p.dist+' m im '+p.dir});
  $('#note').textContent=d.total>d.top.length?'Im Bericht: alle '+d.total+' Vorhaben mit Adresse, Grösse, Einordnung und Lageplan.':'Im Bericht: Adresse, Grösse und Einordnung jedes Vorhabens, dazu Planungen und Ihre nächsten Schritte.';
  $('#res').scrollIntoView({behavior:'smooth'})}catch(e){say(m,e.message,true)}};
$('#buy').onclick=async()=>{const m=$('#m2');try{const j=await post('/api/produkt/checkout',{kind:'nachbar',label:sel.label,E:sel.E,N:sel.N,radius:+$('#r').value,zweck:$('#z').value,email:$('#e1').value.trim(),waiver:$('#w1').checked});location.href=j.url}catch(e){say(m,e.message,true)}};
$('#watch').onclick=async()=>{const m=$('#m3');try{if(!$('#w2').checked)throw new Error('Bitte bestätigen Sie, dass Sie Meldungen erhalten möchten.');await post('/api/nachbarschaft/watch',{label:sel.label,E:sel.E,N:sel.N,radius:+$('#r').value,email:$('#e2').value.trim()});say(m,'Fast geschafft: Wir haben Ihnen eine E-Mail geschickt. Mit dem Link darin schalten Sie den Baualarm ein.')}catch(e){say(m,e.message,true)}};
</script>` });

// --- Seiten Steigerungen ---
const opt = (list, cur, all) => `<option value="">${all}</option>` + list.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
function listePage(query) {
  const kt = st.KANTONE[query.kt] ? query.kt : '', reg = st.REGIONEN[query.region] ? query.region : '', art = st.ARTEN.includes(query.art) ? query.art : '';
  const all = st.upcoming(), rows = all.filter(a => (!kt || a.kanton === kt) && (!reg || st.REGIONEN[reg].includes(a.kanton)) && (!art || a.objektart === art));
  const tr = rows.slice(0, 300).map(a => { const loc = st.located(a); return `<tr><td>${loc ? `<a href="/steigerungen/${esc(a.id)}"><img class="thumb" loading="lazy" alt="Luftbild" src="${esc(D.aerialUrl(loc.E, loc.N, loc.genau ? 240 : 2400, 264, 176))}"></a>` : ''}</td><td class="nw">${esc(st.dateCH(a.datum))}</td><td class="nw">${a.kanton}${a.gemeinde ? ` · ${esc(a.gemeinde)}` : ''}</td><td><a class="obj" href="/steigerungen/${esc(a.id)}">${esc(a.beschreibung || a.objektart)}</a></td><td class="nw">${st.chf(a.schaetzwert)}</td><td><a href="/steigerungen/${esc(a.id)}">Dossier</a></td></tr>`; }).join('');
  return page({ pathname: '/steigerungen', title: `Liegenschaftssteigerungen Schweiz mit Dossier – ${cfg.brand}`, desc: 'Betreibungs- und konkursamtliche Grundstücksteigerungen der Schweiz. Zu jedem Objekt: welche Unterlagen es gibt, wo man sie bekommt und wie man das Amt erreicht.',
    body: `<nav class="crumbs"><a href="/">Start</a> › Steigerungen</nav><h1>Liegenschaftssteigerungen der Schweiz</h1>
<p class="lead">${all.length} angekündigte Steigerungen. Im Dossier sehen Sie zu jedem Objekt, welche Unterlagen es gibt, bis wann sie aufliegen und wie Sie das zuständige Amt erreichen. Auf Wunsch senden wir Ihre Anfrage direkt ans Amt.</p>
<form class="box row" method="get" action="/steigerungen"><div><label for="region">Region</label><select id="region" name="region">${opt(Object.keys(st.REGIONEN).map(r => [r, r]), reg, 'Ganze Schweiz')}</select></div>
<div><label for="kt">Kanton</label><select id="kt" name="kt">${opt(Object.entries(st.KANTONE), kt, 'Alle Kantone')}</select></div><div><label for="art">Objektart</label><select id="art" name="art">${opt(st.ARTEN.map(a => [a, a]), art, 'Alle Objekte')}</select></div><div><button class="btn">Anzeigen</button></div></form>
<h2>${rows.length} Objekte</h2><div class="scroll"><table><thead><tr><th>Luftbild</th><th>Datum</th><th>Ort</th><th>Objekt</th><th>Schätzwert</th><th></th></tr></thead><tbody>${tr || '<tr><td colspan="6">Keine Steigerung für diese Auswahl.</td></tr>'}</tbody></table></div>
<h2>Neue Steigerungen per E-Mail</h2><div class="box"><p class="m">Sie erhalten eine Meldung, sobald eine Steigerung zu Ihrer Suche publiziert wird. 14 Tage kostenlos testen, ohne Zahlungsangaben.</p>
<div class="row"><div><label for="ar">Region</label><select id="ar">${opt(Object.keys(st.REGIONEN).map(r => [r, r]), reg || 'Zentralschweiz', 'Ganze Schweiz')}</select></div><div><label for="aa">Objektart</label><select id="aa">${opt(st.ARTEN.map(a => [a, a]), art, 'Alle Objekte')}</select></div>
<div><label for="ap">Schätzwert bis CHF (optional)</label><input id="ap" type="number" min="0" step="50000"></div><div><label for="ae">E-Mail</label><input id="ae" type="email" autocomplete="email"></div><div><button class="btn" id="abo">Testen</button></div></div><div class="msg" id="am" hidden></div></div>
<p class="m">Luftbilder: SWISSIMAGE, © swisstopo. Wo die genaue Lage nicht publiziert ist, zeigt das Bild das Gemeindegebiet. Quelle der Termine: amtliche Publikationen (Schweizerisches Handelsamtsblatt, kantonale Amtsblätter). Termine können verschoben oder abgesagt werden; massgebend sind die Publikation und die Steigerungsbedingungen des Amts.</p>`,
    script: `<script>$('#abo').onclick=async()=>{const m=$('#am');try{await post('/api/steigerungen/abo',{email:$('#ae').value.trim(),region:$('#ar').value,arten:$('#aa').value?[$('#aa').value]:[],maxPreis:+$('#ap').value||null});say(m,'Fast geschafft: Wir haben Ihnen eine E-Mail geschickt. Mit dem Link darin starten Sie den Testzugang.')}catch(e){say(m,e.message,true)}};</script>` });
}
function dossierPage(a, loc) {
  const d = st.dossier(a), amt = d.amt, past = a.datum < st.today();
  const docs = d.docs.map(x => `<tr><td><b>${esc(x.name)}</b><br><span class="m">${esc(x.wozu)}</span></td><td>${esc(x.wo)}</td><td>${x.wann}</td></tr>`).join('');
  const pick = [['bedingungen', 'Steigerungsbedingungen'], ['lasten', 'Lastenverzeichnis'], ['schaetzung', 'Schätzung und Objektbeschrieb'], ['miete', 'Angaben zu Mietverhältnissen']].map(([k, l]) => `<label class="chk"><input type="checkbox" class="doc" value="${k}"${k !== 'miete' ? ' checked' : ''}><span>${l}</span></label>`).join('');
  return page({ pathname: `/steigerungen/${a.id}`, noindex: past, title: `Steigerung ${a.objektart}${a.gemeinde ? ` ${a.gemeinde}` : ''} (${a.kanton}) am ${st.dateCH(a.datum)} – ${cfg.brand}`, desc: `Dossier zur Grundstücksteigerung: Unterlagen, Fristen und Kontakt des zuständigen Amts.`,
    body: `<nav class="crumbs"><a href="/">Start</a> › <a href="/steigerungen">Steigerungen</a></nav>
${past ? '<p class="banner">Diese Steigerung liegt in der Vergangenheit.</p>' : `<div class="count"><b>${d.days}</b>Tage bis zur<br>Steigerung</div>`}
<div class="split"><div><h1>${esc(a.beschreibung || a.objektart)}</h1><p class="lead">${esc([a.gemeinde, st.KANTONE[a.kanton]].filter(Boolean).join(', '))} · Steigerung am ${esc(st.dateCH(a.datum))}${a.zeit ? `, ${esc(a.zeit)} Uhr` : ''}${a.ort ? `, ${esc(a.ort)}` : ''} · Schätzwert des Amts ${st.chf(a.schaetzwert)}</p></div>
<div>${loc ? `${D.aerial({ E: loc.E, N: loc.N, widthM: loc.genau ? 300 : 3000, wPx: 900, hPx: 600, pin: loc.genau, z: loc.genau ? 11 : 7 })}<div class="cap">${loc.genau ? 'Luftbild des Objekts' : `Luftbild des Gemeindegebiets ${esc(a.gemeinde)}. Die genaue Lage steht in der amtlichen Publikation.`}</div>` : '<p class="m">Die genaue Lage steht in der amtlichen Publikation. Sobald sie erfasst ist, erscheint hier das Luftbild.</p>'}</div></div>
${d.flags.length ? `<div class="box"><b>Besonderheiten</b><ul>${d.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
<h2>Unterlagen: was es gibt und wo Sie es bekommen</h2><div class="scroll"><table><thead><tr><th>Unterlage</th><th>Wo</th><th>Wann</th></tr></thead><tbody>${docs}</tbody></table></div>
<h2>Fristen</h2><div class="scroll"><table><tbody>${d.fristen.map(f => `<tr><td class="nw m">${esc(f.wann)}</td><td>${esc(f.was)}</td></tr>`).join('')}</tbody></table></div>
<h2>Zuständiges Amt</h2><div class="box">${amt ? `<b>${esc(amt.name)}</b>${amt.strasse || amt.plzOrt ? `<br>${[amt.strasse, amt.plzOrt].filter(Boolean).map(esc).join(', ')}` : ''}${amt.telefon ? `<br>Telefon ${esc(amt.telefon)}` : ''}${amt.email ? `<br>${esc(amt.email)}` : ''}${amt.web ? `<br><a href="${esc(amt.web)}" rel="noopener">${esc(amt.web.replace(/^https:\/\//, ''))}</a>` : ''}${amt.hinweis ? `<p class="m">${esc(amt.hinweis)}</p>` : ''}`
      : 'Das zuständige Betreibungs- oder Konkursamt steht in der amtlichen Publikation.'}${a.link ? `<p class="m">Quelle der Angaben: <a href="${esc(a.link)}" rel="noopener nofollow">${esc(a.quelle || 'Link')}</a></p>` : ''}</div>
${past ? '' : d.kannAnfragen ? `<h2>Unterlagen beim Amt anfordern</h2><div class="box"><p class="m">Wir setzen die Anfrage mit Ihren Kontaktdaten auf. Sie erhalten zuerst eine E-Mail zur Bestätigung; erst danach geht die Anfrage ans Amt. Das Amt antwortet direkt Ihnen.</p>
${pick}<label class="chk"><input type="checkbox" id="bes" checked><span>Für die Besichtigung anmelden</span></label>
<div class="grid"><div><label for="n">Vorname und Name</label><input id="n" type="text" autocomplete="name"></div><div><label for="s">Strasse und Nummer</label><input id="s" type="text" autocomplete="street-address"></div><div><label for="p">PLZ und Ort</label><input id="p" type="text"></div>
<div><label for="t">Telefon</label><input id="t" type="tel" autocomplete="tel"></div><div><label for="e">E-Mail</label><input id="e" type="email" autocomplete="email"></div></div>
<label for="b">Bemerkung (optional)</label><input id="b" type="text" maxlength="300">
<label class="chk"><input type="checkbox" id="c"><span>Ich bin einverstanden, dass ${esc(cfg.brand)} diese Anfrage mit meinen Kontaktdaten an das ${esc(amt.name)} sendet.</span></label>
<button class="btn" id="req">Anfrage vorbereiten</button><div class="msg" id="rm" hidden></div></div>`
      : `<h2>Unterlagen anfordern</h2><div class="box"><p>Für dieses Amt ist noch keine E-Mail-Adresse hinterlegt. Fragen Sie telefonisch oder schriftlich nach den Steigerungsbedingungen, dem Lastenverzeichnis, der Schätzung und dem Besichtigungstermin. Die Kontaktangaben stehen in der amtlichen Publikation.</p></div>`}
${past ? '' : `<h2>Bieterdossier als PDF, CHF ${price(cfg.bieterPriceRappen)}</h2><div class="box"><p class="m">Ihr Höchstgebot nach den Regeln der Banken, Fristenplan, Unterlagen-Checkliste und die Schritte bis zum Steigerungstag, ausgerichtet auf Ihren Zweck.</p>
<div class="row"><div><label for="zw">Zweck</label><select id="zw"><option value="selbst">Ich will selbst einziehen</option><option value="anlage">Kapitalanlage</option></select></div>
<div class="zs"><label for="em">Eigenmittel CHF</label><input id="em" type="number" min="0" step="10000"></div><div class="zs"><label for="ek">Bruttoeinkommen pro Jahr CHF</label><input id="ek" type="number" min="0" step="5000"></div>
<div class="za" hidden><label for="mi">Mietertrag pro Jahr CHF</label><input id="mi" type="number" min="0" step="1000"></div><div class="za" hidden><label for="zr">Zielrendite brutto %</label><input id="zr" type="number" min="1" max="15" step="0.1" value="4"></div><div class="za" hidden><label for="sa">Sanierung CHF</label><input id="sa" type="number" min="0" step="10000"></div></div>
<label for="be">E-Mail für die Zustellung</label><input id="be" type="email" autocomplete="email"><label class="chk"><input type="checkbox" id="bw"><span>Ich verlange die sofortige Erstellung und nehme zur Kenntnis, dass damit kein Widerrufsrecht besteht (<a href="/agb">AGB</a>).</span></label>
<button class="btn" id="buy">Bieterdossier bestellen</button><div class="msg" id="bm" hidden></div></div>`}
<p class="m">Dieses Dossier gibt keine Unterlagen des Amts wieder und ist keine Rechts- oder Anlageberatung. Massgebend sind die Publikation und die Steigerungsbedingungen.</p>`,
    script: past ? '' : `<script>const ID=${JSON.stringify(a.id)};
${d.kannAnfragen ? `$('#req').onclick=async()=>{const m=$('#rm');try{await post('/api/steigerungen/'+ID+'/anfrage',{name:$('#n').value,strasse:$('#s').value,plzOrt:$('#p').value,telefon:$('#t').value,email:$('#e').value.trim(),bemerkung:$('#b').value,docs:[...document.querySelectorAll('.doc:checked')].map(x=>x.value),besichtigung:$('#bes').checked,consent:$('#c').checked});say(m,'Bitte prüfen Sie Ihr Postfach: Mit dem Link in unserer E-Mail bestätigen Sie die Anfrage. Erst dann senden wir sie ans Amt.')}catch(e){say(m,e.message,true)}};` : ''}
$('#zw').onchange=()=>{const a=$('#zw').value==='anlage';document.querySelectorAll('.za').forEach(x=>x.hidden=!a);document.querySelectorAll('.zs').forEach(x=>x.hidden=a)};
$('#buy').onclick=async()=>{const m=$('#bm');try{const j=await post('/api/produkt/checkout',{kind:'steigerung',id:ID,zweck:$('#zw').value,eingaben:{eigenmittel:+$('#em').value,einkommen:+$('#ek').value,mietertrag:+$('#mi').value,zielrendite:+$('#zr').value,sanierung:+$('#sa').value},email:$('#be').value.trim(),waiver:$('#bw').checked});location.href=j.url}catch(e){say(m,e.message,true)}};</script>` });
}
const notePage = (title, text, extra = '') => page({ pathname: '/hinweis', noindex: true, title: `${title} – ${cfg.brand}`, desc: title, body: `<h1>${esc(title)}</h1><p class="lead">${esc(text)}</p>${extra}<p><a class="btn ghost" href="/">Zur Startseite</a></p>` });

// --- Routen ---
function mount(app, { stripe, markPaid, limit }) {
  const html = (res, body, code = 200) => res.status(code).set('X-Robots-Tag', 'noindex').type('html').send(body);
  const send = require('./mail').send;

  // Nachbarschaft: kostenlose Kurzpruefung (Zahlen und die drei wichtigsten Vorhaben ohne Adresse), Baualarm
  app.get('/nachbarschaft', (req, res) => res.type('html').send(nachbarPage()));
  app.get('/api/nachbarschaft/scan', limit(12, 600000), async (req, res) => {
    const E = +req.query.E, N = +req.query.N;
    if (!geo.inSwitzerland(E, N)) return res.status(400).json({ error: 'Bitte eine Adresse aus der Liste wählen.' });
    try { const s = await nb.scan(E, N, +req.query.r || 300); track.event('nachbar-scan');
      res.json({ radius: s.radius, commune: s.commune, counts: s.counts, total: s.projects.length, top: s.projects.slice(0, 3).map(p => ({ status: p.status, what: p.what, dist: Math.round(p.dist / 10) * 10, dir: p.dir })),
        // Luftbild des Bundes mit allen Vorhaben als Punkte (nur die ersten drei nummeriert, passend zur Liste)
        luftbild: D.aerial({ E, N, widthM: s.radius * 2.25 * 1.4, wPx: 980, hPx: 700, rings: [s.radius], z: s.radius > 300 ? 9 : 10,
          marks: s.projects.map((p, i) => ({ E: p.E, N: p.N, label: i < 3 ? i + 1 : null, color: { 1001: '#d99a06', 1002: '#c8553d', 1003: '#7a3b8f' }[p.gstat], r: i < 3 ? 12 : 8 })) }) });
    } catch (e) { console.error('Nachbarschaft', e.message); res.status(502).json({ error: 'Das Gebäuderegister ist zurzeit nicht erreichbar. Bitte später erneut versuchen.' }); }
  });
  app.post('/api/nachbarschaft/watch', limit(6, 600000), async (req, res) => {
    const { label, E, N, radius, email } = req.body || {};
    if (typeof label !== 'string' || label.length < 5 || label.length > 160 || !geo.inSwitzerland(+E, +N)) return res.status(400).json({ error: 'Bitte eine Adresse aus der Liste wählen.' });
    if (!mailOk(email)) return res.status(400).json({ error: 'E-Mail-Adresse ungültig.' });
    if (!cfg.mailReady) return res.status(503).json({ error: 'Der E-Mail-Versand ist zurzeit nicht eingerichtet.' });
    const w = nb.watchCreate({ email: email.toLowerCase(), label: label.replace(/[<>]/g, ''), E: +E, N: +N, radius });
    try { if (!w.confirmedAt) await send({ from: cfg.mailFrom, to: w.email, replyTo: cfg.supportEmail, subject: `Baualarm für ${w.label} einschalten`,
      text: `Guten Tag\n\nMit diesem Link schalten Sie den Baualarm für ${w.label} (Umkreis ${w.radius} m) ein:\n${cfg.baseUrl}/nachbarschaft/bestaetigen/${w.token}\n\nHaben Sie das nicht bestellt, ignorieren Sie diese Nachricht.\n\nFreundliche Grüsse\n${cfg.brand}` });
      track.event('baualarm'); res.json({ ok: true });
    } catch (e) { console.error('Baualarm-Mail', e.message); res.status(502).json({ error: 'Die Bestätigungs-E-Mail konnte nicht gesendet werden.' }); }
  });
  app.get('/nachbarschaft/bestaetigen/:token', (req, res) => { const w = nb.watchConfirm(req.params.token);
    html(res, w ? notePage('Baualarm eingeschaltet', `Wir prüfen ${w.label} täglich und melden uns, sobald ein neues Bauvorhaben im Register erscheint.`) : notePage('Link ungültig', 'Dieser Link ist nicht mehr gültig.'), w ? 200 : 404); });
  app.get('/nachbarschaft/abmelden/:token', (req, res) => html(res, notePage('Baualarm abbestellen', 'Möchten Sie die Meldungen zu dieser Adresse beenden?', `<form method="post"><button class="btn">Ja, abbestellen</button></form>`)));
  app.post('/nachbarschaft/abmelden/:token', (req, res) => { nb.watchRemove(req.params.token); html(res, notePage('Baualarm beendet', 'Sie erhalten keine Meldungen mehr. Ihre Adresse und E-Mail wurden gelöscht.')); });

  // Steigerungen: Liste, Dossier, Anfrage ans Amt, Abo
  app.get('/steigerungen', (req, res) => res.type('html').send(listePage(req.query)));
  app.get('/steigerungen/anfrage/:token', (req, res) => { const r = st.requestGet(req.params.token);
    if (!r) return html(res, notePage('Link ungültig', 'Diese Anfrage wurde nicht gefunden.'), 404);
    if (r.sentAt) return html(res, notePage('Anfrage gesendet', `Ihre Anfrage ging am ${st.dateCH(r.sentAt)} an das ${r.amtName}. Die Antwort kommt direkt an ${r.email}.`));
    const a = st.get(r.auctionId);
    html(res, notePage('Anfrage ans Amt senden', `Mit dem Knopf senden wir die folgende Anfrage in Ihrem Namen an das ${r.amtName} (${r.amtEmail}). Sie erhalten eine Kopie.`,
      `<div class="box"><pre style="white-space:pre-wrap;font:inherit;margin:0">${esc(a ? st.requestText(a, r) : '')}</pre></div><form method="post" style="margin:16px 0"><button class="btn">Jetzt ans Amt senden</button></form>`)); });
  // Gesendet wird erst mit diesem POST: Link-Pruefer von Mailprogrammen rufen nur die GET-Seite auf
  app.post('/steigerungen/anfrage/:token', limit(10, 600000), async (req, res) => {
    try { const x = await st.requestConfirm(req.params.token);
      if (x.ok && !x.already) track.event('amt-anfrage');
      html(res, x.ok ? notePage('Anfrage gesendet', `Ihre Anfrage ist beim ${x.r.amtName}. Die Antwort kommt direkt an ${x.r.email}; eine Kopie der Anfrage haben Sie erhalten.`) : notePage('Nicht gesendet', x.error), x.ok ? 200 : 400);
    } catch (e) { console.error('Amt-Anfrage', e.message); html(res, notePage('Nicht gesendet', 'Die Anfrage konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.'), 502); }
  });
  app.post('/api/steigerungen/:id/anfrage', limit(8, 600000), async (req, res) => {
    if (!cfg.mailReady) return res.status(503).json({ error: 'Der E-Mail-Versand ist zurzeit nicht eingerichtet.' });
    let r; try { r = st.requestCreate(req.params.id, req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
    try { await send(st.confirmMail(r)); res.json({ ok: true }); } catch (e) { console.error('Anfrage-Mail', e.message); res.status(502).json({ error: 'Die Bestätigungs-E-Mail konnte nicht gesendet werden.' }); }
  });
  app.post('/api/steigerungen/abo', limit(6, 600000), async (req, res) => {
    if (!cfg.mailReady) return res.status(503).json({ error: 'Der E-Mail-Versand ist zurzeit nicht eingerichtet.' });
    let x; try { x = st.aboCreate(req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
    try { if (!x.confirmedAt) await send({ from: cfg.mailFrom, to: x.email, replyTo: cfg.supportEmail, subject: 'Steigerungs-Meldungen bestätigen',
      text: `Guten Tag\n\nMit diesem Link starten Sie Ihren Testzugang (14 Tage, kostenlos) für Meldungen zu Liegenschaftssteigerungen:\n${cfg.baseUrl}/steigerungen/abo/${x.token}?ok=1\n\nHaben Sie das nicht bestellt, ignorieren Sie diese Nachricht.\n\nFreundliche Grüsse\n${cfg.brand}` });
      track.event('steigerung-abo'); res.json({ ok: true });
    } catch (e) { console.error('Abo-Mail', e.message); res.status(502).json({ error: 'Die Bestätigungs-E-Mail konnte nicht gesendet werden.' }); }
  });
  app.get('/steigerungen/abo/:token', (req, res) => {
    let x = st.aboGet(req.params.token); if (!x) return html(res, notePage('Link ungültig', 'Dieses Abo wurde nicht gefunden.'), 404);
    if (req.query.ok && !x.confirmedAt) x = st.aboConfirm(x.token);
    const plans = Object.entries(cfg.aboPrices).filter(([, id]) => id && stripe).map(([p]) => `<form method="post" action="/steigerungen/abo/${x.token}/plan/${p}" style="display:inline"><button class="btn small">Abo ${p[0].toUpperCase() + p.slice(1)} abschliessen</button></form>`).join(' ');
    const stand = x.endedAt ? 'beendet' : x.plan ? `Abo ${x.plan}` : x.confirmedAt ? `Testzugang bis ${st.dateCH(x.trialEndsAt)}` : 'noch nicht bestätigt';
    html(res, notePage('Ihre Steigerungs-Meldungen', `Stand: ${stand}. Suche: ${x.kantone.length ? x.kantone.join(', ') : 'ganze Schweiz'}, ${x.arten.length ? x.arten.join(', ') : 'alle Objektarten'}${x.maxPreis ? `, bis ${st.chf(x.maxPreis)}` : ''}.`,
      `<p>${plans}</p><p class="m">Die Suche ändern Sie, indem Sie sich auf der Seite Steigerungen mit derselben E-Mail neu eintragen.</p>${x.endedAt ? '' : `<form method="post" action="/steigerungen/abo/${x.token}/ende" style="margin:14px 0"><button class="btn ghost">Meldungen beenden</button></form>`}`)); });
  app.post('/steigerungen/abo/:token/ende', (req, res) => { st.aboEnd(req.params.token); html(res, notePage('Meldungen beendet', 'Sie erhalten keine Meldungen mehr.')); });
  app.post('/steigerungen/abo/:token/plan/:plan', limit(6, 600000), async (req, res) => {
    const x = st.aboGet(req.params.token), priceId = cfg.aboPrices[req.params.plan];
    if (!x || !priceId || !stripe) return html(res, notePage('Nicht verfügbar', 'Dieses Abo kann zurzeit nicht abgeschlossen werden.'), 404);
    try { const s = await stripe.checkout.sessions.create({ mode: 'subscription', customer_email: x.email, line_items: [{ price: priceId, quantity: 1 }], metadata: { aboToken: x.token, aboPlan: req.params.plan },
        subscription_data: { metadata: { aboToken: x.token, aboPlan: req.params.plan } }, success_url: `${cfg.baseUrl}/steigerungen/abo/${x.token}`, cancel_url: `${cfg.baseUrl}/steigerungen/abo/${x.token}` });
      res.redirect(303, s.url);
    } catch (e) { console.error('Stripe Abo', e.message); html(res, notePage('Zahlung nicht möglich', 'Die Zahlung konnte nicht gestartet werden.'), 502); }
  });
  app.get('/steigerungen/:id', async (req, res, next) => { const a = st.get(req.params.id); if (!a) return next(); res.type('html').send(dossierPage(a, await st.locate(a).catch(() => null))); });

  // Bezahlte PDF-Berichte: Nachbarschaftsbericht und Bieterdossier
  app.post('/api/produkt/checkout', limit(10, 600000), async (req, res) => {
    const b = req.body || {}; let label, params, amount, name;
    if (!mailOk(b.email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse für die Zustellung angeben.' });
    if (b.waiver !== true) return res.status(400).json({ error: 'Bitte bestätigen Sie die sofortige Erstellung.' });
    if (b.kind === 'nachbar') {
      if (typeof b.label !== 'string' || b.label.length < 5 || b.label.length > 160 || !geo.inSwitzerland(+b.E, +b.N)) return res.status(400).json({ error: 'Bitte eine Adresse aus der Liste wählen.' });
      label = b.label.replace(/[<>]/g, ''); params = { label, E: +b.E, N: +b.N, radius: Math.max(100, Math.min(1000, +b.radius || 300)), zweck: nb.ZWECK[b.zweck] ? b.zweck : 'eigentum' };
      amount = cfg.nachbarPriceRappen; name = 'Nachbarschaftsbericht';
    } else if (b.kind === 'steigerung') {
      const a = st.get(String(b.id || '')); if (!a || a.datum < st.today()) return res.status(400).json({ error: 'Diese Steigerung ist nicht mehr aktuell.' });
      const e = b.eingaben || {}, n = k => Math.max(0, Math.min(1e9, +e[k] || 0));
      params = { id: a.id, zweck: st.ZWECK[b.zweck] ? b.zweck : 'selbst', eingaben: { eigenmittel: n('eigenmittel'), einkommen: n('einkommen'), mietertrag: n('mietertrag'), zielrendite: Math.min(15, n('zielrendite')), sanierung: n('sanierung') } };
      label = `Steigerung ${a.gemeinde || st.KANTONE[a.kanton]} ${a.datum}`; amount = cfg.bieterPriceRappen; name = 'Bieterdossier';
    } else return res.status(400).json({ error: 'Unbekanntes Produkt.' });
    const o = orders.create({ kind: b.kind, label, params, floor: null, email: b.email.toLowerCase(), lang: 'de', waiverAt: new Date().toISOString() });
    const url = `${cfg.baseUrl}/bericht/${o.id}`; track.event('checkout');
    if (!stripe) { if (!cfg.allowTestCheckout) return res.status(503).json({ error: 'Die Zahlung ist zurzeit nicht verfügbar.' }); markPaid(o.id, { test: true }); return res.json({ url }); }
    try {
      const s = await stripe.checkout.sessions.create({ mode: 'payment', locale: 'de', client_reference_id: o.id, metadata: { orderId: o.id }, customer_email: o.email,
        managed_payments: { enabled: false }, adaptive_pricing: { enabled: false },
        invoice_creation: { enabled: true, invoice_data: { description: `${cfg.brand}: ${name} ${label}`, metadata: { orderId: o.id }, footer: `${cfg.company} · ${cfg.supportEmail}` } },
        line_items: [{ quantity: 1, price_data: { currency: cfg.currency, unit_amount: amount, product_data: { name: `${cfg.brand} – ${name}`, description: label } } }],
        payment_intent_data: { description: `${cfg.brand}: ${name} ${label}`, metadata: { orderId: o.id } }, success_url: `${url}?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${cfg.baseUrl}/${b.kind === 'nachbar' ? 'nachbarschaft' : 'steigerungen/' + params.id}` });
      orders.update(o.id, { sessionId: s.id }); res.json({ url: s.url });
    } catch (e) { console.error('Stripe', e.message); res.status(502).json({ error: 'Die Zahlung konnte nicht gestartet werden.' }); }
  });

  // Admin: Steigerungen und Aemter pflegen, Laeufe von Hand ausloesen
  const adm = express.Router(); adm.use(require('./admin').auth, express.json({ limit: '2mb' }));
  adm.get('/steigerungen', (req, res) => res.json({ steigerungen: st.upcoming().length, aemter: Object.values(st.aemter()), abos: st.aboList().map(x => ({ email: x.email, plan: x.plan, confirmedAt: x.confirmedAt, trialEndsAt: x.trialEndsAt, endedAt: x.endedAt })), baualarm: nb.watchList().length }));
  adm.post('/steigerungen/import', (req, res) => { try { res.json(st.upsert(req.body)); } catch (e) { res.status(400).json({ error: e.message }); } });
  adm.post('/steigerungen/shab', async (req, res) => { try { res.json(await st.importShab({ days: +req.query.days || 7 })); } catch (e) { res.status(502).json({ error: e.message }); } });
  adm.post('/aemter', (req, res) => { try { res.json(st.amtSave(req.body)); } catch (e) { res.status(400).json({ error: e.message }); } });
  adm.post('/laeufe', async (req, res) => res.json({ baualarm: await nb.checkWatches(), abo: await st.notify() }));
  app.use('/admin/api/produkte', adm);

  // Lage der Gemeinden fuer die Luftbilder in der Liste vorab bestimmen (im Hintergrund)
  setTimeout(() => st.warmOrte().catch(e => console.error('Orte', e.message)), 20e3).unref();

  // Taegliche Laeufe (06:15 Schweizer Zeit): SHAB-Import (falls eingeschaltet), Abo-Meldungen, Baualarm
  let lastRun = '';
  setInterval(async () => {
    const now = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Zurich' }), day = now.slice(0, 10);
    if (now.slice(11, 16) < '06:15' || lastRun === day) return; lastRun = day;
    try { if (cfg.shabImport) console.log('SHAB-Import', await st.importShab()); } catch (e) { console.error('SHAB-Import', e.message); }
    try { console.log('Steigerungs-Abo', await st.notify()); } catch (e) { console.error('Steigerungs-Abo', e.message); }
    try { console.log('Baualarm', await nb.checkWatches()); } catch (e) { console.error('Baualarm', e.message); }
  }, 10 * 60e3).unref();
}
// Stripe-Webhook: Abo abgeschlossen oder beendet
function onStripe(event) {
  const o = event.data.object, m = o.metadata || {};
  if (event.type === 'checkout.session.completed' && o.mode === 'subscription' && m.aboToken) st.aboActivate(m.aboToken, m.aboPlan, o.subscription);
  if (event.type === 'customer.subscription.deleted' && m.aboToken) st.aboEnd(m.aboToken);
}
module.exports = { mount, onStripe };
