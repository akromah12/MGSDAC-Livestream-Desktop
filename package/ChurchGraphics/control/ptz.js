/* PTZ Cameras: pan, tilt, zoom, focus and presets for every PTZ camera, from one page (and the iPad).
   Pick a camera (Cam 1, Cam 2, ...), then hold the arrows / zoom, or recall a preset. Each camera says how it is driven:
     - "vMix PTZ"  (vMix only): the camera is a vMix PTZ input; the panel sends vMix's own PTZ commands
                   (PTZMoveUp ... PTZMoveStop, PTZZoomIn, PTZHome, ...). Presets are vMix PTZ virtual inputs.
     - VISCA over IP (Sony, UDP 52381), VISCA UDP (PTZOptics and most others, 1259), VISCA TCP (5678) or HTTP-CGI
                   (PTZOptics-style /cgi-bin/ptzctrl.cgi): the desktop app sends the command to the camera itself, so
                   these work with vMix AND with OBS (OBS has no PTZ control of its own). Presets are the camera's own.
   Each camera can be linked to its vMix input / OBS source, so its tally shows here, "Follow preview" picks the camera
   you put in preview, and Preview / Cut buttons switch to it.
   Keys on this page: arrows move (hold), + / - zoom, H home, 1-9 recall a preset, [ and ] previous / next camera. */
