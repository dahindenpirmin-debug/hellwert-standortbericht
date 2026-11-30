// Empfehlungscode aus ?p=CODE fuer 30 Tage merken (nur im Browser, fuer die Provision des Partners)
(function () { try { const p = new URLSearchParams(location.search).get('p'); if (p && /^[A-Za-z0-9-]{3,24}$/.test(p)) localStorage.setItem('lb-partner', JSON.stringify({ c: p, t: Date.now() })); } catch (e) { /* */ } })();
function partnerCode() { try { const x = JSON.parse(localStorage.getItem('lb-partner') || 'null'); return x && Date.now() - x.t < 30 * 864e5 ? x.c : undefined; } catch (e) { return undefined; } }
(async function () {
  const $ = id => document.getElementById(id);
  const lang = (document.documentElement.lang || 'de').slice(0, 2);
  const T = { de: { pick: 'Bitte wählen Sie die Adresse aus der Vorschlagsliste.', waiver: 'Bitte bestätigen Sie die Bedingungen.', cancelled: 'Die Zahlung wurde abgebrochen. Ihre Angaben können Sie erneut absenden.', picked: '✓ Adresse aus dem amtlichen Verzeichnis gewählt', error: 'Fehler' },
    fr: { pick: "Veuillez choisir l'adresse dans la liste de suggestions.", waiver: 'Veuillez confirmer les conditions.', cancelled: 'Le paiement a été annulé. Vous pouvez renvoyer vos données.', picked: '✓ Adresse choisie dans le répertoire officiel', error: 'Erreur' },
    it: { pick: "Scegliete l'indirizzo dall'elenco dei suggerimenti.", waiver: 'Confermate le condizioni.', cancelled: 'Il pagamento è stato annullato. Potete inviare nuovamente i vostri dati.', picked: '✓ Indirizzo scelto dal registro ufficiale', error: 'Errore' },
    en: { pick: 'Please choose the address from the list of suggestions.', waiver: 'Please confirm the terms.', cancelled: 'The payment was cancelled. You can submit your details again.', picked: '✓ Address chosen from the official register', error: 'Error' } }[lang] || {};
  const cfg = await fetch('/api/config').then(r => r.json()).catch(() => ({}));
  if (!$('order')) return;
  if (cfg.testMode) $('testBanner').hidden = false;
  if (new URLSearchParams(location.search).has('abgebrochen')) showErr(T.cancelled);

  let picked = null, items = [], active = -1, timer = null, seq = 0;
  const addr = $('addr'), sugg = $('sugg');
  function showErr(m) { $('err').textContent = m; $('err').hidden = !m; }
  function render() {
    sugg.innerHTML = '';
    items.forEach((it, i) => { const li = document.createElement('li'); li.role = 'option'; li.textContent = it.label; li.setAttribute('aria-selected', i === active); li.onmousedown = e => { e.preventDefault(); choose(i); }; sugg.append(li); });
    sugg.hidden = !items.length;
  }
  function choose(i) { picked = items[i]; addr.value = picked.label; items = []; render(); $('picked').textContent = T.picked; $('picked').hidden = false; showErr(''); }
  addr.addEventListener('input', () => {
    picked = null; $('picked').hidden = true; clearTimeout(timer);
    const q = addr.value.trim(); if (q.length < 3) { items = []; return render(); }
    timer = setTimeout(async () => {
      const my = ++seq;
      try { const r = await fetch('/api/search?q=' + encodeURIComponent(q)).then(r => r.json()); if (my !== seq) return; items = Array.isArray(r) ? r : []; active = -1; render(); } catch { /* still */ }
    }, 250);
  });
  addr.addEventListener('keydown', e => {
    if (sugg.hidden) return;
    if (e.key === 'ArrowDown') { active = Math.min(items.length - 1, active + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter' && active >= 0) { choose(active); e.preventDefault(); }
    else if (e.key === 'Escape') { items = []; render(); }
  });
  addr.addEventListener('blur', () => setTimeout(() => { items = []; render(); }, 150));

  $('order').addEventListener('submit', async e => {
    e.preventDefault(); showErr('');
    if (!picked) return showErr(T.pick);
    if (!$('waiver').checked) return showErr(T.waiver);
    const btn = $('go'); btn.disabled = true;
    try {
      const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: picked.label, E: picked.E, N: picked.N, floor: $('floor').value, email: $('email').value.trim(), waiver: true, lang, partner: partnerCode() }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || T.error);
      location.href = d.url;
    } catch (err) { showErr(err.message); btn.disabled = false; }
  });
})();
