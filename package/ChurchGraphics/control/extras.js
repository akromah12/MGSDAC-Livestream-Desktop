/* Control Panel extras: Program Rundown, Guests & Speakers, vMix Inputs (rename / reorder).
   Loaded after the main panel script and uses its G, api, show, hide, fade, take, preview, store, vals, cur.
   Rundowns and guests are saved to Graphics\control\data\*.json through the panel server (and in this browser as a backup). */
(function () {
  const $ = s => document.querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const short = id => id.replace(/^\w+ - /, '');
  const kindTag = g => ({ lt: 'LT', fs: 'FULL', bug: 'BUG', ndi: 'BIBLE', layout: 'LAYOUT', lay: 'LAYOUT', mus: 'MUSIC', vid: 'VIDEO', ptz: 'PTZ' })[g.kind] || g.kind.toUpperCase();
  const SKIP = ['bg', 'logo', 'photo', 'style', 'chip', 'pos', 'size', 'spin', 'opacity', 'shine', 'loop', 'v', 'icon', 'qr'];
  const main = document.querySelector('main');

  /* ---------- storage ---------- */
  const DEF_RD = { lists: [{ name: 'Sabbath Divine Service', items: [
    { id: uid(), g: 'FS - Countdown', v: { min: '10' }, note: 'Before we go live' },
    { id: uid(), g: 'LOGO - Reveal', v: { bg: 'Worship Warm' }, note: 'Opening' },
    { id: uid(), g: 'FS - Welcome', v: {}, note: '' },
    { id: uid(), g: 'LT - Up Next', v: { label: 'Up Next', title: 'Opening Hymn', detail: 'Congregation' }, note: '' },
    { id: uid(), g: 'LT - Speaker', v: { name: 'Guest Speaker Name', title: 'Opening Prayer' }, note: '' },
    { id: uid(), g: 'LT - Speaker Photo', v: { name: 'Pastor Kwame Mensah', title: 'Guest Speaker', topic: 'Faith That Endures' }, note: 'Sermon' },
    { id: uid(), g: 'FS - After Stream', v: {}, note: 'End' },
  ] }], sel: 0 };
  let RD = store.get('rundowns', null) || JSON.parse(JSON.stringify(DEF_RD));
  let GU = store.get('guests', null) || [];
  let saveT = {}, fileOK = false;
  function persist(name, data) {
    store.set(name, data);
    clearTimeout(saveT[name]);
    saveT[name] = setTimeout(async () => {
      if (!SERVED) { status('Saved in this browser only (open the panel in the desktop app to save to file)'); return; }
      try {
        const r = await fetch('/__data/' + name, { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(data, null, 1) });
        status(r.ok ? '✔ Saved to file ' + new Date().toLocaleTimeString() : '✖ Could not save to file (' + r.status + '), kept in this browser');
      } catch (e) { status('✖ Panel server not running: kept in this browser'); }
    }, 500);
  }
  function status(t) { const el = $('#rdSave') || $('#guSave'); if (el) el.textContent = t; }
  async function loadFiles() {
    if (!SERVED) return;
    for (const [n, set] of [['rundowns', d => { if (d && d.lists) RD = d; }], ['guests', d => { if (Array.isArray(d)) GU = d; }], ['screens', d => { if (Array.isArray(d)) { SCR = d; store.set('screens', d); } }]]) {
      try { const r = await fetch('/__data/' + n, { cache: 'no-store' }); if (r.ok) { set(await r.json()); fileOK = true; } } catch (e) {}
    }
  }
  const curList = () => RD.lists[Math.min(RD.sel, RD.lists.length - 1)] || (RD.lists[0] = { name: 'Rundown', items: [] });
  const saveRD = () => persist('rundowns', RD);
  const saveGU = () => persist('guests', GU);

  /* ---------- CSS ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>
  main.wide { grid-template-columns: minmax(560px, 1fr) minmax(360px, 520px); }
  .bar { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:10px 0; }
  .bar select, .bar input { width:auto; padding:7px 9px; font-size:13px; }
  .sb { background:var(--raised); border:1px solid var(--line); color:var(--cream); padding:7px 10px; font:inherit; font-size:12px; font-weight:700; cursor:pointer; }
  .sb:hover { border-color:var(--orange); } .sb.go { background:var(--orange); border-color:var(--orange); } .sb.stop { background:#8a2230; border-color:#8a2230; }
  .live { display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:12px; background:var(--field); border:1px solid var(--line); margin:12px 0; }
  .live .b { padding:12px 16px; } .live .big { font-size:16px; padding:14px 22px; }
  .onair { margin-left:auto; font-size:12px; color:var(--mut); } .onair b { color:#ff6b6b; }
  ol.rows { list-style:none; padding:0; margin:8px 0; counter-reset:none; }
  ol.rows li { display:grid; grid-template-columns: 54px 62px 1fr auto; gap:8px; align-items:center; padding:7px 8px; border:1px solid var(--line); border-left:4px solid transparent; margin-bottom:4px; background:var(--field); cursor:pointer; }
  ol.rows li:hover { background:var(--raised); } ol.rows li.sel { border-left-color:var(--orange); background:var(--raised); }
  ol.rows li.air { border-left-color:#ff4d4d; box-shadow: inset 0 0 0 1px rgba(255,77,77,.5); }
  ol.rows li.drag { opacity:.4 } ol.rows li.over { border-top:3px solid var(--gold); }
  ol.rows .n input { width:46px; padding:5px; font-size:13px; text-align:center; }
  ol.rows .k { font-size:10px; font-weight:800; letter-spacing:.12em; padding:3px 6px; background:var(--raised2); text-align:center; }
  ol.rows .s b { display:block; font-size:14px; } ol.rows .s span { font-size:12px; color:var(--mut); }
  ol.rows .a { display:flex; gap:3px; } ol.rows .a button { background:var(--raised); border:1px solid var(--line); color:var(--cream); width:28px; height:28px; cursor:pointer; font-size:12px; padding:0; }
  ol.rows .a button:hover { border-color:var(--orange); } ol.rows .a .gob { background:var(--orange); } ol.rows .a .pb { background:#1d4f8a; border-color:#1d4f8a; font-weight:700; } ol.rows .a .hb { background:#8a2230; border-color:#8a2230; font-weight:700; } ol.rows .a .hb:disabled { opacity:.25; cursor:default; } ol.rows li.air .a .hb:not(:disabled) { box-shadow:0 0 0 2px #e0566a; }
  .ed { border-top:2px solid var(--orange); margin-top:14px; padding-top:6px; }
  table.gt, table.vt { width:100%; border-collapse:collapse; margin-top:10px; font-size:13px; }
  table.gt td, table.vt td, table.vt th { border-bottom:1px solid var(--line); padding:5px 4px; vertical-align:middle; }
  table.vt th { text-align:left; font-size:11px; letter-spacing:.12em; color:var(--mut); text-transform:uppercase; }
  table.gt input, table.vt input { padding:6px 7px; font-size:13px; }
  table.gt img { width:44px; height:44px; object-fit:cover; border-radius:50%; border:2px solid var(--gold); background:var(--raised); }
  table.vt tr.drag { opacity:.4 } table.vt tr.over td { border-top:3px solid var(--gold); }
  .gbtn { display:flex; flex-wrap:wrap; gap:3px; }
  .cams { display:grid; grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); gap:10px; margin-top:12px; }
  .cam { border:1px solid var(--line); border-top:6px solid #555; background:rgba(255,255,255,.03); }
  .cam.pgm { border-top-color:#ff3b3b; box-shadow:0 0 0 1px rgba(255,59,59,.55); } .cam.pvw { border-top-color:#3ecf6e; }
  .cam .big { display:block; width:100%; text-align:left; background:none; border:0; color:var(--cream); padding:12px 14px; cursor:pointer; font:inherit; }
  .cam .big:hover { background:rgba(255,255,255,.05); }
  .cam .n { float:right; font-size:30px; font-weight:800; color:var(--mut); line-height:1; } .cam.pgm .n { color:#ff6b6b; } .cam.pvw .n { color:#3ecf6e; }
  .cam .t { display:block; font-size:17px; font-weight:800; margin-right:34px; } .cam .ty { display:block; margin-top:4px; font-size:11px; color:var(--mut); letter-spacing:.06em; }
  .pres { border:1px solid var(--line); border-left:6px solid #555; padding:12px 14px; margin-bottom:10px; background:rgba(255,255,255,.03); cursor:pointer; }
  .pres.sel { border-left-color:var(--orange); background:rgba(255,255,255,.06); } .pres.pgm { box-shadow:0 0 0 2px #ff3b3b; } .pres.pvw { box-shadow:0 0 0 2px #3ecf6e; }
  .pres .ph b { display:block; font-size:16px; } .pres .ph span { font-size:11px; color:var(--mut); letter-spacing:.06em; }
  .pres .pctl { display:flex; gap:10px; align-items:center; margin-top:10px; }
  .pres .pbig { flex:1; padding:16px 10px; font:inherit; font-size:16px; font-weight:800; color:var(--cream); background:rgba(255,255,255,.07); border:1px solid var(--line); cursor:pointer; }
  .pres .pbig.go { background:var(--orange); border-color:var(--orange); color:#fff; } .pres .pbig:hover { filter:brightness(1.15); }
  .pres .pnum { min-width:120px; text-align:center; font-size:13px; color:var(--mut); } .pres .pnum b { display:block; font-size:30px; color:var(--cream); }
  .pres input.pjump { padding:6px 8px; font-size:13px; }  .mus-now { border:1px solid var(--line); border-left:6px solid var(--orange); padding:14px 16px; margin:12px 0; background:rgba(255,255,255,.03); }
  .mus-now .mt { font-size:17px; font-weight:800; } .mus-now .mt b { font-size:11px; letter-spacing:.14em; color:var(--mut); margin-right:6px; } .mus-now .mt b.live { color:#3ecf6e; }
  .mus-now .mbar { height:6px; background:rgba(255,255,255,.1); margin:10px 0 4px; } .mus-now .mbar i { display:block; height:100%; width:0; background:var(--orange); }
  .mus-now .mtime { font-size:12px; color:var(--mut); }
  .mus-now .mctl { display:flex; gap:8px; margin-top:10px; } .mus-now .mctl button { flex:1; padding:12px 8px; font:inherit; font-size:16px; font-weight:800; color:var(--cream); background:rgba(255,255,255,.07); border:1px solid var(--line); cursor:pointer; }
  .mus-now .mctl button.go { background:var(--orange); border-color:var(--orange); color:#fff; } .mus-now .mctl button.stop { background:#8a2230; border-color:#8a2230; font-size:13px; }
  .mus-now .mvol { display:flex; align-items:center; gap:10px; margin-top:12px; font-size:12px; color:var(--mut); } .mus-now .mvol input { flex:1; padding:0; } .mus-now .mvol b { color:var(--cream); min-width:42px; }
  .mtog { margin:0 !important; display:flex; gap:6px; align-items:center; text-transform:none !important; letter-spacing:0 !important; font-size:12px !important; color:var(--cream) !important; } .mtog input { width:auto; }
  .msec { margin:18px 0 6px; font-size:12px; letter-spacing:.2em; text-transform:uppercase; color:var(--gold); }
  .mrow { display:flex; gap:6px; align-items:center; padding:5px 0; border-bottom:1px solid var(--line); } .mrow span { flex:1; } .mrow i { color:var(--mut); font-style:normal; font-size:11px; } .mrow em { font-size:11px; color:var(--mut); }
  .mrow.cur span { color:var(--orange); font-weight:800; }  .cam .cb { display:grid; grid-template-columns:repeat(4, 1fr); border-top:1px solid var(--line); }
  .cam .cb button { background:none; border:0; border-right:1px solid var(--line); color:var(--cream); padding:8px 0; font:inherit; font-size:11px; font-weight:700; cursor:pointer; }
  .cam .cb button:last-child { border-right:0; } .cam .cb button:hover { background:var(--orange); color:#fff; }
  </style>`);

  /* ---------- nav ---------- */
  const nav = $('#nav');
  nav.insertAdjacentHTML('afterbegin', '<h3>Show running</h3><button id="navRD">▶ Program Rundown</button><button id="navGU">👤 Guests &amp; Speakers</button><button id="navCAM">🎥 Cameras</button><button id="navLAY">🖼 Layouts</button><button id="navREC">⏺ Recording</button><button id="navVID">🎬 Videos</button><button id="navHL">🌟 Highlights</button><button id="navMUS">🎵 Music</button><button id="navPRES">📽 Presentations</button><button id="navSCR">📺 Screens</button><button id="navVX">🎛 vMix Inputs</button><button id="navRM">📱 iPad / phone</button>');
  const pageBtns = ['#navRD', '#navGU', '#navCAM', '#navLAY', '#navREC', '#navVID', '#navHL', '#navMUS', '#navPRES', '#navSCR', '#navVX', '#navRM'];
  $('#navRM').onclick = () => { page('#navRM'); remotePage(); };
  function page(btn) { cur = null; document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); $(btn).classList.add('on'); main.classList.add('wide'); }
  nav.addEventListener('click', e => { if (e.target.tagName === 'BUTTON' && !pageBtns.includes('#' + e.target.id)) main.classList.remove('wide'); }, true);
  $('#navRD').onclick = () => { page('#navRD'); rundown(); };
  $('#navGU').onclick = () => { page('#navGU'); guests(); };
  $('#navVX').onclick = () => { page('#navVX'); inputs(); };
  $('#navCAM').onclick = () => { page('#navCAM'); cameras(); };
  $('#navPRES').onclick = () => { page('#navPRES'); presentations(); };
  $('#navMUS').onclick = () => { page('#navMUS'); music(); };
  $('#navREC').onclick = () => { page('#navREC'); recordingPage(); };
  $('#navVID').onclick = () => { page('#navVID'); videosPage(); };
  $('#navHL').onclick = () => { page('#navHL'); highlightsPage(); };
  $('#navSCR').onclick = () => { page('#navSCR'); screensPage(); };
  $('#navLAY').onclick = () => { page('#navLAY'); layouts(); };

  /* ---------- running items ---------- */
  let onAir = null, selId = null;
  function sum(it) {
    if (/^LAYOUT:/.test(it.g)) return laySum(it);
    if (/^PTZ:/.test(it.g)) return window.PTZ ? PTZ.sum(it) : it.g;
    if (/^VIDEO:/.test(it.g)) return 'play ' + it.g.slice(6).split('\\').pop() + ' (goes on air and plays)';
    if (/^MUSIC:/.test(it.g)) return ({ 'MUSIC:play': 'play the playlist (fades in)', 'MUSIC:fade': 'fade out over 3 s and stop', 'MUSIC:next': 'skip to the next song' })[it.g] || '';
    const g = byId(it.g); if (!g) return it.g;
    const vs = g.f.filter(f => !SKIP.includes(f[0])).map(f => it.v[f[0]]).filter(x => x && x !== '-');
    return vs.slice(0, 2).join(' · ') || '(default text)';
  }
  async function runAction(it, act) {
    if (it.dest && it.dest !== DEST) { const keep = DEST; DEST = it.dest; try { return await runAction0(it, act); } finally { DEST = keep; } }
    return runAction0(it, act);
  }
  async function runAction0(it, act) {
    // PTZ camera item (made on the PTZ Cameras page): move to a preset, then preview / take it (ptz.js)
    if (/^PTZ:/.test(it.g)) { if (act === 'hide' || !window.PTZ) return; const ok = await PTZ.run(it, act); if (ok && act !== 'prev') { onAir = it.id; drawRows(); } return; }
    if (/^VIDEO:/.test(it.g)) { if (act === 'hide') return; const v = await vidLoad(it.g.slice(6)); if (!v) { UI.alert('Video not found: ' + it.g.slice(6), 'error'); return; } if (act === 'prev') { await api('PreviewInput', { Input: v.key }); return; } await api(act === 'sting' ? 'Stinger1' : 'Fade', { Input: v.key, Duration: 800 }); onAir = it.id; drawRows(); return; }
    if (/^MUSIC:/.test(it.g)) { if (act === 'hide' || act === 'prev') return; if (it.g === 'MUSIC:play') await musPlay(true); else if (it.g === 'MUSIC:fade') await musFadeOut(3000); else await musNext(); onAir = it.id; drawRows(); return; }
    if (/^LAYOUT:/.test(it.g)) {
      if (act === 'hide') return;
      cur = null; if (!(await buildLayout(it.g.slice(7), it.v))) return;
      if (it.g === 'LAYOUT:hl') await hlRewind(it.v);
      if (act === 'prev') { await api('PreviewInput', { Input: HOST }); return; }
      await api(act === 'sting' ? 'Stinger1' : 'Fade', { Input: HOST, Duration: 1000 }); onAir = it.id; drawRows(); return;
    }
    const g = byId(it.g); if (!g) return;
    cur = g; vals = it.v;
    if (act === 'hide') { if (g.kind === 'lt' || g.kind === 'bug') await hide(g); else if (g.kind === 'ndi') await api('OverlayInput' + g.ch + 'Out', { Input: inputName(g) }); if (onAir === it.id) onAir = null; drawRows(); return; }
    if (act === 'prev') { if (g.kind === 'ndi') await api('PreviewInput', { Input: inputName(g) }); else if (window.gtPreview && await window.gtPreview(g)) {} else { const inp = await target(g); if (g.kind === 'fs') await ensureAuto(g, inp); if (g.kind === 'fs' && g.f.some(f => f[0] === 'music')) musArm(g, Object.assign({}, it.v), inp); await api('BrowserNavigate', { Input: inp, Value: urlFor(g) }); await wait(400); await api('PreviewInput', { Input: inp }); } log('✔ ' + short(g.id) + ' in PREVIEW'); return; }
    if (g.kind === 'lt' || g.kind === 'bug') await show(g);
    else if (g.kind === 'fs') await (act === 'sting' ? take(g) : fade(g));
    else if (g.kind === 'ndi') { if (g.id === 'BIBLESHOW - Lower Third' || g.nm === 'lt') await api('OverlayInput' + g.ch + 'In', { Input: inputName(g) }); else await api(act === 'sting' ? 'Stinger1' : 'Fade', { Input: inputName(g), Duration: 1000 }); }
    else await update(g);
    onAir = it.id; drawRows();
  }
  async function go(it, act) {
    // take the previous lower third / bug off first when the next item is something else
    const prev = curList().items.find(x => x.id === onAir);
    if (prev && prev.id !== it.id) {
      const pg = byId(prev.g), ng = byId(it.g);
      const ov = g => g && (g.kind === 'lt' || g.kind === 'bug' || g.id === 'BIBLESHOW - Lower Third' || g.nm === 'lt');
      if (ov(pg) && !pg.keep && !(ov(ng) && (await target(pg)) === (await target(ng)) && pg.ch === ng.ch)) { await runAction(prev, 'hide'); await wait(650); }
    }
    selId = it.id; await runAction(it, act || 'go'); edit();
  }

  /* ---------- rundown page ---------- */
  function graphicOptions(selected) {
    let last = '', h = '';
    G.forEach(g => { if (g.g !== last) { if (last) h += '</optgroup>'; h += `<optgroup label="${esc(g.g)}">`; last = g.g; } h += `<option value="${esc(g.id)}" ${g.id === selected ? 'selected' : ''}>${esc(short(g.id))}</option>`; });
    return h + '</optgroup>';
  }
  function rundown() {
    const L = curList();
    $('#form').innerHTML = `<div class="card"><h2>Program Rundown</h2>
      <p class="hint">Plan the whole programme once: every speaker, hymn, announcement and screen in order. During the service just press <b>NEXT</b> (or click an item and press <b>GO</b>). Drag items, use ▲▼, or type a new number to reorder. Each row works like vMix and OBS, left to right: <b>P</b> sends it to PREVIEW, <b>▶</b> takes it to PROGRAM, <b>H</b> hides its overlay (lower third, bug or ticker); press <b>P</b> again to bring it back to PREVIEW. ⧉ duplicates an item (e.g. the next speaker). Saved automatically.</p>
      <div class="bar"><select id="rdSel">${RD.lists.map((l, i) => `<option value="${i}" ${i === RD.sel ? 'selected' : ''}>${esc(l.name)} (${l.items.length})</option>`).join('')}</select>
        <button class="sb" data-r="new">+ New rundown</button><button class="sb" data-r="rename">Rename</button><button class="sb" data-r="dup">Duplicate</button><button class="sb" data-r="del">Delete</button>
        <button class="sb" data-r="export">Export file</button><button class="sb" data-r="import">Import file</button><input type="file" id="rdFile" accept=".json" hidden></div>
      <div class="live"><button class="b" data-r="prevItem">◀ Back</button><button class="b go big" data-r="go">GO ▶</button><button class="b go" data-r="sting">GO with stinger</button><button class="b stop" data-r="hide">HIDE</button><button class="b go big" data-r="next">NEXT ▶▶</button>
        <div class="onair">ON AIR: <b id="onair">—</b></div></div>
      <div class="bar"><select id="addG">${graphicOptions('LT - Speaker')}</select><button class="sb go" data-r="add">+ Add item</button>
        <span style="width:14px"></span><select id="addGu"><option value="">Add a guest…</option>${GU.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
        <select id="addGuT"><option value="LT - Speaker Photo">as Speaker + Photo</option><option value="LT - Speaker">as Speaker</option><option value="LT - Sermon Title">as Sermon Title</option><option value="LT - Up Next">as Up Next</option></select><button class="sb" data-r="addGu">+ Add guest</button></div>
      <ol class="rows" id="rows"></ol><div class="ed" id="ed"></div><div class="hint" id="rdSave" style="font-size:12px;color:var(--mut);margin-top:8px"></div></div>`;
    $('#rdSel').onchange = e => { RD.sel = +e.target.value; saveRD(); selId = null; rundown(); };
    $('#rdFile').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); const lists = d.lists || (d.items ? [d] : null); if (!lists) throw 0; lists.forEach(l => { l.items.forEach(it => it.id = uid()); RD.lists.push(l); }); RD.sel = RD.lists.length - 1; saveRD(); rundown(); } catch (x) { UI.alert('That file is not a rundown export.', 'error'); } }); };
    $('#form').querySelectorAll('[data-r]').forEach(b => b.onclick = () => rdAct(b.dataset.r));
    drawRows(); edit();
  }
  function rdAct(a) {
    const L = curList(), items = L.items, i = items.findIndex(x => x.id === selId);
    const A = {
      new: async () => { const n = await UI.prompt('Name for the new rundown', 'Service ' + (RD.lists.length + 1)); if (!n) return; RD.lists.push({ name: n, items: [] }); RD.sel = RD.lists.length - 1; saveRD(); rundown(); },
      rename: async () => { const n = await UI.prompt('Rename rundown', L.name); if (!n) return; L.name = n; saveRD(); rundown(); },
      dup: () => { const c = JSON.parse(JSON.stringify(L)); c.name = L.name + ' (copy)'; c.items.forEach(x => x.id = uid()); RD.lists.push(c); RD.sel = RD.lists.length - 1; saveRD(); rundown(); },
      del: async () => { if (RD.lists.length < 2) { UI.alert('Keep at least one rundown.', 'warning'); return; } if (!await UI.confirm('Delete the rundown "' + L.name + '" and all its items?', 'Delete rundown')) return; RD.lists.splice(RD.sel, 1); RD.sel = 0; saveRD(); rundown(); },
      export: () => { const blob = new Blob([JSON.stringify({ lists: [L] }, null, 1)], { type: 'application/json' }); const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob); a2.download = L.name.replace(/[^\w\- ]/g, '') + '.json'; a2.click(); },
      import: () => $('#rdFile').click(),
      add: () => { const it = { id: uid(), g: $('#addG').value, v: {}, note: '' }; items.splice(i >= 0 ? i + 1 : items.length, 0, it); selId = it.id; saveRD(); drawRows(); edit(); },
      addGu: () => { const gu = GU.find(x => x.id === $('#addGu').value); if (!gu) { UI.alert('Pick a guest first (add guests on the 👤 Guests page).', 'info'); return; } const it = guestItem(gu, $('#addGuT').value); items.splice(i >= 0 ? i + 1 : items.length, 0, it); selId = it.id; saveRD(); drawRows(); edit(); },
      go: () => { if (i >= 0) go(items[i]); else UI.alert('Click an item in the list first, then press GO.', 'info'); },
      sting: () => { if (i >= 0) go(items[i], 'sting'); },
      hide: () => { const it = items.find(x => x.id === onAir) || items[i]; if (it) runAction(it, 'hide'); },
      next: () => { const a0 = items.findIndex(x => x.id === onAir); const base = Math.max(a0, i); const nx = items[base + 1] || (base < 0 ? items[0] : null); if (nx) go(nx); else log('End of the rundown.'); },
      prevItem: () => { const p = items[Math.max(0, i - 1)]; if (p) { selId = p.id; drawRows(); edit(); } },
    };
    A[a] && A[a]();
  }
  function guestItem(gu, gid) {
    const v = gid === 'LT - Sermon Title' ? { label: "Today's Message", sermon: gu.topic || '', speaker: gu.name }
      : gid === 'LT - Up Next' ? { label: 'Up Next', title: gu.topic || gu.title || '', detail: gu.name }
      : gid === 'LT - Speaker' ? { name: gu.name, title: gu.title || '' }
      : { name: gu.name, title: gu.title || '', topic: gu.topic || '', photo: gu.photo || '' };
    return { id: uid(), g: gid, v, note: gu.name };
  }
  function move(from, to) { const items = curList().items; to = Math.max(0, Math.min(items.length - 1, to)); if (from === to || from < 0) return; const [x] = items.splice(from, 1); items.splice(to, 0, x); saveRD(); drawRows(); }
  function drawRows() {
    const ol = $('#rows'); if (!ol) return; const items = curList().items;
    ol.innerHTML = items.map((it, n) => { const g = byId(it.g) || { kind: /^LAYOUT:/.test(it.g) ? 'lay' : /^MUSIC:/.test(it.g) ? 'mus' : /^VIDEO:/.test(it.g) ? 'vid' : /^PTZ:/.test(it.g) ? 'ptz' : '?', id: it.g };
      return `<li draggable="true" data-id="${it.id}" class="${it.id === selId ? 'sel' : ''} ${it.id === onAir ? 'air' : ''}">
        <span class="n"><input value="${n + 1}" title="Type a number to move this item"></span><span class="k">${kindTag(g)}</span>
        <span class="s"><b>${it.dest ? `<span class="dtag ${it.dest}">${({ live: 'LIVE', inhouse: 'IN-HOUSE', both: 'BOTH' })[it.dest]}</span> ` : ''}${esc(/^LAYOUT:/.test(it.g) ? layName(it) : /^PTZ:/.test(it.g) ? (window.PTZ ? PTZ.name(it) : 'PTZ camera') : /^VIDEO:/.test(it.g) ? 'Video' : /^MUSIC:/.test(it.g) ? ({ 'MUSIC:play': 'Play music', 'MUSIC:fade': 'Fade out music', 'MUSIC:next': 'Next song' })[it.g] : short(it.g))}${it.note ? ' — ' + esc(it.note) : ''}</b><span>${esc(sum(it))}</span></span>
        <span class="a"><button class="pb" data-x="prev" title="1. Send to PREVIEW">P</button><button class="gob" data-x="go" title="2. Take to PROGRAM (GO)">▶</button><button class="hb" data-x="hide" ${['lt', 'bug', 'ndi'].includes(g.kind) ? 'title="3. Hide this overlay (take it off air); press P to bring it back to PREVIEW"' : 'disabled title="Nothing to hide: full screens, layouts, videos and music are replaced by the next item"'}>H</button><button data-x="dup" title="Duplicate">⧉</button><button data-x="up" title="Move up">▲</button><button data-x="down" title="Move down">▼</button><button data-x="del" title="Delete">✕</button></span></li>`; }).join('') || '<p class="hint">No items yet. Choose a graphic above and press + Add item.</p>';
    const air = items.find(x => x.id === onAir); if ($('#onair')) $('#onair').textContent = air ? (/^PTZ:/.test(air.g) && window.PTZ ? PTZ.name(air) : short(air.g)) + ' · ' + sum(air) : '—';
    ol.querySelectorAll('li').forEach(li => {
      const id = li.dataset.id, idx = () => items.findIndex(x => x.id === id);
      li.onclick = e => { if (e.target.closest('button,input')) return; selId = id; drawRows(); edit(); };
      li.ondblclick = e => { if (!e.target.closest('button,input')) go(items[idx()]); };
      li.querySelector('.n input').onchange = e => { const t = parseInt(e.target.value, 10); if (t > 0) move(idx(), t - 1); else drawRows(); };
      li.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
        const k = idx(), it = items[k];
        ({ go: () => go(it), hide: () => runAction(it, 'hide'), prev: () => runAction(it, 'prev'),
          dup: () => { const c = JSON.parse(JSON.stringify(it)); c.id = uid(); items.splice(k + 1, 0, c); selId = c.id; saveRD(); drawRows(); edit(); },
          up: () => move(k, k - 1), down: () => move(k, k + 1),
          del: async () => { if (!await UI.confirm('Delete "' + short(it.g) + ' — ' + sum(it) + '" from the rundown?', 'Delete item')) return; items.splice(k, 1); if (selId === id) selId = null; saveRD(); drawRows(); edit(); } })[b.dataset.x]();
      });
      li.ondragstart = e => { li.classList.add('drag'); e.dataTransfer.setData('text/plain', id); };
      li.ondragend = () => li.classList.remove('drag');
      li.ondragover = e => { e.preventDefault(); li.classList.add('over'); };
      li.ondragleave = () => li.classList.remove('over');
      li.ondrop = e => { e.preventDefault(); li.classList.remove('over'); const from = items.findIndex(x => x.id === e.dataTransfer.getData('text/plain')); move(from, idx()); };
    });
  }
  function edit() {
    const ed = $('#ed'); if (!ed) return; const it = curList().items.find(x => x.id === selId);
    if (!it) { ed.innerHTML = '<p class="hint">Click an item to edit its text here.</p>'; return; }
    if (/^PTZ:/.test(it.g)) { $('#ifr').src = 'about:blank'; if (window.PTZ) PTZ.edit(ed, it, () => { saveRD(); drawRows(); }); else ed.innerHTML = ''; return; }
    if (/^(MUSIC|VIDEO):/.test(it.g)) { ed.innerHTML = `<label>Note</label><input type="text" id="edN" value="${esc(it.note || '')}"><p class="hint" style="margin-top:10px">Music step: ${esc(sum(it))}. Manage the songs on the 🎵 Music page.</p>`; $('#edN').oninput = e => { it.note = e.target.value; saveRD(); drawRows(); }; $('#ifr').src = 'about:blank'; return; }
    if (/^LAYOUT:/.test(it.g)) {
      ed.innerHTML = `<label>Send to</label><select id="edD"><option value="">(follow the switch at the top)</option><option value="live">LIVE only</option><option value="inhouse">IN-HOUSE screens only</option><option value="both">LIVE and IN-HOUSE</option></select><label>Note</label><input type="text" id="edN" value="${esc(it.note || '')}"><p class="hint" style="margin-top:10px"><b>${esc(layName(it))}</b>: ${esc(laySum(it))}. To change the cameras or slides, set them on the 🖼 Layouts page and press the button below.</p><div class="btns"><button class="b" id="edLay">Use the current Layouts page settings</button></div>`;
      $('#edN').oninput = e => { it.note = e.target.value; saveRD(); drawRows(); };
      $('#edD').value = it.dest || ''; $('#edD').onchange = e => { it.dest = e.target.value; saveRD(); drawRows(); };
      $('#edLay').onclick = () => { it.v = JSON.parse(JSON.stringify(layState(it.g.slice(7)))); saveRD(); drawRows(); edit(); UI.toast('Layout item updated'); };
      $('#ifr').src = 'about:blank'; return;
    }
    const g = byId(it.g);
    ed.innerHTML = `<label>Send to</label><select id="edD"><option value="">(follow the switch at the top)</option><option value="live">LIVE only</option><option value="inhouse">IN-HOUSE screens only</option><option value="both">LIVE and IN-HOUSE</option></select><label>Graphic</label><select id="edG">${graphicOptions(it.g)}</select>
      <label>Note (only shown here, e.g. "Friday 7pm" or who it is for)</label><input type="text" id="edN" value="${esc(it.note || '')}">
      ${g ? `<p class="hint" style="margin:10px 0 0">${g.hint || ''} <i>vMix input: ${esc(customInput(g) || "automatic")}</i></p>` + g.f.map(f => fieldHTML(f, it.v)).join('') : ''}`;
    $('#edD').value = it.dest || ''; $('#edD').onchange = e => { it.dest = e.target.value; saveRD(); drawRows(); };
    $('#edG').onchange = e => { it.g = e.target.value; saveRD(); drawRows(); edit(); };
    $('#edN').oninput = e => { it.note = e.target.value; saveRD(); drawRows(); };
    ed.querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => { it.v[el.dataset.k] = el.value; saveRD(); drawRowsSoon(); cur = g; vals = it.v; preview(); }));
    markOld(ed, it.v); songWidget(ed);
    if (g) { cur = g; vals = it.v; preview(); }
  }
  let drT; const drawRowsSoon = () => { clearTimeout(drT); drT = setTimeout(() => { const a = document.activeElement; if (!a || !a.closest('#ed')) drawRows(); else { const li = document.querySelector(`#rows li[data-id="${selId}"] .s span`); const it = curList().items.find(x => x.id === selId); if (li && it) li.textContent = sum(it); } }, 300); };

  /* ---------- guests page ---------- */
  const imgURL = p => !p ? new URL('../images/speaker-placeholder.png', PV).href : /^(https?:|file:|data:)/i.test(p) ? p : /^[a-zA-Z]:[\\/]/.test(p) ? 'file:///' + encodeURI(p.replace(/\\/g, '/')) : new URL('../images/' + encodeURI(p.replace(/\\/g, '/')), PV).href;
  function guests() {
    $('#form').innerHTML = `<div class="card"><h2>Guests &amp; Speakers</h2>
      <p class="hint">Type each guest once: name, title, topic and photo. Then show them with one click, or add them to the Program Rundown. Photos are copied into ChurchGraphics\\images\\speakers.</p>
      <div class="bar"><button class="sb go" id="guAdd">+ Add guest</button><span class="hint" id="guSave" style="font-size:12px;color:var(--mut)"></span></div>
      <table class="gt" id="gt"></table></div>`;
    $('#guAdd').onclick = () => { GU.push({ id: uid(), name: '', title: 'Guest Speaker', topic: '', photo: '' }); saveGU(); drawGuests(); const ins = document.querySelectorAll('#gt tr:last-child input'); if (ins[0]) ins[0].focus(); };
    drawGuests(); $('#ifr').src = 'about:blank'; $('#url').textContent = '';
  }
  function drawGuests() {
    const t = $('#gt'); if (!t) return;
    t.innerHTML = GU.map((x, i) => `<tr data-i="${i}">
      <td><label style="margin:0;cursor:pointer" title="Click to choose a photo"><img src="${esc(imgURL(x.photo))}"><input type="file" accept="image/*" hidden data-up></label></td>
      <td><input data-f="name" value="${esc(x.name)}" placeholder="Name"><input data-f="title" value="${esc(x.title)}" placeholder="Title (e.g. Guest Speaker)" style="margin-top:4px"></td>
      <td><input data-f="topic" value="${esc(x.topic)}" placeholder="Topic / sermon"><input data-f="photo" value="${esc(x.photo)}" placeholder="Photo file" style="margin-top:4px"></td>
      <td><div class="gbtn"><button class="sb go" data-g="LT - Speaker Photo">Photo LT</button><button class="sb go" data-g="LT - Speaker">Name LT</button><button class="sb" data-g="LT - Sermon Title">Sermon LT</button><button class="sb stop" data-hide>Hide</button></div>
        <div class="gbtn" style="margin-top:3px"><button class="sb" data-rd>+ Rundown</button><button class="sb" data-dup title="Duplicate">⧉</button><button class="sb" data-up title="Move up">▲</button><button class="sb" data-del title="Delete">✕</button></div></td></tr>`).join('') || '<tr><td class="hint">No guests yet. Press + Add guest.</td></tr>';
    t.querySelectorAll('tr[data-i]').forEach(tr => {
      const i = +tr.dataset.i, x = GU[i];
      tr.querySelectorAll('[data-f]').forEach(el => el.oninput = () => { x[el.dataset.f] = el.value; saveGU(); if (el.dataset.f === 'photo') tr.querySelector('img').src = imgURL(x.photo); });
      tr.querySelector('[data-up]').onchange = async e => {
        let f = e.target.files[0]; if (!f) return;
        if (!SERVED) { UI.alert('Open the panel in the desktop app to upload photos.', 'warning'); return; }
        if (window.normImage) { try { f = await window.normImage(f); } catch (err) { UI.alert(err.message, 'warning'); return; } }
        const name = (x.name || 'guest').replace(/[^\w\- ]/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-' + Date.now().toString(36) + (f.name.match(/\.\w+$/) || ['.jpg'])[0].toLowerCase();
        const r = await UI.upload('/__upload?f=' + encodeURIComponent(name), f, 'photo');
        if (r.ok) { x.photo = await r.text(); saveGU(); drawGuests(); log('✔ Photo saved as images\\' + x.photo.replace('/', '\\')); } else UI.alert(r.error, 'error');
      };
      tr.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const it = guestItem(x, b.dataset.g); const g = byId(it.g); cur = g; vals = it.v; preview(); show(g); });
      tr.querySelector('[data-hide]').onclick = () => api('OverlayInput1Out');
      tr.querySelector('[data-rd]').onclick = () => { const it = guestItem(x, x.photo ? 'LT - Speaker Photo' : 'LT - Speaker'); curList().items.push(it); saveRD(); log('✔ Added ' + (x.name || 'guest') + ' to "' + curList().name + '"'); UI.toast('Added to ' + curList().name); };
      tr.querySelector('[data-dup]').onclick = () => { GU.splice(i + 1, 0, Object.assign({}, x, { id: uid(), name: x.name + ' (copy)' })); saveGU(); drawGuests(); };
      tr.querySelector('[data-up]').onclick = () => { if (i > 0) { GU.splice(i - 1, 0, GU.splice(i, 1)[0]); saveGU(); drawGuests(); } };
      tr.querySelector('[data-del]').onclick = async () => { if (await UI.confirm('Delete guest "' + (x.name || '') + '"?', 'Delete guest')) { GU.splice(i, 1); saveGU(); drawGuests(); } };
    });
  }

  /* ---------- vMix inputs page ---------- */
  let VX = [], VXpreset = '';
  async function fetchVX() {
    const r = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' });
    const x = new DOMParser().parseFromString(await r.text(), 'text/xml');
    VXpreset = (x.querySelector('preset') || {}).textContent || '';
    VX = [...x.querySelectorAll('inputs > input')].map(n => ({ key: n.getAttribute('key'), num: +n.getAttribute('number'), title: n.getAttribute('title'), type: n.getAttribute('type'), state: n.getAttribute('state'), short: n.getAttribute('shortTitle') || '', sel: parseInt(n.getAttribute('selectedIndex') || '0', 10), dur: parseInt(n.getAttribute('duration') || '', 10), pos: parseInt(n.getAttribute('position') || '0', 10), vol: parseFloat(n.getAttribute('volume') || '0'), items: [...n.querySelectorAll('list > item')].map(i => i.textContent), loop: n.getAttribute('loop') === 'True' }));
    const act = x.querySelector('active'), pre = x.querySelector('preview');
    VX.active = act ? +act.textContent : 0; VX.preview = pre ? +pre.textContent : 0;
  }
  async function inputs() {
    $('#form').innerHTML = `<div class="card"><h2>vMix Inputs</h2>
      <p class="hint">Rename and reorder vMix inputs from here; vMix changes straight away. Type a new number (e.g. 23 → 5), use ▲▼ or drag a row. Press <b>Save vMix preset</b> afterwards so the order and names are there next time. When you rename an input this panel uses, the panel follows the new name automatically.</p>
      <div class="bar"><button class="sb" id="vxR">⟳ Refresh</button><button class="sb go" id="vxS">💾 Save vMix preset</button><span class="hint" id="vxP" style="font-size:12px;color:var(--mut)"></span></div>
      <table class="vt" id="vt"><tr><td class="hint">Loading from vMix…</td></tr></table></div>`;
    $('#vxR').onclick = drawVX;
    $('#vxS').onclick = async () => { if (!VXpreset) { UI.alert('vMix did not report a preset file. Use vMix → Save in vMix.', 'warning'); return; } await api('SavePreset', { Value: VXpreset }); log('✔ Asked vMix to save ' + VXpreset); UI.toast('vMix preset saved'); };
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    drawVX();
  }
  async function drawVX() {
    const t = $('#vt'); if (!t) return;
    try { await fetchVX(); } catch (e) { t.innerHTML = '<tr><td class="hint">Could not read vMix. Check the green dot at the top right and that the panel was opened in the desktop app.</td></tr>'; return; }
    $('#vxP').textContent = VXpreset ? 'Preset: ' + VXpreset : '';
    t.innerHTML = '<tr><th>#</th><th>Name in vMix</th><th>Type</th><th></th></tr>' + VX.map(v => `<tr draggable="true" data-k="${v.key}">
      <td><input class="vn" value="${v.num}" style="width:52px;text-align:center" title="Type a new position and press Enter"></td>
      <td><input class="vt2" value="${esc(v.title)}"></td><td style="font-size:11px;color:var(--mut)">${esc(v.type)}${v.num === VX.active ? ' <b style="color:#ff6b6b">PGM</b>' : v.num === VX.preview ? ' <b style="color:#3ecf6e">PVW</b>' : ''}</td>
      <td><div class="gbtn"><button class="sb go" data-v="ren">Rename</button><button class="sb" data-v="up">▲</button><button class="sb" data-v="down">▼</button><button class="sb" data-v="pvw">Preview</button></div></td></tr>`).join('');
    t.querySelectorAll('tr[data-k]').forEach(tr => {
      const v = VX.find(x => x.key === tr.dataset.k);
      const moveTo = async n => { n = Math.max(1, Math.min(VX.length, n)); if (n === v.num) return; await api('MoveInput', { Input: v.key, Value: n }); await wait(350); drawVX(); };
      tr.querySelector('.vn').onkeydown = e => { if (e.key === 'Enter') moveTo(parseInt(e.target.value, 10) || v.num); };
      tr.querySelector('.vn').onchange = e => moveTo(parseInt(e.target.value, 10) || v.num);
      const ren = async () => { const nn = tr.querySelector('.vt2').value.trim(); if (!nn || nn === v.title) return;
        await api('SetInputName', { Input: v.key, Value: nn });
        G.forEach(g => { if (customInput(g) === v.title || (!customInput(g) && (g.inp || g.id) === v.title)) store.set('inp:' + g.id, nn); });
        log('✔ Renamed "' + v.title + '" to "' + nn + '" (panel buttons follow the new name)'); await wait(350); drawVX(); };
      tr.querySelector('.vt2').onkeydown = e => { if (e.key === 'Enter') ren(); };
      tr.querySelectorAll('[data-v]').forEach(b => b.onclick = () => ({ ren, up: () => moveTo(v.num - 1), down: () => moveTo(v.num + 1), pvw: () => api('PreviewInput', { Input: v.key }).then(() => setTimeout(drawVX, 300)) })[b.dataset.v]());
      tr.ondragstart = e => { tr.classList.add('drag'); e.dataTransfer.setData('text/plain', v.key); };
      tr.ondragend = () => tr.classList.remove('drag');
      tr.ondragover = e => { e.preventDefault(); tr.classList.add('over'); };
      tr.ondragleave = () => tr.classList.remove('over');
      tr.ondrop = async e => { e.preventDefault(); tr.classList.remove('over'); const k = e.dataTransfer.getData('text/plain'); if (k && k !== v.key) { await api('MoveInput', { Input: k, Value: v.num }); await wait(350); drawVX(); } };
    });
  }

  /* ---------- cameras page ----------
     Lists every camera that is an input in vMix (capture cards, webcams, NDI, SRT / streams, video calls)
     with tally (red = PROGRAM, green = PREVIEW) and switch buttons. No video is shown here, so it adds no load:
     it only reads vMix's input list once a second while this page is open. Keys 1-9 cut to camera 1-9,
     Shift+1-9 sends it to PREVIEW. */
  const CAM_TYPES = /^(Capture|NDI|SRT|Stream|VideoCall|VideoDelay|Replay|DesktopCapture|Desktop)$/i;
  const NOT_VIDEO = /^(Browser|Image|ImageSequence|Colour|Blank|Title|GT|Xaml|Photos|PowerPoint|Audio|AudioFile)$/i;
  let camTimer = null, camSig = '', camAll = store.get('camAll', false), camTr = store.get('camTr', 'Cut');
  const camList = () => VX.filter(v => !/^BIBLESHOW/i.test(v.title) && (camAll ? !NOT_VIDEO.test(v.type || '') : CAM_TYPES.test(v.type || '')));
  function camSend(v, how) {
    const fn = how === 'Preview' ? 'PreviewInput' : how === 'Fade' ? 'Fade' : how === 'Stinger1' ? 'Stinger1' : 'CutDirect';
    return api(fn, how === 'Fade' ? { Input: v.key, Duration: 800 } : { Input: v.key }).then(() => { log('✔ ' + v.title + (how === 'Preview' ? ' in PREVIEW' : ' on PROGRAM (' + (how === 'Stinger1' ? 'stinger' : how.toLowerCase()) + ')')); setTimeout(pollCams, 250); });
  }
  async function cameras() {
    $('#form').innerHTML = `<div class="card"><h2>Cameras</h2>
      <p class="hint">Every camera added in vMix shows here automatically: capture cards, webcams, NDI, SRT / streams and video calls. Add or rename a camera in vMix and this list follows. <b style="color:#ff6b6b">Red</b> = on air, <b style="color:#3ecf6e">green</b> = in preview. Keys <b>1–9</b> switch to camera 1–9 (Shift + number = preview). No video is shown here, so the panel stays light.</p>
      <div class="bar"><span style="font-size:12px;color:var(--mut)">Big button does:</span><select id="camTr"><option value="Cut">Cut</option><option value="Fade">Fade</option><option value="Stinger1">Stinger</option></select>
        <label style="margin:0 0 0 12px;display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600"><input type="checkbox" id="camAll" style="width:auto" ${camAll ? 'checked' : ''}> also show other video inputs</label></div>
      <div class="cams" id="cams"><p class="hint">Reading vMix…</p></div></div>`;
    $('#camTr').value = camTr; $('#camTr').onchange = e => { camTr = e.target.value; store.set('camTr', camTr); };
    $('#camAll').onchange = e => { camAll = e.target.checked; store.set('camAll', camAll); camSig = ''; drawCams(); };
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    camSig = ''; await pollCams();
    clearInterval(camTimer); camTimer = setInterval(pollCams, 1000);
  }
  // live.js: vMix changed something (TCP push): refresh the open page and the connection dot now
  window.addEventListener('vmix-change', () => {
    [['cams', pollCams], ['pres', pollPres], ['musList', pollMus], ['vidIn', pollVid], ['recState', pollRec]].forEach(([id, f]) => { if (document.getElementById(id)) f(); });
    if (typeof ping === 'function') ping();
  });
  async function pollCams() {
    if (!document.getElementById('cams')) { clearInterval(camTimer); camTimer = null; return; }
    try { await fetchVX(); } catch (e) { $('#cams').innerHTML = '<p class="hint">Could not read vMix. Check the dot at the top right.</p>'; camSig = ''; return; }
    drawCams();
  }
  function drawCams() {
    const box = document.getElementById('cams'); if (!box) return;
    const list = camList(), sig = list.map(v => v.key + v.title + v.state).join('|') + '/' + VX.active + '/' + VX.preview + '/' + camAll;
    if (sig === camSig) return; camSig = sig;
    if (!list.length) { box.innerHTML = '<p class="hint">No cameras in vMix yet. In vMix: Add Input → Camera (or NDI / SRT), then it appears here. Tick "also show other video inputs" to switch videos too.</p>'; return; }
    box.innerHTML = list.map((v, i) => `<div class="cam ${v.num === VX.active ? 'pgm' : v.num === VX.preview ? 'pvw' : ''}" data-k="${v.key}">
      <button class="big" data-c="go" title="${i < 9 ? 'Key ' + (i + 1) : ''}"><span class="n">${i < 9 ? i + 1 : '·'}</span><span class="t">${esc(v.title)}</span><span class="ty">${esc(v.type)} · vMix #${v.num}${v.num === VX.active ? ' · ON AIR' : v.num === VX.preview ? ' · PREVIEW' : ''}</span></button>
      <div class="cb"><button data-c="Preview">Preview</button><button data-c="Cut">Cut</button><button data-c="Fade">Fade</button><button data-c="Stinger1">Stinger</button></div></div>`).join('');
    box.querySelectorAll('.cam').forEach(el => {
      const v = list.find(x => x.key === el.dataset.k);
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => camSend(v, b.dataset.c === 'go' ? camTr : b.dataset.c));
    });
  }
  document.addEventListener('keydown', e => {
    if (!document.getElementById('cams') || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.ctrlKey || e.altKey || e.metaKey) return;
    const m = (e.code || '').match(/^(Digit|Numpad)([1-9])$/); if (!m) return;
    const v = camList()[+m[2] - 1]; if (!v) return;
    e.preventDefault(); camSend(v, e.shiftKey ? 'Preview' : camTr);
  });

  /* ---------- presentations page ----------
     PowerPoint in vMix: add a .pptx here (it is copied into the package's "presentations" folder and added to vMix
     as a PowerPoint input), then change slides and put it on air from the panel. vMix needs Microsoft PowerPoint
     installed on the vMix PC. Presentations are tracked by vMix's input key because vMix renames them per slide.
     Keys while this page is open: Right / Page Down / Space = next slide, Left / Page Up = previous, Home = slide 1
     (presentation clickers send these keys). No slide pictures are shown, to keep the panel light. */
  let presTimer = null, presSel = store.get('presSel', ''), presSig = '', presFiles = [];
  const presList = () => VX.filter(v => /^PowerPoint$/i.test(v.type || ''));
  const presName = v => v.short || (v.title || '').replace(/\s+-\s+Slide\d+$/i, '');
  const presCount = v => (v.dur != null && !isNaN(v.dur)) ? v.dur + 1 : null;
  function presGo(v, fn, extra) {
    return api(fn, Object.assign({ Input: v.key }, extra || {})).then(() => { presSel = v.key; store.set('presSel', presSel); setTimeout(pollPres, 300); });
  }
  async function presentations() {
    $('#form').innerHTML = `<div class="card"><h2>Presentations</h2>
      <div class="pres" id="hall"><div class="ph"><b>From the hall</b><span id="hallAir"></span></div>
        <p class="hint" style="margin:6px 0">The slide on the hall screen, live from the In House Media Controller. <b>Next</b> or a <b>clicker</b> there changes the hall and this picture together. In that app press <b>Share</b> and type the address it shows here.</p>
        <div class="bar"><input type="text" id="hallAddr" style="flex:1;min-width:200px" placeholder="for example 192.168.1.20:8200 (blank = In House app on this computer)" value="${esc(store.get('words', ''))}"></div>
        <div style="display:flex;gap:12px;align-items:center;margin:8px 0"><img id="hallPic" alt="" style="width:160px;height:90px;object-fit:contain;background:#000;visibility:hidden"><span id="hallMsg" class="hint">…</span></div>
        <div class="bar"><button class="sb" data-h="show">Preview</button><button class="sb go" data-h="fade">Fade</button><button class="sb go" data-h="take">Stinger</button><span style="flex:1"></span><button class="sb" data-h="add">Add for Layouts</button></div></div>
      <h3 style="margin:22px 0 6px;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:var(--gold)">PowerPoint on this side</h3>
      <p class="hint">Add a PowerPoint file here: it is copied into the package's <b>presentations</b> folder and added to vMix. Then change slides and put it on air from here. Keys: <b>→ / Page Down / Space</b> next slide, <b>← / Page Up</b> previous, <b>Home</b> first slide (a presentation clicker works too). Click a presentation to make it the one the keys control. Needs Microsoft PowerPoint on the vMix PC.</p>
      <div class="bar"><button class="sb go" id="presAdd">+ Add PowerPoint file</button><input type="file" id="presFile" accept=".pptx,.ppt,.pptm,.ppsx,.pps" hidden><span class="hint" id="presMsg" style="font-size:12px;color:var(--mut)"></span></div>
      <div id="pres"><p class="hint">Reading vMix…</p></div>
      <h3 style="margin:22px 0 6px;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:var(--gold)">Files in the presentations folder</h3><div id="presLib" class="hint">…</div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = ''; hallPage();
    $('#presAdd').onclick = () => { if (!SERVED) { UI.alert('Open the panel in the desktop app to add presentations.', 'warning'); return; } $('#presFile').click(); };
    $('#presFile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      $('#presMsg').textContent = 'Copying ' + f.name + '…';
      const r = await UI.upload('/__pres?f=' + encodeURIComponent(f.name), f, 'pres');
      if (!r.ok) { $('#presMsg').textContent = ''; UI.alert(f.name + ': ' + r.error, 'error'); return; }
      await presLoad(await r.text(), f.name);
    };
    presSig = ''; await pollPres(); presLib();
    clearInterval(presTimer); presTimer = setInterval(pollPres, 1000);
  }
  /* the hall's slides: the graphic FS - Presentation follows the In House app's Share feed by itself (also with this panel
     closed). Here: the app's address (the same "Words laptop" box as on Graphics type), what the hall shows, and on air. */
  const HALL = 'FS - Presentation';
  let hallT = null;
  const hallUrl = () => (window.wordsUrl && window.wordsUrl()) || 'http://' + (window.PANEL_REMOTE ? location.hostname : '127.0.0.1') + ':8200';
  function hallPage() {
    $('#hallAddr').onchange = e => {
      const v = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); e.target.value = v;
      // only the slides start to follow this address: "Bible from" keeps what it was (its default changes with the address)
      if (store.get('biSrc', null) == null && !store.get('words', '')) store.set('biSrc', 'bs');
      store.set('words', v); hallPoll();
      // already in vMix / OBS: it goes to the new address too
      const g = byId(HALL); if (VX.some(x => x.title === HALL)) api('BrowserNavigate', { Input: HALL, Value: urlFor(g, null, null, store.get('vals:' + HALL, {})) });
    };
    $('#hall').querySelectorAll('[data-h]').forEach(b => b.onclick = async () => {
      const g = byId(HALL), a = b.dataset.h; cur = null; vals = store.get('vals:' + HALL, {});
      if (a === 'add') { await vmixState(); await ensureAuto(g, HALL); UI.toast(HALL + ' can now be chosen on the Layouts page'); }
      else await ({ show, fade, take })[a](g);
    });
    clearInterval(hallT); hallT = setInterval(hallPoll, 1000); hallPoll();
  }
  async function hallPoll() {
    if (!document.getElementById('hall')) { clearInterval(hallT); hallT = null; return; }
    const u = hallUrl(); let s = null, old = false;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 900);
    try { const r = await fetch(u + '/__words/slide', { cache: 'no-store', signal: ac.signal }); if (r.ok) s = await r.json(); else old = r.status === 404; } catch (e) {} finally { clearTimeout(t); }
    const m = document.getElementById('hallMsg'), p = document.getElementById('hallPic'); if (!m || u !== hallUrl()) return;
    m.textContent = s ? (s.on ? '✔ ' + s.deck + ': slide ' + (s.index + 1) + ' of ' + s.count : '✔ Connected. No slide on the hall screen now.')
      : old ? '✕ The In House app is too old for this: update it.' : '✕ In House app not reached at ' + u.replace('http://', '') + '. Is it open, with Share on, on the same network?';
    const src = s && s.on ? u + '/__words/slide/picture?k=' + s.key : '';
    if ((p.dataset.s || '') !== src) { p.dataset.s = src; if (src) p.src = src; } p.style.visibility = src ? '' : 'hidden';
    const v = VX.find(x => x.title === HALL), on = v && v.num === VX.active, pv = v && v.num === VX.preview;
    $('#hallAir').textContent = on ? 'ON AIR' : pv ? 'PREVIEW' : ''; $('#hall').classList.toggle('pgm', !!on); $('#hall').classList.toggle('pvw', !!pv && !on);
  }
  async function presLoad(path, name) {
    $('#presMsg').textContent = 'Opening ' + name + ' in vMix (PowerPoint takes a few seconds)…';
    const before = new Set(presList().map(v => v.key));
    await api('AddInput', { Value: 'PowerPoint|' + path });
    for (let i = 0; i < 30; i++) { await wait(1000); try { await fetchVX(); } catch (e) {} const n = presList().find(v => !before.has(v.key)); if (n) { presSel = n.key; store.set('presSel', presSel); break; } }
    $('#presMsg').textContent = ''; presSig = ''; drawPres(); presLib(); UI.toast(name + ' added to vMix');
  }
  async function presLib() {
    const box = document.getElementById('presLib'); if (!box) return;
    if (!SERVED) { box.textContent = 'Open the panel in the desktop app to see the presentations folder.'; return; }
    try { presFiles = await fetch('/__pres', { cache: 'no-store' }).then(r => r.json()); } catch (e) { presFiles = []; }
    const loaded = new Set(presList().map(v => presName(v).toLowerCase()));
    box.innerHTML = presFiles.length ? presFiles.map((p, i) => `<div style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${esc(p.name)} <i style="color:var(--mut)">${p.mb} MB</i></span>${loaded.has(p.name.toLowerCase()) ? '<span style="font-size:11px;color:var(--mut)">in vMix</span>' : `<button class="sb" data-pl="${i}">Add to vMix</button>`}</div>`).join('') : 'No files yet. Use "+ Add PowerPoint file".';
    box.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { const p = presFiles[+b.dataset.pl]; presLoad(p.path, p.name); });
  }
  async function pollPres() {
    if (!document.getElementById('pres')) { clearInterval(presTimer); presTimer = null; return; }
    try { await fetchVX(); } catch (e) { $('#pres').innerHTML = '<p class="hint">Could not read vMix. Check the dot at the top right.</p>'; presSig = ''; return; }
    drawPres();
  }
  function drawPres() {
    const box = document.getElementById('pres'); if (!box) return;
    const list = presList();
    if (list.length && !list.some(v => v.key === presSel)) presSel = list[0].key;
    const sig = list.map(v => v.key + ':' + v.sel + ':' + v.dur).join('|') + '/' + VX.active + '/' + VX.preview + '/' + presSel;
    if (sig === presSig) return; presSig = sig;
    if (!list.length) { box.innerHTML = '<p class="hint">No presentation in vMix yet. Press "+ Add PowerPoint file", or add one from the folder list below.</p>'; return; }
    box.innerHTML = list.map(v => { const n = presCount(v), on = v.num === VX.active, pv = v.num === VX.preview;
      return `<div class="pres ${v.key === presSel ? 'sel' : ''} ${on ? 'pgm' : pv ? 'pvw' : ''}" data-k="${v.key}">
        <div class="ph"><b>${esc(presName(v))}</b><span>vMix #${v.num}${on ? ' · ON AIR' : pv ? ' · PREVIEW' : ''}${v.key === presSel ? ' · keys control this one' : ''}</span></div>
        <div class="pctl"><button class="pbig" data-p="prev">◀ Previous</button><div class="pnum">Slide <b>${v.sel || 1}</b>${n ? ' of ' + n : ''}</div><button class="pbig go" data-p="next">Next ▶</button></div>
        <div class="bar" style="margin:8px 0 0"><input type="number" min="1" ${n ? 'max="' + n + '"' : ''} class="pjump" placeholder="Slide #" style="width:90px"><button class="sb" data-p="jump">Go to slide</button><button class="sb" data-p="first">First</button>
          <span style="flex:1"></span><button class="sb" data-p="PreviewInput">Preview</button><button class="sb go" data-p="CutDirect">Cut</button><button class="sb go" data-p="Fade">Fade</button><button class="sb" data-p="Stinger1">Stinger</button><button class="sb stop" data-p="remove" title="Remove from vMix (the file stays in the folder)">✕</button></div></div>`; }).join('');
    box.querySelectorAll('.pres').forEach(el => {
      const v = list.find(x => x.key === el.dataset.k);
      el.addEventListener('click', e => { if (!e.target.closest('button,input') && presSel !== v.key) { presSel = v.key; store.set('presSel', presSel); presSig = ''; drawPres(); } });
      el.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
        const a = b.dataset.p;
        if (a === 'prev') return presGo(v, 'PreviousItem');
        if (a === 'next') return presGo(v, 'NextItem');
        if (a === 'first') return presGo(v, 'SelectIndex', { Value: 1 });
        if (a === 'jump') { const s = parseInt(el.querySelector('.pjump').value, 10); if (s > 0) return presGo(v, 'SelectIndex', { Value: s }); return; }
        if (a === 'remove') { if (await UI.confirm('Remove "' + presName(v) + '" from vMix? The file stays in the presentations folder.', 'Remove')) { await api('RemoveInput', { Input: v.key }); setTimeout(() => { presSig = ''; pollPres(); presLib(); }, 700); } return; }
        return presGo(v, a, a === 'Fade' ? { Duration: 800 } : null);
      });
    });
  }
  document.addEventListener('keydown', e => {
    if (!document.getElementById('pres') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') || e.ctrlKey || e.altKey || e.metaKey) return;
    const v = presList().find(x => x.key === presSel); if (!v) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') { e.preventDefault(); presGo(v, 'NextItem'); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); presGo(v, 'PreviousItem'); }
    else if (k === 'Home') { e.preventDefault(); presGo(v, 'SelectIndex', { Value: 1 }); }
  });

  /* ---------- layouts page ----------
     Pick which camera / presentation / video goes in each window; the panel builds the layout in vMix on one cheap
     host input called "LAYOUT" (a plain colour, created automatically the first time):
       layer 1-2 = the chosen sources, placed at the exact window position and size (SetLayerNRectangle, pixels at 1920x1080)
       layer 3   = the frame graphic on top (its windows are see-through), loaded into "FRAME - Layout" (or the frame's own input)
     Then Preview / Fade / Cut / Stinger the LAYOUT input. Layouts can also be added to the Program Rundown. */
  const HOST = 'LAYOUT';
  const PIP_SIZES = { s: [480, 270], m: [640, 360], l: [800, 450] };
  const LAYOUTS = {
    side: { name: 'Side by Side', frame: 'FRAME - Side by Side', wins: [['Left window', [64, 262, 880, 495]], ['Right window', [976, 262, 880, 495]]], hint: 'Two sources next to each other, e.g. pulpit camera and congregation camera, with titles under each.' },
    preacher: { name: 'Preacher + Presentation', frame: 'FRAME - Preacher + Presentation', wins: [['Slides (big window)', [64, 200, 1200, 675]], ['Preacher (small window)', [1296, 200, 560, 315]]], hint: 'Slides big on the left, preacher camera small on the right. Choose the PowerPoint (add it on the Presentations page) or FS - Presentation (the slides from the hall), and the camera.' },
    lyrics: { name: 'Lyrics Band', frame: 'FRAME - Lyrics Band', wins: [['Camera (full screen)', [0, 0, 1920, 1080]]], hint: 'Camera full screen with the lyrics band at the bottom. The band shows the live lyrics from LyricDisplay (number, title, verse, English + Twi): just choose the song and lines in LyricDisplay.' },
    pip: { name: 'Picture in Picture', frame: null, wins: [['Main (full screen)', [0, 0, 1920, 1080]], ['Corner window', null]], hint: 'One source full screen and another small in a corner, e.g. slides full screen with the preacher in the corner.' },
    hl: { name: 'Highlights', frame: 'FRAME - Highlights', own: true, wins: [['Highlights video', null]], hint: 'An edited highlights video in a branded frame (Highlights page).' },
  };
  const layState = id => store.get('lay:' + id, { src: [], v: {}, corner: 'br', size: 'm' });
  const laySave = (id, s) => store.set('lay:' + id, s);
  function pipRect(s) { const [w, h] = PIP_SIZES[s.size || 'm'], m = 48, c = s.corner || 'br'; return [c[1] === 'l' ? m : 1920 - w - m, c[0] === 't' ? m : 1080 - h - m, w, h]; }
  const laySources = () => VX.filter(v => v.title !== HOST && (v.title === HALL || !/^(Browser|Colour|Blank)$/i.test(v.type || '')));
  async function ensureHost() {
    await fetchVX(); if (VX.some(v => v.title === HOST)) return true;
    const before = new Set(VX.map(v => v.key));
    await api('AddInput', { Value: 'Colour|#000000' });
    for (let i = 0; i < 15; i++) { await wait(500); await fetchVX(); const n = VX.find(v => !before.has(v.key)); if (n) { await api('SetInputName', { Input: n.key, Value: HOST }); await wait(400); await fetchVX(); UI.toast('Created the LAYOUT input in vMix (save the vMix preset to keep it)'); return true; } }
    UI.alert('Could not create the LAYOUT input in vMix.', 'error'); return false;
  }
  async function buildLayout(id, s) {
    const L = LAYOUTS[id]; if (!L || !(await ensureHost())) return false;
    s = s || layState(id);
    if (id === 'hl') { const v = s.file ? await vidLoad(s.file) : null; if (!v) { UI.alert('Choose the highlights video first (Highlights page).', 'info'); return false; } s = Object.assign({}, s, { src: [v.key] }); }
    const titles = new Set(VX.map(v => v.title)), keyOk = k => k && VX.some(v => v.key === k);
    // frame graphic into the shared frame input (or the frame's own input in the Full preset)
    let frameInp = null;
    if (L.frame) {
      const gt = window.gtFrame ? await window.gtFrame(byId(L.frame), s.v || {}) : null;   // the frame as a vMix GT title (gt.js)
      frameInp = gt || (titles.has('FRAME - Layout') ? 'FRAME - Layout' : titles.has(L.frame) ? L.frame : null);
      if (frameInp && !gt) await api('BrowserNavigate', { Input: frameInp, Value: urlFor(byId(L.frame), null, null, s.v || {}) });
    }
    for (let i = 0; i < 2; i++) {
      const n = i + 1, w = L.wins[i], k = s.src && s.src[i];
      if (w && keyOk(k)) { const r = id === 'pip' && i === 1 ? pipRect(s) : id === 'hl' ? hlRect(s) : w[1]; await api('SetLayer', { Input: HOST, Value: n + ',' + k }); await api('SetLayer' + n + 'Rectangle', { Input: HOST, Value: r.join(',') }); await api('LayerOn', { Input: HOST, Value: n }); }
      else await api('LayerOff', { Input: HOST, Value: n });
    }
    if (frameInp) { await api('SetLayer', { Input: HOST, Value: '3,' + frameInp }); await api('SetLayer3Rectangle', { Input: HOST, Value: '0,0,1920,1080' }); await api('LayerOn', { Input: HOST, Value: 3 }); }
    else await api('LayerOff', { Input: HOST, Value: 3 });
    log('✔ ' + L.name + ' built on the LAYOUT input');
    return true;
  }
  function layoutsPage(sel) {
    sel = sel || store.get('laySel', 'side'); store.set('laySel', sel);
    const L = LAYOUTS[sel], s = layState(sel), fg = L.frame ? byId(L.frame) : null;
    const srcOpts = cur => '<option value="">(nothing)</option>' + laySources().map(v => `<option value="${v.key}" ${v.key === cur ? 'selected' : ''}>${esc(v.title)} · ${esc(v.type)}</option>`).join('') + (cur && !laySources().some(v => v.key === cur) ? `<option value="${cur}" selected>(not in vMix now)</option>` : '');
    $('#form').innerHTML = `<div class="card"><h2>Layouts</h2>
      <p class="hint">Choose a layout, pick what goes in each window, then <b>Build → Preview</b> and <b>Fade</b> (or Cut / Stinger). The panel places every source at the exact size and position in vMix. Cameras, presentations, videos and NDI sources all work.</p>
      <div class="bar">${Object.entries(LAYOUTS).filter(([, l]) => !l.own).map(([k, l]) => `<button class="sb ${k === sel ? 'go' : ''}" data-lay="${k}">${esc(l.name)}</button>`).join('')}</div>
      <p class="hint" style="margin-top:6px">${L.hint}</p>
      ${L.wins.map((w, i) => `<label>${w[0]}</label><select data-src="${i}">${srcOpts(s.src && s.src[i])}</select>`).join('')}
      ${sel === 'pip' ? `<div class="row"><div><label>Corner</label><select id="pipC">${['br', 'bl', 'tr', 'tl'].map(c => `<option value="${c}" ${c === (s.corner || 'br') ? 'selected' : ''}>${({ br: 'bottom right', bl: 'bottom left', tr: 'top right', tl: 'top left' })[c]}</option>`).join('')}</select></div><div><label>Corner size</label><select id="pipS">${['s', 'm', 'l'].map(c => `<option value="${c}" ${c === (s.size || 'm') ? 'selected' : ''}>${({ s: 'small', m: 'medium', l: 'large' })[c]}</option>`).join('')}</select></div></div>` : ''}
      ${fg ? fg.f.filter(f => f[0] !== 'logo').map(f => fieldHTML(f, s.v || {})).join('') : ''}
      <div class="btns"><button class="b nv" data-la="prev">Build → PREVIEW</button><button class="b go" data-la="fade">Fade to PROGRAM</button><button class="b go" data-la="cut">Cut</button><button class="b go" data-la="sting">Stinger</button><button class="b" data-la="update">Update live</button></div>
      <div class="btns" style="margin-top:10px"><button class="b" data-la="rd">+ Add to Program Rundown</button></div>
      <p class="hint" style="font-size:12px;margin-top:12px">Sources not listed? Refresh by opening this page again after adding them in vMix. The LAYOUT input is created automatically; save the vMix preset (vMix Inputs page) to keep it.</p></div>`;
    $('#form').querySelectorAll('[data-lay]').forEach(b => b.onclick = () => layoutsPage(b.dataset.lay));
    $('#form').querySelectorAll('[data-src]').forEach(el => el.onchange = () => { const st = layState(sel); st.src = st.src || []; st.src[+el.dataset.src] = el.value; laySave(sel, st); });
    if ($('#pipC')) { $('#pipC').onchange = e => { const st = layState(sel); st.corner = e.target.value; laySave(sel, st); }; $('#pipS').onchange = e => { const st = layState(sel); st.size = e.target.value; laySave(sel, st); }; }
    $('#form').querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => { const st = layState(sel); st.v = st.v || {}; st.v[el.dataset.k] = el.value; laySave(sel, st); if (fg) { cur = fg; vals = st.v; preview(); } }));
    $('#form').querySelectorAll('[data-la]').forEach(b => b.onclick = async () => {
      const a = b.dataset.la;
      if (a === 'lyrOn') return api('OverlayInput3In', { Input: 'LT - Hymn Lyrics' });
      if (a === 'lyrOff') return api('OverlayInput3Out', { Input: 'LT - Hymn Lyrics' });
      if (a === 'rd') { const st = layState(sel); curList().items.push({ id: uid(), g: 'LAYOUT:' + sel, v: JSON.parse(JSON.stringify(st)), note: L.name }); saveRD(); UI.toast(L.name + ' added to ' + curList().name); return; }
      if (!(await buildLayout(sel))) return;
      if (a === 'prev') { await api('PreviewInput', { Input: HOST }); log('✔ ' + L.name + ' in PREVIEW'); }
      else if (a === 'fade') await api('Fade', { Input: HOST, Duration: 1000 });
      else if (a === 'cut') await api('CutDirect', { Input: HOST });
      else if (a === 'sting') await api('Stinger1', { Input: HOST });
    });
    if (fg) { cur = fg; vals = s.v || {}; preview(); } else { $('#ifr').src = 'about:blank'; $('#url').textContent = ''; }
  }
  async function layouts() { try { await fetchVX(); } catch (e) {} layoutsPage(); }
  const layName = it => { const L = LAYOUTS[(it.g || '').slice(7)]; return L ? L.name : it.g; };
  const laySum = it => it.g === 'LAYOUT:hl' ? ((it.v && it.v.file) || 'no video chosen').split('\\').pop() + ' · ' + ((it.v && it.v.v && it.v.v.orient) || 'landscape') : (it.v && it.v.src || []).map(k => { const v = VX.find(x => x.key === k); return v ? v.title : ''; }).filter(Boolean).join(' + ') || 'sources chosen on the Layouts page';

  /* ---------- music page ----------
     Background music through one vMix playlist input called "MUSIC" (a vMix List input, audio only, created automatically).
     Music files are copied into the package's "music" folder. The music plays whatever is on screen (audio does not follow
     the program), with Play / Pause, Previous / Next, pick a song, Auto-play next, Loop, Shuffle, volume with smooth fades,
     and Fade out & stop. Countdown and other holding screens can start / fade the music, and the Program Rundown has
     music items. vMix reports volume on its own curve: shown % = (vMix volume / 100) ^ 0.25 * 100. */
  const MUS = 'MUSIC';
  let musTimer = null, musSig = '', musFiles = [], musEndT = null;
  let musVol = store.get('musVol', 60), musAuto = store.get('musAuto', true), musLoop = store.get('musLoop', true);
  const musInput = () => VX.find(v => /^VideoList$/i.test(v.type || '') && (v.short === MUS || /^MUSIC( - |$)/.test(v.title)));
  const fileName = p => String(p || '').split(/[\\/]/).pop();
  const songName = p => fileName(p).replace(/\.(mp3|wav|m4a|aac|wma|flac|ogg)$/i, '');
  const mmss = ms => { ms = Math.max(0, ms | 0); const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  async function musLib() { if (!SERVED) return []; try { musFiles = await fetch('/__music', { cache: 'no-store' }).then(r => r.json()); } catch (e) { musFiles = []; } return musFiles; }
  async function ensureMusic(firstPath) {
    try { await fetchVX(); } catch (e) { UI.alert('Could not reach vMix.', 'error'); return null; }
    let m = musInput(); if (m) return m;
    if (!firstPath) { await musLib(); if (!musFiles.length) { UI.alert('Add a music file first (+ Add music files).', 'info'); return null; } firstPath = musFiles[0].path; }
    const before = new Set(VX.map(v => v.key));
    await api('AddInput', { Value: 'VideoList|' + firstPath });
    for (let i = 0; i < 20 && !m; i++) { await wait(500); await fetchVX(); m = VX.find(v => !before.has(v.key) && /^VideoList$/i.test(v.type || '')); }
    if (!m) { UI.alert('Could not create the MUSIC playlist in vMix.', 'error'); return null; }
    await api('SetInputName', { Input: m.key, Value: MUS });
    // music plays no matter what is on screen; restore the panel's settings
    for (const fn of ['AudioAutoOff', 'AudioOn', musAuto ? 'AutoPlayNextOn' : 'AutoPlayNextOff', musLoop ? 'LoopOn' : 'LoopOff']) await api(fn, { Input: m.key });
    await api('SetVolume', { Input: m.key, Value: musVol });
    await wait(400); await fetchVX(); UI.toast('Created the MUSIC playlist in vMix (save the vMix preset to keep it)');
    return musInput();
  }
  async function musAdd(path) { const m = await ensureMusic(path); if (!m) return null; await fetchVX(); const cur = musInput(); if (!(cur.items || []).some(i => i.toLowerCase() === path.toLowerCase())) { await api('ListAdd', { Input: cur.key, Value: path }); await wait(400); await fetchVX(); } return musInput(); }
  async function musPlayIndex(idx) { const m = musInput(); if (!m) return; await api('AudioOn', { Input: m.key }); await api('SelectIndex', { Input: m.key, Value: idx }); await api('Play', { Input: m.key }); }
  async function musPlay(fadeIn) {
    const m = await ensureMusic(); if (!m) return;
    if (!(m.items || []).length) { await musLib(); for (const f of musFiles) await api('ListAdd', { Input: m.key, Value: f.path }); }
    await api('AudioOn', { Input: m.key });
    if (fadeIn) { await api('SetVolume', { Input: m.key, Value: 0 }); await api('Play', { Input: m.key }); await api('SetVolumeFade', { Input: m.key, Value: musVol + ',2000' }); }
    else { await api('SetVolume', { Input: m.key, Value: musVol }); await api('Play', { Input: m.key }); }
    log('✔ Music playing');
  }
  async function musFadeOut(ms) {
    await fetchVX().catch(() => {}); const m = musInput(); if (!m) return;
    ms = ms || 3000; await api('SetVolumeFade', { Input: m.key, Value: '0,' + ms });
    setTimeout(async () => { await api('Pause', { Input: m.key }); await api('SetVolume', { Input: m.key, Value: musVol }); }, ms + 150);
    log('✔ Music fading out');
  }
  // vMix does not wrap a List around, so the panel does: last song -> first, first song -> last
  async function musNext() { const m = await ensureMusic(); if (!m) return; const n = (m.items || []).length; if (n && (m.sel || 1) >= n) await api('SelectIndex', { Input: m.key, Value: 1 }); else await api('NextItem', { Input: m.key }); await api('AudioOn', { Input: m.key }); await api('Play', { Input: m.key }); }
  async function musPrev() { await fetchVX().catch(() => {}); const m = musInput(); if (!m) return; const n = (m.items || []).length; if (n && (m.sel || 1) <= 1) await api('SelectIndex', { Input: m.key, Value: n }); else await api('PreviousItem', { Input: m.key }); await api('Play', { Input: m.key }); }
  /* ---------- music linked to a screen (Countdown, Welcome, Be Right Back, Thank You, After Stream) ----------
     "Music": whole playlist / chosen songs / one song / fade out. The music starts when that screen is on PROGRAM
     (however it got there: this panel, the rundown or vMix / OBS itself), the countdown fades it out at zero, and it
     fades out and stops when the screen leaves PROGRAM. Chosen songs (and one song) repeat until then. */
  const musMode = v => { const a = (v && v.music) || ''; if (a === 'play' || a === 'play + fade out at zero') return !v.song ? 'whole playlist' : /\|/.test(v.song) ? 'chosen songs' : 'one song'; return a; };
  const songsOf = v => String((v && v.song) || '').split('|').map(x => x.trim()).filter(Boolean);
  let link = null, linkT = null, linkNext = null;
  const sameSong = (path, name) => { const n = String(name).toLowerCase(); return fileName(path).toLowerCase() === n || songName(path).toLowerCase() === n; };
  function cdEnd(v) {
    let end; const at = String(v.at || '').match(/^(\d{1,2}):(\d{2})$/);
    if (at) { end = new Date(); end.setHours(+at[1], +at[2], 0, 0); if (end - Date.now() < -60000) end.setDate(end.getDate() + 1); }
    else end = new Date(Date.now() + (parseFloat(v.min || '10') || 10) * 60000);
    return +end;
  }
  function musArm(g, v, inp) {
    const mode = musMode(v);
    if (!mode) { if (link && !link.started && link.inp === inp) link = null; return; }   // another screen took this input
    if (link && link.started && link.inp !== inp && mode !== 'fade out') link.handover = true;   // the new screen's music takes over
    link = { g, inp, mode, songs: songsOf(v), end: g.id === 'FS - Countdown' ? cdEnd(v) : 0, started: false, qi: 0 };
    clearTimeout(musEndT); musEndT = null;
    log('♪ Music linked to ' + short(g.id) + ': ' + (mode === 'fade out' ? 'fades out' : 'starts') + ' when it is on PROGRAM');
    clearInterval(linkT); linkT = setInterval(linkTick, 1000); linkTick();
  }
  window.musArm = musArm;
  async function queueFiles() {
    await fetchVX().catch(() => {}); const m = musInput(); const items = (m && m.items) || [];
    await musLib(); const out = [];
    for (const n of link.songs) {
      const p = items.find(x => sameSong(x, n)) || ((musFiles.find(f => sameSong(f.path || f.name, n)) || {}).path);
      if (p) out.push(p); else UI.toast('Song "' + n + '" is not in the playlist or music folder', 'info');
    }
    return out;
  }
  async function playAt(path) {
    const m = await musAdd(path); if (!m) return;
    const idx = (m.items || []).findIndex(p => p.toLowerCase() === path.toLowerCase()) + 1 || 1;
    await rawApi('AudioOn', { Input: m.key });
    if ((m.sel || 1) === idx) await rawApi('Restart', { Input: m.key });   // same song again: back to its start
    else await rawApi('SelectIndex', { Input: m.key, Value: idx });
    await rawApi('Play', { Input: m.key });
  }
  async function linkStart(L) {
    if (L.mode === 'whole playlist') { await musPlay(true); return; }
    L.queue = await queueFiles(); if (link !== L) return;
    if (!L.queue.length) { await musPlay(true); L.queue = null; return; }
    const m = musInput(); if (m) await rawApi('AutoPlayNextOff', { Input: m.key });
    const first = L.queue[0];
    const mm = await musAdd(first); if (!mm || link !== L) return;
    await rawApi('SetVolume', { Input: mm.key, Value: 0 });
    await playAt(first);
    await rawApi('SetVolumeFade', { Input: mm.key, Value: musVol + ',2000' });
    log('♪ Playing ' + L.queue.map(songName).join(', '));
  }
  async function linkAdvance(L) {
    if (link !== L || !L.queue || L.done) return;
    L.qi = (L.qi + 1) % L.queue.length; L.last = null;
    await playAt(L.queue[L.qi]);
  }
  async function linkStop(L, why) {
    L.done = true; clearTimeout(linkNext);
    if (link === L) { link = null; clearInterval(linkT); linkT = null; }
    await musFadeOut(3000);
    const m = musInput(); if (m && L.queue) setTimeout(() => rawApi(musAuto ? 'AutoPlayNextOn' : 'AutoPlayNextOff', { Input: m.key }), 3300);
    log('♪ Music fading out (' + why + ')');
  }
  async function linkTick() {
    const L = link; if (!L || L.busy) return; L.busy = true;
    try {
      await fetchVX();
      const v = VX.find(x => x.title === L.inp || x.short === L.inp || x.key === L.inp);
      const on = !!v && v.num === VX.active;
      if (L.mode === 'fade out') { if (on) { link = null; clearInterval(linkT); linkT = null; await musFadeOut(3000); log('♪ Music fading out (' + short(L.g.id) + ' on PROGRAM)'); } return; }
      if (L.end && Date.now() >= L.end - 3000) { if (L.started) await linkStop(L, 'countdown reached zero'); else { link = null; clearInterval(linkT); linkT = null; } return; }
      if (on && !L.started) { L.started = true; await linkStart(L); return; }
      if (!on && L.started) { await linkStop(L, short(L.g.id) + ' left PROGRAM'); return; }
      // chosen songs / one song: play the next one (round and round) when a song ends
      const m = musInput();
      if (L.started && L.queue && m) {
        if (m.state === 'Running' && m.dur > 0) {
          L.last = { pos: m.pos, dur: m.dur };
          const left = m.dur - m.pos;
          if (left <= 1300 && !L.sched) { L.sched = true; clearTimeout(linkNext); linkNext = setTimeout(() => { L.sched = false; linkAdvance(L); }, Math.max(0, left - 100)); }
        } else if (m.state !== 'Running' && L.last && L.last.pos >= L.last.dur - (window.PANEL_ENGINE === 'obs' ? 6000 : 2500) && !L.sched) await linkAdvance(L);   // OBS reports the position a few seconds late
      }
    } catch (e) {} finally { L.busy = false; }
  }
  for (const name of ['show', 'fade', 'take']) {
    const orig = window[name]; if (typeof orig !== 'function') continue;
    window[name] = async function (g) {
      const v = Object.assign({}, vals); const r = await orig.apply(this, arguments);
      try {
        if (g && g.kind === 'fs') {
          const inp = customInput(g) || fsSlot[g.id] || g.inp || g.id;
          if (g.f && g.f.some(f => f[0] === 'music')) musArm(g, v, inp);
          else if (link && !link.started && link.inp === inp) link = null;
        }
      } catch (e) {}
      return r;
    };
  }
  // pages: show / fade / take are function declarations, so re-bind the global names the panel calls
  try { show = window.show; fade = window.fade; take = window.take; } catch (e) {}

  // the "Songs" box: a song list for "one song", tick boxes for "chosen songs" (playlist songs first, then the music folder)
  async function songWidget(root) {
    const inp = root.querySelector('[data-k="song"]'), sel = root.querySelector('select[data-k="music"]'); if (!inp || !sel) return;
    const lbl = inp.previousElementSibling && inp.previousElementSibling.tagName === 'LABEL' ? inp.previousElementSibling : null;
    const set = (el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const cur0 = { music: sel.dataset.old || '', song: inp.value };
    const mode0 = musMode(cur0); if (mode0 && sel.value !== mode0) set(sel, mode0);
    inp.style.display = 'none';
    let box = root.querySelector('.songbox'); if (!box) { box = document.createElement('div'); box.className = 'songbox'; inp.after(box); }
    let names = [];
    try { await fetchVX(); } catch (e) {}
    const m = musInput(); names = ((m && m.items) || []).map(p => songName(p));
    const inList = names.length;
    for (const f of await musLib()) { const n = songName(f.name); if (!names.some(x => x.toLowerCase() === n.toLowerCase())) names.push(n); }
    const draw = () => {
      const mode = sel.value, picked = songsOf({ song: inp.value });
      if (lbl) lbl.style.display = /songs?$/.test(mode) ? '' : 'none';
      if (mode === 'one song') {
        box.innerHTML = `<select class="songone"><option value="">(choose a song)</option>${names.map((n, i) => `<option value="${esc(n)}" ${picked[0] && picked[0].toLowerCase() === n.toLowerCase() ? 'selected' : ''}>${esc(n)}${i >= inList ? ' (music folder)' : ''}</option>`).join('')}</select>`;
        box.querySelector('select').onchange = e => set(inp, e.target.value);
        if (picked.length > 1) set(inp, picked[0]);
      } else if (mode === 'chosen songs') {
        box.innerHTML = names.length ? `<div class="songpick" style="max-height:180px;overflow:auto;border:1px solid var(--line,#333);border-radius:6px;padding:6px 8px">${names.map((n, i) => `<label style="display:flex;gap:8px;align-items:center;margin:3px 0;font-weight:400;text-transform:none;letter-spacing:0"><input type="checkbox" value="${esc(n)}" ${picked.some(p => p.toLowerCase() === n.toLowerCase()) ? 'checked' : ''} style="width:auto">${esc(n)}${i >= inList ? ' <i style="color:var(--mut)">(music folder)</i>' : ''}</label>`).join('')}</div><p class="hint" style="margin:4px 0 0">They play in this order, round and round, until the screen leaves PROGRAM.</p>` : '<p class="hint">No songs yet: add music on the 🎵 Music page.</p>';
        box.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = () => set(inp, [...box.querySelectorAll('input:checked')].map(x => x.value).join(' | ')));
      } else box.innerHTML = '';
    };
    const none = sel.querySelector('option[value=""]'); if (none) none.textContent = '(no music)';
    sel.addEventListener('change', draw); sel.addEventListener('input', draw); draw();
  }
  window.songWidget = songWidget;
  // older saves used "play" / "play + fade out at zero": the box shows them as the matching new choice
  function markOld(root, v) { const el = root && root.querySelector('select[data-k="music"]'); if (el) el.dataset.old = (v && v.music) || ''; }

  async function music() {
    $('#form').innerHTML = `<div class="card"><h2>Music</h2>
      <p class="hint">Background music for before and after the service, countdowns and breaks. Add songs (they are copied into the package's <b>music</b> folder), build the playlist, and control it here. The music keeps playing whatever is on screen. Countdown, Welcome, Be Right Back, Thank You and After Stream have a "Background music" option, and the Program Rundown has music steps.</p>
      <div class="bar"><button class="sb go" id="musAdd">+ Add music files</button><input type="file" id="musFile" accept=".mp3,.wav,.m4a,.aac,.wma,.flac,.ogg" multiple hidden><span class="hint" id="musMsg" style="font-size:12px;color:var(--mut)"></span></div>
      <div class="mus-now"><div class="mt" id="musTitle">Nothing loaded</div><div class="mbar"><i id="musProg"></i></div><div class="mtime" id="musTime"></div>
        <div class="mctl"><button data-m="prev" title="Previous song">⏮</button><button data-m="play" class="go" id="musPP" title="Play / Pause">▶</button><button data-m="next" title="Next song">⏭</button><button data-m="fadein" title="Play with a 2-second fade in">Fade in</button><button data-m="fadeout" class="stop" title="Fade out over 3 seconds, then stop">Fade out &amp; stop</button></div>
        <div class="mvol"><span>Volume</span><input type="range" min="0" max="100" id="musVol" value="${musVol}"><b id="musVolN">${musVol}%</b></div>
        <div class="bar" style="margin:8px 0 0"><label class="mtog"><input type="checkbox" id="musAuto" ${musAuto ? 'checked' : ''}> Auto-play next song</label><label class="mtog"><input type="checkbox" id="musLoop" ${musLoop ? 'checked' : ''}> Loop playlist</label><button class="sb" data-m="shuffle">Shuffle</button>
          <span style="flex:1"></span><button class="sb" data-m="rdplay">+ Rundown: play</button><button class="sb" data-m="rdfade">+ Rundown: fade out</button><button class="sb" data-m="rdnext">+ Rundown: next song</button></div></div>
      <h3 class="msec">Playlist in vMix</h3><div id="musList" class="hint">…</div>
      <div class="bar"><button class="sb" data-m="loadall">Load all songs</button><button class="sb stop" data-m="clear">Clear playlist</button></div>
      <h3 class="msec">Songs in the music folder</h3><div id="musLib" class="hint">…</div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#musAdd').onclick = () => { if (!SERVED) { UI.alert('Open the panel in the desktop app to add music.', 'warning'); return; } $('#musFile').click(); };
    $('#musFile').onchange = async e => {
      const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
      for (const f of files) {
        $('#musMsg').textContent = 'Copying ' + f.name + '…';
        const r = await UI.upload('/__music?f=' + encodeURIComponent(f.name), f, 'music');
        if (!r.ok) { UI.alert(f.name + ': ' + r.error, 'error'); continue; }
        await musAdd(await r.text());
      }
      $('#musMsg').textContent = ''; musSig = ''; drawMus(); musLibDraw(); UI.toast(files.length + ' song' + (files.length > 1 ? 's' : '') + ' added');
    };
    const vol = $('#musVol'); let vt;
    vol.oninput = () => { musVol = +vol.value; $('#musVolN').textContent = musVol + '%'; store.set('musVol', musVol); clearTimeout(vt); vt = setTimeout(() => { const m = musInput(); if (m) api('SetVolumeFade', { Input: m.key, Value: musVol + ',300' }); }, 120); };
    $('#musAuto').onchange = e => { musAuto = e.target.checked; store.set('musAuto', musAuto); const m = musInput(); if (m) api(musAuto ? 'AutoPlayNextOn' : 'AutoPlayNextOff', { Input: m.key }); };
    $('#musLoop').onchange = e => { musLoop = e.target.checked; store.set('musLoop', musLoop); const m = musInput(); if (m) api(musLoop ? 'LoopOn' : 'LoopOff', { Input: m.key }); };
    $('#form').querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      const a = b.dataset.m, m = musInput();
      if (a === 'play') { if (m && m.state === 'Running') { await api('Pause', { Input: m.key }); } else await musPlay(false); }
      else if (a === 'fadein') await musPlay(true);
      else if (a === 'fadeout') await musFadeOut(3000);
      else if (a === 'next') await musNext();
      else if (a === 'prev') await musPrev();
      else if (a === 'shuffle') { if (m) { await api('ListShuffle', { Input: m.key }); UI.toast('Playlist shuffled'); } }
      else if (a === 'loadall') { await musLib(); for (const f of musFiles) await musAdd(f.path); UI.toast('All songs in the playlist'); }
      else if (a === 'clear') { if (m && await UI.confirm('Clear the playlist in vMix? The song files stay in the music folder.', 'Clear')) await api('ListRemoveAll', { Input: m.key }); }
      else if (a === 'rdplay' || a === 'rdfade' || a === 'rdnext') { const map = { rdplay: ['MUSIC:play', 'Play music'], rdfade: ['MUSIC:fade', 'Fade out music'], rdnext: ['MUSIC:next', 'Next song'] }[a]; curList().items.push({ id: uid(), g: map[0], v: {}, note: '' }); saveRD(); UI.toast(map[1] + ' added to ' + curList().name); return; }
      musSig = ''; setTimeout(pollMus, 300);
    });
    musSig = ''; await pollMus(); musLibDraw();
    clearInterval(musTimer); musTimer = setInterval(pollMus, 1000);
  }
  async function musLibDraw() {
    const box = document.getElementById('musLib'); if (!box) return;
    if (!SERVED) { box.textContent = 'Open the panel in the desktop app to see the music folder.'; return; }
    await musLib(); const m = musInput(), inList = new Set(((m && m.items) || []).map(p => p.toLowerCase()));
    box.innerHTML = musFiles.length ? musFiles.map((f, i) => `<div class="mrow"><span>${esc(songName(f.name))} <i>${f.mb} MB</i></span>${inList.has(f.path.toLowerCase()) ? '<em>in playlist</em>' : `<button class="sb" data-ml="add" data-i="${i}">+ Playlist</button>`}<button class="sb go" data-ml="play" data-i="${i}">▶ Play now</button></div>`).join('') : 'No songs yet. Use "+ Add music files".';
    box.querySelectorAll('[data-ml]').forEach(b => b.onclick = async () => {
      const f = musFiles[+b.dataset.i]; const m = await musAdd(f.path); if (!m) return;
      if (b.dataset.ml === 'play') { const idx = (m.items || []).findIndex(p => p.toLowerCase() === f.path.toLowerCase()) + 1; await api('SetVolume', { Input: m.key, Value: musVol }); await musPlayIndex(idx || 1); }
      musSig = ''; setTimeout(() => { pollMus(); musLibDraw(); }, 400);
    });
  }
  async function pollMus() {
    if (!document.getElementById('musList')) { clearInterval(musTimer); musTimer = null; return; }
    try { await fetchVX(); } catch (e) { return; }
    drawMus();
  }
  function drawMus() {
    const m = musInput(), list = document.getElementById('musList'); if (!list) return;
    const playing = m && m.state === 'Running';
    $('#musPP').textContent = playing ? '⏸' : '▶';
    if (!m) { $('#musTitle').textContent = 'No MUSIC playlist in vMix yet. It is created when you add or play a song.'; $('#musTime').textContent = ''; $('#musProg').style.width = '0'; list.innerHTML = '<p class="hint">Empty.</p>'; return; }
    const items = m.items || [], cur = items[(m.sel || 1) - 1];
    $('#musTitle').innerHTML = (playing ? '<b class="live">● PLAYING</b> ' : '<b>PAUSED</b> ') + esc(cur ? songName(cur) : '—');
    $('#musTime').textContent = m.dur ? mmss(m.pos) + ' / ' + mmss(m.dur) : '';
    $('#musProg').style.width = m.dur ? Math.min(100, m.pos / m.dur * 100) + '%' : '0';
    const sig = items.join('|') + '/' + m.sel + '/' + playing; if (sig === musSig) return; musSig = sig;
    list.innerHTML = items.length ? items.map((p, i) => `<div class="mrow ${i + 1 === m.sel ? 'cur' : ''}"><span>${i + 1}. ${esc(songName(p))}</span><button class="sb go" data-mp="${i + 1}" title="Play this song">▶</button><button class="sb" data-mr="${i + 1}" title="Remove from playlist (file stays)">✕</button></div>`).join('') : '<p class="hint">The playlist is empty. Add songs from the music folder below.</p>';
    list.querySelectorAll('[data-mp]').forEach(b => b.onclick = async () => { await api('SetVolume', { Input: m.key, Value: musVol }); await musPlayIndex(+b.dataset.mp); musSig = ''; setTimeout(pollMus, 300); });
    list.querySelectorAll('[data-mr]').forEach(b => b.onclick = async () => { await api('ListRemove', { Input: m.key, Value: +b.dataset.mr }); musSig = ''; setTimeout(() => { pollMus(); musLibDraw(); }, 400); });
  }

  /* ---------- in-house screens: LIVE / IN-HOUSE / BOTH ----------
     LIVE = vMix's main output (stream + recording). IN-HOUSE = projector / TVs in the building, a separate picture.
     vMix 4K / Pro / Max (and the Trial): a second mixer, the vMix Mix input "IN-HOUSE" (API Mix=1), with its own
       fades / cuts / stingers and its own overlays (in-house channels: 6 lower thirds, 7 bug, 8 ticker).
     Other editions: in-house screens are switched straight to whatever is sent (cut only, no lower thirds in-house).
     In-house graphics use their own inputs (IH - FS A / IH - FS B / IH - LT, made the first time) so the live graphics
     are never disturbed. Every button follows the switch at the top; Program Rundown items can have their own. */
  const IH = { name: 'IN-HOUSE', mix: 1, slots: ['IH - FS A', 'IH - FS B'], lt: 'IH - LT', chLT: 6, chBug: 7, chTicker: 8 };
  const OUTFN = { fs1: 'SetOutputFullscreen', fs2: 'SetOutputFullscreen2', o2: 'SetOutput2', o3: 'SetOutput3', o4: 'SetOutput4', ext2: 'SetOutputExternal2' };
  const OUTNAME = { fs1: 'Fullscreen 1: projector / TV on HDMI', fs2: 'Fullscreen 2: second HDMI display', o2: 'Output 2: NDI / card', o3: 'Output 3: NDI / card', o4: 'Output 4: NDI / card', ext2: 'External 2: capture card' };
  const FEEDNAME = { inhouse: 'In-house', live: 'Same as live', preview: 'vMix preview' };
  let DEST = store.get('dest', 'live'), ihMode = null, ihWarned = false;
  let SCR = store.get('screens', []);
  const rawApi = api;
  async function ihState() {
    try {
      const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text());
      const d = new DOMParser().parseFromString(t, 'text/xml'), ins = [...d.querySelectorAll('inputs > input')];
      const title = n => { const i = ins.find(e => e.getAttribute('number') === String(n)); return i ? i.getAttribute('title') : ''; };
      const mx = d.querySelector('mix[number="2"]');
      return { titles: new Set(ins.map(i => i.getAttribute('title'))), keys: ins.map(i => i.getAttribute('key')), hasMix: ins.some(i => i.getAttribute('type') === 'Mix'),
        live: title((d.querySelector('active') || {}).textContent), ih: mx ? title(mx.querySelector('active').textContent) : '', ihPrev: mx ? title(mx.querySelector('preview').textContent) : '' };
    } catch (e) { return null; }
  }
  async function ihReady() {
    const s = await ihState(); if (!s) return null;
    if (s.hasMix) return ihMode = 'mix';
    if (ihMode === 'route' || window.PANEL_ENGINE === 'obs') return ihMode = 'route';   // OBS: one mixer, in-house = projector
    const before = new Set(s.keys); await rawApi('AddInput', { Value: 'Mix|' });
    for (let i = 0; i < 10; i++) {
      await wait(500); const n = await ihState(); const k = n && n.keys.find(x => !before.has(x));
      if (k && n.hasMix) { await rawApi('SetInputName', { Input: k, Value: IH.name }); UI.toast('Created the IN-HOUSE mixer in vMix (save the vMix preset to keep it)'); return ihMode = 'mix'; }
    }
    UI.toast('This vMix edition has no extra mixer: in-house screens are switched directly (no in-house lower thirds).', 'info');
    return ihMode = 'route';
  }
  async function ensureBrowser(name, url) {
    const s = await ihState(); if (!s || s.titles.has(name)) return;
    const before = new Set(s.keys); await rawApi('AddInput', { Value: 'Browser|' + url });
    for (let i = 0; i < 20; i++) { await wait(500); const n = await ihState(); const k = n && n.keys.find(x => !before.has(x)); if (k) { await rawApi('SetInputName', { Input: k, Value: name }); await wait(500); return; } }
  }
  async function ihSwitch(fn, input, extra) {
    const mode = await ihReady(); if (!mode) return;
    if (mode === 'mix') return rawApi(({ CutDirect: 'ActiveInput', Cut: 'ActiveInput' })[fn] || fn, Object.assign({ Input: input, Mix: IH.mix }, extra || {}));
    if (fn === 'PreviewInput') return;   // no preview in direct mode: screens switch on Cut / Fade / Stinger
    store.set('ihRoute', input);
    const scr = SCR.filter(s => s.feed === 'inhouse');
    if (!scr.length && !ihNoScr) { ihNoScr = true; UI.toast('No in-house screen yet: open Screens, press "+ Add screen" and choose the TV (Fullscreen 1 = HDMI).', 'warning'); }
    for (const s of scr) if (!(OBSE() && s.type === 'ndi')) await rawApi(OUTFN[s.out] || OUTFN.fs1, scrArgs(s, Object.assign({ Value: 'Input', Input: input }, OBSE() ? { Clean: 1 } : {})));
  }
  let ihNoScr = false;
  // what the in-house screens show now (input title)
  function ihNow(s) {
    if (s && s.hasMix) return s.ih || '';
    return ihMode === 'route' || window.PANEL_ENGINE === 'obs' ? store.get('ihRoute', '') : '';
  }
  // every switching / overlay command the panel sends goes through here and follows LIVE / IN-HOUSE / BOTH
  const SWITCH = /^(CutDirect|Cut|Fade|Stinger[1-8]|PreviewInput|ActiveInput)$/, OVL = /^OverlayInput([1-8])(In|Out)$/;
  // BOTH: in-house gets its own copy of a live graphic (same page and text), so a live input is never shown in-house
  // and a later LIVE-only change can never alter the in-house picture. Text updates are mirrored to the copy.
  const lastNav = {}, ihMirror = {};
  const SHARED = /^(FS - Presentation|FS - Hymn Lyrics|LT - Hymn Lyrics|LOGO - Bug|LT - Ticker|BIBLESHOW - NDI|LYRICS - NDI Lower Third|LYRICS - NDI Full Screen|LAYOUT|FRAME - Layout|MUSIC)$/;
  async function ihCopy(input, isLT) {
    const url = lastNav[input]; if (SHARED.test(input)) return input;
    // a GT title (gt.js): the in-house copy is a second GT input from the same file, with the same text
    if (!url) { const n = /^GT /.test(input) && window.gtTwin ? await window.gtTwin(input) : null; if (n) ihMirror[input] = n; return n || input; }
    let slot; if (isLT) slot = IH.lt; else { const s = await ihState(); slot = s && s.ih === IH.slots[0] ? IH.slots[1] : IH.slots[0]; }
    await ensureBrowser(slot, url); await rawApi('BrowserNavigate', { Input: slot, Value: url }); ihMirror[input] = slot; await wait(350);
    return slot;
  }
  api = async function (fn, params) {
    params = params || {};
    if (fn === 'BrowserNavigate' && params.Input) { lastNav[params.Input] = params.Value; if (DEST === 'both' && ihMirror[params.Input]) rawApi(fn, { Input: ihMirror[params.Input], Value: params.Value }); }
    if (DEST === 'live' || params.Mix != null) return rawApi(fn, params);
    const sw = SWITCH.test(fn) && params.Input, ov = fn.match(OVL);
    if (!sw && !ov) return rawApi(fn, params);
    // IN-HOUSE: Preview uses the main vMix / OBS preview (check it there first); Cut / Fade / Stinger then send
    // that same graphic to the in-house screens only. The livestream does not change.
    if (DEST === 'inhouse' && sw) {
      if (fn === 'PreviewInput') return rawApi(fn, params);
      return ihSwitch(fn, params.Input, fn === 'Fade' ? { Duration: params.Duration || 1000 } : null);
    }
    if (DEST === 'both') await rawApi(fn, params);
    if (sw) { const inp = DEST === 'both' ? await ihCopy(params.Input, false) : params.Input; return ihSwitch(fn, inp, fn === 'Fade' ? { Duration: params.Duration || 1000 } : null); }
    if ((await ihReady()) !== 'mix') { if (!ihWarned) { ihWarned = true; UI.toast(window.PANEL_ENGINE === 'obs' ? 'OBS has one program: lower thirds, the ticker and the logo go on the livestream only (in-house screens show the full-screen graphics and cameras).' : 'Lower thirds in-house need vMix 4K / Pro / Max (this edition has one mixer).', 'info'); } return; }
    const ch = +ov[1] === 4 ? IH.chBug : +ov[1] === 5 ? IH.chTicker : IH.chLT;
    const inp = DEST === 'both' && params.Input && ch === IH.chLT ? (ov[2] === 'Out' ? ihMirror[params.Input] || params.Input : await ihCopy(params.Input, true)) : params.Input;
    return rawApi('OverlayInput' + ch + ov[2], Object.assign({}, params, inp ? { Input: inp } : {}, { Mix: IH.mix }));
  };
  window.api = api;
  // IN-HOUSE full screens use the normal graphic inputs, so they show in the main preview like any other graphic.
  // Only when that input is busy (on the livestream, or already on the in-house screens) does a spare input
  // (IH - FS A / B) get used, so what is on air never changes under anyone.
  const rawTarget = target;
  const freeSlot = (s, busy) => IH.slots.find(x => !busy.includes(x)) || IH.slots[0];
  target = async function (g) {
    if (customInput(g)) return rawTarget(g);
    if (DEST === 'live') {
      // a live graphic is about to be reloaded: if the in-house screens show that input, hand them a copy first
      const r = await rawTarget(g), s = await ihState(), ih = ihNow(s);
      if (r && r === ih && lastNav[r] && !SHARED.test(r)) {
        const slot = freeSlot(s, [ih]); await ensureBrowser(slot, lastNav[r]); await rawApi('BrowserNavigate', { Input: slot, Value: lastNav[r] });
        await wait(1500); await ihSwitch('CutDirect', slot);
      }
      return r;
    }
    if (DEST !== 'inhouse') return rawTarget(g);
    if (g.kind === 'fs' && g.id !== 'FS - Hymn Lyrics') {
      const r = await rawTarget(g), s = await ihState(), busy = [s && s.live, ihNow(s)];
      if (!busy.includes(r)) return r;
      const slot = freeSlot(s, busy); await ensureBrowser(slot, urlFor(g)); return slot;
    }
    if (g.kind === 'lt' && (g.ch0 || g.ch) === 1) { await ensureBrowser(IH.lt, urlFor(g)); return IH.lt; }
    return rawTarget(g);
  };
  window.target = target;
  window.panelDest = () => DEST;   // gt.js: GT titles are for the live output only
  async function applyScreen(s) {
    const fn = OUTFN[s.out] || (OBSE() ? OUTFN.fs1 : null); if (!fn || (OBSE() && s.type === 'ndi')) return;
    if (s.feed === 'live') return rawApi(fn, scrArgs(s, { Value: 'Output' }));
    if (s.feed === 'preview') return rawApi(fn, scrArgs(s, { Value: 'Preview' }));
    const mode = await ihReady();
    if (mode === 'mix') return rawApi(fn, { Value: 'Mix', Mix: IH.mix });
    return rawApi(fn, scrArgs(s, { Value: 'Input', Input: store.get('ihRoute', 'BLACK') }));
  }
  const saveScr = () => { store.set('screens', SCR); persist('screens', SCR); };

  // header: destination switch + what is on live and in-house
  document.head.insertAdjacentHTML('beforeend', `<style>
  .dest { display:flex; gap:0; margin-right:14px; border:1px solid var(--line); } .dest button { background:none; border:0; color:var(--mut); font:inherit; font-size:11px; font-weight:800; letter-spacing:.12em; padding:8px 12px; cursor:pointer; }
  .dest button.on[data-d=live] { background:#c62828; color:#fff; } .dest button.on[data-d=inhouse] { background:#1e6fd9; color:#fff; } .dest button.on[data-d=both] { background:linear-gradient(90deg,#c62828,#1e6fd9); color:#fff; }
  .tally2 { font-size:11px; color:var(--mut); margin-right:14px; line-height:1.4; max-width:280px; overflow:hidden; white-space:nowrap; } .tally2 b.l { color:#ff6b6b; } .tally2 b.i { color:#6aa8ff; }
  .scr { border:1px solid var(--line); border-left:6px solid #1e6fd9; padding:12px 14px; margin-bottom:10px; background:rgba(255,255,255,.03); }
  .scr .row2 { display:flex; gap:8px; align-items:end; flex-wrap:wrap; } .scr .row2 > div { flex:1; min-width:160px; } .scr label { margin-top:6px; }
  .ihbox { border:1px solid var(--line); padding:12px 14px; margin:12px 0; background:rgba(30,111,217,.08); }
  .dtag { font-size:9px; font-weight:800; letter-spacing:.1em; padding:2px 5px; margin-left:6px; vertical-align:middle; } .dtag.live { background:#c62828; } .dtag.inhouse { background:#1e6fd9; } .dtag.both { background:linear-gradient(90deg,#c62828,#1e6fd9); }
  </style>`);
  const hdr = document.querySelector('header'), conn = hdr.querySelector('.conn');
  conn.insertAdjacentHTML('beforebegin', '<div class="tally2" id="tally2"></div><div class="dest" title="Where the buttons send things"><button data-d="live">LIVE</button><button data-d="inhouse">IN-HOUSE</button><button data-d="both">BOTH</button></div>');
  const drawDest = () => document.querySelectorAll('.dest button').forEach(b => b.classList.toggle('on', b.dataset.d === DEST));
  document.querySelectorAll('.dest button').forEach(b => b.onclick = () => { DEST = b.dataset.d; store.set('dest', DEST); drawDest(); log('Buttons now send to: ' + ({ live: 'LIVE (stream)', inhouse: 'IN-HOUSE screens only', both: 'LIVE and IN-HOUSE' })[DEST]); });
  drawDest();
  setInterval(async () => { const s = await ihState(); const el = document.getElementById('tally2'); if (!s || !el) return; const ih = ihNow(s); el.innerHTML = '<b class="l">LIVE</b> ' + esc(s.live || '-') + (s.hasMix || ih ? '<br><b class="i">IN-HOUSE</b> ' + esc(ih || '-') : ''); }, 2500);

  // Screens page: every display in the building, wired or wireless, with a setup guide for each kind of connection.
  // vMix: each screen uses one output (Fullscreen 1 / 2 for a display Windows sees, Output 2-4 for NDI); the camera
  // multiview uses one too, and two jobs on one output fight, so the page shows which output does what.
  // OBS: each screen is a full-screen projector on one monitor (an extended wireless TV is a monitor too).
  const OBSE = () => window.PANEL_ENGINE === 'obs';
  const STYPE = {
    hdmi: ['🔌', 'Cable: HDMI / DisplayPort'],
    miracast: ['📡', 'Wireless: Screen Share / Miracast TV'],
    airplay: ['📺', 'Wireless: Apple TV / AirPlay'],
    cast: ['📲', 'Wireless: Chromecast / Google TV (cast)'],
    ndi: ['🌐', 'Network: NDI app on a TV, Fire TV or Android box'],
  };
  const outsFor = t => t === 'ndi' ? ['o2', 'o3', 'o4'] : t === 'hdmi' ? ['fs1', 'fs2', 'ext2'] : ['fs1', 'fs2'];
  const scrArgs = (s, a) => Object.assign(a, OBSE() && s.mon != null && s.mon !== '' ? { Monitor: +s.mon } : {});
  const mvCfg = () => { const m = store.get(OBSE() ? 'mv:obs' : 'mv', {}) || {}; return { on: !!m.on, out: m.out || (OBSE() ? 'fs1' : 'fs2'), mon: m.mon }; };
  // what each output (vMix) or monitor (OBS) is used for: { key: [names] }
  function outUse() {
    const u = {}, add = (k, n) => (u[k] = u[k] || []).push(n);
    SCR.forEach(s => { if (OBSE()) { if (s.type !== 'ndi') add('mon' + (s.mon ?? ''), s.name); } else add(s.out, s.name); });
    const mv = mvCfg(); if (mv.on) add(OBSE() ? 'mon' + (mv.mon ?? '') : mv.out, 'Camera Multiview');
    return u;
  }
  window.SCREEN_USE = () => { const u = outUse(), mv = mvCfg(); if (mv.on) { const k = OBSE() ? 'mon' + (mv.mon ?? '') : mv.out; u[k] = (u[k] || []).filter(n => n !== 'Camera Multiview'); } return u; };   // for the multiview page
  const firstFree = (t, skip) => { const u = outUse(); return outsFor(t).find(k => !(u[k] || []).some(n => n !== skip)) || outsFor(t)[0]; };
  let DISP = null, OBSMON = [];
  async function readDisplays() {
    DISP = await fetch('/__displays', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (OBSE() && window.obsReq) { const r = await window.obsReq('GetMonitorList').catch(() => null); OBSMON = (r && r.monitors) || []; }
  }
  async function castPanel() {
    const r = await fetch('/__cast', { method: 'POST', headers: { 'X-Panel': '1' } }).then(x => x.ok ? x.json() : null).catch(() => null);
    if (r && r.ok) UI.toast((DISP && DISP.os === 'macos') ? 'Displays settings opened on the computer running the app: choose the Apple TV, then "Use as Separate Display"' : 'The wireless display panel opened on the computer running the app: choose the TV there');
    else UI.alert('This version of the app cannot open it from here. On the vMix PC press Windows key + K (Mac: Control Centre → Screen Mirroring) and choose the TV. Version 1.0.12 adds this button.', 'info');
  }
  function guide(s) {
    const obs = OBSE(), mac = DISP && DISP.os === 'macos', on = OUTNAME[s.out] ? OUTNAME[s.out].split(':')[0] : s.out;
    const pick = obs ? 'Choose its <b>Monitor</b> above, then press <b>Apply</b>.' : `In vMix: ⚙ Settings → <b>Outputs</b> → ${esc(on)} → choose the new display. Then press <b>Apply</b>.`;
    const castBtn = label => `<button class="sb" data-a="cast">${label}</button>`;
    const steps = {
      hdmi: [`Plug the TV or projector into the ${obs ? 'OBS' : 'vMix'} PC with an HDMI or DisplayPort cable.`, pick],
      miracast: [
        'On the TV: open <b>Screen Mirroring / Screen Share</b> (Samsung: Source → Screen Mirroring; LG: Screen Share; Android / Google TV: Cast or Miracast; or a Microsoft Wireless Display Adapter).',
        `On the PC: ${castBtn('📡 Connect a wireless TV')} (or press <b>Windows key + K</b>) and choose the TV.`,
        'Make it a separate screen: <b>Windows key + P → Extend</b> (Windows starts with Duplicate).', pick,
        '<span class="w">Windows connects to only one Miracast TV at a time. The PC must not sleep, and 5 GHz Wi-Fi works best.</span>'],
      airplay: mac ? [
        'Put the Apple TV (or AirPlay TV) on the same Wi-Fi as this Mac.',
        `${castBtn('📺 Open Displays settings')} (or Control Centre → Screen Mirroring), choose the Apple TV and pick <b>Use as Separate Display</b>.`, pick] : [
        '<b>Windows cannot send to an Apple TV by itself.</b> Pick one way:',
        '<b>A.</b> Install <b>AirParrot</b> on the vMix PC (paid), choose the Apple TV with <b>Extend Desktop</b>: the Apple TV becomes another screen. ' + pick,
        '<b>B.</b> Use a Mac next to the TV: change this screen\'s type to <b>NDI</b>, install the free NDI Tools on the Mac, open <b>NDI Video Monitor</b> full screen, and AirPlay the Mac to the Apple TV with <b>Use as Separate Display</b>.'],
      cast: [
        'A Chromecast can only copy a whole screen, so the PC needs a second screen nobody looks at: plug a <b>dummy HDMI plug</b> (headless display adapter, about $10) into the PC.',
        obs ? 'Choose the dummy screen as this screen\'s <b>Monitor</b> above and press <b>Apply</b>.' : `vMix: ⚙ Settings → Outputs → ${esc(on)} → the dummy screen. Press <b>Apply</b>.`,
        'In Chrome or Edge on the PC: ⋮ → <b>Cast…</b> → Sources → <b>Cast screen</b> → choose the dummy screen, then the Chromecast.',
        '<span class="w">About 1–2 seconds behind. On a Google TV an NDI app (type: NDI) is quicker.</span>'],
      ndi: obs ? [
        'Install the free <b>DistroAV</b> plugin (NDI for OBS). In OBS: Tools → DistroAV Settings → turn on <b>Main Output</b>.',
        'On the TV / Fire TV / Google TV box: install an NDI viewer app from its app store and choose the OBS source.',
        '<span class="w">With OBS, NDI sends the live picture (Shows: Same as live). For a separate in-house picture with OBS, use a monitor (cable or wireless) instead.</span>'] : [
        `In vMix: ⚙ Settings → <b>Outputs / NDI</b> → tick <b>NDI</b> for ${esc(on)}.`,
        `On the TV / Fire TV / Google TV box: install an NDI viewer app from its app store, open it and choose <b>“(vMix - ${esc(on)})”</b> from the vMix PC.`,
        'Press <b>Apply</b>. Several TVs can watch the same NDI output.',
        '<span class="w">Use 5 GHz Wi-Fi or a cable to the box; NDI needs a good network.</span>'],
    }[s.type || 'hdmi'];
    return `<details class="sg" ${s.done ? '' : 'open'}><summary>${STYPE[s.type || 'hdmi'][0]} How to set up this screen</summary><ol>${steps.map(x => '<li>' + x + '</li>').join('')}</ol>
      <label class="mtog"><input type="checkbox" data-s="done" ${s.done ? 'checked' : ''}> Set up: hide these steps</label></details>`;
  }
  function dispLine() {
    if (OBSE()) return OBSMON.length ? `<b>Monitors OBS can use:</b> ${OBSMON.map(m => `${m.monitorIndex + 1}: ${esc(m.monitorName || '')} ${m.monitorWidth || ''}${m.monitorWidth ? '×' + m.monitorHeight : ''}`).join(' · ')}` : 'Connect OBS to see its monitors.';
    if (!DISP) return 'Screens on the vMix PC: open this page with app version 1.0.12 or later to see them here.';
    const d = DISP.displays || [], c = (DISP.connections || []).filter(k => k !== 'internal');
    const need = 1 + new Set(SCR.filter(s => s.type !== 'ndi' && /^fs/.test(s.out)).map(s => s.out)).size + (mvCfg().on && /^fs/.test(mvCfg().out) ? 1 : 0);
    const miss = d.length && d.length < need;
    return `<b>Screens on the computer running the app:</b> ${d.length} ${d.length ? '(' + d.map(x => (x.w ? x.w + '×' + x.h : esc(x.name)) + (x.main ? ' main' : '') + (x.kind === 'airplay' ? ' AirPlay' : '')).join(', ') + ')' : ''}${c.length ? ' · connected by ' + c.map(k => ({ hdmi: 'HDMI', displayport: 'DisplayPort', miracast: 'Miracast (wireless)', dvi: 'DVI', vga: 'VGA' })[k] || k).join(', ') : ''}
      ${miss ? `<div class="w">Only ${d.length} screen${d.length === 1 ? '' : 's'} connected but ${need} needed (the PC's own screen + each Fullscreen in use). A wireless TV may have disconnected: connect it again, then press <b>Apply all</b>.</div>` : ''}`;
  }
  function useTable() {
    const u = outUse(), keys = OBSE() ? Object.keys(u).sort() : Object.keys(OUTNAME), mira = SCR.filter(s => s.type === 'miracast').length;
    const rows = keys.map(k => {
      const users = u[k] || [], label = OBSE() ? (k === 'mon' ? 'Monitor not chosen' : 'Monitor ' + (+k.slice(3) + 1)) : OUTNAME[k].split(':')[0];
      return `<tr class="${users.length > 1 ? 'bad' : users.length ? '' : 'free'}"><td>${esc(label)}</td><td>${users.length ? users.map(esc).join(', ') : 'free'}${users.length > 1 ? ' <b>← two jobs on one output: change one</b>' : ''}</td></tr>`;
    }).join('');
    return `<h3 class="msec">Outputs in use</h3><table class="ou">${rows || '<tr><td>Nothing set up yet</td></tr>'}</table>${mira > 1 ? '<p class="w">Windows connects to only one Miracast TV at a time: make the other wireless TVs NDI, AirPlay or cast.</p>' : ''}`;
  }
  async function screensPage() {
    const s = await ihState(); await readDisplays();
    const obs = OBSE();
    $('#form').innerHTML = `<div class="card"><h2>Screens</h2>
      <p class="hint">Add the displays in the building: TVs and projectors on a cable, wireless TVs (Screen Share / Miracast, Apple TV, Chromecast) and NDI TVs. Each gets its own picture: <b style="color:#6aa8ff">In-house</b>, <b>Same as live</b> or the ${obs ? 'OBS' : 'vMix'} preview. With the <b style="color:#6aa8ff">IN-HOUSE</b> switch at the top (or <b>BOTH</b>), every button sends to the in-house screens instead of, or as well as, the livestream; <b>Preview</b> shows it in the normal preview first.</p>
      <div class="ihbox"><b>In-house mixer:</b> ${s && s.hasMix ? 'ready (vMix input "IN-HOUSE")' : obs ? 'OBS: in-house screens are switched directly' : ihMode === 'route' ? 'not available in this vMix edition: screens are switched directly' : 'created automatically the first time you send something in-house'}<br>
        <span style="font-size:12px;color:var(--mut)">In-house now: <b>${esc(ihNow(s) || '-')}</b>${s && s.ihPrev ? ' · in-house preview: ' + esc(s.ihPrev) : ''}</span>
        <div class="bar" style="margin-top:8px"><button class="sb" id="ihMirror">Show live on in-house now</button><button class="sb stop" id="ihBlack">In-house to black</button>${obs ? '' : '<button class="sb" id="fsOn">vMix Fullscreen ON</button><button class="sb" id="fsOff">Fullscreen OFF</button>'}</div></div>
      <div class="ihbox" id="dispBox" style="background:rgba(255,255,255,.03);font-size:12px">${dispLine()}</div>
      <div class="bar"><button class="sb go" id="scrAdd">+ Add screen</button><button class="sb" id="scrAll">Apply all screens</button><button class="sb" id="scrCast">📡 Connect a wireless TV</button><button class="sb" id="scrRe">↻ Check screens</button></div>
      <div id="scrList"></div><div id="scrUse"></div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#scrAdd').onclick = async () => {
      const n = await UI.prompt('Name of the screen (e.g. Projector, Foyer TV, Stage TV)', 'Projector'); if (!n) return;
      const x = { id: uid(), name: n, type: 'hdmi', feed: 'inhouse' }; x.out = firstFree('hdmi'); if (obs) x.mon = OBSMON.length > 1 ? OBSMON[OBSMON.length - 1].monitorIndex : 0;
      SCR.push(x); saveScr(); drawScr(); UI.toast('Added: now choose how it is connected');
    };
    $('#scrAll').onclick = async () => { for (const x of SCR) await applyScreen(x); UI.toast(SCR.length ? 'All screens set again' : 'No screens yet'); };
    $('#scrCast').onclick = castPanel;
    $('#scrRe').onclick = async () => { await readDisplays(); $('#dispBox').innerHTML = dispLine(); drawScr(); };
    $('#ihMirror').onclick = async () => { const st = await ihState(); if (st && st.live) await ihSwitch('Fade', st.live, { Duration: 800 }); setTimeout(screensPage, 900); };
    $('#ihBlack').onclick = async () => { await ihSwitch('Fade', 'BLACK', { Duration: 800 }); setTimeout(screensPage, 900); };
    if ($('#fsOn')) { $('#fsOn').onclick = () => rawApi('FullscreenOn'); $('#fsOff').onclick = () => rawApi('FullscreenOff'); }
    drawScr();
  }
  function drawScr() {
    const box = document.getElementById('scrList'); if (!box) return;
    const obs = OBSE(), u = outUse();
    const monOpts = cur => (OBSMON.length ? OBSMON : [{ monitorIndex: cur ?? 0 }]).map(m => `<option value="${m.monitorIndex}" ${String(m.monitorIndex) === String(cur) ? 'selected' : ''}>Monitor ${m.monitorIndex + 1}${m.monitorName ? ': ' + esc(m.monitorName) : ''}${m.monitorWidth ? ' ' + m.monitorWidth + '×' + m.monitorHeight : ''}</option>`).join('');
    box.innerHTML = SCR.length ? SCR.map((s, i) => { s.type = s.type || 'hdmi'; const clash = obs ? (u['mon' + (s.mon ?? '')] || []).length > 1 && s.type !== 'ndi' : (u[s.out] || []).length > 1;
      return `<div class="scr ${clash ? 'clash' : ''}" data-i="${i}"><div class="row2">
        <div><label>Name</label><input type="text" data-s="name" value="${esc(s.name)}"></div>
        <div><label>Connection</label><select data-s="type">${Object.entries(STYPE).map(([k, v]) => `<option value="${k}" ${k === s.type ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select></div>
        ${obs ? (s.type === 'ndi' ? '' : `<div><label>Monitor</label><select data-s="mon">${monOpts(s.mon)}</select></div>`)
              : `<div><label>${s.type === 'ndi' ? 'NDI output' : 'vMix output'}</label><select data-s="out">${outsFor(s.type).map(k => `<option value="${k}" ${k === s.out ? 'selected' : ''}>${OUTNAME[k]}${(u[k] || []).some(n => n !== s.name) ? ' (used by ' + esc((u[k] || []).filter(n => n !== s.name).join(', ')) + ')' : ''}</option>`).join('')}</select></div>`}
        <div><label>Shows</label><select data-s="feed">${Object.entries(FEEDNAME).map(([k, v]) => `<option value="${k}" ${k === s.feed ? 'selected' : ''}>${obs && k === 'preview' ? 'OBS preview' : v}</option>`).join('')}</select></div></div>
        ${clash ? '<p class="w">This output is also used by ' + esc((obs ? u['mon' + (s.mon ?? '')] : u[s.out]).filter(n => n !== s.name).join(', ')) + '. Choose another one.</p>' : ''}
        ${guide(s)}
        <div class="bar" style="margin:10px 0 0"><button class="sb go" data-a="apply">Apply</button><button class="sb" data-a="ident">Identify (5 s)</button><button class="sb stop" data-a="black">Black</button><span style="flex:1"></span><button class="sb stop" data-a="del">✕</button></div></div>`; }).join('') : '<p class="hint">No screens yet. Press "+ Add screen" for each projector or TV, wired or wireless.</p>';
    const ub = document.getElementById('scrUse'); if (ub) ub.innerHTML = useTable();
    box.querySelectorAll('.scr').forEach(el => {
      const s = SCR[+el.dataset.i];
      el.querySelectorAll('[data-s]').forEach(f => {
        const k = f.dataset.s;
        if (k === 'name') { f.oninput = () => { s.name = f.value; saveScr(); }; f.onchange = () => drawScr(); return; }
        f.onchange = () => {
          if (k === 'done') s.done = f.checked;
          else if (k === 'mon') s.mon = +f.value;
          else s[k] = f.value;
          if (k === 'type' && !outsFor(s.type).includes(s.out)) s.out = firstFree(s.type, s.name);
          if (k === 'type' && OBSE() && s.type === 'ndi') s.feed = 'live';
          saveScr(); drawScr();
        };
      });
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
        const a = b.dataset.a, where = OBSE() ? 'monitor ' + ((+s.mon || 0) + 1) : OUTNAME[s.out].split(':')[0];
        if (a === 'cast') return castPanel();
        if (OBSE() && s.type === 'ndi' && a !== 'del') { UI.alert('With OBS, NDI is turned on in OBS itself (DistroAV Main Output): see the steps on this screen.', 'info'); return; }
        if (a === 'apply') { await applyScreen(s); UI.toast(s.name + ': ' + FEEDNAME[s.feed] + ' on ' + where); }
        else if (a === 'black') await rawApi(OUTFN[s.out] || OUTFN.fs1, scrArgs(s, { Value: 'Input', Input: 'BLACK' }));
        else if (a === 'ident') {
          const name = 'SCREEN ID', g = byId('FS - Announcement'), v = { kicker: 'This screen is', headline: s.name, body: (STYPE[s.type] || STYPE.hdmi)[1] + ' · ' + where, date: '-', place: '-' };
          await ensureBrowser(name, urlFor(g, null, null, v)); await rawApi('BrowserNavigate', { Input: name, Value: urlFor(g, null, null, v) });
          await rawApi(OUTFN[s.out] || OUTFN.fs1, scrArgs(s, { Value: 'Input', Input: name }));
          setTimeout(async () => { await applyScreen(s); await wait(400); await rawApi('RemoveInput', { Input: name }); }, 5000);
        }
        else if (a === 'del') { if (await UI.confirm('Remove the screen "' + s.name + '" from the list? (' + (OBSE() ? 'OBS' : 'vMix') + ' is not changed.)', 'Delete')) { SCR.splice(+el.dataset.i, 1); saveScr(); drawScr(); } }
      });
    });
  }
  document.head.insertAdjacentHTML('beforeend', `<style>
  .scr.clash { border-left-color:#e0485a; } .scr .w, .ihbox .w, p.w, .sg .w { color:#ffb3bc; font-size:12px; margin:6px 0 0; display:block; }
  .sg { margin-top:10px; font-size:13px; } .sg summary { cursor:pointer; font-weight:700; color:var(--cream); }
  .sg ol { margin:8px 0 6px 18px; padding:0; line-height:1.5; } .sg li { margin:4px 0; } .sg li .sb { padding:4px 8px; font-size:12px; margin:0 2px; }
  table.ou { width:100%; border-collapse:collapse; font-size:13px; } table.ou td { border-bottom:1px solid var(--line); padding:6px 8px; } table.ou td:first-child { width:40%; font-weight:700; }
  table.ou tr.free td { color:var(--mut); } table.ou tr.bad td { color:#ffb3bc; }
  </style>`);

  /* ---------- recording, videos, highlights ----------
     Recording: Start / Stop vMix recording from the panel. vMix itself decides the file name in its Record settings
     (the API cannot change it), so the panel can move each finished recording into the folder you choose, named
     "<date time> - <name>". Videos: play video files in vMix with full controls. Highlights: show a highlights video that
     is already edited in a branded frame (landscape or portrait window) with a lower third. */
  const fmt = s => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(1).padStart(4, '0'); };
  const getJSON = u => fetch(u, { cache: 'no-store' }).then(r => r.json()).catch(() => null);
  const postJSON = (u, o) => fetch(u, { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).then(r => r.json()).catch(() => null);
  const needServed = what => { if (SERVED) return true; UI.alert('Open the panel in the desktop app to use ' + what + '.', 'warning'); return false; };

  // iPad / phone: open this panel on another device on the same Wi-Fi, protected by a PIN (set here, on the PC)
  async function remotePage() {
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    if (window.PANEL_REMOTE) { $('#form').innerHTML = `<div class="card"><h2>iPad / phone</h2><p class="hint">You are using the panel from another device. The PIN and the address can only be changed on the PC.</p></div>`; return; }
    if (!needServed('iPad access')) return;
    const r = await getJSON('/__remote');
    if (!r) { $('#form').innerHTML = `<div class="card"><h2>iPad / phone</h2><p class="hint">The app's panel server did not answer: use <b>Tools &gt; Reload panel</b> in the app, then come back here.</p></div>`; return; }
    const urls = (r.addrs || []).map(a => ({ url: 'http://' + a.ip + ':' + r.port + '/', name: a.name }));
    $('#form').innerHTML = `<div class="card"><h2>iPad / phone</h2>
      <p class="hint">Run the panel from an iPad, tablet or phone on the <b>same Wi-Fi</b> as this PC. vMix or OBS, the graphics and the files all stay on this PC; the device is only the remote. Other devices must enter the PIN below.</p>
      ${r.lan ? '' : `<div class="note"><b>Network access is off.</b> Quit the app and open it again; if your firewall asks, allow the app on private networks.</div>`}
      <label>PIN for other devices (4 to 8 digits)</label>
      <div class="bar"><input type="text" id="rmPin" inputmode="numeric" maxlength="8" value="${esc(r.pin || '')}" placeholder="e.g. 4826" style="max-width:160px;font-size:20px;letter-spacing:4px">
        <button class="sb" id="rmSave">Save PIN</button>${r.pin ? '<button class="sb" id="rmOff">Turn off other devices</button>' : ''}</div>
      <p class="hint">Saving a new PIN signs out every device; they enter the new PIN once. ${r.pin ? '' : '<b>No PIN yet: other devices cannot open the panel.</b>'}</p>
      ${r.lan && r.pin ? `<h3 class="msec">On the iPad</h3>
        <p class="hint">Open Safari, scan the code with the camera or type the address, and enter the PIN. Tip: Share → <b>Add to Home Screen</b> makes it an app icon. Both panels can be open on the iPad at once, each with its own PIN.</p>
        ${urls.map((u, i) => `<div class="rm-url"><div class="rm-qr" id="rmQr${i}"></div><div><div class="rm-a">${esc(u.url)}</div><div class="hint">${esc(u.name)}</div></div></div>`).join('') || '<p class="hint">This PC is not on a network.</p>'}
        <p class="hint">If the address changes after a restart, ask whoever looks after the router to give this PC a fixed address.</p>` : ''}</div>`;
    if (!document.getElementById('rmCss')) document.head.insertAdjacentHTML('beforeend', `<style id="rmCss">.rm-url{display:flex;gap:16px;align-items:center;margin:12px 0}.rm-qr{background:#fff;padding:8px;border-radius:8px;line-height:0;min-width:16px}.rm-qr:empty{display:none}.rm-a{font-size:22px;font-weight:700;user-select:all}</style>`);
    $('#rmSave').onclick = async () => {
      const p = $('#rmPin').value.trim(); if (!/^\d{4,8}$/.test(p)) { UI.alert('Use 4 to 8 digits.', 'warning'); return; }
      const x = await postJSON('/__remote', { pin: p }); UI.toast(x ? 'PIN saved' : 'Could not save the PIN'); remotePage();
    };
    if ($('#rmOff')) $('#rmOff').onclick = async () => { if (!await UI.confirm('Stop other devices from using the panel?', 'Turn off')) return; await postJSON('/__remote', { pin: '' }); remotePage(); };
    if (r.lan && r.pin && urls.length) {
      if (!window.QRCode) await new Promise(ok => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
      if (window.QRCode) urls.forEach((u, i) => { const el = document.getElementById('rmQr' + i); if (el) new QRCode(el, { text: u.url, width: 132, height: 132, correctLevel: QRCode.CorrectLevel.M }); });
    }
  }

  // Recording
  let recTimer = null;
  async function recordingPage() {
    const cfg = (SERVED && await getJSON('/__reccfg')) || { vmixFolder: '', saveFolder: '' };
    $('#form').innerHTML = `<div class="card"><h2>Recording</h2>
      <p class="hint">Start and stop vMix's recording here. vMix names the file itself (set the folder once in vMix: the ⚙ next to <b>Record</b> → Filename). Tell the panel that folder below, and after each Stop it moves the new recording into your chosen folder, named with the date, time and the name you give it.</p>
      <div class="mus-now"><div class="mt" id="recState">Checking…</div><div class="mtime" id="recTime"></div>
        <div class="mctl"><button class="go" id="recStart">⏺ Start recording</button><button class="stop" id="recStop">⏹ Stop recording</button></div></div>
      <label>Name for the next recording</label><input type="text" id="recName" value="${esc(store.get('recName', curList().name || 'Service'))}">
      <label>Folder vMix records into (same as vMix's Record settings)</label><input type="text" id="recV" value="${esc(cfg.vmixFolder || '')}" placeholder="e.g. C:\\Users\\Public\\Videos\\vMix">
      <label>Move finished recordings to</label><input type="text" id="recS" value="${esc(cfg.saveFolder || '')}">
      <div class="bar"><label class="mtog"><input type="checkbox" id="recAuto" ${store.get('recAuto', true) ? 'checked' : ''}> Move and rename automatically after Stop</label><button class="sb" id="recSave">Save folders</button><button class="sb" id="recOpen">Open recordings folder</button></div>
      <h3 class="msec">Recordings</h3><div id="recList" class="hint">…</div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#recName').oninput = e => store.set('recName', e.target.value);
    $('#recAuto').onchange = e => store.set('recAuto', e.target.checked);
    $('#recSave').onclick = async () => { if (!needServed('the recording folders')) return; const r = await postJSON('/__reccfg', { vmixFolder: $('#recV').value.trim(), saveFolder: $('#recS').value.trim() }); UI.toast(r ? 'Folders saved' : 'Could not save the folders'); recList(); };
    $('#recOpen').onclick = () => SERVED && fetch('/__open?d=' + encodeURIComponent($('#recS').value.trim()), { method: 'POST', headers: { 'X-Panel': '1' } });
    $('#recStart').onclick = async () => { await rawApi('StartRecording'); store.set('recSince', new Date().toISOString()); UI.toast('Recording started'); setTimeout(pollRec, 800); };
    $('#recStop').onclick = async () => {
      if (!await UI.confirm('Stop the recording?', 'Stop')) return;
      await rawApi('StopRecording'); UI.toast('Recording stopped');
      if (store.get('recAuto', true) && SERVED && $('#recV').value.trim()) {
        await postJSON('/__reccfg', { vmixFolder: $('#recV').value.trim(), saveFolder: $('#recS').value.trim() });
        setTimeout(async () => { const r = await postJSON('/__recmove', { since: store.get('recSince', new Date(Date.now() - 6 * 3600e3).toISOString()), name: $('#recName').value }); if (r && r.ok) UI.toast('Saved as ' + r.to.split('\\').pop()); else UI.alert((r && r.error) || 'Could not move the recording. Check the vMix folder.', 'warning'); setTimeout(recList, 4000); }, 2500);
      }
      setTimeout(pollRec, 800);
    };
    pollRec(); recList(); clearInterval(recTimer); recTimer = setInterval(pollRec, 1000);
  }
  async function pollRec() {
    if (!document.getElementById('recState')) { clearInterval(recTimer); recTimer = null; return; }
    let on = false; try { const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text()); on = /<recording[^>]*>True<\/recording>/i.test(t); } catch (e) {}
    $('#recState').innerHTML = on ? '<b class="live" style="color:#ff4d4d">● RECORDING</b>' : '<b>Not recording</b>';
    const since = store.get('recSince', null); $('#recTime').textContent = on && since ? 'Recording for ' + mmss(Date.now() - new Date(since)) : '';
  }
  async function recList() {
    const box = document.getElementById('recList'); if (!box) return;
    if (!SERVED) { box.textContent = 'Open the panel in the desktop app to see recordings.'; return; }
    const l = await getJSON('/__videos?in=recordings') || [];
    box.innerHTML = l.length ? l.slice(0, 30).map((f, i) => `<div class="mrow"><span>${esc(f.name)} <i>${f.mb} MB · ${f.date}</i></span></div>`).join('') : 'No recordings in this folder yet.';
  }

  // Videos
  let vidTimer = null, vidSig = '';
  const vidList = () => VX.filter(v => /^Video$/i.test(v.type || '') && !/^Stinger/i.test(v.title));
  async function vidLoad(path) {
    await fetchVX().catch(() => {}); const name = path.split('\\').pop();
    let v = vidList().find(x => x.title === name || x.short === name); if (v) return v;
    const before = new Set(VX.map(x => x.key)); await rawApi('AddInput', { Value: 'Video|' + path });
    for (let i = 0; i < 30 && !v; i++) { await wait(500); await fetchVX(); v = VX.find(x => !before.has(x.key)); }
    if (v) { await rawApi('AutoPlayOn', { Input: v.key }); await rawApi('AutoPauseOn', { Input: v.key }); await rawApi('AudioAutoOn', { Input: v.key }); }
    return v;
  }
  async function videosPage() {
    $('#form').innerHTML = `<div class="card"><h2>Videos</h2>
      <p class="hint">Add video files (copied into the package's <b>videos</b> folder) and play them in vMix. Videos start playing automatically when they go on air and pause when they come off. Preview / Cut / Fade / Stinger follow the LIVE / IN-HOUSE / BOTH switch. Highlights videos are listed too.</p>
      <div class="bar"><button class="sb go" id="vidAdd">+ Add video files</button><input type="file" id="vidFile" accept="video/*,.mp4,.mov,.m4v,.avi,.mkv,.wmv,.webm,.mpg,.ts" multiple hidden><span class="hint" id="vidMsg" style="font-size:12px;color:var(--mut)"></span></div>
      <h3 class="msec">Videos in vMix</h3><div id="vidIn">…</div>
      <h3 class="msec">Video files</h3><div id="vidLib" class="hint">…</div>
      <h3 class="msec">Highlights videos</h3><div id="vidHl" class="hint">…</div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#vidAdd').onclick = () => needServed('video upload') && $('#vidFile').click();
    $('#vidFile').onchange = async e => {
      const files = [...e.target.files]; e.target.value = '';
      for (const f of files) { $('#vidMsg').textContent = 'Copying ' + f.name + ' (' + (f.size / 1048576).toFixed(0) + ' MB)…'; const r = await UI.upload('/__videos?f=' + encodeURIComponent(f.name), f, 'video').then(async x => x.ok ? x.json() : { err: x.error }); if (r && r.path) await vidLoad(r.path); else UI.alert(f.name + ': ' + ((r && r.err) || 'could not copy it'), 'error'); }
      $('#vidMsg').textContent = ''; vidSig = ''; pollVid(); vidLib();
    };
    vidSig = ''; await pollVid(); vidLib(); clearInterval(vidTimer); vidTimer = setInterval(pollVid, 1000);
  }
  async function vidLib() {
    for (const [id, which] of [['vidLib', 'videos'], ['vidHl', 'highlights']]) {
      const box = document.getElementById(id); if (!box) return;
      if (!SERVED) { box.textContent = 'Open the panel in the desktop app to see the files.'; continue; }
      const l = await getJSON('/__videos?in=' + which) || [];
      const inV = new Set(vidList().map(v => (v.title || '').toLowerCase()));
      box.innerHTML = l.length ? l.map((f, i) => `<div class="mrow"><span>${esc(f.name)} <i>${f.mb} MB</i></span>${inV.has(f.name.toLowerCase()) ? '<em>in vMix</em>' : `<button class="sb go" data-vl="${i}">Add to vMix</button>`}<button class="sb" data-vr="${i}">+ Rundown</button><button class="sb" data-ve="${i}">✎ Edit</button></div>`).join('') : 'None yet.';
      box.querySelectorAll('[data-vl]').forEach(b => b.onclick = async () => { await vidLoad(l[+b.dataset.vl].path); vidSig = ''; pollVid(); vidLib(); });
      box.querySelectorAll('[data-ve]').forEach(b => b.onclick = async () => { const p = await vidEdit(l[+b.dataset.ve], which); if (p) { vidSig = ''; vidLib(); } });
      box.querySelectorAll('[data-vr]').forEach(b => b.onclick = () => { const f = l[+b.dataset.vr]; curList().items.push({ id: uid(), g: 'VIDEO:' + f.path, v: {}, note: f.name }); saveRD(); UI.toast(f.name + ' added to ' + curList().name); });
    }
  }
  // ✎ Edit (rotate, crop, trim, colour): makes an edited copy next to the original, returns its path
  async function vidEdit(f, which) {
    if (!window.MediaEdit || !needServed('video editing')) return null;
    const out = await MediaEdit.open({ kind: 'video', url: '/__file?p=' + encodeURIComponent(f.path), name: f.name }); if (!out) return null;
    const r = await UI.upload('/__videos?' + (which === 'highlights' ? 'to=highlights&' : '') + 'f=' + encodeURIComponent(out.name), out, 'video').then(async x => x.ok ? x.json() : { err: x.error });
    if (!r || !r.path) { UI.alert(out.name + ': ' + ((r && r.err) || 'could not save it'), 'error'); return null; }
    UI.toast('Saved as ' + out.name); return r.path;
  }
  async function pollVid() {
    if (!document.getElementById('vidIn')) { clearInterval(vidTimer); vidTimer = null; return; }
    try { await fetchVX(); } catch (e) { return; }
    const box = document.getElementById('vidIn'), list = vidList();
    const sig = list.map(v => v.key + v.state + v.vol + v.loop).join('|') + VX.active + '/' + VX.preview;
    list.forEach(v => { const bar = document.querySelector(`[data-vbar="${v.key}"]`); if (bar) { bar.style.width = (v.dur ? v.pos / v.dur * 100 : 0) + '%'; document.querySelector(`[data-vt="${v.key}"]`).textContent = mmss(v.pos) + ' / ' + mmss(v.dur); } });
    if (sig === vidSig) return; vidSig = sig;
    box.innerHTML = list.length ? list.map(v => `<div class="pres ${v.num === VX.active ? 'pgm' : v.num === VX.preview ? 'pvw' : ''}" data-k="${v.key}">
      <div class="ph"><b>${esc(v.title)}</b><span>vMix #${v.num} · ${v.state === 'Running' ? 'PLAYING' : 'paused'}${v.num === VX.active ? ' · ON AIR' : ''} · <span data-vt="${v.key}">${mmss(v.pos)} / ${mmss(v.dur)}</span></span></div>
      <div class="mus-now" style="margin:8px 0;padding:0;border:0;background:none"><div class="mbar"><i data-vbar="${v.key}" style="width:${v.dur ? v.pos / v.dur * 100 : 0}%"></i></div></div>
      <div class="bar" style="margin:6px 0 0"><button class="sb go" data-v="PlayPause">${v.state === 'Running' ? '⏸ Pause' : '▶ Play'}</button><button class="sb" data-v="Restart">⏮ Restart</button><label class="mtog"><input type="checkbox" data-v="loop" ${v.loop ? 'checked' : ''}> Loop</label>
        <span style="flex:1"></span><button class="sb" data-v="PreviewInput">Preview</button><button class="sb go" data-v="CutDirect">Cut</button><button class="sb go" data-v="Fade">Fade</button><button class="sb" data-v="Stinger1">Stinger</button><button class="sb stop" data-v="remove">✕</button></div></div>`).join('') : '<p class="hint">No videos in vMix yet. Add a file or press "Add to vMix" below.</p>';
    box.querySelectorAll('.pres').forEach(el => {
      const v = list.find(x => x.key === el.dataset.k);
      el.querySelectorAll('[data-v]').forEach(b => {
        const a = b.dataset.v;
        if (a === 'loop') b.onchange = () => rawApi(b.checked ? 'LoopOn' : 'LoopOff', { Input: v.key }).then(() => { vidSig = ''; });
        else b.onclick = async () => {
          if (a === 'remove') { if (await UI.confirm('Remove "' + v.title + '" from vMix? The file stays in the folder.', 'Remove')) await rawApi('RemoveInput', { Input: v.key }); }
          else if (a === 'PlayPause' || a === 'Restart') await rawApi(a, { Input: v.key });
          else await api(a, Object.assign({ Input: v.key }, a === 'Fade' ? { Duration: 800 } : {}));
          vidSig = ''; setTimeout(() => { pollVid(); vidLib(); }, 400);
        };
      });
    });
  }

  // Highlights: a branded frame (FRAME - Highlights) for a highlights video that is already trimmed and edited.
  // The video sits in the frame's window on the LAYOUT input (landscape 16:9 or portrait 9:16 window), with the title,
  // description and date as a lower third. vMix plays the video by itself while the layout is on air (Auto Play) and
  // pauses it when it comes off; the panel rewinds it to the start each time it goes on air.
  const HL_RECT = { landscape: [256, 120, 1408, 792], portrait: [672, 72, 1664, 936] }; // portrait: the 16:9 input placed so its 9:16 picture fills the window
  const hlRect = s => HL_RECT[(s && s.v && s.v.orient) === 'portrait' ? 'portrait' : 'landscape'];
  async function hlRewind(s) {
    const v = s && s.file ? await vidLoad(s.file) : null; if (!v) return;
    const host = VX.find(x => x.title === HOST);
    if (!host || host.num !== VX.active) await rawApi('SetPosition', { Input: v.key, Value: 0 });
  }
  async function highlightsPage() {
    const s = layState('hl'); s.v = s.v || {}; if (!s.v.orient) s.v.orient = 'landscape';
    const g = byId('FRAME - Highlights');
    const [hls, vids] = SERVED ? await Promise.all([getJSON('/__videos?in=highlights'), getJSON('/__videos?in=videos')]) : [[], []];
    const files = [...(hls || []).map(f => ['Highlights', f]), ...(vids || []).map(f => ['Videos', f])];
    if (!s.file && files[0]) s.file = files[0][1].path;
    laySave('hl', s);
    const known = files.some(([, f]) => f.path === s.file);
    $('#form').innerHTML = `<div class="card"><h2>Highlights</h2>
      <p class="hint">Show a highlights video you have already trimmed and edited inside a branded frame, with its title and description as a lower third. Add the video, choose its shape, type the text, then <b>Build → Preview</b> and <b>Fade</b>. The video starts from the beginning when it goes on air and pauses when it comes off.</p>
      <div class="bar"><button class="sb go" id="hlAdd">+ Add highlights video</button><button class="sb" id="hlEdit">✎ Edit this video (turn, crop, trim)</button><input type="file" id="hlFile" accept="video/*,.mp4,.mov,.m4v,.avi,.mkv,.wmv,.webm,.mpg,.ts" hidden><span class="hint" id="hlMsg" style="font-size:12px;color:var(--mut)"></span></div>
      <label>Video</label><select id="hlSel">${files.map(([grp, f]) => `<option value="${esc(f.path)}" ${f.path === s.file ? 'selected' : ''}>${grp}: ${esc(f.name)} (${f.mb} MB)</option>`).join('')}${s.file && !known ? `<option value="${esc(s.file)}" selected>${esc(s.file.split('\\').pop())}</option>` : ''}${files.length || s.file ? '' : '<option value="">(no videos yet: add one)</option>'}</select>
      <label>Video shape</label><div class="bar" style="margin-top:4px"><button class="sb ${s.v.orient === 'landscape' ? 'go' : ''}" data-or="landscape">▭ Landscape 16:9 (YouTube, TV)</button><button class="sb ${s.v.orient === 'portrait' ? 'go' : ''}" data-or="portrait">▯ Portrait 9:16 (phone, Reels, Shorts)</button></div>
      ${g ? g.f.filter(f => f[0] !== 'orient').map(f => fieldHTML(f, s.v)).join('') : ''}
      <div class="btns"><button class="b nv" data-la="prev">Build → PREVIEW</button><button class="b go" data-la="fade">Fade to PROGRAM</button><button class="b go" data-la="cut">Cut</button><button class="b go" data-la="sting">Stinger</button><button class="b" data-la="update">Update text live</button></div>
      <div class="btns" style="margin-top:10px"><button class="b" data-hv="Play">▶ Play</button><button class="b" data-hv="Pause">⏸ Pause</button><button class="b" data-hv="Restart">⏮ From the start</button><button class="b" data-la="rd">+ Add to Program Rundown</button></div>
      <p class="hint" style="font-size:12px;margin-top:12px">Videos added here are copied into the package's <b>highlights</b> folder. Portrait videos should be 9:16 (e.g. 1080×1920). Title "-" hides the lower third. Speaker lower thirds, the ticker and the logo bug still go over the top as usual.</p></div>`;
    const st = () => { const x = layState('hl'); x.v = x.v || {}; return x; };
    const pv = () => { if (g) { cur = g; vals = st().v; preview(); } };
    $('#hlAdd').onclick = () => needServed('video upload') && $('#hlFile').click();
    $('#hlFile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      $('#hlMsg').textContent = 'Copying ' + f.name + ' (' + (f.size / 1048576).toFixed(0) + ' MB)…';
      const r = await UI.upload('/__videos?to=highlights&f=' + encodeURIComponent(f.name), f, 'video').then(async x => x.ok ? x.json() : { err: x.error });
      if (!r || !r.path) { $('#hlMsg').textContent = ''; UI.alert(f.name + ': ' + ((r && r.err) || 'could not copy it'), 'error'); return; }
      const x = st(); x.file = r.path; laySave('hl', x); await vidLoad(r.path); UI.toast(f.name + ' added'); highlightsPage();
    };
    $('#hlEdit').onclick = async () => {
      const x = st(), f = files.find(([, y]) => y.path === x.file); if (!f) { UI.alert('Choose or add the video first.', 'info'); return; }
      const p = await vidEdit(f[1], 'highlights'); if (!p) return;
      const y = st(); y.file = p; laySave('hl', y); highlightsPage();
    };
    $('#hlSel').onchange = e => { const x = st(); x.file = e.target.value; laySave('hl', x); };
    $('#form').querySelectorAll('[data-or]').forEach(b => b.onclick = () => { const x = st(); x.v.orient = b.dataset.or; laySave('hl', x); $('#form').querySelectorAll('[data-or]').forEach(o => o.classList.toggle('go', o === b));  pv(); });
    $('#form').querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => { const x = st(); x.v[el.dataset.k] = el.value; laySave('hl', x);  pv(); }));
    $('#form').querySelectorAll('[data-hv]').forEach(b => b.onclick = async () => { const x = st(); const v = x.file ? await vidLoad(x.file) : null; if (!v) { UI.alert('Choose the highlights video first.', 'info'); return; } await rawApi(b.dataset.hv, { Input: v.key }); });
    $('#form').querySelectorAll('[data-la]').forEach(b => b.onclick = async () => {
      const a = b.dataset.la, x = st();
      if (a === 'rd') { curList().items.push({ id: uid(), g: 'LAYOUT:hl', v: JSON.parse(JSON.stringify(x)), note: (x.v.title && x.v.title !== '-' ? x.v.title : 'Highlights') }); saveRD(); UI.toast('Highlights added to ' + curList().name); return; }
      if (!(await buildLayout('hl', x))) return;
      if (a !== 'update') await hlRewind(x);
      if (a === 'prev') { await api('PreviewInput', { Input: HOST }); log('✔ Highlights in PREVIEW'); }
      else if (a === 'fade') await api('Fade', { Input: HOST, Duration: 1000 });
      else if (a === 'cut') await api('CutDirect', { Input: HOST });
      else if (a === 'sting') await api('Stinger1', { Input: HOST });
    });
    pv();
  }

  // music link boxes on the graphic's page
  const rawRender = render;
  render = function (g) { rawRender(g); const f = document.getElementById('form'); markOld(f, vals); songWidget(f); };
  window.render = render;

  /* ---------- start ---------- */
  loadFiles().then(() => { if (!fileOK && SERVED) { saveRD(); saveGU(); } });
  window.PANEL_EXTRAS = { get RD() { return RD; }, get GU() { return GU; }, rundown, guests, inputs,
    // used by other pages (PTZ) to add a rundown item to the rundown that is open
    addItem(it) { it.id = uid(); curList().items.push(it); saveRD(); return curList().name; } };
})();
