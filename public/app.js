(async function () {
  const $ = id => document.getElementById(id);
  const cfg = await fetch('/api/config').then(r => r.json()).catch(() => ({}));
  if (!$('order')) return;
  if (cfg.testMode) $('testBanner').hidden = false;
  if (new URLSearchParams(location.search).has('abgebrochen')) showErr('Die Zahlung wurde abgebrochen. Ihre Angaben können Sie erneut absenden.');

  let picked = null, items = [], active = -1, timer = null, seq = 0;
  const addr = $('addr'), sugg = $('sugg');
  function showErr(m) { $('err').textContent = m; $('err').hidden = !m; }
  function render() {
    sugg.innerHTML = '';
    items.forEach((it, i) => { const li = document.createElement('li'); li.role = 'option'; li.textContent = it.label; li.setAttribute('aria-selected', i === active); li.onmousedown = e => { e.preventDefault(); choose(i); }; sugg.append(li); });
    sugg.hidden = !items.length;
  }
  function choose(i) { picked = items[i]; addr.value = picked.label; items = []; render(); $('picked').textContent = '✓ Adresse aus dem amtlichen Verzeichnis gewählt'; $('picked').hidden = false; showErr(''); }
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
    if (!picked) return showErr('Bitte wählen Sie die Adresse aus der Vorschlagsliste.');
    if (!$('waiver').checked) return showErr('Bitte bestätigen Sie die Bedingungen.');
    const btn = $('go'); btn.disabled = true;
    try {
      const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: picked.label, E: picked.E, N: picked.N, floor: $('floor').value, email: $('email').value.trim(), waiver: true }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Fehler');
      location.href = d.url;
    } catch (err) { showErr(err.message); btn.disabled = false; }
  });
})();
