/* vMix GT titles: a light replacement for the HTML lower thirds (no hidden browser per input).
   Setup > "Graphics type" switches between HTML (default) and GT. With GT on, SHOW / HIDE / Update of a lower third
   that has a title in ../titles (made by dev-tools/make-gt-titles.ps1, listed in titles.json) use SetText / SetImage and
   the title's own animations. Each title is its own vMix input ("GT - Speaker"), added the first time it is used.
   The HTML graphic is still used for: OBS, IN-HOUSE / BOTH, graphics without a GT title, a typed "vMix input name",
   pictures from the web, and text too long for the GT title (GT cannot shrink a panel that follows its text). */
(function () {
  let LIST = null;
  const load = async () => { if (!LIST) try { const r = await fetch(new URL('../titles/titles.json', location.href), { cache: 'no-store' }); if (r.ok) LIST = await r.json(); } catch (e) {} return LIST || {}; };
  const isObs = () => window.PANEL_ENGINE === 'obs';
  const on = () => !isObs() && store.get('gfxType', 'html') === 'gt';
  const dest = () => window.panelDest ? window.panelDest() : 'live';
  // a file of the graphics folder, as a path on the computer that runs vMix
  const pcPath = rel => { const p = decodeURIComponent(new URL('../' + rel, BASE).pathname); return /^\/\w:/.test(p) ? p.slice(1).replace(/\//g, '\\') : p; };
  const isWeb = v => /^(https?:|data:)/i.test(v);
  const picPath = v => /^[a-z]:[\\/]|^\\\\/i.test(v) ? v.replace(/\//g, '\\') : /^file:/i.test(v) ? decodeURIComponent(new URL(v).pathname).slice(1).replace(/\//g, '\\') : pcPath('images/' + v.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/'));

  // the panel's own fonts, loaded only to measure text
  let fonts = null;
  const needFonts = () => fonts || (fonts = new FontFace('GT Measure', `url("${new URL('../fonts/Montserrat.ttf', location.href).href}")`, { weight: '100 900' }).load().then(f => document.fonts.add(f)).catch(() => {}));
  const cx = document.createElement('canvas').getContext('2d');
  async function fits(t, txt) {
    await needFonts();
    return Object.entries(t.fits || {}).every(([k, f]) => { cx.font = `${f.weight} ${f.size}px "GT Measure", sans-serif`; const s = txt[k] || ''; return cx.measureText(f.upper ? s.toUpperCase() : s).width <= f.max; });
  }
  // GT has no "fill and crop": a title can hold a picture at several zooms ("photo", "photo 135" ...). Picks the zoom that
  // fills the box for this picture's shape; null = not known or too long, so the HTML graphic is used
  async function zoomFor(list, v) {
    if (!v) return list[0];
    const src = /^[a-z]:[\\/]|^\\\\|^file:/i.test(v) ? '/__file?p=' + encodeURIComponent(picPath(v)) : new URL('../images/' + v.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/'), location.href).href;
    const r = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth / i.naturalHeight); i.onerror = () => ok(0); i.src = src; setTimeout(() => ok(0), 3000); });
    if (!r) return null;
    const need = Math.max(r, 1 / r) * 100; return list.find(z => z >= need - 2) || null;
  }
  // blank = the graphic's default, "-" = hidden, the same as the HTML graphics
  const textOf = (t, v) => Object.fromEntries(Object.entries(t.text).map(([k, d]) => { const x = v[k] == null || v[k] === '' ? d : String(v[k]); return [k, x === '-' ? '' : x]; }));

  // the GT title to use for this graphic now, or null = use the HTML graphic
  async function pick(g) {
    if (!on() || g.kind !== 'lt' || dest() !== 'live' || customInput(g)) return null;
    const t = (await load())[g.id]; if (!t) return null;
    if (Object.keys(t.images || {}).some(k => isWeb(vals[k] || ''))) return null;
    const txt = textOf(t, vals);
    if (!await fits(t, txt)) { UI.toast('Long text: using the HTML graphic for this one'); return null; }
    const zoom = {};
    for (const [k, list] of Object.entries(t.zooms || {})) { const x = String(vals[k] || '').trim(); if (x === '-') continue; if (!(zoom[k] = await zoomFor(list, x))) { UI.toast('This photo needs the HTML graphic'); return null; } }
    return { t, txt, zoom };
  }
  const adding = {};
  async function ensure(id, t) {
    await vmixState(); if (VMIX.titles.has(t.input)) return true;
    return adding[id] || (adding[id] = (async () => {
      const before = await vmixKeys(); if (!before) return false;
      await api('AddInput', { Value: 'Title|' + pcPath('titles/' + encodeURIComponent(id) + '.gtzip') });
      for (let i = 0; i < 20; i++) {
        await wait(250); const k = (await vmixKeys() || []).find(x => !before.includes(x));
        if (k) { await api('SetInputName', { Input: k, Value: t.input }); await wait(250); await vmixState(); return VMIX.titles.has(t.input); }
      }
      return false;
    })().finally(() => { delete adding[id]; }));
  }
  async function fill({ t, txt, zoom }, v) {
    const set = (name, s) => api('SetText', { Input: t.input, SelectedName: name + '.Text', Value: s });
    // lines listed in fits have an invisible copy ("name box") that the panel behind the text follows
    for (const [k, s] of Object.entries(txt)) { if ((t.fits || {})[k]) await set(k + ' box', s); await set(k, s); }
    for (const [k, def] of Object.entries(t.images || {})) {
      const x = String(v[k] || '').trim();
      for (const z of (t.zooms || {})[k] || [100]) {
        const name = (z === 100 ? k : k + ' ' + z) + '.Source', use = x !== '-' && z === (zoom[k] || 100);
        if (use) await api('SetImage', { Input: t.input, SelectedName: name, Value: x ? picPath(x) : pcPath(def) });
        await api(use ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: t.input, SelectedName: name });
      }
    }
  }

  const html = { show, hide, update };
  show = async function (g) {
    const v = { ...vals }, p = await pick(g); if (!p) return html.show(g);
    if (!await ensure(g.id, p.t)) { UI.toast('vMix did not add the GT title: using the HTML graphic', 'warning'); return html.show(g); }
    await fill(p, v);
    await api('OverlayInput' + g.ch + 'In', { Input: p.t.input }); OVSHOWN[g.ch] = g.id;
    log('✔ ' + p.t.input + ' updated and shown');
  };
  // hide / update follow what is really on the overlay, so they are right after a page reload or a change of setting
  const onAirGt = async g => { if (isObs() || g.kind !== 'lt' || dest() !== 'live') return null; const t = (await load())[g.id]; if (!t) return null; await vmixState(); return VMIX.ovs[g.ch] === t.input ? t : null; };
  hide = async function (g) {
    const t = await onAirGt(g); if (!t) return html.hide(g);
    await api('OverlayInput' + g.ch + 'Out', { Input: t.input }); if (OVSHOWN[g.ch] === g.id) delete OVSHOWN[g.ch];
    log('✔ ' + t.input + ' hidden');
  };
  update = async function (g) {
    const v = { ...vals }, p = await pick(g), t = await onAirGt(g);
    if (!p) return t ? show(g) : html.update(g);   // GT is on air but the new text needs HTML: replace it
    if (!t && VMIX.ovs[g.ch] && OVSHOWN[g.ch] === g.id) return html.update(g);   // the HTML version is on air
    if (!await ensure(g.id, p.t)) return html.update(g);
    await fill(p, v); log('✔ ' + p.t.input + ' updated'); return p.t.input;
  };

  // ---- Setup > Graphics type ----
  const btn = document.createElement('button'); btn.textContent = '▤ Graphics type (GT / HTML)'; btn.onclick = page; $('#nav').appendChild(btn);
  async function page() {
    cur = null; document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); btn.classList.add('on');
    const L = await load(), n = Object.keys(L).length, obs = isObs(), gt = on();
    $('#form').innerHTML = `<div class="card"><h2>Graphics type</h2>
      <p class="hint"><b>GT</b>: vMix's own titles for ${n} lower thirds. Much lighter on the computer, because vMix does not need a hidden browser for them. <b>HTML</b>: the original graphics, for everything. Full screens, the ticker, Custom, hymn lyrics, logos and the in-house screens always use HTML.</p>
      ${obs ? '<div class="note">OBS always uses the HTML graphics. GT titles are for vMix.</div>' : `
      <label>Lower thirds in vMix</label><select id="gtSel"><option value="html">HTML (original)</option><option value="gt" ${gt ? 'selected' : ''}>GT titles (light)</option></select>
      <p class="hint">GT needs the fonts Montserrat and Crimson Text on the vMix computer. Without them the text shows in Segoe UI.</p>
      <div class="btns"><button class="b" id="gtFonts">Install the fonts on the vMix computer</button><button class="b go" id="gtLoad">Add the GT titles to vMix</button></div>
      <p class="hint">Titles are also added by themselves the first time they are shown (about a second). After adding: vMix → <b>Save Preset</b>.</p>`}
      <div id="gtLog" class="hint" style="margin-top:10px;white-space:pre-line"></div></div>`;
    if (obs) return;
    const out = t => { const e = $('#gtLog'); if (e) e.textContent += t + '\n'; };
    $('#gtSel').onchange = e => { store.set('gfxType', e.target.value); UI.toast(e.target.value === 'gt' ? 'Lower thirds now use GT titles' : 'Lower thirds now use HTML'); };
    $('#gtFonts').onclick = async () => {
      let r; try { r = await fetch('/__fonts', { method: 'POST', headers: { 'X-Panel': '1' } }).then(x => x.ok ? x.json() : { error: 'This version of the app cannot install fonts.' }); } catch (e) { r = { error: 'The app did not answer.' }; }
      out(r.error ? '✕ ' + r.error : '✔ ' + r.message);
    };
    $('#gtLoad').onclick = async e => {
      e.target.disabled = true; let made = 0, bad = 0;
      for (const [id, t] of Object.entries(L)) { await vmixState(); if (VMIX.titles.has(t.input)) { out('· ' + t.input + ' is already there'); continue; } if (await ensure(id, t)) { made++; out('✔ ' + t.input); } else { bad++; out('✕ ' + t.input + ': not added'); } }
      out(`Added ${made}${bad ? ', not added ' + bad : ''}.`); e.target.disabled = false;
    };
  }
})();
