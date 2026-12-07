/* Stinger 1-8 for the Control Panel.
   - Header: which stinger every Stinger button in the panel plays (Stinger 1 ... 8).
   - Stingers page: the 8 stingers. 1-4 are the church's own and stay as they are. 5-8 come with a stinger too, and
     each can be replaced with your own video (and put back to the default).
   - The defaults are in inputs.json ("stingers"); the vMix preset and "Set up OBS" already have all 8 set up.
   - Replacing a stinger: the video is copied into stinger/custom, then
       vMix: the panel saves the open preset, points that Stinger slot at the new video (cut point and length too)
             and opens the preset again (vMix has no command to change a stinger directly). A few seconds: do it
             before the service.
       OBS:  the "Stinger N" transition gets the new video and cut point straight away.
   Same file in the MGSDA and ANZGAC packages and in both desktop apps. */
(function () {
  const SERVED = /^https?:$/.test(location.protocol);
  const OBSM = () => window.PANEL_ENGINE === 'obs';
  const $ = s => document.querySelector(s);
  const escH = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = (t, k) => window.UI ? UI.toast(t, k) : console.log(t);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const I = (n, c) => window.ic ? ic(n, c) : '';

  let DEF = [];              // [{slot, name, file, point, len, fixed}]
  let MINE = {};             // your own stingers: { "5": {name, file, point, len} }
  const slotInfo = n => MINE[n] || DEF.find(d => d.slot === n) || { slot: n, name: 'Stinger ' + n, point: 600, len: 1200 };
  const label = n => n + ' · ' + slotInfo(n).name + (MINE[n] ? ' ★' : '');

  async function load() {
    try { const spec = await fetch('inputs.json', { cache: 'no-store' }).then(r => r.json()); DEF = spec.stingers || []; } catch (e) {}
    if (!DEF.length) DEF = [{ slot: 1, name: 'Sweep', fixed: true, point: 600, len: 1200 }, { slot: 2, name: 'Reveal', fixed: true, point: 600, len: 4200 }];
    if (SERVED) MINE = await fetch('/__data/stingers', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({})) || {};
    else MINE = store.get('stingersMine', {});
    drawSel();
  }
  async function saveMine() {
    if (SERVED) await fetch('/__data/stingers', { method: 'POST', headers: { 'X-Panel': '1' }, body: JSON.stringify(MINE) });
    else store.set('stingersMine', MINE);
  }

  /* ---------- every Stinger button plays the chosen one ---------- */
  const chosen = () => Math.min(8, Math.max(1, +store.get('stinger', 1) || 1));
  const origApi = api;
  api = function (fn, p) { if (fn === 'Stinger1') fn = 'Stinger' + chosen(); return origApi(fn, p); };
  window.api = api;

  function drawSel() {
    let s = $('#stingSel');
    if (!s) {
      const conn = document.querySelector('header .conn'); if (!conn) return;
      conn.insertAdjacentHTML('beforebegin', '<select id="stingSel" title="Which stinger every Stinger button plays"></select>');
      s = $('#stingSel');
      s.onchange = () => { store.set('stinger', +s.value); toast('Stinger buttons now play Stinger ' + label(+s.value)); if ($('#stPage')) page(); };
    }
    s.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">Stinger ${escH(label(n))}</option>`).join('');
    s.value = String(chosen());
  }

  /* ---------- the page ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>
  #stPage .st { display:grid; grid-template-columns:48px 1fr auto; gap:12px; align-items:center; padding:12px; margin-bottom:8px; border:1px solid var(--line); border-radius:4px; }
  #stPage .st.on { border-color:#3ecf6e; box-shadow:inset 4px 0 0 #3ecf6e; }
  #stPage .st .n { font-size:26px; font-weight:800; text-align:center; opacity:.85; }
  #stPage .st b { font-size:15px; white-space:nowrap; } #stPage .st small { display:block; font-size:12px; color:var(--mut); margin-top:2px; }
  #stPage .st .acts { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
  #stPage .tag { white-space:nowrap; font-size:10px; font-weight:800; padding:2px 6px; border-radius:3px; margin-left:6px; vertical-align:2px; background:rgba(255,255,255,.1); }
  #stPage .tag.mine { background:#f0aa28; color:#111; }
  #stPage .stForm { grid-column:1/-1; display:flex; gap:10px; flex-wrap:wrap; align-items:end; padding-top:8px; border-top:1px dashed var(--line); }
  #stPage .stForm label { font-size:12px; color:var(--mut); display:flex; flex-direction:column; gap:4px; }
  #stPage .stForm input { width:120px; } #stPage .stForm input.nm { width:200px; }
  </style>`);

  function page() {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); const nb = $('#navST'); if (nb) nb.classList.add('on');
    const eng = OBSM() ? 'OBS' : 'vMix';
    $('#form').innerHTML = `<div class="card" id="stPage"><h2>Stingers</h2>
      <p class="hint">Eight stingers, all set up in ${eng} already. Pick the one every <b>Stinger</b> button plays with <b>Use</b> (or at the top). Stingers 1-4 are fixed. Stingers 5-8 can be <b>replaced with your own</b> video (a .mov or .webm with a see-through background), and put back with <b>Default</b>.</p>
      <div id="stList"></div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    const on = chosen();
    $('#stList').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n => {
      const s = slotInfo(n), d = DEF.find(x => x.slot === n) || {}, fixed = n <= 4, mine = !!MINE[n];
      return `<div class="st${n === on ? ' on' : ''}" data-n="${n}"><div class="n">${n}</div>
        <div><b>${escH(s.name)}</b>${fixed ? '<span class="tag">FIXED</span>' : mine ? '<span class="tag mine">YOUR OWN</span>' : '<span class="tag">REPLACEABLE</span>'}
          <small>Cut at ${+s.point || 600} ms · ${((+s.len || 1200) / 1000).toFixed(1)} s${mine ? ' · default: ' + escH(d.name || '') : ''}</small></div>
        <div class="acts"><button class="sb${n === on ? ' go' : ''}" data-a="use">${n === on ? 'In use' : 'Use'}</button>
          <button class="sb" data-a="play" title="Plays Stinger ${n} from PREVIEW to PROGRAM">${I('play')} Play</button>
          ${fixed ? '' : `<button class="sb" data-a="mine">${I('upload')} Replace…</button>${mine ? `<button class="sb" data-a="def">${I('rotate-ccw')} Default</button>` : ''}`}</div></div>`;
    }).join('');
    $('#stList').querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(+b.closest('.st').dataset.n, b.dataset.a, b.closest('.st')));
  }

  async function act(n, a, row) {
    if (a === 'use') { store.set('stinger', n); drawSel(); page(); toast('Stinger buttons now play Stinger ' + label(n)); return; }
    if (a === 'play') { try { await origApi('Stinger' + n, {}); log('✔ Stinger ' + n + ' (' + slotInfo(n).name + '): PREVIEW to PROGRAM'); } catch (e) { UI.alert('Could not play it: ' + e.message, 'error'); } return; }
    if (a === 'def') {
      const d = DEF.find(x => x.slot === n); if (!d) return;
      if (!await UI.confirm(`Put Stinger ${n} back to "${d.name}"?` + (OBSM() ? '' : ' vMix saves and opens its preset again (a few seconds): do it before the service.'), 'Put it back')) return;
      if (await apply(n, { name: d.name, file: d.file, point: d.point, len: d.len })) { delete MINE[n]; await saveMine(); drawSel(); page(); toast('Stinger ' + n + ' is "' + d.name + '" again'); }
      return;
    }
    if (a === 'mine') {
      if (!SERVED) { UI.alert('Open the panel from the app to upload a stinger.', 'info'); return; }
      const f = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'video/*,.mov,.webm,.mp4,.avi'; i.onchange = () => res(i.files[0]); i.click(); });
      if (!f) return;
      // its length, if the browser can read it (ProRes / Animation .mov often cannot: then type it)
      const len = await new Promise(res => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => res(Math.round(v.duration * 1000) || 0); v.onerror = () => res(0); v.src = URL.createObjectURL(f); setTimeout(() => res(0), 4000); });
      const m = /cut at (\d+)\s*ms/i.exec(f.name);
      row.querySelectorAll('.stForm').forEach(x => x.remove());
      row.insertAdjacentHTML('beforeend', `<div class="stForm">
        <label>Name<input class="nm" value="${escH(f.name.replace(/\.\w+$/, '').replace(/\s*\(.*\)$/, '').replace(/^Stinger\s*\d*\s*-\s*/i, ''))}"></label>
        <label>Cut point (ms)<input type="number" class="cp" min="0" step="10" value="${m ? m[1] : Math.round((len || 1200) / 2)}"></label>
        <label>Length (ms)<input type="number" class="ln" min="100" step="10" value="${len || 1200}"></label>
        <span class="hint" style="flex:1;min-width:220px;font-size:12px">Cut point: when the stinger covers the whole screen (the switch happens behind it). ${len ? '' : 'Type the video\'s length: the browser could not read it.'}</span>
        <button class="sb go" data-ok>Use this video</button><button class="sb" data-no>Cancel</button></div>`);
      row.querySelector('[data-no]').onclick = () => row.querySelector('.stForm').remove();
      row.querySelector('[data-ok]').onclick = async () => {
        const name = row.querySelector('.nm').value.trim() || f.name, point = Math.max(0, +row.querySelector('.cp').value || 0), ln = Math.max(100, +row.querySelector('.ln').value || 1200);
        if (point >= ln) { UI.alert('The cut point has to be before the end of the video.', 'warning'); return; }
        if (!OBSM() && !await UI.confirm(`Use "${name}" as Stinger ${n}? vMix saves and opens its preset again (a few seconds, the output flickers): do it before the service.`, 'Use it')) return;
        const btn = row.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = 'Uploading…';
        let path;
        try {
          const r = await fetch('/__stingers?f=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'X-Panel': '1' }, body: f });
          if (!r.ok) throw new Error(r.status === 400 ? 'use a video file (.mov, .webm, .mp4) under 1 GB' : 'upload failed (' + r.status + ')');
          path = (await r.text()).trim();
        } catch (e) { btn.disabled = false; btn.textContent = 'Use this video'; UI.alert(f.name + ': ' + e.message, 'error'); return; }
        btn.textContent = 'Setting up…';
        if (await apply(n, { name, file: path, point, len: ln })) { MINE[n] = { name, file: path, point, len: ln }; await saveMine(); drawSel(); page(); toast('Stinger ' + n + ' is now "' + name + '"'); }
        else { btn.disabled = false; btn.textContent = 'Use this video'; }
      };
    }
  }

  // the graphics folder on this computer (for OBS, which needs full paths)
  async function gfxDir() {
    const u = await fetch('/__base', { cache: 'no-store' }).then(r => r.text()).catch(() => '');
    let p = decodeURIComponent(u.replace(/^file:\/\/\/?/, '').replace(/\/control\/Control%20Panel\.html$|\/control\/Control Panel\.html$/, ''));
    if (!/^[A-Za-z]:/.test(p) && !p.startsWith('/')) p = '/' + p;
    return p;
  }
  const isAbs = p => /^([A-Za-z]:[\\/]|\/|\\\\)/.test(p);

  /* point Stinger n at a video in vMix or OBS. true when it worked */
  async function apply(n, s) {
    try {
      if (OBSM()) {
        const file = isAbs(s.file) ? s.file : (await gfxDir()) + '/' + s.file.replace(/\\/g, '/');
        const tl = await obsReq('GetSceneTransitionList'); const have = (tl.transitions || []).map(t => t.transitionName);
        const name = have.includes('Stinger ' + n) ? 'Stinger ' + n : (n === 1 && have.includes('Stinger') ? 'Stinger' : null);
        if (!name) throw new Error('OBS has no "Stinger ' + n + '" transition yet: press "Set up OBS" in the app (with OBS closed), then try again.');
        const before = tl.currentSceneTransitionName;
        await obsReq('SetCurrentSceneTransition', { transitionName: name });
        await obsReq('SetCurrentSceneTransitionSettings', { transitionSettings: { path: file, transition_point: +s.point, tp_type: 0 }, overlay: true });
        if (before && before !== name) await obsReq('SetCurrentSceneTransition', { transitionName: before });
        log('✔ OBS: Stinger ' + n + ' → ' + s.name); return true;
      }
      // vMix: save the open preset, change the slot in the file, open it again
      const x = new DOMParser().parseFromString(await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text()), 'text/xml');
      const preset = (x.querySelector('preset') || {}).textContent || '';
      if (!/\.vmix$/i.test(preset)) throw new Error('vMix has no saved preset open. In vMix use File → Save As first (or open the church preset), then try again.');
      await origApi('SavePreset', { Value: preset }); await wait(1500);
      const r = await fetch('/__stingerslot', { method: 'POST', headers: { 'X-Panel': '1' }, body: JSON.stringify({ preset, slot: n, file: s.file, cut: +s.point, len: +s.len, title: 'Stinger ' + n + ' - ' + s.name }) }).then(r => r.json());
      if (r.error) throw new Error(r.error);
      await origApi('OpenPreset', { Value: preset }); await wait(4000);
      log('✔ vMix: Stinger ' + n + ' → ' + s.name + ' (preset saved and opened again)'); return true;
    } catch (e) { UI.alert('Stinger ' + n + ': ' + e.message, 'error'); return false; }
  }

  function init() {
    const nav = $('#nav'); if (!nav) return;
    const b = document.createElement('button'); b.id = 'navST'; b.innerHTML = I('sparkles') + ' Stingers'; b.onclick = page;
    const after = $('#navIMG') || $('#navMUS'); if (after) after.after(b); else nav.appendChild(b);
    load();
  }
  window.STINGERS = { slot: slotInfo, chosen, label, reload: load };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})();
