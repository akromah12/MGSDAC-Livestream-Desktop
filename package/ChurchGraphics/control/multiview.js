/* Camera Multiview: every camera in a grid on its own screen (a monitor / TV next to the operator), so you can see what
   each camera is doing before you take it to PREVIEW and PROGRAM.
   It is a third picture of its own, separate from LIVE and from the IN-HOUSE screens:
     - one cheap vMix / OBS input called "CAM MULTIVIEW" (a plain colour) holds the cameras as layers 1-9, each placed
       in its grid cell (SetLayerNRectangle, pixels at 1920x1080), the same way the Layouts page builds a layout;
     - layer 10 is the transparent page "MULTIVIEW - Labels" (input "CAM MULTIVIEW - Labels") with each camera's
       number and name and a red (ON AIR) / green (PREVIEW) / blue (IN-HOUSE) border;
     - that input goes straight to an output of its own (vMix: Fullscreen 2, Output 2-4 / NDI, External 2;
       OBS: a full-screen projector on the chosen monitor). It is never put on PROGRAM, PREVIEW or the IN-HOUSE mixer,
       so switching the livestream or the in-house screens never changes it, and it never changes them.
   Cameras: every camera input in vMix / OBS (capture cards, webcams, NDI, SRT / streams, video calls), in vMix order,
   up to 9, picked up automatically when cameras are added or removed (or a fixed list chosen here).
   Tally: the panel reads vMix / OBS about once a second while the multiview is on and gives the result to the app's
   server (/__mv); the labels page reads it from there. */
