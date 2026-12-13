/* The church's name, logo and colours (Setup -> Church name, logo and colours), so any church can make the panel and
   the graphics its own. An empty box keeps the built-in look: the colours in <html data-main data-hi data-dark>, the
   header's logo and name. Kept in this browser and, in the desktop app, in control/data/church.json (so the iPad and
   a backup get it too). The panel's colours follow them in light and dark; every graphic gets them in its address
   (cc= main, ch= highlight, cd= dark, org= name, event= second line, logo=), so vMix and OBS follow too.
   The same file is in both repositories. */
(function () {
  const root = document.documentElement, KEY = 'church';
  const SERVED = /^https?:/.test(location.protocol);
  const D = { main: root.dataset.main || '#3d8bfd', hi: root.dataset.hi || '#f5b83d', dark: root.dataset.dark || '#161c24' };
  let C = {}; try { C = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  let H = null; // the header as built: { logo, sub }

  // ---------- colour sums
  const HEX = /^#?[0-9a-f]{6}$/i;
  const ok = v => typeof v === 'string' && HEX.test(v.trim());
  const norm = v => '#' + v.trim().replace('#', '').toLowerCase();
  const rgb = h => [1, 3, 5].map(i => parseInt(norm(h).slice(i, i + 2), 16));
  const hex = a => '#' + a.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const c = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  // move a colour toward black (or white) until it reads on the background
  const fit = (c, bg, need, to) => { let v = c; for (let i = 0; i < 20 && contrast(v, bg) < need; i++) v = mix(v, to, .08); return v; };
  const onText = c => contrast(c, '#ffffff') >= 3 ? '#ffffff' : '#16130f';

  const col = k => ok(C[k]) ? norm(C[k]) : D[k];
  function colours() {
    const main = col('main'), hi = col('hi'), dark = col('dark'), s = root.style;
    const V = {};
    if (root.dataset.theme === 'light') {
      const acc = fit(main, '#ffffff', 3.2, '#000000');
      Object.assign(V, {
        '--orange': acc, '--chip': acc, '--on': onText(acc), '--gold': fit(hi, '#ffffff', 3, '#000000'), '--navy': mix('#ffffff', main, .16),
        '--ink': mix('#f8f9fb', main, .03), '--char': '#ffffff', '--side': mix('#f1f3f6', main, .05), '--field': '#ffffff',
        '--raised': mix('#eef1f5', main, .06), '--raised2': mix('#e1e6ec', main, .09), '--line': mix('#e1e5ea', main, .07),
        '--check1': mix('#e9ecf0', main, .04), '--check2': mix('#f4f6f8', main, .03),
      });
    } else {
      const base = mix('#10141a', dark, .22);
      const acc = fit(main, base, 3.2, '#ffffff');
      Object.assign(V, {
        '--orange': acc, '--chip': acc, '--on': onText(acc), '--gold': fit(hi, base, 3, '#ffffff'), '--navy': mix(dark, main, .25),
        '--ink': base, '--char': mix('#161b22', dark, .22), '--side': mix('#0c1015', dark, .18), '--field': mix('#0d1116', dark, .18),
        '--raised': mix('#1c222a', dark, .22), '--raised2': mix('#262e38', dark, .24), '--line': mix('#232a33', dark, .22),
        '--check1': mix('#1a1f26', dark, .2), '--check2': mix('#14181e', dark, .2),
      });
    }
    Object.entries(V).forEach(([k, v]) => s.setProperty(k, v));
  }

  // ---------- header
  function imgUrl(v) {
    v = String(v).trim();
    if (/^(https?:|data:)/i.test(v)) return v;
    if (/^[a-zA-Z]:[\\/]|^\\\\/.test(v)) return null; // a full path: the graphics can use it, the panel cannot
    return '../images/' + encodeURI(v.replace(/\\/g, '/'));
  }
  function header() {
    const img = document.querySelector('header .sq img'), sub = document.querySelector('header h1 span');
    if (!img || !sub) return;
    if (!H) H = { logo: img.getAttribute('src'), sub: sub.textContent };
    const u = C.logo && C.logo !== '-' ? imgUrl(C.logo) : null;
    img.onerror = () => { img.onerror = null; img.src = H.logo; };
    img.src = u || H.logo;
    img.style.visibility = C.logo === '-' ? 'hidden' : '';
    const t = [C.name, C.line].map(x => (x || '').trim()).filter(Boolean);
    sub.textContent = t.length ? t.join(' · ') : H.sub;
  }
  const apply = () => { colours(); header(); };

  // ---------- save
  let saveT = null;
  function save(msg) {
    try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {}
    apply();
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      if (!SERVED) { msg && msg('Saved in this browser (open the panel in the desktop app to save to file)'); return; }
      try {
        const r = await fetch('/__data/church', { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(C, null, 1) });
        msg && msg(r.ok ? '✔ Saved ' + new Date().toLocaleTimeString() : '✖ Could not save to file (' + r.status + '), kept in this browser');
      } catch (e) { msg && msg('✖ Panel server not running: kept in this browser'); }
    }, 400);
  }
  async function load() {
    if (!SERVED) return;
    try {
      const r = await fetch('/__data/church', { cache: 'no-store' });
      if (r.ok) { const d = await r.json(); if (d && typeof d === 'object') { C = d; try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} apply(); } }
    } catch (e) {}
  }

  // ---------- what every graphic gets (only what was set; a graphic's own box wins over org / event / logo)
  function params() {
    const p = {};
    if (ok(C.main)) p.cc = norm(C.main).slice(1);
    if (ok(C.hi)) p.ch = norm(C.hi).slice(1);
    if (ok(C.dark)) p.cd = norm(C.dark).slice(1);
    if ((C.name || '').trim()) p.org = C.name.trim();
    if ((C.line || '').trim()) p.event = C.line.trim();
    if ((C.logo || '').trim()) p.logo = C.logo.trim();
    return p;
  }

  // ---------- the settings page
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function page(box) {
    if (!H) header();
    const colRow = (k, lbl, help) => `<div class="fld"><label>${lbl}</label><div class="clr">
      <input type="color" data-c="${k}" value="${col(k)}"><input type="text" data-t="${k}" value="${esc(ok(C[k]) ? norm(C[k]) : '')}" placeholder="${D[k]} (built in)" maxlength="7">
      <button type="button" class="b" data-r="${k}" title="Back to the built-in colour">Reset</button></div><p class="hint" style="margin:4px 0 0">${help}</p></div>`;
    box.innerHTML = `<div class="card"><h2>Church name, logo and colours</h2>
      <p class="hint">For any church using this panel. Leave a box empty to keep the built-in look. The panel follows at once; each graphic gets the new name, logo and colours the next time it is shown or updated (a graphic's own Top-left name / Logo box still wins).</p>
      <div class="fgrid">
        <div class="fld"><label>Church name (short)</label><input type="text" data-k="name" value="${esc(C.name)}" placeholder="e.g. Grace SDA Church"></div>
        <div class="fld"><label>Second line</label><input type="text" data-k="line" value="${esc(C.line)}" placeholder="e.g. Seventh-day Adventist Church, Sydney"></div>
        <div class="fld wide"><label>Logo</label><div class="cg-pick chlogo">
          <img class="chlg" alt=""><input type="text" data-k="logo" value="${esc(C.logo === '-' ? '' : C.logo)}" placeholder="${C.logo === '-' ? 'No logo' : 'The built-in logo'}" readonly tabindex="-1">
          ${SERVED ? `<button type="button" class="b go cg-sm" data-pick="logo" data-to="logos">Choose&hellip;</button>` : ''}
          <button type="button" class="b cg-sm" id="chLgDef">Built-in logo</button><button type="button" class="b cg-sm" id="chLgNone">No logo</button></div>
          <p class="hint" style="margin:4px 0 0">${SERVED ? 'Choose the picture file: it is copied into the panel, so nothing to type. A PNG with a see-through background looks best; white or light logos suit the dark graphics.' : 'Open the panel in the desktop app to choose a logo.'}</p></div>
        ${colRow('main', 'Main colour', 'Buttons and highlights in the panel; the main colour of the graphics.')}
        ${colRow('hi', 'Highlight colour', 'Small accents: labels, lines, numbers (often gold).')}
        ${colRow('dark', 'Dark colour', 'The dark panels behind the words in the graphics, and a hint of it in the panel.')}
      </div>
      <div class="chsample"><span class="b go">Main</span><span class="chhi">Highlight</span><span class="chdark">Dark</span></div>
      <div class="btns" style="margin-top:14px"><button type="button" class="b" id="chReset">Back to the built-in look</button></div>
      <p class="hint" id="chSave"></p></div>`;
    const msg = t => { const el = box.querySelector('#chSave'); if (el) el.textContent = t; };
    const sample = () => {
      const d = box.querySelector('.chdark'), h = box.querySelector('.chhi');
      if (d) { d.style.background = col('dark'); d.style.color = '#fff'; }
      if (h) { h.style.color = col('hi'); h.style.borderColor = col('hi'); }
    };
    const lgShow = () => { const i = box.querySelector('.chlg'); const u = C.logo === '-' ? null : C.logo ? imgUrl(C.logo) : (H && H.logo); i.onerror = () => { i.style.display = 'none'; }; i.style.display = u ? '' : 'none'; if (u) i.src = u; };
    const lgSet = v => { if (v) C.logo = v; else delete C.logo; const t = box.querySelector('[data-k=logo]'); t.value = v === '-' ? '' : (v || ''); t.placeholder = v === '-' ? 'No logo' : 'The built-in logo'; save(msg); lgShow(); };
    box.querySelector('#chLgDef').onclick = () => lgSet('');
    box.querySelector('#chLgNone').onclick = () => lgSet('-');
    lgShow();
    sample();
    box.querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => { C[el.dataset.k] = el.value; save(msg); if (el.dataset.k === 'logo') lgShow(); }));
    box.querySelectorAll('[data-c]').forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.c; C[k] = el.value; box.querySelector(`[data-t="${k}"]`).value = el.value; save(msg); sample();
    }));
    box.querySelectorAll('[data-t]').forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.t, v = el.value.trim();
      if (!v) delete C[k]; else if (ok(v)) C[k] = norm(v); else return;
      box.querySelector(`[data-c="${k}"]`).value = col(k); save(msg); sample();
    }));
    box.querySelectorAll('[data-r]').forEach(el => el.onclick = () => {
      const k = el.dataset.r; delete C[k]; box.querySelector(`[data-t="${k}"]`).value = ''; box.querySelector(`[data-c="${k}"]`).value = D[k]; save(msg); sample();
    });
    box.querySelector('#chReset').onclick = async () => {
      if (window.UI && UI.confirm && !(await UI.confirm('Back to the built-in look?', 'Clears the name, logo and colours set here.'))) return;
      C = {}; save(msg); page(box);
    };
  }

  window.CHURCH = { params, page, apply, get: () => Object.assign({}, C) };
  colours();
  new MutationObserver(colours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  const start = () => { header(); load(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
