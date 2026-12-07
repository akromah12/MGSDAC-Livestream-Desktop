/* Ready check: one button before the service that checks what can be checked and lists what is wrong.
   Green = fine, amber = look at it, red = fix it, blue = check it yourself (the program does not share it).
     - vMix / OBS reachable, and the graphics inputs there (vMix)
     - cameras in vMix / OBS; stingers 1-8; PTZ cameras set up and answering (UDP cameras cannot answer: press Test and watch them move
       on the camera multiview)
     - audio: watched mics unmuted and with sound, master not muted (vMix)
     - stream destination (OBS; vMix does not share it), recording folder
     - the open rundown: has items, its graphics exist, its videos are on this computer, the music playlist is there
   Nothing is changed by the check (the PTZ check sends a "stop" to each camera, which does not move it). */
(function () {
  const $ = s => document.querySelector(s);
  const OBSM = window.PANEL_ENGINE === 'obs', ENG = OBSM ? 'OBS' : 'vMix';
  const I = (n, c) => window.ic ? ic(n, c) : '';
  const CAM_TYPES = /^(Capture|NDI|SRT|Stream|VideoCall|VideoDelay|Desktop|DesktopCapture)$/i;

  document.head.insertAdjacentHTML('beforeend', `<style>
  #rcPage .rc { display:grid; grid-template-columns:28px 1fr auto; gap:10px; align-items:start; padding:9px 0; border-bottom:1px solid var(--line); }
  #rcPage .rc .ico { padding-top:1px; } #rcPage .rc .ico .ic { width:20px; height:20px; }
  #rcPage .rc.ok .ico { color:#3ecf6e; } #rcPage .rc.warn .ico { color:#f0aa28; } #rcPage .rc.bad .ico { color:#e5484d; } #rcPage .rc.info .ico { color:#6aa8ff; }
  #rcPage .rc b { display:block; font-size:14px; } #rcPage .rc span.d { font-size:12px; color:var(--mut); }
  #rcPage .sum { display:flex; gap:14px; align-items:center; padding:12px 14px; margin:12px 0; border:1px solid var(--line); border-left:6px solid #555; font-size:15px; font-weight:700; }
  #rcPage .sum.ok { border-left-color:#3ecf6e; } #rcPage .sum.warn { border-left-color:#f0aa28; } #rcPage .sum.bad { border-left-color:#e5484d; }
  #rcBtn { display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700; padding:6px 10px; border:1px solid rgba(255,255,255,.2); background:rgba(255,255,255,.06); color:inherit; cursor:pointer; border-radius:3px; white-space:nowrap; }
  #rcBtn.ok { border-color:#3ecf6e; color:#3ecf6e; } #rcBtn.warn { border-color:#f0aa28; color:#f0aa28; } #rcBtn.bad { border-color:#e5484d; color:#e5484d; }
  </style>`);

  // a button in the header, and the page in the menu (top of "Show running")
  const conn = document.querySelector('header .conn');
  if (conn) conn.insertAdjacentHTML('beforebegin', '<button id="rcBtn" title="Check everything before the service">✅ Ready check</button>');
  const navRD = $('#navRD');
  if (navRD) navRD.insertAdjacentHTML('beforebegin', '<button id="navRC">✅ Ready check</button>');
  const open = () => {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); const nb = $('#navRC'); if (nb) nb.classList.add('on');
    const main = document.querySelector('main'); setTimeout(() => main.classList.add('wide'), 0);
    page();
  };
  if ($('#navRC')) $('#navRC').onclick = open;
  if ($('#rcBtn')) $('#rcBtn').onclick = open;

  function page() {
    $('#form').innerHTML = `<div class="card" id="rcPage"><h2>Ready check</h2>
      <p class="hint">Run it before the service: it checks ${ENG}, the cameras, PTZ cameras, microphones, streaming and recording, and the rundown, and tells you what to fix. It changes nothing.</p>
      <div class="bar"><button class="sb go" id="rcRun">⟳ Check again</button></div>
      <div id="rcSum"></div><div id="rcList"><p class="hint">Checking…</p></div></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#rcRun').onclick = runAll;
    runAll();
  }

  /* ---------- the checks ---------- */
  async function readXML() {
    const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text());
    const x = new DOMParser().parseFromString(t, 'text/xml');
    if (!x.documentElement || x.documentElement.nodeName !== 'vmix') throw new Error('not vMix');
    return x;
  }
  async function checks() {
    const R = [], add = (k, t, d, extra) => R.push({ k, t, d: d || '', extra });
    // 1. vMix / OBS
    let x = null;
    try { x = await readXML(); add('ok', ENG + ' connected'); }
    catch (e) { add('bad', ENG + ' not reachable', OBSM ? 'Open OBS (Tools → WebSocket Server Settings must be on). The dot at the top right turns green when the panel can reach it.' : 'Open vMix, and check the address next to the dot at the top right (vMix: Settings → Web Controller must be on).'); return R; }
    const ins = [...x.querySelectorAll('inputs > input')].map(n => ({ key: n.getAttribute('key'), title: n.getAttribute('title') || '', type: n.getAttribute('type') || '', n }));
    const has = name => ins.some(i => i.title === name || i.key === name);

    // 2. graphics inputs (vMix: the shared slots, or each graphic's own input)
    if (!OBSM) {
      const slots = [typeof SLOT_LT !== 'undefined' ? SLOT_LT : 'LT - Lower Third'].concat(typeof SLOT_FS !== 'undefined' ? SLOT_FS : ['FS - A', 'FS - B']);
      const anyGfx = slots.some(has) || G.some(g => has(inputName(g)));
      if (anyGfx) add('ok', 'Graphics inputs are in vMix');
      else add('bad', 'No graphics inputs in vMix', 'Load the church\'s vMix preset, or press "One-click vMix setup" at the bottom of the menu.');
    }

    // 3. cameras
    const cams = ins.filter(i => CAM_TYPES.test(i.type) && !/^CAM MULTIVIEW/.test(i.title));
    if (cams.length) add('ok', cams.length + ' camera' + (cams.length === 1 ? '' : 's') + ' in ' + ENG, cams.map(c => c.title).join(', '));
    else add('bad', 'No cameras in ' + ENG, 'Add the cameras in ' + ENG + ' (capture card, NDI or similar).');

    // 3b. stingers 1-8
    if (OBSM && window.obsReq) {
      const tl = await window.obsReq('GetSceneTransitionList').catch(() => null), have = tl ? (tl.transitions || []).map(t => t.transitionName) : [];
      const miss = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => !have.includes('Stinger ' + n) && !(n === 1 && have.includes('Stinger')));
      if (!tl) add('warn', 'Stingers: could not ask OBS');
      else if (!miss.length) add('ok', 'Stingers 1-8 are in OBS');
      else add(miss.length === 8 ? 'bad' : 'warn', 'OBS has no Stinger ' + miss.join(', '), 'Those Stinger buttons play a Fade. Close OBS and press "Set up OBS" in the app (it adds all 8).');
    } else {
      const st = ins.filter(i => /^Stinger( \d)? - /.test(i.title)).length;
      if (st >= 8) add('ok', 'Stingers 1-8 are in vMix');
      else add(st ? 'warn' : 'bad', st + ' of 8 stingers in vMix', 'Open the church preset in vMix (it has all 8 set up), or the missing Stinger buttons do nothing.');
    }

    // 4. PTZ cameras
    const pc = window.PTZ ? PTZ.cams() : [];
    if (!pc.length) add('info', 'No PTZ cameras set up', 'Optional: add them on the PTZ Cameras page.');
    for (const c of pc) {
      const r = await PTZ.ping(c).catch(() => 'fail');
      const linked = !c.input || has(c.input);
      const nudge = { label: 'Test (moves it a little)', fn: () => PTZ.nudge(c) };
      if (r === 'noip') add('bad', 'PTZ ' + c.name + ': no IP address', 'Type the camera\'s IP address on the PTZ Cameras page (Setup).');
      else if (r === 'missing') add('bad', 'PTZ ' + c.name + ': not found in vMix', 'Its vMix input is missing, or change it to VISCA control.');
      else if (r === 'fail') add('bad', 'PTZ ' + c.name + ' (' + c.ip + '): not reachable', 'Check the camera is on, the network cable, and the IP address. With a joystick too, use VISCA UDP.', nudge);
      else if (r === 'sent') add('info', 'PTZ ' + c.name + ' (' + c.ip + '): command sent', 'VISCA UDP cannot confirm: press Test and watch it move on the camera multiview.', nudge);
      else add('ok', 'PTZ ' + c.name + ' answers', '', nudge);
      if (!linked) add('warn', 'PTZ ' + c.name + ': its linked input "' + c.input + '" is not in ' + ENG, 'Tally and Follow preview will not work for it: pick its input on the PTZ page.');
    }

    // 5. audio
    const ST = window.STATUS; let S = null;
    try { S = ST ? await ST.read() : null; } catch (e) {}
    if (S) {
      if (S.master && S.master.muted) add('bad', 'MASTER audio is muted', 'Unmute it on the Audio page or in vMix.');
      const watch = ST.A.watch || [];
      if (!watch.length) add('warn', 'No microphones watched', 'Tick Watch for the microphones on the Audio page to get mute / no-sound warnings.');
      for (const t of watch) {
        const i = S.ins.find(z => z.title === t);
        if (!i) add('warn', 'Mic "' + t + '" is not in ' + ENG, 'It was renamed or removed: tick Watch again on the Audio page.');
        else if (i.muted) add('bad', t + ' is MUTED', 'Unmute it on the Audio page or in ' + ENG + ' before you go live.');
        else if (i.level <= ST.QUIET) add('warn', t + ': no sound right now', 'Say something into it and press Check again. Check the mic is switched on and plugged in.');
        else add('ok', t + ': sound (' + ST.dB(i.level).toFixed(0) + ' dB)');
        if (i && !i.onMaster) add('warn', t + ' is not sent to the master', 'In vMix turn on "M" under the input, or the stream will not hear it.');
      }
    }

    // 6. streaming and recording
    if (OBSM && window.obsReq) {
      const ss = await window.obsReq('GetStreamServiceSettings').catch(() => null), st = ss && ss.streamServiceSettings || {};
      if (ss && (st.service || st.server) && st.key) add('ok', 'Stream destination set', (st.service || st.server || '') + ' (the stream key is set; the check cannot tell whether it is the right one)');
      else add('bad', 'No stream destination', 'In OBS: Settings → Stream: choose YouTube / Facebook / Custom and paste the stream key.');
      const rd = await window.obsReq('GetRecordDirectory').catch(() => null);
      if (rd && rd.recordDirectory) add('ok', 'Recording folder', rd.recordDirectory); else add('warn', 'Recording folder not known', 'OBS: Settings → Output → Recording path.');
    } else {
      add('info', 'Stream destination: check it in vMix', 'vMix does not share its stream settings with other programs: open Stream (cog) in vMix and check the destination and key.');
      if (SERVED) {
        const rc = await fetch('/__reccfg', { cache: 'no-store' }).then(r => r.json()).catch(() => null);
        if (rc && rc.vmixFolder) add('ok', 'vMix recording folder set', rc.vmixFolder);
        else add('warn', 'vMix recording folder not set', 'On the Recording page, tell the panel the folder vMix records into (vMix: the cog next to Record → Filename).');
      }
    }
    const recOn = x.querySelector('recording'); if (recOn && recOn.textContent === 'True') add('info', 'Already recording');
    const strOn = x.querySelector('streaming'); if (strOn && strOn.textContent === 'True') add('info', 'Already LIVE');
    add('info', 'Free space on the recording drive', 'The panel cannot see it: a 2-hour 1080p recording needs about 10–20 GB.');

    // 7. rundown
    const RD = window.PANEL_EXTRAS && PANEL_EXTRAS.RD, L = RD && RD.lists[Math.min(RD.sel || 0, RD.lists.length - 1)];
    if (!L || !L.items.length) add('warn', 'The rundown is empty', 'Plan the service on the Program Rundown page (optional).');
    else {
      const items = L.items, bad = [];
      items.forEach((it, n) => {
        if (/^(LAYOUT|MUSIC|VIDEO):/.test(it.g)) return;
        if (/^PTZ:/.test(it.g)) { if (!pc.some(c => c.id === it.g.slice(4))) bad.push((n + 1) + ': PTZ camera removed'); return; }
        if (!byId(it.g)) bad.push((n + 1) + ': ' + it.g);
      });
      add(bad.length ? 'bad' : 'ok', 'Rundown "' + L.name + '": ' + items.length + ' items' + (bad.length ? ', ' + bad.length + ' broken' : ''), bad.join(' · '));
      const vids = items.filter(it => /^VIDEO:/.test(it.g)).map(it => it.g.slice(6));
      if (vids.length && SERVED) {
        const missing = [];
        for (const p of vids) {
          const ctl = new AbortController();
          const ok = await fetch('/__file?p=' + encodeURIComponent(p), { headers: { Range: 'bytes=0-0' }, signal: ctl.signal }).then(r => { ctl.abort(); return r.ok; }).catch(() => false);
          if (!ok) missing.push(p.split(/[\\/]/).pop());
        }
        add(missing.length ? 'bad' : 'ok', missing.length ? missing.length + ' rundown video' + (missing.length === 1 ? '' : 's') + ' missing' : 'Rundown videos are on this computer', missing.join(', ') || vids.length + ' video' + (vids.length === 1 ? '' : 's'));
      }
      const needsMusic = items.some(it => /^MUSIC:/.test(it.g) || (it.v && it.v.music));
      if (needsMusic) {
        const m = ins.find(i => /^VideoList$/i.test(i.type) && /^MUSIC( - |$)/.test(i.title));
        const n = m ? m.n.querySelectorAll('list > item').length : 0;
        add(n ? 'ok' : 'bad', n ? 'Music playlist: ' + n + ' songs' : 'The rundown uses music, but the playlist is empty', n ? '' : 'Add songs on the Music page.');
      }
    }
    return R;
  }

  /* ---------- results ---------- */
  let running = false;
  const RANK = { bad: 3, warn: 2, info: 1, ok: 0 }, ICON = { ok: 'circle-check', warn: 'triangle-alert', bad: 'circle-x', info: 'info' };
  async function runAll() {
    if (running) return; running = true;
    const list = $('#rcList'); if (list) list.innerHTML = '<p class="hint">Checking…</p>';
    let R;
    try { R = await checks(); } catch (e) { R = [{ k: 'bad', t: 'The check stopped: ' + e.message, d: '' }]; }
    running = false;
    R.sort((a, b) => RANK[b.k] - RANK[a.k]);
    const worst = R.length ? R[0].k : 'ok', nb = R.filter(r => r.k === 'bad').length, nw = R.filter(r => r.k === 'warn').length;
    const btn = $('#rcBtn'); if (btn) btn.className = worst === 'info' ? 'ok' : worst;
    const box = $('#rcList'), sum = $('#rcSum'); if (!box) return;
    sum.innerHTML = `<div class="sum ${worst === 'info' ? 'ok' : worst}">${I(ICON[worst === 'info' ? 'ok' : worst], 'big')}<span>${nb ? nb + ' to fix' + (nw ? ', ' + nw + ' to look at' : '') : nw ? 'Ready, ' + nw + ' to look at' : 'Ready'}</span><span style="font-weight:500;font-size:12px;color:var(--mut);margin-left:auto">Checked ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>`;
    box.innerHTML = R.map((r, i) => `<div class="rc ${r.k}"><span class="ico">${I(ICON[r.k])}</span><span><b>${esc(r.t)}</b><span class="d">${esc(r.d)}</span></span>${r.extra ? `<button class="sb" data-i="${i}">${esc(r.extra.label)}</button>` : '<span></span>'}</div>`).join('');
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => R[+b.dataset.i].extra.fn());
    log('✔ Ready check: ' + (nb ? nb + ' to fix' : 'ready') + (nw ? ', ' + nw + ' to look at' : ''));
  }
})();