(function () {
  const $ = s => document.querySelector(s);
  const HOST = 'CAM MULTIVIEW', LBL = 'CAM MULTIVIEW - Labels', LBL_PAGE = 'MULTIVIEW - Labels', LBL_LAYER = 10, MAXC = 9;
  const OBSM = window.PANEL_ENGINE === 'obs';
  const CAM_TYPES = /^(Capture|NDI|SRT|Stream|VideoCall|VideoDelay|Replay|DesktopCapture|Desktop)$/i;
  const OUTS = OBSM
    ? { fs1: ['SetOutputFullscreen', 'Projector (full screen on a monitor, or a window)'] }
    : { fs2: ['SetOutputFullscreen2', 'Fullscreen 2: second HDMI display'], fs1: ['SetOutputFullscreen', 'Fullscreen 1: HDMI display'],
        o2: ['SetOutput2', 'Output 2: NDI / card'], o3: ['SetOutput3', 'Output 3: NDI / card'], o4: ['SetOutput4', 'Output 4: NDI / card'],
        ext2: ['SetOutputExternal2', 'External 2: capture card'] };
  const GRIDS = { auto: 'Automatic (fits the number of cameras)', '1x1': '1 camera', '2x1': '2 side by side', '2x2': '2 × 2 (4 cameras)', '3x2': '3 × 2 (6 cameras)', '3x3': '3 × 3 (9 cameras)' };
  const DEF = { on: false, auto: true, cams: [], grid: 'auto', out: OBSM ? 'fs1' : 'fs2', mon: 1, labels: true };
  // vMix and OBS name their cameras differently, so each keeps its own multiview settings
  const SKEY = OBSM ? 'mv:obs' : 'mv', DFILE = OBSM ? 'multiview-obs' : 'multiview';
  let MV = Object.assign({}, DEF, store.get(SKEY, {}));
  if (!OUTS[MV.out]) MV.out = Object.keys(OUTS)[0];
  const save = () => {
    store.set(SKEY, MV);
    if (SERVED) fetch('/__data/' + DFILE, { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(MV) }).catch(() => {});
  };

  /* ---------- reading vMix / OBS ---------- */
  async function readState() {
    const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text());
    const x = new DOMParser().parseFromString(t, 'text/xml'), root = x.documentElement;
    if (!root || root.nodeName !== 'vmix') throw new Error('not vMix');
    const ins = [...x.querySelectorAll('inputs > input')].map(n => ({
      key: n.getAttribute('key'), num: +n.getAttribute('number'), title: n.getAttribute('title') || '', type: n.getAttribute('type') || '',
      layers: [...n.children].filter(c => c.nodeName === 'overlay').map(c => c.getAttribute('key')) }));
    const kid = (el, name) => el ? [...el.children].find(c => c.nodeName === name) : null;
    const byNum = n => ins.find(i => i.num === +((n && n.textContent) || 0)) || null;
    const mix2 = [...root.children].find(c => c.nodeName === 'mix' && c.getAttribute('number') === '2');
    // in-house: the IN-HOUSE mixer (vMix Mix 2), else whatever the in-house screens were last switched to
    const route = store.get('ihRoute', ''), ih = mix2 ? byNum(kid(mix2, 'active')) : route ? ins.find(i => i.key === route || i.title === route) || null : null;
    return { ins, pgm: byNum(kid(root, 'active')), pvw: byNum(kid(root, 'preview')), ih };
  }
  // what a picture shows: the input itself and the inputs on its layers (layouts), one level down
  const shows = (st, inp) => { const s = new Set(); if (!inp) return s; s.add(inp.key); inp.layers.forEach(k => { s.add(k); const l = st.ins.find(i => i.key === k); if (l) l.layers.forEach(k2 => s.add(k2)); }); return s; };
  const camsIn = st => st.ins.filter(i => CAM_TYPES.test(i.type) && i.title !== HOST && !/^BIBLESHOW/i.test(i.title));
  // the cameras in the grid, in order (auto: every camera in vMix / OBS order; else the list chosen here)
  function chosen(st) {
    if (MV.auto) return camsIn(st).slice(0, MAXC);
    return MV.cams.slice(0, MAXC).map(k => st.ins.find(i => i.key === k) || { key: k, title: '(not in ' + (OBSM ? 'OBS' : 'vMix') + ' now)', missing: true });
  }

  /* ---------- grid geometry (1920 x 1080) ---------- */
  function gridOf(n) {
    if (MV.grid !== 'auto') { const [c, r] = MV.grid.split('x').map(Number); return [c, r]; }
    return n <= 1 ? [1, 1] : n === 2 ? [2, 1] : n <= 4 ? [2, 2] : n <= 6 ? [3, 2] : [3, 3];
  }
  function cells(n) {
    const [cols, rows] = gridOf(n), W = 1920 / cols, H = 1080 / rows, pad = 6, LH = cols === 1 ? 64 : 52, out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const aw = W - pad * 2, ah = H - pad * 2;
      let pw = aw, ph = Math.round(aw * 9 / 16);
      if (ph > ah) { ph = ah; pw = Math.round(ah * 16 / 9); }
      const below = ah - ph >= LH + 4;   // room under the picture for the name (e.g. 3 x 2), else the name sits on it
      const top = Math.round(r * H + pad + (below ? (ah - ph - LH) / 2 : (ah - ph) / 2));
      const pic = [Math.round(c * W + pad + (aw - pw) / 2), top, pw, ph];
      const lab = below ? [pic[0], top + ph, pw, LH] : [pic[0], top + ph - LH, pw, LH];
      out.push({ pic, lab });
    }
    return out;
  }

  /* ---------- building the CAM MULTIVIEW input ---------- */
  const labelsUrl = () => new URL(encodeURIComponent(LBL_PAGE) + '.html?srv=' + encodeURIComponent('127.0.0.1:' + (SERVED && location.port ? location.port : '8095')), OV).href;
  async function ensureInput(name, add) {
    let st = await readState(); if (st.ins.some(i => i.title === name)) return true;
    const before = new Set(st.ins.map(i => i.key));
    await api('AddInput', { Value: add });
    for (let i = 0; i < 20; i++) {
      await wait(500); st = await readState().catch(() => null); const n = st && st.ins.find(x => !before.has(x.key));
      if (n) { await api('SetInputName', { Input: n.key, Value: name }); await wait(500); return true; }
    }
    return false;
  }
  let building = null, builtSig = '';
  // GT (Setup > Graphics type): the labels are a vMix title, one per grid, filled from here. Else the HTML page
  const gtOn = () => !OBSM && store.get('gfxType', 'html') === 'gt' && !!window.gtEnsure;
  const gtKey = n => gridOf(n).join('x');
  let gtIn = '', gtSent = {};
  async function gtFill(cs) {
    const I = gtIn, set = async (k, v) => {
      if (gtSent[k] === v) return; gtSent[k] = v;
      if (typeof v === 'boolean') await api(v ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: I, SelectedName: k + '.Source' });
      else await api('SetText', { Input: I, SelectedName: k + '.Text', Value: v });
    };
    for (const [i, c] of cs.entries()) {
      const n = i + 1, e = !!c.empty, pg = !!c.pgm, pv = !!c.pvw && !pg;
      await set('name ' + n, e ? 'No camera' : c.name); await set('cam ' + n, !e); await set('empty ' + n, e);
      await set('pgm ' + n, pg); await set('pvw ' + n, pv); await set('ih ' + n, !!c.ih && !pg && !pv);
      await set('bpgm ' + n, pg); await set('bpvw ' + n, pv);
      await set('tpgm ' + n, pg); await set('tpvw ' + n, pv); await set('tag1 ' + n, pg ? 'On air' : pv ? 'Preview' : '');
      await set('tih ' + n, !!c.ih); await set('tag2 ' + n, c.ih ? 'In-house' : '');
    }
    await set('clock', new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  }  const camSig = st => chosen(st).map(c => c.key).join(',') + '/' + MV.grid + '/' + MV.labels + '/' + gtOn();
  function build() { if (!building) building = doBuild().finally(() => { building = null; }); return building; }
  async function doBuild() {
    try { await readState(); } catch (e) { UI.alert('Could not reach ' + (OBSM ? 'OBS' : 'vMix') + '. Check the dot at the top right.', 'error'); return false; }
    if (!(await ensureInput(HOST, 'Colour|#000000'))) { UI.alert('Could not create the "' + HOST + '" input.', 'error'); return false; }
    // OBS puts the lower thirds / bug (scene OVERLAYS) into every new scene: the multiview shows cameras only
    if (OBSM && window.obsReq) {
      const r = await window.obsReq('GetSceneItemId', { sceneName: HOST, sourceName: 'OVERLAYS' }).catch(() => null);
      if (r && r.sceneItemId != null) { await window.obsReq('RemoveSceneItem', { sceneName: HOST, sceneItemId: r.sceneItemId }).catch(() => {}); if (window.obsInval) window.obsInval(HOST); }
    }
    let lab = '';
    if (MV.labels && gtOn()) {
      const k = gtKey(chosen(await readState()).length), n = LBL + ' (' + k + ')';
      if (await window.gtEnsure('MULTIVIEW - Labels (' + k + ')', n)) lab = n; else UI.toast('vMix did not add the GT labels: using the HTML page', 'warning');
    }
    if (MV.labels && !lab) { if (await ensureInput(LBL, 'Browser|' + labelsUrl())) lab = LBL; else UI.toast('Could not create the labels input; the grid works without names.', 'warning'); }    const st = await readState(), cams = chosen(st), cs = cells(cams.length);
    for (let i = 0; i < MAXC; i++) {
      const n = i + 1, c = cams[i];
      if (c && !c.missing && cs[i]) {
        await api('SetLayer', { Input: HOST, Value: n + ',' + c.key });
        await api('SetLayer' + n + 'Rectangle', { Input: HOST, Value: cs[i].pic.join(',') });
        await api('LayerOn', { Input: HOST, Value: n });
      } else await api('LayerOff', { Input: HOST, Value: n });
    }
    if (lab) {
      if (lab === LBL) await api('BrowserNavigate', { Input: LBL, Value: labelsUrl() });
      await api('SetLayer', { Input: HOST, Value: LBL_LAYER + ',' + lab });
      await api('SetLayer' + LBL_LAYER + 'Rectangle', { Input: HOST, Value: '0,0,1920,1080' });
      await api('LayerOn', { Input: HOST, Value: LBL_LAYER });
    } else await api('LayerOff', { Input: HOST, Value: LBL_LAYER });
    gtIn = lab && lab !== LBL ? lab : ''; gtSent = {};    builtSig = camSig(st); lastPush = '';
    log('✔ Camera multiview built: ' + cams.length + ' camera' + (cams.length === 1 ? '' : 's'));
    return true;
  }
  const outArgs = input => Object.assign({ Value: 'Input', Input: input }, OBSM ? { Monitor: MV.mon } : {});
  function conflict() {
    const scr = (store.get('screens', []) || []).filter(s => s.out === MV.out);
    return OBSM ? '' : scr.map(s => s.name).join(', ');
  }
  async function turnOn() {
    const c = conflict();
    if (c && !(await UI.confirm('The screen "' + c + '" (Screens page) uses ' + OUTS[MV.out][1].split(':')[0] + ' too. Show the camera multiview there instead?', 'Use it'))) return;
    if (!(await build())) return;
    await api(OUTS[MV.out][0], outArgs(HOST));
    if (!OBSM && MV.out === 'fs1') await api('FullscreenOn');
    MV.on = true; save(); startTally();
    UI.toast('Camera multiview on ' + OUTS[MV.out][1].split(':')[0]);
    draw();
  }
  async function turnOff() {
    // an OBS projector window cannot be closed from here (OBS has no command for it): close it in OBS
    const win = OBSM && MV.mon < 0;
    if (!win) await api(OUTS[MV.out][0], outArgs('BLACK'));
    MV.on = false; save(); push(null);
    UI.toast(win ? 'Camera multiview off: close its window ("Projector - Source: CAM MULTIVIEW")' : 'Camera multiview off (that screen shows black)', win ? 'info' : 'success');
    draw();
  }

  /* ---------- tally: who is on PROGRAM / PREVIEW / IN-HOUSE ---------- */
  let tallyT = null, lastPush = '', lastSt = null, failN = 0;
  function push(payload) {
    if (!SERVED) return;
    const body = JSON.stringify(payload || {});
    if (body === lastPush) return; lastPush = body;
    fetch('/__mv', { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body }).catch(() => { lastPush = ''; });
  }
  function tallyOf(st) {
    const cams = chosen(st), cs = cells(cams.length), P = shows(st, st.pgm), V = shows(st, st.pvw), I = shows(st, st.ih);
    return cs.map((g, i) => { const c = cams[i]; return c && !c.missing
      ? { name: c.title, key: c.key, pgm: P.has(c.key), pvw: V.has(c.key), ih: !!st.ih && I.has(c.key), pic: g.pic, lab: g.lab }
      : { name: c ? c.title : '', empty: true, pic: g.pic, lab: g.lab }; });
  }
  async function tick() {
    let st = null;
    try { st = await readState(); failN = 0; } catch (e) { failN++; }
    if (st) {
      lastSt = st;
      // cameras added / removed / renamed: rebuild the grid by itself
      if (MV.on && !building && builtSig && camSig(st) !== builtSig) { await build(); try { st = lastSt = await readState(); } catch (e) {} }
      if (MV.on) push({ t: Date.now(), labels: MV.labels, cells: tallyOf(st) });
      if (MV.on && gtIn && !building) try { await gtFill(tallyOf(st)); } catch (e) { gtSent = {}; }
    }
    drawGrid();
    const want = MV.on || document.getElementById('mvGrid');
    clearTimeout(tallyT); tallyT = want ? setTimeout(tick, OBSM ? 1000 : 700) : null;
  }
  function startTally() { if (!tallyT) tick(); }

  /* ---------- page ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>
  .mvst { display:flex; gap:12px; align-items:center; flex-wrap:wrap; padding:12px 14px; margin:12px 0; border:1px solid var(--line); border-left:6px solid #555; background:rgba(255,255,255,.03); }
  .mvst.on { border-left-color:#3ecf6e; } .mvst b.st { font-size:15px; letter-spacing:.08em; } .mvst.on b.st { color:#3ecf6e; }
  .mvg { display:grid; gap:10px; margin-top:12px; }
  .cam.mvih:not(.pgm):not(.pvw) { border-top-color:#1e6fd9; } .cam.mvih:not(.pgm):not(.pvw) .n { color:#6aa8ff; }
  .cam.mvempty { opacity:.45; border-style:dashed; } .cam.mvempty .big { cursor:default; }
  .mvl { margin-top:8px; } .mvl .r { display:flex; gap:8px; align-items:center; padding:5px 0; border-bottom:1px solid var(--line); } .mvl .r span { flex:1; }
  .mvl .r input { width:auto; }
  </style>`);
  const navCam = $('#navCAM');
  if (navCam) navCam.insertAdjacentHTML('afterend', '<button id="navMV">🔲 Camera Multiview</button>');
  const navBtn = $('#navMV');
  if (navBtn) navBtn.onclick = () => {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); navBtn.classList.add('on');
    const main = document.querySelector('main'); setTimeout(() => main.classList.add('wide'), 0);
    pageMV();
  };
  async function pageMV() {
    const eng = OBSM ? 'OBS' : 'vMix';
    $('#form').innerHTML = `<div class="card"><h2>Camera Multiview</h2>
      <p class="hint">Every camera in ${eng} (capture cards, webcams, NDI, SRT / streams) is picked up automatically, with its name and a <b style="color:#ff6b6b">red</b> (on air), <b style="color:#3ecf6e">green</b> (preview) or <b style="color:#6aa8ff">blue</b> (in-house) border. It is a picture of its own: it never changes LIVE or the IN-HOUSE screens, and they never change it.</p>
      <div class="mvst" id="mvSt"></div>
      <div class="row"><div><label>Show it on</label><select id="mvOut">${Object.entries(OUTS).map(([k, v]) => { const us = !OBSM && window.SCREEN_USE ? (SCREEN_USE()[k] || []) : []; return `<option value="${k}">${v[1]}${us.length ? ' (used by screen: ' + esc(us.join(', ')) + ')' : ''}</option>`; }).join('')}</select></div>
        ${OBSM ? '<div><label>Monitor</label><select id="mvMon"><option value="' + MV.mon + '">' + (MV.mon < 0 ? 'A window' : 'Monitor ' + (MV.mon + 1)) + '</option></select></div>' : ''}
        <div><label>Grid</label><select id="mvGridSel">${Object.entries(GRIDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
      <div class="bar"><label class="mtog" style="display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600;margin:0"><input type="checkbox" id="mvLab" style="width:auto"> Names and tally borders on the screen</label></div>
      <h3 class="msec">Cameras</h3>
      <div class="bar"><label style="display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600;margin:0"><input type="radio" name="mvA" value="1" style="width:auto"> Every camera, automatically (up to ${MAXC})</label>
        <label style="display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600;margin:0 0 0 14px"><input type="radio" name="mvA" value="0" style="width:auto"> Only the ones ticked below, in this order</label></div>
      <div class="mvl" id="mvList"><p class="hint">Reading ${eng}…</p></div>
      <h3 class="msec">Now</h3>
      <p class="hint" style="font-size:12px">The cameras on the multiview screen, in the same places (no video here, so the panel stays light: the video is on the multiview screen). Click a camera to put it in ${eng}'s preview; <b>Cut / Fade / Stinger</b> take it to program (these follow the LIVE / IN-HOUSE / BOTH switch at the top, like the Cameras page).</p>
      <div class="mvg" id="mvGrid"></div>
      <p class="hint" style="font-size:12px;margin-top:12px">${OBSM
        ? 'OBS shows the scene "' + HOST + '" in a projector: full screen on the monitor / TV you choose (plug it into this computer first), or in a window you can drag to any screen. A window is closed in OBS (its own close button).'
        : 'HDMI monitor / TV: plug it into the vMix PC and pick that display for <b>Fullscreen 2</b> (or 1) in vMix Settings → Outputs. NDI: turn NDI on for Output 2, 3 or 4 in vMix Settings → Outputs / NDI and open that source on the TV\'s NDI player or another PC. Choose an output the Screens page is not using for the in-house screens. The inputs "' + HOST + '" and "' + LBL + '" are made automatically; save the vMix preset to keep them.'}</p></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    { const us = window.SCREEN_USE ? (SCREEN_USE()[OBSM ? 'mon' + MV.mon : MV.out] || []) : []; if (us.length) $('#mvSt').insertAdjacentHTML('afterend', '<p class="hint" style="color:#ffb3bc">The screen ' + esc(us.join(', ')) + ' uses this ' + (OBSM ? 'monitor' : 'output') + ' too (Screens page): choose another one so they do not fight.</p>'); }
    $('#mvOut').value = MV.out; $('#mvGridSel').value = MV.grid; $('#mvLab').checked = MV.labels;
    document.querySelectorAll('[name=mvA]').forEach(r => { r.checked = (r.value === '1') === MV.auto; r.onchange = () => { MV.auto = r.value === '1'; if (!MV.auto && !MV.cams.length && lastSt) MV.cams = camsIn(lastSt).slice(0, MAXC).map(c => c.key); save(); changed(); }; });
    $('#mvOut').onchange = async e => { const was = MV.on; if (was) await api(OUTS[MV.out][0], outArgs('BLACK')); MV.out = e.target.value; save(); if (was) { await api(OUTS[MV.out][0], outArgs(HOST)); if (!OBSM && MV.out === 'fs1') await api('FullscreenOn'); } draw(); };
    $('#mvGridSel').onchange = e => { MV.grid = e.target.value; save(); changed(); };
    $('#mvLab').onchange = e => { MV.labels = e.target.checked; save(); changed(); };
    if (OBSM && window.obsReq) {
      const r = await window.obsReq('GetMonitorList').catch(() => null), ms = (r && r.monitors) || [];
      $('#mvMon').innerHTML = ms.map(m => `<option value="${m.monitorIndex}">Monitor ${m.monitorIndex + 1}: ${esc(m.monitorName || '')} ${m.monitorWidth ? m.monitorWidth + '×' + m.monitorHeight : ''}</option>`).join('')
        + '<option value="-1">A window (drag it to any screen)</option>';
      $('#mvMon').value = MV.mon; if ($('#mvMon').value === '') { MV.mon = ms.length > 1 ? ms[ms.length - 1].monitorIndex : -1; $('#mvMon').value = MV.mon; save(); }
      $('#mvMon').onchange = async e => {
        // moving it to another monitor: the old monitor goes black (a window has to be closed in OBS)
        if (MV.on && MV.mon >= 0) await api(OUTS[MV.out][0], outArgs('BLACK'));
        MV.mon = +e.target.value; save(); if (MV.on) await api(OUTS[MV.out][0], outArgs(HOST)); draw();
      };
    }
    draw(); listSig = ''; startTally();
  }
  // a setting changed: rebuild the grid if it is on screen
  async function changed() { listSig = ''; draw(); if (MV.on) { await build(); lastPush = ''; } }
  function draw() {
    const el = document.getElementById('mvSt'); if (!el) return;
    el.className = 'mvst' + (MV.on ? ' on' : '');
    el.innerHTML = `<b class="st">${MV.on ? '● ON' : 'OFF'}</b><span style="flex:1;font-size:13px">${MV.on ? 'Showing on ' + esc(OUTS[MV.out][1]) + (OBSM ? (MV.mon < 0 ? ' (a window)' : ' (monitor ' + (MV.mon + 1) + ')') : '') : 'Not on any screen'}</span>
      ${MV.on ? '<button class="sb" id="mvRe">⟳ Rebuild</button><button class="sb stop" id="mvOff">Turn off</button>' : '<button class="sb go" id="mvOn">▶ Show camera multiview</button>'}`;
    if ($('#mvOn')) $('#mvOn').onclick = turnOn;
    if ($('#mvOff')) $('#mvOff').onclick = turnOff;
    if ($('#mvRe')) $('#mvRe').onclick = async () => { await build(); await api(OUTS[MV.out][0], outArgs(HOST)); UI.toast('Camera multiview rebuilt'); };
    drawGrid(); drawList();
  }
  let listSig = '';
  function drawList() {
    const box = document.getElementById('mvList'); if (!box || !lastSt) return;
    const all = camsIn(lastSt), sig = all.map(c => c.key + c.title).join('|') + '/' + MV.auto + '/' + MV.cams.join(',');
    if (sig === listSig) return; listSig = sig;
    if (!all.length && !MV.cams.length) { box.innerHTML = `<p class="hint">No cameras in ${OBSM ? 'OBS' : 'vMix'} yet. Add a camera (or NDI / SRT source) there and it appears here.</p>`; return; }
    if (MV.auto) { box.innerHTML = all.map((c, i) => `<div class="r"><b style="width:26px">${i < MAXC ? i + 1 : '–'}</b><span>${esc(c.title)} <i style="color:var(--mut);font-size:11px">${esc(c.type)}</i></span>${i >= MAXC ? '<i style="font-size:11px;color:var(--mut)">not shown (max ' + MAXC + ')</i>' : ''}</div>`).join(''); return; }
    const order = MV.cams.concat(all.map(c => c.key).filter(k => !MV.cams.includes(k)));
    box.innerHTML = order.map(k => { const c = all.find(x => x.key === k), on = MV.cams.includes(k), i = MV.cams.indexOf(k);
      return `<div class="r" data-k="${esc(k)}"><input type="checkbox" ${on ? 'checked' : ''}><b style="width:26px">${on ? i + 1 : ''}</b><span>${c ? esc(c.title) + ' <i style="color:var(--mut);font-size:11px">' + esc(c.type) + '</i>' : '<i>(not in ' + (OBSM ? 'OBS' : 'vMix') + ' now)</i>'}</span>${on ? '<button class="sb" data-m="-1">▲</button><button class="sb" data-m="1">▼</button>' : ''}</div>`; }).join('');
    box.querySelectorAll('.r').forEach(r => {
      const k = r.dataset.k;
      r.querySelector('input').onchange = e => { if (e.target.checked) { if (MV.cams.length >= MAXC) { e.target.checked = false; UI.toast('At most ' + MAXC + ' cameras.', 'info'); return; } MV.cams.push(k); } else MV.cams = MV.cams.filter(x => x !== k); save(); changed(); };
      r.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const i = MV.cams.indexOf(k), j = i + +b.dataset.m; if (j < 0 || j >= MV.cams.length) return; [MV.cams[i], MV.cams[j]] = [MV.cams[j], MV.cams[i]]; save(); changed(); });
    });
  }
  let gridSig = '';
  const typeOfKey = k => { const i = lastSt && lastSt.ins.find(x => x.key === k); return i ? i.type : ''; };
  function drawGrid() {
    const box = document.getElementById('mvGrid'); if (!box) { gridSig = ''; return; }
    drawList();
    if (!lastSt) { box.innerHTML = '<p class="hint" style="padding:10px">Could not read ' + (OBSM ? 'OBS' : 'vMix') + ' yet.</p>'; return; }
    const cs = tallyOf(lastSt), cams = chosen(lastSt), [cols, rows] = gridOf(cams.length);
    const sig = JSON.stringify(cs.map(c => [c.name, c.key, c.pgm, c.pvw, c.ih, c.empty])) + cols + rows;
    if (sig === gridSig) return; gridSig = sig;
    box.style.gridTemplateColumns = `repeat(${cols}, 1fr)`; box.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    // like the Cameras page: names and tally only, no video (the video is on the multiview screen itself)
    const tag = c => c.pgm ? ' · ON AIR' : c.pvw ? ' · PREVIEW' : c.ih ? ' · IN-HOUSE' : '';
    box.innerHTML = cs.map((c, i) => c.empty
      ? `<div class="cam mvempty"><div class="big"><span class="n">${i + 1}</span><span class="t">${esc(c.name || 'No camera')}</span><span class="ty">empty box on the screen</span></div></div>`
      : `<div class="cam ${c.pgm ? 'pgm' : c.pvw ? 'pvw' : ''} ${c.ih ? 'mvih' : ''}" data-k="${esc(c.key)}">
      <button class="big" data-a="PreviewInput" title="Put in preview"><span class="n">${i + 1}</span><span class="t">${esc(c.name)}</span><span class="ty">${esc(typeOfKey(c.key))}${tag(c)}${c.ih && (c.pgm || c.pvw) ? ' · IN-HOUSE' : ''}</span></button>
      <div class="cb"><button data-a="PreviewInput">Preview</button><button data-a="CutDirect">Cut</button><button data-a="Fade">Fade</button><button data-a="Stinger1">Stinger</button></div></div>`).join('');
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const k = b.closest('.cam').dataset.k, c = cs.find(x => x.key === k), a = b.dataset.a; if (!c) return;
      await api(a, a === 'Fade' ? { Input: k, Duration: 800 } : { Input: k });
      log('✔ ' + c.name + (a === 'PreviewInput' ? ' in PREVIEW' : ' on PROGRAM (' + ({ CutDirect: 'cut', Fade: 'fade', Stinger1: 'stinger' })[a] + ')'));
      setTimeout(tick, 250);
    });
  }

  /* ---------- start ---------- */
  (async () => {
    if (SERVED) { try { const r = await fetch('/__data/' + DFILE, { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (d && typeof d === 'object') { MV = Object.assign({}, DEF, d); if (!OUTS[MV.out]) MV.out = Object.keys(OUTS)[0]; store.set(SKEY, MV); } } } catch (e) {} }
    if (MV.on) {
      // after a restart: keep the screen's names and tally going, and rebuild once vMix / OBS answers
      for (let i = 0; i < 30; i++) { try { const st = await readState(); lastSt = st; builtSig = camSig(st); break; } catch (e) { await wait(2000); } }
      startTally();
    }
  })();
})();
