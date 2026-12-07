/* Stream health and audio: always in the header, and an Audio page.
   Header: ● LIVE h:mm:ss and ● REC h:mm:ss, the master level (vMix), and warnings:
     - the stream stopped (it was live and is not any more)       (vMix and OBS)
     - OBS is reconnecting, or dropping frames                     (OBS only: vMix does not give these to other programs)
     - the master is muted while live / recording                  (vMix only: OBS has no master mute)
     - a watched mic is muted, or silent for N seconds, while live / recording
   Audio page: every input with sound, a live meter, mute / unmute, and "Watch" to get the mic warnings.
   vMix: everything comes from vMix's state (inputs' meterF1 / meterF2 / muted, <audio><master>, <streaming>, <recording>).
   vMix does not say for how long it has been streaming, so the LIVE time counts from when this panel first saw it live.
   OBS: GetStreamStatus / GetRecordStatus, InputVolumeMeters events (obs-bridge.js) and GetInputMute. */
(function () {
  const $ = s => document.querySelector(s);
  const OBSM = window.PANEL_ENGINE === 'obs', ENG = OBSM ? 'OBS' : 'vMix';
  const DEF = { watch: [], silence: 30 };
  let A = Object.assign({}, DEF, store.get('audio', {}));
  const save = () => {
    store.set('audio', A);
    if (SERVED) fetch('/__data/audio', { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(A) }).catch(() => {});
  };
  const QUIET = 0.003;   // about -50 dB: below this a mic counts as silent
  const dB = v => v > 0.00001 ? Math.max(-60, 20 * Math.log10(v)) : -60;
  const hms = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); };

  /* ---------- reading ---------- */
  async function readVmix() {
    const t = await fetch('http://' + $('#host').value.trim() + '/api/', { cache: 'no-store' }).then(r => r.text());
    const x = new DOMParser().parseFromString(t, 'text/xml'), root = x.documentElement;
    if (!root || root.nodeName !== 'vmix') throw new Error('not vMix');
    const kid = n => [...root.children].find(c => c.nodeName === n);
    const num = (el, a) => parseFloat(el.getAttribute(a) || '0') || 0;
    const ins = [...x.querySelectorAll('inputs > input')].filter(n => n.hasAttribute('meterF1')).map(n => ({
      key: n.getAttribute('key'), title: n.getAttribute('title') || '', type: n.getAttribute('type') || '',
      muted: n.getAttribute('muted') === 'True', level: Math.max(num(n, 'meterF1'), num(n, 'meterF2')),
      onMaster: /M/.test(n.getAttribute('audiobusses') || 'M') }));
    const au = kid('audio'), m = au && [...au.children].find(c => c.nodeName === 'master');
    const rec = kid('recording');
    return { ins, master: m ? { muted: m.getAttribute('muted') === 'True', level: Math.max(num(m, 'meterF1'), num(m, 'meterF2')) } : null,
      live: (kid('streaming') || {}).textContent === 'True', rec: !!rec && rec.textContent === 'True', recSecs: rec ? +(rec.getAttribute('duration') || 0) : 0 };
  }
  let obsMutes = {}, obsMuteT = 0;
  async function readObs() {
    const q = (t, d) => window.obsReq ? window.obsReq(t, d).catch(() => null) : Promise.resolve(null);
    const [ss, rs] = await Promise.all([q('GetStreamStatus'), q('GetRecordStatus')]);
    if (!ss && !rs) throw new Error('OBS not reachable');
    const M = window.__obsMeters, fresh = M && Date.now() - M.t < 2500 ? M.inputs : [];
    // mutes change rarely: read them every 3 s
    if (Date.now() - obsMuteT > 3000) {
      obsMuteT = Date.now(); const m2 = {};
      await Promise.all(fresh.map(async i => { const r = await q('GetInputMute', { inputName: i.inputName }); if (r) m2[i.inputName] = !!r.inputMuted; }));
      obsMutes = m2;
    }
    const ins = fresh.map(i => ({ key: i.inputName, title: i.inputName, type: 'OBS',
      muted: !!obsMutes[i.inputName], level: Math.max(0, ...(i.inputLevelsMul || []).map(ch => ch[1] || 0)), onMaster: true }));
    return { ins, master: null, live: !!(ss && ss.outputActive), liveSecs: ss ? (ss.outputDuration || 0) / 1000 : 0,
      reconnecting: !!(ss && ss.outputReconnecting), skipped: ss ? ss.outputSkippedFrames || 0 : 0, total: ss ? ss.outputTotalFrames || 0 : 0,
      rec: !!(rs && rs.outputActive), recSecs: rs ? (rs.outputDuration || 0) / 1000 : 0 };
  }
  const read = () => OBSM ? readObs() : readVmix();

  /* ---------- watching ---------- */
  let S = null, failN = 0, wasLive = null, wasOn = false, stoppedAt = 0, dismissed = 0;
  const lastSound = {}, frames = [];
  const watched = i => A.watch.includes(i.title);
  function warnings() {
    const w = [];
    if (!S) return w;
    const on = S.live || S.rec;
    if (stoppedAt && stoppedAt > dismissed && !S.live) w.push(['bad', 'Stream stopped at ' + new Date(stoppedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'stop']);
    if (S.reconnecting) w.push(['bad', 'OBS is reconnecting the stream']);
    if (OBSM && S.live && frames.length > 1) {
      const a = frames[0], b = frames[frames.length - 1], dt = b.total - a.total;
      if (dt > 30) { const pct = (b.skipped - a.skipped) / dt * 100; if (pct >= 1) w.push(['warn', 'Dropping frames: ' + pct.toFixed(1) + '% (internet too slow?)']); }
    }
    if (on && S.master && S.master.muted) w.push(['bad', 'MASTER audio is MUTED']);
    if (on) S.ins.filter(watched).forEach(i => {
      if (i.muted) w.push(['bad', i.title + ' is MUTED']);
      else if (Date.now() - (lastSound[i.title] || Date.now()) > A.silence * 1000) w.push(['warn', i.title + ': no sound for ' + Math.round((Date.now() - lastSound[i.title]) / 1000) + ' s']);
    });
    return w;
  }
  async function tick() {
    try { S = await read(); failN = 0; } catch (e) { failN++; if (failN > 3) S = null; }
    if (S) {
      const now = Date.now();
      // going live / starting to record: the silence count starts now
      const onNow = S.live || S.rec;
      S.ins.forEach(i => { if (i.level > QUIET || lastSound[i.title] == null || i.muted || (onNow && !wasOn)) lastSound[i.title] = now; });
      wasOn = onNow;
      // LIVE time: OBS says it; vMix does not, so count from when the panel first saw it live (kept across reloads)
      if (!OBSM) {
        let since = store.get('liveSince', 0);
        if (S.live && !since) { since = now; store.set('liveSince', since); }
        if (!S.live && since) store.set('liveSince', 0);
        S.liveSecs = S.live ? (now - since) / 1000 : 0;
      }
      if (wasLive === true && !S.live) stoppedAt = now;
      if (S.live) stoppedAt = 0;
      wasLive = S.live;
      if (OBSM) { if (S.live) { frames.push({ t: now, skipped: S.skipped, total: S.total }); while (frames.length && now - frames[0].t > 15000) frames.shift(); } else frames.length = 0; }
    }
    drawHeader();
    if (document.getElementById('auPage')) drawPage();
    setTimeout(tick, document.getElementById('auPage') ? 250 : 1000);
  }

  /* ---------- header ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style>
  #hstat { display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:flex-end; min-width:0; }
  #hstat .pill { font-size:11px; font-weight:800; letter-spacing:.06em; padding:4px 8px; border-radius:3px; background:rgba(255,255,255,.07); color:#999; white-space:nowrap; }
  #hstat .pill.live { background:#c4161c; color:#fff; } #hstat .pill.rec { background:#7a1214; color:#fff; }
  #hwarn { position:fixed; right:14px; z-index:55; display:flex; flex-direction:column; align-items:flex-end; gap:6px; pointer-events:none; max-width:min(460px,90vw); }
  #hwarn .w { pointer-events:auto; font-size:13px; font-weight:700; padding:8px 12px; border-radius:4px; box-shadow:0 4px 14px rgba(0,0,0,.45); }
  #hwarn .w.bad { background:#e5484d; color:#fff; animation:hblink 1s steps(2) infinite; } #hwarn .w.warn { background:#f0aa28; color:#111; }
  #hwarn .w button { background:none; border:0; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 10px; font-size:13px; }
  #hstat .mm { width:60px; height:8px; background:rgba(255,255,255,.1); position:relative; border-radius:2px; overflow:hidden; } #hstat .mm i { position:absolute; left:0; top:0; bottom:0; background:#3ecf6e; }
  #hstat .mm.muted i { background:#e5484d; }
  @keyframes hblink { 50% { opacity:.55; } }
  #auPage .ar { display:grid; grid-template-columns:1.4fr 2fr 70px 92px 80px; gap:10px; align-items:center; padding:7px 0; border-bottom:1px solid var(--line); font-size:13px; }
  #auPage .ar.h { font-size:10px; letter-spacing:.12em; color:var(--mut); text-transform:uppercase; }
  #auPage .met { height:14px; background:rgba(255,255,255,.08); position:relative; border-radius:2px; overflow:hidden; }
  #auPage .met i { position:absolute; left:0; top:0; bottom:0; background:linear-gradient(90deg,#3ecf6e 0 70%,#f0aa28 70% 88%,#e5484d 88%); background-size:var(--w,300px) 100%; }
  #auPage .ar.mut .met i { filter:grayscale(1) opacity(.5); }
  #auPage .ar .db { font-variant-numeric:tabular-nums; color:var(--mut); font-size:12px; }
  #auPage .mb.on { background:#e5484d; color:#fff; border-color:#e5484d; }
  @media (max-width:900px) { #auPage .ar { grid-template-columns:1fr 1fr 60px; } #auPage .ar .db, #auPage .ar.h .db { display:none; } }
  </style>`);
  const conn = document.querySelector('header .conn');
  if (conn) conn.insertAdjacentHTML('beforebegin', '<div id="hstat"></div>');
  // warnings: a stack just under the header on the right, over the page, so they are seen and never squeezed
  document.body.insertAdjacentHTML('beforeend', '<div id="hwarn"></div>');
  const placeWarn = () => { const h = document.querySelector('header'), w = document.getElementById('hwarn'); if (h && w) w.style.top = (h.getBoundingClientRect().bottom + 8) + 'px'; };
  window.addEventListener('resize', placeWarn); setTimeout(placeWarn, 0);
  let hSig = '';
  function drawHeader() {
    const el = document.getElementById('hstat'), wb = document.getElementById('hwarn'); if (!el || !wb) return;
    if (!S) { if (hSig !== 'x') { hSig = 'x'; el.innerHTML = ''; wb.innerHTML = ''; } return; }
    const w = warnings();
    const sig = JSON.stringify([S.live, Math.floor(S.liveSecs || 0), S.rec, Math.floor(S.recSecs || 0), w, S.master && S.master.muted, S.master && Math.round(dB(S.master.level))]);
    if (sig === hSig) return; hSig = sig;
    placeWarn();
    wb.innerHTML = w.map(([k, t, x]) => `<div class="w ${k}">⚠ ${esc(t)}${x ? '<button data-x="' + x + '" title="Hide this warning">✕</button>' : ''}</div>`).join('');
    el.innerHTML = (S.master ? `<span class="mm ${S.master.muted ? 'muted' : ''}" title="Master audio${S.master.muted ? ' (MUTED)' : ''}"><i style="width:${((dB(S.master.level) + 60) / 60 * 100).toFixed(0)}%"></i></span>` : '')
      + `<span class="pill ${S.live ? 'live' : ''}">${S.live ? (window.ic ? ic('radio') : '●') + ' LIVE ' + hms(S.liveSecs) : 'OFF AIR'}</span>`
      + (S.rec ? `<span class="pill rec">${window.ic ? ic('circle-dot') : '●'} REC ${hms(S.recSecs)}</span>` : '');
    wb.querySelectorAll('[data-x=stop]').forEach(b => b.onclick = () => { dismissed = Date.now(); hSig = ''; drawHeader(); });
  }

  /* ---------- Audio page ---------- */
  const after = $('#navREC');
  if (after) after.insertAdjacentHTML('afterend', '<button id="navAU">🔊 Audio</button>');
  const navBtn = $('#navAU');
  if (navBtn) navBtn.onclick = () => {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); navBtn.classList.add('on');
    const main = document.querySelector('main'); setTimeout(() => main.classList.add('wide'), 0);
    page();
  };
  function page() {
    $('#form').innerHTML = `<div class="card" id="auPage"><h2>Audio</h2>
      <p class="hint">Every ${ENG} input with sound, with its live level. Tick <b>Watch</b> on the microphones: while you are live or recording, the top bar warns you when a watched mic is <b>muted</b> or has had <b>no sound</b> for the time below${OBSM ? '' : ', and when the <b>master</b> is muted'}.</p>
      <div class="bar"><label style="margin:0;display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px;font-weight:600">Warn after <input type="text" id="auSil" value="${A.silence}" style="width:56px"> seconds of no sound</label></div>
      <div id="auMaster"></div>
      <div class="ar h"><span>Input</span><span>Level</span><span class="db">dB</span><span></span><span>Watch</span></div>
      <div id="auList"><p class="hint">Reading ${ENG}…</p></div>
      <p class="hint" style="font-size:12px;margin-top:12px">${OBSM ? 'OBS sends its meters to the panel about 20 times a second; mute / unmute here is the same as the speaker icon in OBS.' : 'Mute / unmute here is the same as the M button under the input in vMix. Inputs that are not sent to the master (no "M" bus) are marked.'}</p></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#auSil').onchange = e => { A.silence = Math.max(5, Math.min(600, parseInt(e.target.value, 10) || 30)); e.target.value = A.silence; save(); };
    listSig = ''; drawPage();
  }
  let listSig = '';
  async function setMute(i, mute) {
    if (OBSM) { if (window.obsReq) await window.obsReq('SetInputMute', { inputName: i.key, inputMuted: mute }).catch(e => UI.toast(e.message, 'warning')); obsMuteT = 0; }
    else await api(mute ? 'AudioOff' : 'AudioOn', { Input: i.key });
    log('✔ ' + i.title + (mute ? ' muted' : ' unmuted'));
  }
  function drawPage() {
    const box = document.getElementById('auList'); if (!box) return;
    if (!S) { box.innerHTML = `<p class="hint">Could not read ${ENG}. Check the dot at the top right.</p>`; listSig = ''; return; }
    const mb = document.getElementById('auMaster');
    if (mb) mb.innerHTML = S.master ? `<div class="ar ${S.master.muted ? 'mut' : ''}" style="border-bottom:2px solid var(--line)"><b>MASTER</b><div class="met"><i style="width:${((dB(S.master.level) + 60) / 60 * 100).toFixed(1)}%"></i></div><span class="db">${dB(S.master.level).toFixed(0)}</span><button class="sb mb ${S.master.muted ? 'on' : ''}" id="auMM">${S.master.muted ? 'MUTED' : 'Mute'}</button><span></span></div>` : '';
    if ($('#auMM')) $('#auMM').onclick = () => api(S.master.muted ? 'MasterAudioON' : 'MasterAudioOFF');
    const sig = S.ins.map(i => i.key + i.title + i.muted + i.onMaster + watched(i)).join('|');
    if (sig !== listSig) {
      listSig = sig;
      box.innerHTML = S.ins.length ? S.ins.map((i, n) => `<div class="ar ${i.muted ? 'mut' : ''}" data-n="${n}"><span><b>${esc(i.title)}</b>${i.onMaster ? '' : ' <i style="font-size:11px;color:var(--mut)">(not on master)</i>'}</span>
        <div class="met"><i></i></div><span class="db"></span>
        <button class="sb mb ${i.muted ? 'on' : ''}" data-m>${i.muted ? 'MUTED' : 'Mute'}</button>
        <label style="margin:0;display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-size:12px"><input type="checkbox" data-w style="width:auto" ${watched(i) ? 'checked' : ''}> Watch</label></div>`).join('')
        : `<p class="hint">No inputs with sound in ${ENG} yet.</p>`;
      box.querySelectorAll('.ar').forEach(r => {
        const i = S.ins[+r.dataset.n];
        r.querySelector('[data-m]').onclick = () => setMute(i, !i.muted);
        r.querySelector('[data-w]').onchange = e => { A.watch = A.watch.filter(t => t !== i.title); if (e.target.checked) A.watch.push(i.title); lastSound[i.title] = Date.now(); save(); listSig = ''; hSig = ''; };
      });
    }
    box.querySelectorAll('.ar').forEach(r => { const i = S.ins[+r.dataset.n]; if (!i) return; const d = dB(i.level), m = r.querySelector('.met');
      m.style.setProperty('--w', m.clientWidth + 'px'); r.querySelector('.met i').style.width = ((d + 60) / 60 * 100).toFixed(1) + '%'; r.querySelector('.db').textContent = d <= -60 ? '–∞' : d.toFixed(0); });
  }

  // for the Ready check
  window.STATUS = { get S() { return S; }, get A() { return A; }, QUIET, dB, read };

  /* ---------- start ---------- */
  (async () => {
    if (SERVED) { try { const r = await fetch('/__data/audio', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (d && Array.isArray(d.watch)) { A = Object.assign({}, DEF, d); store.set('audio', A); } } } catch (e) {} }
    tick();
  })();
})();