(function () {
  const $ = s => document.querySelector(s);
  const OBSM = window.PANEL_ENGINE === 'obs', ENG = OBSM ? 'OBS' : 'vMix';
  const CAM_TYPES = /^(Capture|NDI|SRT|Stream|VideoCall|VideoDelay|Desktop|DesktopCapture|Virtual)$/i;
  const VIA = {
    vmix: { name: 'vMix PTZ (camera added in vMix as a PTZ input)', port: 0 },
    'visca-udp': { name: 'VISCA over IP (Sony, UDP)', port: 52381 },
    'visca-raw': { name: 'VISCA UDP (PTZOptics, Avonic, most others)', port: 1259 },
    'visca-tcp': { name: 'VISCA TCP (PTZOptics, most others)', port: 5678 },
    http: { name: 'HTTP-CGI (PTZOptics-style web commands)', port: 80 },
  };
  // camera brands: picking one fills in how it is controlled (the Control / Port / Preset boxes can still be changed)
  const BRANDS = {
    fomako: { name: 'FoMaKo', via: 'visca-raw', base: 1, tip: 'FoMaKo: VISCA UDP 1259 (same as the FoMaKo joystick\'s VISCA over IP). Also works: VISCA TCP 5678, or Sony VISCA over IP 52381.' },
    ptzoptics: { name: 'PTZOptics', via: 'visca-raw', base: 1, tip: 'PTZOptics: VISCA UDP 1259 (or TCP 5678, or HTTP).' },
    sony: { name: 'Sony', via: 'visca-udp', base: 0, tip: 'Sony: VISCA over IP 52381, preset 1 = memory 0. Turn on VISCA over IP in the camera.' },
    vmix: { name: 'Set up in vMix (vMix PTZ)', via: 'vmix', base: 1, tip: 'The camera is controlled through vMix (Input Settings → PTZ). Presets are kept in vMix, so a hardware joystick does not see them.' },
    other: { name: 'Other brand', via: 'visca-raw', base: 1, tip: 'Most PTZ cameras: VISCA UDP 1259 or VISCA TCP 5678. Check the camera\'s network settings page.' },
  };
  const newCam = (name, input) => ({ id: newId(), name, input: input || '', brand: 'fomako', via: 'visca-raw', ip: '', port: '', addr: 1, base: 1, vpre: {}, pnames: {} });
  const DIRS = { ul: ['UpLeft', '01', '01', 'leftup'], u: ['Up', '03', '01', 'up'], ur: ['UpRight', '02', '01', 'rightup'],
    l: ['Left', '01', '03', 'left'], r: ['Right', '02', '03', 'right'],
    dl: ['DownLeft', '01', '02', 'leftdown'], d: ['Down', '03', '02', 'down'], dr: ['DownRight', '02', '02', 'rightdown'] };
  const NPRE = 12, SKEY = 'ptz', DFILE = 'ptz-cameras';
  const DEF = { cams: [], sel: 0, speed: 5, zspeed: 4, follow: true };
  let P = Object.assign({}, DEF, store.get(SKEY, {}));
  const save = () => {
    store.set(SKEY, P);
    if (SERVED) fetch('/__data/' + DFILE, { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(P) }).catch(() => {});
  };
  const cam = () => P.cams[P.sel] || null;
  const newId = () => Math.random().toString(36).slice(2, 9);
  const hx = n => ('0' + Math.max(0, Math.min(255, n)).toString(16)).slice(-2);

  /* ---------- sending ---------- */
  let lastErr = 0;
  function fail(msg) { log('✖ PTZ: ' + msg); if (Date.now() - lastErr > 4000 && window.UI) { lastErr = Date.now(); UI.toast(msg, 'warning'); } }
  async function direct(c, body) {
    if (!SERVED) { fail('Direct camera control needs the desktop app (open the panel from the app).'); return false; }
    try {
      const r = await fetch('/__ptz', { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ proto: c.via, ip: c.ip, port: +c.port || VIA[c.via].port }, body)) });
      const j = await r.json().catch(() => ({}));
      if (j.error) { fail(c.name + ': ' + j.error); return false; }
      return r.ok;
    } catch (e) { fail('Could not reach the desktop app.'); return false; }
  }
  const visca = (c, hex) => direct(c, { hex: hx(0x80 + Math.min(7, Math.max(1, +c.addr || 1))) + hex });
  const cgi = (c, q) => direct(c, { path: '/cgi-bin/ptzctrl.cgi?ptzcmd&' + q });
  const vin = c => c.input || c.name;
  // speed 1-10 -> each protocol's range
  const panSp = s => Math.round(1 + (s - 1) * 23 / 9), tiltSp = s => Math.round(1 + (s - 1) * 19 / 9), zoomSp = s => Math.round((s - 1) * 7 / 9);

  const CMD = {
    move(c, d, s) {
      const D = DIRS[d];
      if (c.via === 'vmix') return api('PTZMove' + D[0], { Input: vin(c), Value: (s / 10).toFixed(2) });
      if (c.via === 'http') return cgi(c, D[3] + '&' + panSp(s) + '&' + tiltSp(s));
      return visca(c, '010601' + hx(panSp(s)) + hx(tiltSp(s)) + D[1] + D[2] + 'ff');
    },
    stop(c) {
      if (c.via === 'vmix') return api('PTZMoveStop', { Input: vin(c) });
      if (c.via === 'http') return cgi(c, 'ptzstop&0&0');
      return visca(c, '0106010101' + '0303ff');
    },
    home(c) {
      if (c.via === 'vmix') return api('PTZHome', { Input: vin(c) });
      if (c.via === 'http') return cgi(c, 'home');
      return visca(c, '010604ff');
    },
    zoom(c, dir, s) {   // dir: 'in' | 'out' | 'stop'
      if (c.via === 'vmix') return dir === 'stop' ? api('PTZZoomStop', { Input: vin(c) }) : api(dir === 'in' ? 'PTZZoomIn' : 'PTZZoomOut', { Input: vin(c), Value: (s / 10).toFixed(2) });
      if (c.via === 'http') return cgi(c, dir === 'stop' ? 'zoomstop&0' : (dir === 'in' ? 'zoomin&' : 'zoomout&') + zoomSp(s));
      return visca(c, '010407' + (dir === 'stop' ? '00' : hx((dir === 'in' ? 0x20 : 0x30) + zoomSp(s))) + 'ff');
    },
    focus(c, dir) {     // 'near' | 'far' | 'stop' | 'auto' | 'manual' | 'push'
      if (c.via === 'vmix') return api({ near: 'PTZFocusNear', far: 'PTZFocusFar', stop: 'PTZFocusStop', auto: 'PTZFocusAuto', manual: 'PTZFocusManual' }[dir] || 'PTZFocusAuto', dir === 'near' || dir === 'far' ? { Input: vin(c), Value: '0.5' } : { Input: vin(c) });
      if (c.via === 'http') return cgi(c, { near: 'focusout&3', far: 'focusin&3', stop: 'focusstop&0' }[dir] || 'focusstop&0');
      return visca(c, { near: '01040833ff', far: '01040823ff', stop: '01040800ff', auto: '01043802ff', manual: '01043803ff', push: '01041801ff' }[dir]);
    },
    async preset(c, n, set) {
      if (c.via === 'vmix') return vmixPreset(c, n, set);
      const m = n - 1 + (c.base === 0 ? 0 : 1);
      if (c.via === 'http') return cgi(c, (set ? 'posset&' : 'poscall&') + m);
      return visca(c, '01043f' + (set ? '01' : '02') + hx(m) + 'ff');
    },
  };

  /* vMix PTZ presets = PTZ virtual inputs. Saving makes one (PTZCreateVirtualInput) and names it "<camera> - P<n>";
     saving again over it updates its position (PTZUpdateVirtualInput). Recall moves the camera there. */
  // clearing: vMix PTZ removes the preset's virtual input; VISCA sends the camera's "reset preset" (8x 01 04 3F 00 pp FF)
  async function clearPreset(c, n) {
    if (c.via === 'vmix') {
      c.vpre = c.vpre || {};
      const st = await readState().catch(() => null), have = st && c.vpre[n] && st.ins.find(i => i.key === c.vpre[n]);
      delete c.vpre[n]; save();
      if (have) await api('RemoveInput', { Input: have.key });
      return true;
    }
    if (c.via === 'http') { UI.toast('HTTP cameras cannot clear a preset from here: clear it in the camera\'s web page, or save over it.', 'info'); return false; }
    return visca(c, '01043f00' + hx(n - 1 + (c.base === 0 ? 0 : 1)) + 'ff');
  }
  async function vmixPreset(c, n, set) {
    c.vpre = c.vpre || {};
    const st = await readState().catch(() => null);
    const have = st && c.vpre[n] && st.ins.find(i => i.key === c.vpre[n]);
    if (!set) {
      if (!have) { UI.toast('Preset ' + n + ' is not saved for ' + c.name + ' yet: press Save, then ' + n + '.', 'info'); return; }
      return api('PTZMoveToVirtualInputPosition', { Input: have.key });
    }
    if (have) return api('PTZUpdateVirtualInput', { Input: have.key });
    if (!st) { fail('Could not read vMix.'); return; }
    const before = new Set(st.ins.map(i => i.key));
    await api('PTZCreateVirtualInput', { Input: vin(c) });
    for (let i = 0; i < 16; i++) {
      await wait(400); const s2 = await readState().catch(() => null), nw = s2 && s2.ins.find(x => !before.has(x.key));
      if (nw) { c.vpre[n] = nw.key; save(); await api('SetInputName', { Input: nw.key, Value: c.name + ' - P' + n }); return; }
    }
    fail('vMix did not make the preset input. Is "' + vin(c) + '" a PTZ input in vMix?');
  }

  /* ---------- reading vMix / OBS (inputs, preview, program) ---------- */
  let ST = null;
  async function readState() {
    const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text());
    const x = new DOMParser().parseFromString(t, 'text/xml'), root = x.documentElement;
    if (!root || root.nodeName !== 'vmix') throw new Error('not vMix');
    const ins = [...x.querySelectorAll('inputs > input')].map(n => ({ key: n.getAttribute('key'), num: +n.getAttribute('number'), title: n.getAttribute('title') || '', type: n.getAttribute('type') || '' }));
    const kid = name => [...root.children].find(c => c.nodeName === name);
    const byNum = el => ins.find(i => i.num === +((el && el.textContent) || 0)) || null;
    return { ins, pgm: byNum(kid('active')), pvw: byNum(kid('preview')) };
  }
  const inputOf = c => ST && c && c.input ? ST.ins.find(i => i.key === c.input || i.title === c.input) || null : null;
  const camInputs = () => ST ? ST.ins.filter(i => CAM_TYPES.test(i.type) && !/^CAM MULTIVIEW/.test(i.title)) : [];

  /* each camera's commands go one after another (the next waits for the previous answer), so a stop can never
     overtake the move after it */
  const Q = new Map();
  function run(c, f) {
    const p = (Q.get(c.id) || Promise.resolve()).then(f, f);
    Q.set(c.id, p.catch(() => {}));
    return p;
  }

  /* ---------- holding a button / key ---------- */
  let moving = null, againT = null;   // { c, kind: 'move' | 'zoom' | 'focus' }
  function startHold(kind, arg) {
    const c = cam(); if (!c) { UI.toast('Add a PTZ camera first (Setup, below).', 'info'); return; }
    clearTimeout(againT);
    // changing direction while moving: just send the new direction (the camera follows it without stopping)
    if (moving && !(moving.kind === 'move' && kind === 'move' && moving.c === c)) stopHold();
    moving = { c, kind };
    if (kind === 'move') run(c, () => CMD.move(c, arg, P.speed));
    else if (kind === 'zoom') run(c, () => CMD.zoom(c, arg, P.zspeed));
    else if (kind === 'focus') run(c, () => CMD.focus(c, arg));
    hl(kind + ':' + arg, true);
  }
  function stopHold() {
    if (!moving) return;
    const { c, kind } = moving; moving = null;
    const go = () => kind === 'move' ? CMD.stop(c) : kind === 'zoom' ? CMD.zoom(c, 'stop') : CMD.focus(c, 'stop');
    // UDP can drop a packet: a stop is sent twice so the camera never keeps turning
    run(c, go); if (c.via !== 'vmix' && c.via !== 'http') againT = setTimeout(() => run(c, go), 150);
    hl(null);
  }
  function hl(k) { document.querySelectorAll('#ptzPage [data-h]').forEach(b => b.classList.toggle('held', b.dataset.h === k)); }
  window.addEventListener('blur', stopHold);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopHold(); });
  function holdable(el) {
    const [kind, arg] = el.dataset.h.split(':');
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) {} startHold(kind, arg); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, stopHold));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  /* ---------- page ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>
  #ptzPage .ptzsel { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 14px; }
  #ptzPage .ptzsel button { min-width:120px; padding:10px 14px; border:1px solid var(--line); border-top:4px solid #555; background:rgba(255,255,255,.04); color:inherit; cursor:pointer; text-align:left; font-weight:700; }
  #ptzPage .ptzsel button small { display:block; font-weight:500; font-size:11px; color:var(--mut); }
  #ptzPage .ptzsel button.on { background:rgba(240,170,40,.18); border-color:#f0aa28; }
  #ptzPage .ptzsel button.pgm { border-top-color:#ff4d4d; } #ptzPage .ptzsel button.pvw { border-top-color:#3ecf6e; }
  #ptzPage .ptzctl { display:flex; flex-wrap:wrap; gap:22px; align-items:flex-start; }
  #ptzPage .pad { display:grid; grid-template-columns:repeat(3,64px); grid-template-rows:repeat(3,64px); gap:6px; touch-action:none; user-select:none; -webkit-user-select:none; }
  #ptzPage .pad button, #ptzPage .zf button { font-size:22px; border:1px solid var(--line); background:rgba(255,255,255,.06); color:inherit; cursor:pointer; touch-action:none; user-select:none; -webkit-user-select:none; }
  #ptzPage .pad button.home { font-size:13px; font-weight:700; }
  #ptzPage button.held { background:#f0aa28 !important; color:#111 !important; }
  #ptzPage .zf { display:grid; grid-template-columns:repeat(2,64px); gap:6px; }
  #ptzPage .zf b { grid-column:1 / span 2; font-size:11px; letter-spacing:.12em; color:var(--mut); margin-top:4px; }
  #ptzPage .zf button { height:52px; font-size:16px; font-weight:700; }
  #ptzPage .pre { display:grid; grid-template-columns:repeat(4,84px); gap:6px; }
  #ptzPage .pre button { height:56px; font-size:18px; font-weight:800; border:1px solid var(--line); background:rgba(255,255,255,.06); color:inherit; cursor:pointer; line-height:1.1; padding:2px 4px; overflow:hidden; }
  #ptzPage .pre button small { display:block; font-size:10px; font-weight:600; color:var(--mut); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  #ptzPage .pre.naming button { border-color:#6aa8ff; }
  #ptzPage .pre.saving button { border-color:#ff4d4d; color:#ff8a8a; }
  #ptzPage .pre.clearing button { border-color:#999; color:#bbb; border-style:dashed; }
  #ptzPage .spd { display:flex; gap:8px; align-items:center; font-size:12px; margin:6px 0; } #ptzPage .spd input { width:140px; }
  #ptzPage .ptzrow { border:1px solid var(--line); padding:10px; margin:8px 0; display:grid; grid-template-columns:1.1fr 1fr 1.4fr 1.4fr .9fr .6fr .7fr auto; gap:8px; align-items:end; }
  #ptzPage .ptzrow label { font-size:10px; } #ptzPage .ptzrow .x { display:flex; gap:4px; }
  @media (max-width:900px) { #ptzPage .ptzrow { grid-template-columns:1fr 1fr; } }
  </style>`);
  const after = $('#navMV') || $('#navCAM');
  if (after) after.insertAdjacentHTML('afterend', '<button id="navPTZ">🕹 PTZ Cameras</button>');
  const navBtn = $('#navPTZ');
  if (navBtn) navBtn.onclick = () => {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); navBtn.classList.add('on');
    const main = document.querySelector('main'); setTimeout(() => main.classList.add('wide'), 0);
    page();
  };

  let mode = '';   // '' = press a number to recall, 'save' = to store, 'clear' = to clear, 'name' = to name
  // preset names are kept in the app (per camera), so they work for every kind of camera
  const pname = (c, n) => ((c && c.pnames) || {})[n] || '';
  function page() {
    $('#form').innerHTML = `<div class="card" id="ptzPage"><h2>PTZ Cameras</h2>
      <p class="hint" data-noswap>Pick a camera, then <b>hold</b> an arrow to move it and let go to stop. Works with ${OBSM ? 'OBS: the app sends the commands to the cameras over the network (VISCA or HTTP)' : 'vMix PTZ inputs, or straight to the camera over the network (VISCA or HTTP), which also works with OBS'}. Keys: arrows move, <b>+ / −</b> zoom, <b>H</b> home, <b>1–9</b> presets, <b>[ ]</b> previous / next camera.</p>
      <div class="ptzsel" id="ptzSel"></div>
      <div id="ptzCtl"></div>
      <h3 class="msec">Setup</h3>
      <p class="hint" data-noswap style="font-size:12px">Add each PTZ camera once. <b>Linked input</b> is the camera's ${ENG} input, for the tally colours, Follow preview and the Preview / Cut buttons. ${OBSM ? '' : '<b>vMix PTZ</b> needs the camera added in vMix as a PTZ camera (Add Input → Camera / NDI with PTZ, or a PTZ IP camera input). '}For VISCA / HTTP type the camera's IP address (from its menu or web page); the camera and this computer must be on the same network. Most PTZOptics, Avonic, Lumens, Marshall, BirdDog and Chinese NDI/SDI PTZ cameras speak <b>VISCA UDP</b> or <b>VISCA TCP</b>; Sony uses <b>VISCA over IP</b>.<br><b>Using a hardware PTZ joystick too?</b> Use <b>VISCA UDP</b> (or VISCA over IP) here, not TCP (many cameras take only one TCP connection), and enter the cameras in the same order as on the joystick. Presets are stored in the camera, so presets saved on either one work on both; if a number goes to the wrong place, change "Preset 1 =".</p>
      <div id="ptzList"></div>
      <div class="bar"><button class="sb go" id="ptzAdd">+ Add a PTZ camera</button><button class="sb" id="ptzAll">+ Add every camera from ${ENG}</button><span class="hint" style="font-size:11px;margin:0">As many cameras as you have: Cam 1, Cam 2, Cam 3 …</span></div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#ptzAdd').onclick = () => {
      const n = P.cams.length + 1, ci = camInputs()[n - 1];
      P.cams.push(newCam('Cam ' + n, ci ? ci.key : ''));
      P.sel = P.cams.length - 1; save(); listSig = ''; draw();
    };
    // one PTZ entry for each camera input not in the list yet, named and linked like the input
    $('#ptzAll').onclick = async () => {
      try { ST = await readState(); } catch (e) { UI.alert('Could not read ' + ENG + '. Check the dot at the top right.', 'error'); return; }
      const add = camInputs().filter(i => !P.cams.some(c => c.input === i.key || c.input === i.title));
      if (!add.length) { UI.toast('Every camera in ' + ENG + ' is already in the list.', 'info'); return; }
      add.forEach(i => P.cams.push(newCam(i.title, i.key)));
      save(); listSig = ''; selSig = ''; draw();
      UI.toast('Added ' + add.length + ' camera' + (add.length === 1 ? '' : 's') + '. Set how each one is controlled in Setup.', 'success');
    };
    draw(); poll();
  }

  function draw() { drawSel(); drawCtl(); drawList(); }
  let selSig = '';
  function drawSel() {
    const box = document.getElementById('ptzSel'); if (!box) return;
    const sig = JSON.stringify([P.cams.map(c => [c.name, c.input, c.via]), P.sel, ST && ST.pgm && ST.pgm.key, ST && ST.pvw && ST.pvw.key]);
    if (sig === selSig) return; selSig = sig;
    if (!P.cams.length) { box.innerHTML = '<p class="hint">No PTZ cameras yet: press <b>+ Add a PTZ camera</b> below.</p>'; return; }
    box.innerHTML = P.cams.map((c, i) => { const inp = inputOf(c), pg = inp && ST.pgm && ST.pgm.key === inp.key, pv = inp && ST.pvw && ST.pvw.key === inp.key;
      return `<button data-i="${i}" class="${i === P.sel ? 'on' : ''} ${pg ? 'pgm' : pv ? 'pvw' : ''}">${i + 1} · ${esc(c.name)}<small>${pg ? 'ON AIR' : pv ? 'PREVIEW' : esc(c.via === 'vmix' ? 'vMix PTZ' : c.ip || 'no IP yet')}</small></button>`; }).join('');
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => select(+b.dataset.i));
  }
  function select(i) { if (i < 0 || i >= P.cams.length || i === P.sel) return; stopHold(); P.sel = i; save(); selSig = ''; draw(); }

  function drawCtl() {
    const box = document.getElementById('ptzCtl'); if (!box) return;
    const c = cam(); if (!c) { box.innerHTML = ''; return; }
    const I = n => window.ic ? ic(n, 'big') : '';
    const pad = [['ul', 'arrow-up-left'], ['u', 'arrow-up'], ['ur', 'arrow-up-right'], ['l', 'arrow-left'], ['home', 'house'], ['r', 'arrow-right'], ['dl', 'arrow-down-left'], ['d', 'arrow-down'], ['dr', 'arrow-down-right']];
    const vx = c.via === 'vmix', hp = c.via === 'http';
    box.innerHTML = `<div class="ptzctl">
      <div><div class="pad">${pad.map(([k, t]) => k === 'home' ? '<button class="home" id="ptzHome" title="Home (H)">' + I(t) + '</button>' : `<button data-h="move:${k}">${I(t)}</button>`).join('')}</div>
        <div class="spd">Speed <input type="range" min="1" max="10" id="ptzSp" value="${P.speed}"><b id="ptzSpV">${P.speed}</b></div></div>
      <div class="zf"><b>ZOOM</b><button data-h="zoom:out" title="Zoom out (−)">${window.ic ? ic('zoom-out') : '−'} Wide</button><button data-h="zoom:in" title="Zoom in (+)">${window.ic ? ic('zoom-in') : '+'} Tele</button>
        <div class="spd" style="grid-column:1 / span 2">Speed <input type="range" min="1" max="10" id="ptzZs" value="${P.zspeed}" style="width:80px"><b id="ptzZsV">${P.zspeed}</b></div>
        <b>FOCUS</b><button data-h="focus:near">Near</button><button data-h="focus:far">Far</button>
        ${hp ? '' : `<button id="ptzAF">Auto</button>${vx ? '<button id="ptzMF">Manual</button>' : '<button id="ptzOP" title="Focus once, then hold it">One push</button>'}`}</div>
      <div><div class="zf" style="grid-template-columns:auto auto;margin-bottom:6px"><b>PRESETS</b></div>
        <div class="pre ${mode === 'save' ? 'saving' : mode === 'clear' ? 'clearing' : mode === 'name' ? 'naming' : ''}" id="ptzPre">${Array.from({ length: NPRE }, (_, i) => `<button data-p="${i + 1}" title="${mode === 'save' ? 'Save the camera\'s position as preset ' + (i + 1) : mode === 'clear' ? 'Clear preset ' + (i + 1) : mode === 'name' ? 'Name preset ' + (i + 1) : 'Go to preset ' + (i + 1) + (pname(c, i + 1) ? ': ' + esc(pname(c, i + 1)) : '')}">${i + 1}<small>${esc(pname(c, i + 1)) || '&nbsp;'}</small></button>`).join('')}</div>
        <div class="bar" style="margin-top:8px"><button class="sb ${mode === 'save' ? 'stop' : ''}" id="ptzSave">${mode === 'save' ? 'Cancel saving' : '💾 Save a preset…'}</button><button class="sb ${mode === 'clear' ? 'stop' : ''}" id="ptzClr">${mode === 'clear' ? 'Cancel clearing' : '🗑 Clear a preset…'}</button><button class="sb ${mode === 'name' ? 'stop' : ''}" id="ptzName">${mode === 'name' ? 'Cancel naming' : '✎ Name…'}</button><button class="sb" id="ptzRd" title="Add a rundown item: this camera goes to a preset, then to air">+ Add to rundown</button></div>
        <p class="hint" style="font-size:11px;margin-top:4px">${mode === 'save' ? '<b style="color:#ff8a8a">Press the number to store the camera\'s position now.</b>' : mode === 'clear' ? '<b style="color:#ddd">Press the number of the preset to clear.</b>' : mode === 'name' ? '<b style="color:#6aa8ff">Press the number of the preset to name (e.g. Pulpit, Choir, Wide).</b>' : vx ? 'vMix PTZ presets are vMix virtual inputs named "' + esc(c.name) + ' - P1" … (save the vMix preset to keep them).' : 'Presets are stored in the camera itself.'}</p></div>
      <div><b style="font-size:11px;letter-spacing:.12em;color:var(--mut)">${esc(c.name.toUpperCase())}</b>
        <div class="bar" style="flex-direction:column;align-items:stretch;gap:6px;margin-top:6px">
          <button class="sb" id="ptzPv" ${c.input ? '' : 'disabled title="Link its input in Setup first"'}>Preview</button>
          <button class="sb go" id="ptzCut" ${c.input ? '' : 'disabled title="Link its input in Setup first"'}>Cut to program</button>
          <label style="display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600;margin:4px 0 0"><input type="checkbox" id="ptzFol" style="width:auto" ${P.follow ? 'checked' : ''}> Follow preview</label>
        </div></div></div>`;
    box.querySelectorAll('[data-h]').forEach(holdable);
    $('#ptzHome').onclick = () => { const c = cam(); if (c) run(c, () => CMD.home(c)); };
    $('#ptzSp').oninput = e => { P.speed = +e.target.value; $('#ptzSpV').textContent = P.speed; save(); };
    $('#ptzZs').oninput = e => { P.zspeed = +e.target.value; $('#ptzZsV').textContent = P.zspeed; save(); };
    const once = d => () => { const c = cam(); if (c) run(c, () => CMD.focus(c, d)); };
    if ($('#ptzAF')) $('#ptzAF').onclick = once('auto');
    if ($('#ptzMF')) $('#ptzMF').onclick = once('manual');
    if ($('#ptzOP')) $('#ptzOP').onclick = once('push');
    $('#ptzSave').onclick = () => { mode = mode === 'save' ? '' : 'save'; drawCtl(); };
    $('#ptzClr').onclick = () => { mode = mode === 'clear' ? '' : 'clear'; drawCtl(); };
    $('#ptzName').onclick = () => { mode = mode === 'name' ? '' : 'name'; drawCtl(); };
    $('#ptzRd').onclick = () => addToRundown(cam());
    box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => preset(+b.dataset.p));
    $('#ptzPv').onclick = () => { const c2 = cam(); if (c2 && c2.input) { api('PreviewInput', { Input: (inputOf(c2) || {}).key || c2.input }); setTimeout(poll, 300); } };
    $('#ptzCut').onclick = () => { const c2 = cam(); if (c2 && c2.input) { api('CutDirect', { Input: (inputOf(c2) || {}).key || c2.input }); setTimeout(poll, 300); } };
    $('#ptzFol').onchange = e => { P.follow = e.target.checked; save(); };
  }
  async function nameIt(c, n) {
    const v = await UI.prompt('Name for preset ' + n + ' of ' + c.name + ' (e.g. Pulpit, Choir, Wide)', pname(c, n));
    if (v === null) return;
    c.pnames = c.pnames || {}; c.pnames[n] = v.slice(0, 24); save(); drawCtl();
  }
  async function preset(n) {
    const c = cam(); if (!c) return;
    if (mode === 'name') { mode = ''; drawCtl(); return nameIt(c, n); }
    if (mode === 'clear') {
      mode = ''; drawCtl();
      if (!(await UI.confirm('Clear preset ' + n + ' of ' + c.name + '?', 'Clear'))) return;
      if ((await run(c, () => clearPreset(c, n))) !== false) { if (c.pnames) { delete c.pnames[n]; save(); drawCtl(); } log('✔ ' + c.name + ': preset ' + n + ' cleared'); UI.toast(c.name + ': preset ' + n + ' cleared', 'success'); }
      return;
    }
    if (mode === 'save') { mode = ''; await run(c, () => CMD.preset(c, n, true)); log('✔ ' + c.name + ': preset ' + n + ' saved'); drawCtl(); if (!pname(c, n)) await nameIt(c, n); else UI.toast(c.name + ': preset ' + n + ' (' + pname(c, n) + ') saved', 'success'); }
    else { await run(c, () => CMD.preset(c, n, false)); log('✔ ' + c.name + ': preset ' + n + (pname(c, n) ? ' · ' + pname(c, n) : '')); }
  }

  let listSig = '';
  function drawList() {
    const box = document.getElementById('ptzList'); if (!box) return;
    const ci = camInputs(), sig = JSON.stringify([P.cams.length, P.cams.map(c => c.id), ci.map(i => i.key + i.title)]);
    if (sig === listSig) return; listSig = sig;
    const viaOpts = Object.entries(VIA).filter(([k]) => !(OBSM && k === 'vmix'));
    box.innerHTML = P.cams.map((c, i) => {
      const opts = ci.map(x => `<option value="${esc(x.key)}" ${x.key === c.input || x.title === c.input ? 'selected' : ''}>${esc(x.title)}</option>`).join('');
      const known = !c.input || ci.some(x => x.key === c.input || x.title === c.input);
      return `<div class="ptzrow" data-i="${i}">
        <div><label>Name</label><input data-f="name" value="${esc(c.name)}"></div>
        <div><label>Camera brand</label><select data-f="brand">${Object.entries(BRANDS).filter(([k]) => !(OBSM && k === 'vmix')).map(([k, b]) => `<option value="${k}" ${k === (c.brand || (c.via === 'vmix' ? 'vmix' : 'other')) ? 'selected' : ''}>${b.name}</option>`).join('')}</select></div>
        <div><label>Linked ${ENG} input</label><select data-f="input"><option value="">(none)</option>${opts}${known ? '' : `<option value="${esc(c.input)}" selected>${esc(c.input)} (not in ${ENG} now)</option>`}</select></div>
        <div><label>Control</label><select data-f="via">${viaOpts.map(([k, v]) => `<option value="${k}" ${k === c.via ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
        <div ${c.via === 'vmix' ? 'style="visibility:hidden"' : ''}><label>Camera IP</label><input data-f="ip" value="${esc(c.ip)}" placeholder="192.168.1.50"></div>
        <div ${c.via === 'vmix' ? 'style="visibility:hidden"' : ''}><label>Port</label><input data-f="port" value="${esc(c.port)}" placeholder="${VIA[c.via] ? VIA[c.via].port : ''}"></div>
        <div ${c.via === 'vmix' || c.via === 'http' ? 'style="visibility:hidden"' : ''}><label>Preset 1 =</label><select data-f="base"><option value="1" ${c.base !== 0 ? 'selected' : ''}>memory 1</option><option value="0" ${c.base === 0 ? 'selected' : ''}>memory 0 (Sony)</option></select></div>
        <div class="x"><button class="sb" data-x="test" title="Moves the camera right for half a second">Test</button><button class="sb" data-x="up" title="Move up the list">▲</button><button class="sb stop" data-x="del" title="Remove">✕</button></div></div>`;
    }).join('');
    box.querySelectorAll('.ptzrow').forEach(row => {
      const i = +row.dataset.i, c = P.cams[i];
      row.querySelectorAll('[data-f]').forEach(f => f.onchange = () => {
        const k = f.dataset.f; let v = f.value.trim();
        if (k === 'base') v = +v; if (k === 'port') v = v.replace(/\D/g, '');
        if (k === 'via') { c.port = ''; }
        if (k === 'brand') { const b = BRANDS[v]; c.via = b.via; c.base = b.base; c.port = ''; listSig = ''; UI.toast(b.tip, 'info'); }
        c[k] = v; save(); selSig = ''; if (k === 'via' || k === 'brand') listSig = ''; draw();
      });
      row.querySelector('[data-x=test]').onclick = async () => {
        const ok = await run(c, () => CMD.move(c, 'r', 4)); setTimeout(() => run(c, () => CMD.stop(c)), 500); setTimeout(() => run(c, () => CMD.stop(c)), 650);
        if (ok !== false) UI.toast('Sent to ' + c.name + ': it should turn right a little.', 'info');
      };
      row.querySelector('[data-x=up]').onclick = () => { if (i < 1) return; [P.cams[i - 1], P.cams[i]] = [P.cams[i], P.cams[i - 1]]; if (P.sel === i) P.sel--; else if (P.sel === i - 1) P.sel++; save(); listSig = ''; selSig = ''; draw(); };
      row.querySelector('[data-x=del]').onclick = async () => {
        if (!(await UI.confirm('Remove "' + c.name + '" from the PTZ list? (Nothing changes in the camera or ' + ENG + '.)', 'Remove'))) return;
        P.cams.splice(i, 1); P.sel = Math.min(P.sel, Math.max(0, P.cams.length - 1)); save(); listSig = ''; selSig = ''; draw();
      };
    });
  }

  /* ---------- Program Rundown items: "Cam 2 → preset 3 (Pulpit), then Fade" ----------
     item = { g: 'PTZ:<camera id>', v: { preset, then: 'fade' | 'cut' | 'sting' | 'none', wait: seconds } }
     P  moves the camera to the preset and puts its input in PREVIEW (frame the next shot before it goes live).
     ▶  moves it (if P was not pressed just before, it waits for the camera to get there), then takes it to air.
        Already on air: the camera just moves, nothing is switched. */
  const THEN = { fade: 'Fade', cut: 'Cut', sting: 'Stinger', none: 'only move the camera' };
  const camById = id => P.cams.find(c => c.id === id) || null;
  const moved = {};   // item id -> when P moved its camera
  function itemName(it) { const c = camById(it.g.slice(4)); return 'PTZ · ' + (c ? c.name : '(camera removed)'); }
  function itemSum(it) {
    const c = camById(it.g.slice(4)), n = +it.v.preset || 0, t = it.v.then || 'fade';
    return (n ? 'preset ' + n + (pname(c, n) ? ' (' + pname(c, n) + ')' : '') : 'no preset') + (t === 'none' ? ', camera only' : ', then ' + THEN[t]);
  }
  async function runItem(it, act) {
    const c = camById(it.g.slice(4));
    if (!c) { UI.alert('The PTZ camera of this rundown item was removed. Pick another camera for it.', 'error'); return false; }
    const n = +it.v.preset || 0, t = it.v.then || 'fade', w = Math.max(0, Math.min(10, it.v.wait === '' || it.v.wait == null ? 2 : +it.v.wait));
    let st = null; try { st = ST = await readState(); } catch (e) {}
    const inp = inputOf(c), key = inp ? inp.key : c.input, live = !!(inp && st && st.pgm && st.pgm.key === inp.key);
    if (n) await run(c, () => CMD.preset(c, n, false));
    if (act === 'prev') {
      moved[it.id] = Date.now();
      if (key && !live) await api('PreviewInput', { Input: key });
      log('✔ ' + c.name + (n ? ' → preset ' + n + (pname(c, n) ? ' (' + pname(c, n) + ')' : '') : '') + (live ? ' (on air: moved live)' : key ? ' in PREVIEW' : ''));
      return true;
    }
    if (t === 'none' || !key || live) { log('✔ ' + c.name + (n ? ' → preset ' + n : '') + (live ? ' (already on air)' : '')); return true; }
    // give the camera time to get there, unless P moved it a moment ago
    const since = moved[it.id] ? (Date.now() - moved[it.id]) / 1000 : 1e9;
    if (n) { const left = since > 60 ? w : Math.max(0, w - since); if (left > 0) await wait(left * 1000); }
    delete moved[it.id];
    await api(t === 'cut' ? 'CutDirect' : t === 'sting' ? 'Stinger1' : 'Fade', t === 'fade' ? { Input: key, Duration: 800 } : { Input: key });
    log('✔ ' + c.name + ' on PROGRAM (' + THEN[t] + ')');
    return true;
  }
  function editItem(ed, it, saved) {
    const cams = P.cams, c = camById(it.g.slice(4));
    const presetOpts = cc => Array.from({ length: NPRE }, (_, i) => `<option value="${i + 1}">${i + 1}${pname(cc, i + 1) ? ' · ' + esc(pname(cc, i + 1)) : ''}</option>`).join('');
    ed.innerHTML = `<label>PTZ camera</label><select id="pzC">${cams.map(x => `<option value="${x.id}" ${c && x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}${c ? '' : '<option selected value="">(removed: pick one)</option>'}</select>
      <label>Go to preset</label><select id="pzP"><option value="0">(no preset: don't move)</option>${presetOpts(c)}</select>
      <label>Then</label><select id="pzT">${Object.entries(THEN).map(([k, v]) => `<option value="${k}">${k === 'none' ? v : 'take it to air: ' + v}</option>`).join('')}</select>
      <label>Seconds for the camera to get there (when ▶ is pressed without P)</label><input type="text" id="pzW" value="${esc(it.v.wait ?? 2)}">
      <label>Note</label><input type="text" id="pzN" value="${esc(it.note || '')}">
      <p class="hint" style="margin-top:10px"><b>P</b> moves the camera and puts it in PREVIEW, so you can check the shot; <b>▶</b> then takes it to air at once. ▶ alone moves it, waits, then takes it. If the camera is already on air it just moves.</p>`;
    $('#pzP').value = String(+it.v.preset || 0); $('#pzT').value = it.v.then || 'fade';
    $('#pzC').onchange = e => { it.g = 'PTZ:' + e.target.value; saved(); editItem(ed, it, saved); };
    $('#pzP').onchange = e => { it.v.preset = +e.target.value; saved(); };
    $('#pzT').onchange = e => { it.v.then = e.target.value; saved(); };
    $('#pzW').oninput = e => { it.v.wait = e.target.value.replace(/[^\d.]/g, ''); saved(); };
    $('#pzN').oninput = e => { it.note = e.target.value; saved(); };
  }
  async function addToRundown(c) {
    if (!c) return;
    if (!window.PANEL_EXTRAS || !PANEL_EXTRAS.addItem) { UI.alert('The rundown is not available.', 'error'); return; }
    const S = window.Swal; let v = { preset: 1, then: 'fade', wait: 2 };
    if (S) {
      const r = await S.fire({ title: 'Add ' + c.name + ' to the rundown', customClass: { popup: 'anz' }, showCancelButton: true, confirmButtonText: 'Add', reverseButtons: true,
        html: `<div style="text-align:left"><label>Go to preset</label><select id="swP" class="swal2-select" style="display:block;width:100%;margin:4px 0 10px">${Array.from({ length: NPRE }, (_, i) => `<option value="${i + 1}">${i + 1}${pname(c, i + 1) ? ' · ' + esc(pname(c, i + 1)) : ''}</option>`).join('')}</select>
          <label>Then</label><select id="swT" class="swal2-select" style="display:block;width:100%;margin:4px 0">${Object.entries(THEN).map(([k, t]) => `<option value="${k}">${k === 'none' ? t : 'take it to air: ' + t}</option>`).join('')}</select></div>`,
        preConfirm: () => ({ preset: +document.getElementById('swP').value, then: document.getElementById('swT').value, wait: 2 }) });
      if (!r.isConfirmed) return; v = r.value;
    }
    const list = PANEL_EXTRAS.addItem({ g: 'PTZ:' + c.id, v, note: pname(c, v.preset) });
    UI.toast(c.name + ' (preset ' + v.preset + ') added to ' + list);
  }
  // for the Ready check: the camera list, a harmless command (stop) to see whether the app can reach a camera, and the Test nudge
  async function ping(c) {
    if (c.via === 'vmix') { const st = await readState().catch(() => null); return st && st.ins.some(i => i.key === c.input || i.title === c.input || i.title === c.name) ? 'ok' : 'missing'; }
    if (!c.ip) return 'noip';
    return (await run(c, () => CMD.stop(c))) === false ? 'fail' : (c.via === 'http' || c.via === 'visca-tcp') ? 'ok' : 'sent';
  }
  const nudge = c => { run(c, () => CMD.move(c, 'r', 4)); setTimeout(() => run(c, () => CMD.stop(c)), 500); setTimeout(() => run(c, () => CMD.stop(c)), 650); };
  window.PTZ = { name: itemName, sum: itemSum, run: runItem, edit: editItem, cams: () => P.cams, ping, nudge };

  /* ---------- tally + follow preview ---------- */
  let pollT = null, lastPvw = '';
  async function poll() {
    clearTimeout(pollT);
    if (!document.getElementById('ptzPage')) { stopHold(); return; }
    try { ST = await readState(); } catch (e) { ST = null; }
    if (ST && P.follow && ST.pvw && ST.pvw.key !== lastPvw) {
      lastPvw = ST.pvw.key;
      const i = P.cams.findIndex(c => { const inp = inputOf(c); return inp && inp.key === ST.pvw.key; });
      if (i >= 0 && i !== P.sel && !moving) { P.sel = i; save(); selSig = ''; drawCtl(); }
    }
    drawSel(); drawList();
    pollT = setTimeout(poll, OBSM ? 1000 : 800);
  }

  /* ---------- keys ---------- */
  const KEYDIR = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' };
  const held = new Set();
  const keyDir = () => { const u = held.has('ArrowUp'), d = held.has('ArrowDown'), l = held.has('ArrowLeft'), r = held.has('ArrowRight');
    const v = u && !d ? 'u' : d && !u ? 'd' : '', h = l && !r ? 'l' : r && !l ? 'r' : '';
    return v && h ? v + h : v || h; };
  const ours = e => document.getElementById('ptzPage') && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') && !e.ctrlKey && !e.altKey && !e.metaKey;
  document.addEventListener('keydown', e => {
    if (!ours(e)) return;
    if (KEYDIR[e.key]) { e.preventDefault(); if (e.repeat) return; held.add(e.key); const d = keyDir(); if (d) startHold('move', d); else stopHold(); return; }
    if (e.repeat) { if (/^[-+=_]$/.test(e.key)) e.preventDefault(); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); startHold('zoom', 'in'); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); startHold('zoom', 'out'); }
    else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); const c = cam(); if (c) run(c, () => CMD.home(c)); }
    else if (e.key === '[') { e.preventDefault(); select(P.sel - 1); }
    else if (e.key === ']') { e.preventDefault(); select(P.sel + 1); }
    else { const m = (e.code || '').match(/^(Digit|Numpad)([1-9])$/); if (m) { e.preventDefault(); preset(+m[2]); } }
  });
  document.addEventListener('keyup', e => {
    if (KEYDIR[e.key]) { held.delete(e.key); if (!document.getElementById('ptzPage')) return; const d = keyDir(); if (d) startHold('move', d); else if (moving && moving.kind === 'move') stopHold(); }
    else if (/^[-+=_]$/.test(e.key) && moving && moving.kind === 'zoom') stopHold();
  });

  /* ---------- start: the camera list is shared with the iPad through the app ---------- */
  (async () => {
    if (!SERVED) return;
    try { const r = await fetch('/__data/' + DFILE, { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (d && Array.isArray(d.cams)) { P = Object.assign({}, DEF, d); store.set(SKEY, P); } } } catch (e) {}
  })();
})();
