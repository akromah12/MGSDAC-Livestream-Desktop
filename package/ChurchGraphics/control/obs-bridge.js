/* OBS bridge: lets the Control Panel run OBS Studio instead of vMix. Switch at the top right: vMix | OBS.
   The panel keeps speaking vMix's Web API; in OBS mode this file answers those calls through OBS WebSocket (built
   into OBS 28+, port 4455; the panel server hands over the password from OBS's settings on this PC). Nothing else
   in the panel changes, so the Program Rundown, layouts, videos, music, presentations, highlights and recording work
   the same in both apps. How the vMix ideas map onto the OBS setup made by Tools > Set up OBS scenes:
     vMix input          = an OBS scene (its picture is the source "<name> [src]" inside it); key = scene UUID
     Preview / Program   = OBS studio mode (Fade / Cut / Stinger transitions)
     Overlay channels    = the scene "OVERLAYS", nested on top of every scene; a channel shows that input's source there
     LAYOUT layers 1-3   = sources placed in the LAYOUT scene at the exact window size
     MUSIC playlist      = a media source inside OVERLAYS (always heard) with the playlist kept here
     PowerPoint          = the slides exported to pictures (the panel server asks PowerPoint), shown one at a time
     Videos              = media sources that play while on air and pause off air (like vMix Auto Play / Auto Pause)
     Recording           = OBS recording, into the folder set on the Recording page
   OBS has one program output: in-house screens use OBS projectors (full screen on another monitor). */
(function () {
  const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const qEngine = new URLSearchParams(location.search).get('engine');   // ?engine=obs / ?engine=vmix (bookmarks, manual screenshots)
  if (qEngine === 'obs' || qEngine === 'vmix') LS.set('engine', qEngine);
  const ENGINE = LS.get('engine', 'vmix'), OBS = ENGINE === 'obs';
  window.PANEL_ENGINE = ENGINE;
  let authFail = false;   // OBS closed the link with 4009: its password differs from its settings file (restart OBS)
  let realFetch = window.fetch.bind(window);
  // iPad / phone: the panel is opened from the PC's network address. vMix commands then go through the PC's panel
  // server (/__vmix), OBS is reached at the PC's address, and an expired PIN brings back the PIN screen.
  const REMOTE = /^https?:$/.test(location.protocol) && !/^(127\.0\.0\.1|localhost|\[::1\])$/i.test(location.hostname);
  window.PANEL_REMOTE = REMOTE;
  const isApiUrl = u => /^https?:\/\/[^/]+\/api\/?(\?|$)/i.test(u);
  if (REMOTE) {
    const f0 = realFetch;
    realFetch = (i, n) => f0(i, n).then(r => { if (r.status === 401) location.reload(); return r; });
    window.fetch = (input, init) => {
      const u = typeof input === 'string' ? input : (input && input.url) || '';
      if (!isApiUrl(u)) return realFetch(input, init);
      const x = new URL(u);
      return realFetch('/__vmix?h=' + encodeURIComponent(x.host) + (x.search.length > 1 ? '&' + x.search.slice(1) : ''), { cache: 'no-store' })
        .then(r => r.status === 502 ? Promise.reject(new TypeError('vMix not reachable from the PC')) : r);
    };
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const OV_SCENE = 'OVERLAYS', SRC = n => n + ' [src]';

  /* ---------- header switch ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const host = document.getElementById('host'); if (!host) return;
    const sel = document.createElement('select'); sel.id = 'engine'; sel.title = 'Which app the panel controls';
    sel.style.cssText = 'width:auto;padding:6px 8px;font-size:13px;font-weight:700';
    sel.innerHTML = '<option value="vmix">vMix</option><option value="obs">OBS</option>'; sel.value = ENGINE;
    sel.onchange = () => { LS.set('engine', sel.value); location.reload(); };
    host.parentNode.insertBefore(sel, host);
    if (OBS) {
      host.style.display = 'none';
      const t = document.getElementById('connTxt');
      new MutationObserver(() => {
        let s = t.textContent.replace(/vMix/g, 'OBS');
        if (authFail && /not reachable/.test(s)) s = 'OBS refused the password: paste OBS\'s password when asked';
        if (s !== t.textContent) t.textContent = s;
      }).observe(t, { childList: true, characterData: true, subtree: true });
    }
    wordSwap();
  });

  /* ---------- the panel's words follow the switch ----------
     OBS mode: every "vMix" on the page reads "OBS" ("vMix / OBS" reads "OBS").
     vMix mode: "vMix / OBS" reads "vMix" and any other "OBS" reads "vMix".
     Text, tooltips and placeholders everywhere (pages, dialogs, log, header) are changed as they appear; typed
     values, code and the vMix | OBS switch itself are left alone. */
  function wordSwap() {
    const both = /vMix\s*(?:\/|or)\s*OBS|OBS\s*(?:\/|or)\s*vMix/g;
    const swap = OBS ? s => s.replace(both, 'OBS').replace(/vMix/g, 'OBS') : s => s.replace(both, 'vMix').replace(/\bOBS\b/g, 'vMix');
    const has = OBS ? /vMix/ : /OBS/;
    const skip = el => !el || el.closest('#engine, script, style, textarea, code, [data-noswap]');
    const text = n => { if (has.test(n.nodeValue) && !skip(n.parentElement)) { const v = swap(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; } };
    const attrs = el => { if (skip(el)) return; for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v && has.test(v)) el.setAttribute(a, swap(v)); } };
    const fix = root => {
      if (root.nodeType === 3) return text(root);
      if (root.nodeType !== 1) return;
      attrs(root);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? text(n) : attrs(n);
    };
    fix(document.body); if (has.test(document.title)) document.title = swap(document.title);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attrs(m.target); else m.addedNodes.forEach(fix); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
  }
  if (!OBS) return;

  /* ---------- OBS WebSocket ---------- */
  let ws = null, ready = null, seq = 0, pwIdx = 0, asking = false; const pending = {};
  // OBS sometimes runs with a password that is not the one in its settings file: ask once, keep it on the PC
  async function askPassword() {
    if (asking || !window.UI) return; asking = true;
    try {
      const v = await UI.prompt('OBS refused the password. In OBS open Tools > WebSocket Server Settings > Show Connect Info, copy the Server Password and paste it here.', '');
      if (v) { await realFetch('/__obspw', { method: 'POST', headers: { 'X-Panel': '1' }, body: v.trim() }); pwIdx = 0; authFail = false; UI.toast('OBS password saved on this PC'); }
    } finally { asking = false; }
  }
  const b64sha = async s => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  function connect() {
    if (ready) return ready;
    ready = new Promise(async (resolve, reject) => {
      let cfg = { port: 4455, password: '' };
      try { cfg = await realFetch('/__obs', { cache: 'no-store' }).then(r => r.json()); } catch (e) {}
      wantCollection = cfg.collection || ''; obsOS = cfg.os || 'windows'; canSetup = !!cfg.canSetup;
      let sock; try { sock = new WebSocket(REMOTE ? 'ws://' + location.host + '/__obsws' : 'ws://127.0.0.1:' + (cfg.port || 4455)); } catch (e) { ready = null; reject(e); return; }
      // passwords to try: the one typed in the panel (kept on the PC), then the one in OBS's settings file
      const pws = Array.isArray(cfg.passwords) && cfg.passwords.length ? cfg.passwords : typeof cfg.passwords === 'string' && cfg.passwords ? [cfg.passwords] : [cfg.password || ''];
      // iPad / phone: the PC signs the login (the device never gets the password; plain-http pages cannot hash anyway)
      const viaPC = REMOTE || !(window.crypto && crypto.subtle);
      if (viaPC) pws.length = Math.max(1, +cfg.passwordCount || 1);
      const pw = pws[pwIdx % pws.length], idx = pwIdx;
      const authFor = async a => viaPC
        ? (await realFetch('/__obsauth?s=' + encodeURIComponent(a.salt) + '&c=' + encodeURIComponent(a.challenge) + '&i=' + idx, { cache: 'no-store' }).then(r => r.json())).auth
        : b64sha(await b64sha((pw || '') + a.salt) + a.challenge);
      const fail = e => { ready = null; ws = null; reject(e || new Error('OBS not reachable')); };
      sock.onerror = () => fail(); sock.onclose = e => {
        if (e.code === 4009) { pwIdx++; if (pwIdx >= pws.length) { pwIdx = 0; authFail = true; askPassword(); } fail(new Error('OBS refused the password')); }
        ws = null; ready = null; Object.values(pending).forEach(p => p.reject(new Error('OBS closed'))); };
      sock.onmessage = async ev => {
        const m = JSON.parse(ev.data);
        if (m.op === 0) {
          // 65536 = InputVolumeMeters (about 20 a second), for the audio meters and mic warnings (status.js)
          const d = { rpcVersion: 1, eventSubscriptions: 4 | 8 | 16 | 64 | 128 | 256 | 65536 };
          if (m.d.authentication) d.authentication = await authFor(m.d.authentication);
          sock.send(JSON.stringify({ op: 1, d }));
        } else if (m.op === 2) { authFail = false; ws = sock; resolve(sock); onConnect(); }
        else if (m.op === 7) { const p = pending[m.d.requestId]; if (!p) return; delete pending[m.d.requestId]; if (m.d.requestStatus.result) p.resolve(m.d.responseData || {}); else p.reject(new Error(m.d.requestStatus.comment || ('OBS error ' + m.d.requestStatus.code))); }
        else if (m.op === 5 && m.d.eventType === 'InputVolumeMeters') window.__obsMeters = { t: Date.now(), inputs: (m.d.eventData || {}).inputs || [] };
        else if (m.op === 5) onEvent(m.d.eventType, m.d.eventData || {});
      };
      setTimeout(() => { if (!ws) { try { sock.close(); } catch (e) {} fail(new Error('OBS did not answer')); } }, REMOTE ? 9000 : 4000);
    });
    return ready;
  }
  async function req(type, data) {
    await connect();
    const id = String(++seq);
    return new Promise((resolve, reject) => { pending[id] = { resolve, reject }; ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data || {} } })); setTimeout(() => { if (pending[id]) { delete pending[id]; reject(new Error(type + ' timed out')); } }, 8000); });
  }
  const tryReq = (t, d) => req(t, d).catch(() => null);
  window.obsReq = req; window.obsInval = sc => inval(sc);   // used by the camera multiview (monitors, its own scene)

  /* ---------- model: scenes as vMix inputs ---------- */
  // camera sources: Windows DirectShow, Mac AVFoundation (old and new kinds, incl. "Capture Card Device"), NDI, DeckLink, Linux V4L2
  const CAM_KIND = /^(dshow_input|av_capture_input(_v2)?|macos-avcapture(-fast)?|ndi_source|decklink-input|v4l2_input)$/;
  let M = null, dirty = true; const itemCache = {};
  const inval = sc => { dirty = true; if (sc) delete itemCache[sc]; else Object.keys(itemCache).forEach(k => delete itemCache[k]); };
  async function items(scene) { if (!itemCache[scene]) itemCache[scene] = (await req('GetSceneItemList', { sceneName: scene })).sceneItems || []; return itemCache[scene]; }
  async function model() {
    if (M && !dirty && Date.now() - M.t < 4000) return M;
    const sl = await req('GetSceneList');
    const order = LS.get('obsOrder', []);
    let scenes = (sl.scenes || []).filter(s => s.sceneName !== OV_SCENE).sort((a, b) => b.sceneIndex - a.sceneIndex);
    scenes.sort((a, b) => { const ia = order.indexOf(a.sceneUuid), ib = order.indexOf(b.sceneUuid); return (ia < 0 ? 1e6 + scenes.indexOf(a) : ia) - (ib < 0 ? 1e6 + scenes.indexOf(b) : ib); });
    const list = [];
    for (const s of scenes) {
      const its = await items(s.sceneName);
      // the scene's picture: for a camera scene the top visible camera (what OBS shows, e.g. a camera added on top of
      // an empty "CAM 1 [src]"), otherwise the first source as made by Set up OBS
      const srcs = its.filter(i => i.sourceName !== OV_SCENE && i.inputKind);
      const cam = srcs.filter(i => i.sceneItemEnabled && CAM_KIND.test(i.inputKind)).sort((a, b) => b.sceneItemIndex - a.sceneItemIndex)[0];
      const main = cam || srcs.sort((a, b) => a.sceneItemIndex - b.sceneItemIndex)[0] || null;
      list.push({ name: s.sceneName, uuid: s.sceneUuid, main: main ? main.sourceName : null, kind: main ? main.inputKind : 'scene' });
    }
    list.forEach((x, i) => x.num = i + 1);
    M = { t: Date.now(), list, program: sl.currentProgramSceneName, preview: sl.currentPreviewSceneName };
    dirty = false; return M;
  }
  function find(m, v) {
    if (v == null || v === '') return null; v = String(v);
    return m.list.find(x => x.uuid === v) || (/^\d+$/.test(v) ? m.list[+v - 1] : null) || m.list.find(x => x.name === v) || m.list.find(x => x.name.toLowerCase() === v.toLowerCase()) || m.list.find(x => shortOf(x) === v) || null;
  }
  const listOf = x => LS.get('obsList:' + x.uuid, null), pptOf = x => LS.get('obsPpt:' + x.uuid, null);
  const songName = p => String(p || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  function typeOf(x) {
    if (pptOf(x)) return 'PowerPoint';
    if (x.kind === 'ffmpeg_source') return (listOf(x) || x.name === 'MUSIC') ? 'VideoList' : 'Video';
    return ({ browser_source: 'Browser', image_source: 'Image', color_source_v3: 'Colour', color_source: 'Colour', dshow_input: 'Capture', av_capture_input: 'Capture', av_capture_input_v2: 'Capture', 'macos-avcapture': 'Capture', 'macos-avcapture-fast': 'Capture', 'decklink-input': 'Capture', v4l2_input: 'Capture', ndi_source: 'NDI', window_capture: 'DesktopCapture', monitor_capture: 'DesktopCapture', game_capture: 'DesktopCapture', vlc_source: 'VideoList', wasapi_input_capture: 'Audio', text_gdiplus_v3: 'Title' })[x.kind] || 'Scene';
  }
  const shortOf = x => pptOf(x) ? x.name : (listOf(x) || x.name === 'MUSIC') && x.kind === 'ffmpeg_source' ? x.name : x.name;
  const xe = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let collection = '';
  async function stateXML() {
    const m = await model();
    const rec = await tryReq('GetRecordStatus') || {};
    const ov = LS.get('obsOv', {});
    let ins = '';
    for (const x of m.list) {
      const t = typeOf(x); let title = x.name, extra = '', inner = '';
      const vol = LS.get('obsVol:' + x.uuid, 100);
      let state = 'Paused', pos = 0, dur = 0, muted = false;
      if (t === 'Video' || t === 'VideoList') {
        const s = await tryReq('GetMediaInputStatus', { inputName: x.main }) || {};
        state = s.mediaState === 'OBS_MEDIA_STATE_PLAYING' ? 'Running' : 'Paused'; pos = Math.round(s.mediaCursor || 0); dur = Math.round(s.mediaDuration || 0);
        muted = !!((await tryReq('GetInputMute', { inputName: x.main })) || {}).inputMuted;
      }
      if (t === 'VideoList') {
        const L = listOf(x) || { items: [], sel: 1 };
        if (L.items.length) title = x.name + ' - ' + songName(L.items[(L.sel || 1) - 1]);
        extra = ` selectedIndex="${L.sel || 1}"`;
        inner = '<list>' + L.items.map((p, i) => `<item${i + 1 === (L.sel || 1) ? ' selected="true"' : ''}>${xe(p)}</item>`).join('') + '</list>';
        if (L.loop) extra += ' loopList="True"';
      }
      if (t === 'PowerPoint') { const P = pptOf(x); title = x.name + ' - Slide' + P.sel; extra = ` selectedIndex="${P.sel}"`; dur = P.count - 1; state = 'Running'; }
      const loop = LS.get('obsLoop:' + x.uuid, false) || (t === 'VideoList' && (listOf(x) || {}).loop);
      ins += `<input key="${x.uuid}" number="${x.num}" type="${t}" title="${xe(title)}" shortTitle="${xe(shortOf(x))}" state="${state}" position="${pos}" duration="${dur}" loop="${loop ? 'True' : 'False'}" muted="${muted ? 'True' : 'False'}" volume="${(Math.pow(vol / 100, 4) * 100).toFixed(2)}" balance="0" solo="False" audiobusses="M"${extra}>${xe(title)}${inner}</input>`;
    }
    const num = n => { const x = m.list.find(y => y.name === n); return x ? x.num : 0; };
    let ovs = ''; for (let c = 1; c <= 8; c++) { const x = ov[c] ? m.list.find(y => y.uuid === ov[c]) : null; ovs += `<overlay number="${c}">${x ? x.num : ''}</overlay>`; }
    return `<vmix><version>OBS</version><edition>OBS Studio</edition><preset>${xe(collection)}</preset><inputs>${ins}</inputs><overlays>${ovs}</overlays><preview>${num(m.preview)}</preview><active>${num(m.program)}</active><fadeToBlack>False</fadeToBlack><transitions></transitions><recording duration="${Math.round((rec.outputDuration || 0) / 1000)}">${rec.outputActive ? 'True' : 'False'}</recording><external>False</external><streaming>False</streaming><playList>False</playList><multiCorder>False</multiCorder><fullscreen>False</fullscreen><audio></audio></vmix>`;
  }

  /* ---------- helpers ---------- */
  // OBS opens local pages as http://absolute/<path>. Lyrics pages talk to LyricDisplay on 127.0.0.1:4000, which OBS's
  // browser only allows from a page on this PC's own address, so those load through this panel's server instead.
  // The hall's slides (FS - Presentation) come from the In House app the same way.
  const LYRICS = /Hymn%20Lyrics|Hymn Lyrics|Lyrics%20Band|Lyrics Band|FS(%20| )-(%20| )Presentation/i;
  const panelBase = () => 'http://127.0.0.1:' + (location.port || '80') + '/';
  const toObsUrl = u => {
    u = String(u); if (!/^file:\/\/\//i.test(u)) return u;
    const ov = u.search(/\/overlays\//i);
    // lyrics pages always, and on a Mac every page (OBS for Mac cannot open http://absolute/ pages with settings)
    if ((LYRICS.test(u) || obsOS === 'mac') && ov > 0 && /^https?:$/.test(location.protocol)) return panelBase() + u.slice(ov + 1);
    return 'http://absolute/' + u.slice(8);
  };
  // refresh lyrics pages that point at the panel server (they fail to load if OBS started before the panel)
  async function refreshLyrics() {
    const r = await tryReq('GetInputList', { inputKind: 'browser_source' }); if (!r) return;
    for (const i of r.inputs) {
      const s = await tryReq('GetInputSettings', { inputName: i.inputName }); const url = s && s.inputSettings && s.inputSettings.url || '';
      if (/^http:\/\/absolute\//i.test(url) && LYRICS.test(url) && /^https?:$/.test(location.protocol)) {
        const ov = url.search(/\/overlays\//i); if (ov > 0) await tryReq('SetInputSettings', { inputName: i.inputName, inputSettings: { url: panelBase() + url.slice(ov + 1) } });
      } else if (url.startsWith(panelBase())) await tryReq('PressInputPropertiesButton', { inputName: i.inputName, propertyName: 'refreshnocache' });
    }
  }
  async function sceneItemOf(scene, source) { return (await items(scene)).find(i => i.sourceName === source) || null; }
  async function addItem(scene, source, enabled) {
    const r = await req('CreateSceneItem', { sceneName: scene, sourceName: source, sceneItemEnabled: enabled !== false });
    inval(scene);
    await tryReq('SetSceneItemTransform', { sceneName: scene, sceneItemId: r.sceneItemId, sceneItemTransform: { positionX: 0, positionY: 0, alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsWidth: 1920, boundsHeight: 1080, boundsAlignment: 0 } });
    return r.sceneItemId;
  }
  async function overlaysOnTop(scene) {
    const its = await items(scene), o = its.find(i => i.sourceName === OV_SCENE);
    if (o && o.sceneItemIndex !== its.length - 1) { await tryReq('SetSceneItemIndex', { sceneName: scene, sceneItemId: o.sceneItemId, sceneItemIndex: its.length - 1 }); inval(scene); }
  }
  async function transition(name, ms) {
    const r = await tryReq('GetSceneTransitionList') || {};
    const have = (r.transitions || []).map(t => t.transitionName);
    // OBS set up by an older app has "Stinger" (= Stinger 1); a missing stinger plays a Fade and says so
    const alt = name === 'Stinger 1' && have.includes('Stinger') ? 'Stinger' : null;
    const t = have.includes(name) ? name : alt || (have.includes('Fade') ? 'Fade' : r.currentSceneTransitionName);
    if (/^Stinger/.test(name) && t !== name && t !== alt && window.UI) UI.toast('OBS has no "' + name + '" transition: played a Fade. Press "Set up OBS" again, or add it in OBS (Scene Transitions → +).', 'warning');
    if (t && t !== r.currentSceneTransitionName) await tryReq('SetCurrentSceneTransition', { transitionName: t });
    if (ms && t !== 'Cut' && !/^Stinger/.test(t)) await tryReq('SetCurrentSceneTransitionDuration', { transitionDuration: Math.max(50, Math.min(20000, +ms)) });
  }
  async function take(x, kind, ms) {
    if (!x) throw new Error('no such input');
    await tryReq('SetStudioModeEnabled', { studioModeEnabled: true });
    if (kind === 'Cut') { await transition('Cut'); await req('SetCurrentProgramScene', { sceneName: x.name }); await transition('Fade'); }
    else { await req('SetCurrentPreviewScene', { sceneName: x.name }); const sting = /^Stinger/.test(kind); await transition(sting ? kind : 'Fade', ms || 1000); await req('TriggerStudioModeTransition'); if (sting) setTimeout(() => transition('Fade'), 4500); }
    dirty = true; setTimeout(autoPlay, 300);
  }
  // vMix-style Auto Play / Auto Pause for videos: play while visible in the program scene (directly or as a layout layer)
  async function autoPlay() {
    try {
      const m = await model(); const prog = m.program; if (!prog) return;
      const vis = new Set();
      const walk = async (sc, depth) => { for (const i of await items(sc)) { if (!i.sceneItemEnabled) continue; if (i.inputKind) vis.add(i.sourceName); else if (i.sourceName !== OV_SCENE && depth < 2) await walk(i.sourceName, depth + 1); } };
      await walk(prog, 0);
      for (const x of m.list) {
        if (x.kind !== 'ffmpeg_source' || typeOf(x) !== 'Video' || !LS.get('obsAuto:' + x.uuid, true)) continue;
        const s = await tryReq('GetMediaInputStatus', { inputName: x.main }) || {};
        const playing = s.mediaState === 'OBS_MEDIA_STATE_PLAYING';
        if (vis.has(x.main) && !playing) await tryReq('TriggerMediaInputAction', { inputName: x.main, mediaAction: s.mediaState === 'OBS_MEDIA_STATE_ENDED' ? 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' : 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PLAY' });
        else if (!vis.has(x.main) && playing) await tryReq('TriggerMediaInputAction', { inputName: x.main, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PAUSE' });
      }
    } catch (e) {}
  }
  const media = (src, a) => req('TriggerMediaInputAction', { inputName: src, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + a });
  const setVol = (x, v) => { LS.set('obsVol:' + x.uuid, v); return tryReq('SetInputVolume', { inputName: x.main, inputVolumeMul: Math.pow(Math.max(0, Math.min(100, v)) / 100, 3) }); };
  const fades = {};
  async function fadeVol(x, to, ms) {
    clearInterval(fades[x.uuid]); const from = LS.get('obsVol:' + x.uuid, 100), t0 = Date.now();
    await new Promise(res => { fades[x.uuid] = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); setVol(x, from + (to - from) * k); if (k >= 1) { clearInterval(fades[x.uuid]); res(); } }, 80); });
  }
  async function newScene(base, kind, settings) {
    const m = await model(); let name = base, i = 2; while (m.list.some(x => x.name === name) || name === OV_SCENE) name = base + ' ' + i++;
    await req('CreateScene', { sceneName: name });
    const r = await req('CreateInput', { sceneName: name, inputName: SRC(name), inputKind: kind, inputSettings: settings, sceneItemEnabled: true });
    await tryReq('SetSceneItemTransform', { sceneName: name, sceneItemId: r.sceneItemId, sceneItemTransform: { positionX: 0, positionY: 0, alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsWidth: 1920, boundsHeight: 1080, boundsAlignment: 0 } });
    if ((await tryReq('GetSceneList') || { scenes: [] }).scenes.some(s => s.sceneName === OV_SCENE)) await tryReq('CreateSceneItem', { sceneName: name, sourceName: OV_SCENE });
    inval(); const n = await model(); return n.list.find(x => x.name === name);
  }
  // playlist (MUSIC): select item i (1-based), keep playing if it was playing
  async function listSelect(x, i, play) {
    const L = listOf(x) || { items: [], sel: 1 }; if (!L.items.length) return;
    L.sel = ((i - 1 + L.items.length) % L.items.length) + 1; LS.set('obsList:' + x.uuid, L);
    const s = await tryReq('GetMediaInputStatus', { inputName: x.main }) || {}; const was = s.mediaState === 'OBS_MEDIA_STATE_PLAYING';
    const mute = !!((await tryReq('GetInputMute', { inputName: x.main })) || {}).inputMuted;
    if (!was && !play) await tryReq('SetInputMute', { inputName: x.main, inputMuted: true });
    await req('SetInputSettings', { inputName: x.main, inputSettings: { is_local_file: true, local_file: L.items[L.sel - 1], looping: false, restart_on_activate: false, close_when_inactive: false } });
    await wait(150);
    if (was || play) await media(x.main, 'RESTART'); else { await tryReq('TriggerMediaInputAction', { inputName: x.main, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PAUSE' }); await tryReq('SetInputMute', { inputName: x.main, inputMuted: mute }); }
  }
  async function pptShow(x, i) {
    const P = pptOf(x); P.sel = Math.max(1, Math.min(P.count, i)); LS.set('obsPpt:' + x.uuid, P);
    await req('SetInputSettings', { inputName: x.main, inputSettings: { file: P.dir + '\\Slide' + P.sel + '.PNG' } });
  }
  let projWarned = false;
  const MON = { SetOutputFullscreen: 1, SetOutputFullscreen2: 2 };

  /* ---------- vMix functions ---------- */
  async function run(fn, p) {
    const m = await model(); const x = find(m, p.Input);
    const ov = fn.match(/^OverlayInput(\d)(In|Out|Off)?$/);
    if (p.Mix != null && p.Mix !== '0') throw new Error('OBS has no second mixer');
    if (ov) {
      const ch = +ov[1], O = LS.get('obsOv', {}), cur = O[ch] ? m.list.find(y => y.uuid === O[ch]) : null;
      const off = async y => { if (!y) return; const it = await sceneItemOf(OV_SCENE, y.main); if (it) await req('SetSceneItemEnabled', { sceneName: OV_SCENE, sceneItemId: it.sceneItemId, sceneItemEnabled: false }); inval(OV_SCENE); };
      const mode = ov[2] || (cur && x && cur.uuid === x.uuid ? 'Out' : 'In');
      if (mode !== 'In') { await off(cur); delete O[ch]; LS.set('obsOv', O); return; }
      if (!x || !x.main) throw new Error('no such input');
      if (cur && cur.uuid !== x.uuid && !Object.entries(O).some(([c, u]) => +c !== ch && u === cur.uuid)) await off(cur);
      let it = await sceneItemOf(OV_SCENE, x.main);
      if (!it) { await addItem(OV_SCENE, x.main, false); it = await sceneItemOf(OV_SCENE, x.main); }
      O[ch] = x.uuid; LS.set('obsOv', O);
      // stack: higher channel on top
      for (const c of Object.keys(O).map(Number).sort((a, b) => a - b)) { const y = m.list.find(z => z.uuid === O[c]); const yi = y && await sceneItemOf(OV_SCENE, y.main); if (yi) { const n = (await items(OV_SCENE)).length; await tryReq('SetSceneItemIndex', { sceneName: OV_SCENE, sceneItemId: yi.sceneItemId, sceneItemIndex: n - 1 }); inval(OV_SCENE); } }
      await req('SetSceneItemEnabled', { sceneName: OV_SCENE, sceneItemId: it.sceneItemId, sceneItemEnabled: true }); inval(OV_SCENE);
      return;
    }
    const lay = fn.match(/^SetLayer(\d+)Rectangle$/), crop = /^SetLayer\d?Crop$/.test(fn);
    if (crop) return;
    if (lay || fn === 'SetLayer' || fn === 'LayerOn' || fn === 'LayerOff') {
      if (!x) throw new Error('no such input');
      const L = LS.get('obsLayers:' + x.uuid, {});
      if (fn === 'SetLayer') {
        const [n, k] = String(p.Value || '').split(','); const t = find(m, k);
        const old = L[n];
        if (old && (!t || old.src !== t.main)) { await tryReq('RemoveSceneItem', { sceneName: x.name, sceneItemId: old.id }); inval(x.name); delete L[n]; }
        if (t && t.main && !(L[n] && (await items(x.name)).some(i => i.sceneItemId === L[n].id))) L[n] = { src: t.main, id: await addItem(x.name, t.main, true) };
        LS.set('obsLayers:' + x.uuid, L);
        // order: background, layer 1, 2, 3 ..., OVERLAYS on top
        let idx = 1; for (const k2 of Object.keys(L).sort((a, b) => a - b)) { await tryReq('SetSceneItemIndex', { sceneName: x.name, sceneItemId: L[k2].id, sceneItemIndex: idx++ }); }
        inval(x.name); await overlaysOnTop(x.name); return;
      }
      const n = lay ? lay[1] : String(p.Value); const l = L[n]; if (!l) return;
      if (lay) { const [rx, ry, rw, rh] = String(p.Value).split(',').map(Number); await req('SetSceneItemTransform', { sceneName: x.name, sceneItemId: l.id, sceneItemTransform: { positionX: rx, positionY: ry, alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsWidth: Math.max(1, rw), boundsHeight: Math.max(1, rh), boundsAlignment: 0 } }); return; }
      await req('SetSceneItemEnabled', { sceneName: x.name, sceneItemId: l.id, sceneItemEnabled: fn === 'LayerOn' }); inval(x.name); return;
    }
    switch (fn) {
      case 'PreviewInput': if (!x) throw new Error('no such input'); await tryReq('SetStudioModeEnabled', { studioModeEnabled: true }); await req('SetCurrentPreviewScene', { sceneName: x.name }); dirty = true; return;
      case 'Fade': case 'Merge': case 'Wipe': case 'Zoom': case 'Slide': case 'Fly': case 'CrossZoom': case 'FlyRotate': case 'Cube': case 'CubeZoom': case 'VerticalWipe': case 'VerticalSlide': return take(x, 'Fade', p.Duration);
      case 'Cut': case 'CutDirect': case 'ActiveInput': return take(x, 'Cut');
      case 'Stinger1': case 'Stinger2': case 'Stinger3': case 'Stinger4': case 'Stinger5': case 'Stinger6': case 'Stinger7': case 'Stinger8':
        return take(x || find(m, m.preview), 'Stinger ' + fn.slice(7));   // OBS transitions "Stinger 1" ... "Stinger 8" (no input: preview → program)
      case 'Transition1': case 'Transition2': case 'Transition3': case 'Transition4': { const pv = find(m, m.preview); return take(pv, fn === 'Transition1' ? 'Fade' : 'Stinger 1'); }
      case 'BrowserNavigate': if (!x) throw new Error('no such input'); await req('SetInputSettings', { inputName: x.main, inputSettings: { url: toObsUrl(p.Value), is_local_file: false } }); return;
      case 'BrowserReload': if (x) await tryReq('PressInputPropertiesButton', { inputName: x.main, propertyName: 'refreshnocache' }); return;
      case 'SetInputName': {
        if (!x) throw new Error('no such input'); const nn = String(p.Value || '').trim(); if (!nn || nn === x.name) return;
        await req('SetSceneName', { sceneName: x.name, newSceneName: nn });
        if (x.main && x.main === SRC(x.name)) await tryReq('SetInputName', { inputName: x.main, newInputName: SRC(nn) });
        inval(); return;
      }
      case 'MoveInput': {
        if (!x) throw new Error('no such input'); const ids = m.list.map(y => y.uuid).filter(u => u !== x.uuid);
        ids.splice(Math.max(0, Math.min(ids.length, +p.Value - 1)), 0, x.uuid); LS.set('obsOrder', ids); dirty = true; return;
      }
      case 'RemoveInput': {
        if (!x) throw new Error('no such input');
        await tryReq('RemoveScene', { sceneName: x.name }); if (x.main === SRC(x.name)) await tryReq('RemoveInput', { inputName: x.main });
        ['obsList:', 'obsPpt:', 'obsVol:', 'obsLayers:', 'obsLoop:', 'obsAuto:'].forEach(k => localStorage.removeItem(k + x.uuid)); inval(); return;
      }
      case 'SavePreset': case 'SaveSettings': return;
      case 'AddInput': {
        const v = String(p.Value || ''), i = v.indexOf('|'), ty = v.slice(0, i), arg = v.slice(i + 1);
        const fileName = arg.split(/[\\/]/).pop();
        if (ty === 'Browser') { await newScene('Browser', 'browser_source', { url: toObsUrl(arg), is_local_file: false, width: 1920, height: 1080, shutdown: false, restart_when_active: false, reroute_audio: false }); return; }
        if (ty === 'Colour') { const h = arg.replace('#', '').padEnd(6, '0'); await newScene('Colour', 'color_source_v3', { color: 0xFF000000 + parseInt(h.slice(4, 6), 16) * 65536 + parseInt(h.slice(2, 4), 16) * 256 + parseInt(h.slice(0, 2), 16), width: 1920, height: 1080 }); return; }
        if (ty === 'Image') { await newScene(fileName, 'image_source', { file: arg }); return; }
        if (ty === 'Video') { const s = await newScene(fileName, 'ffmpeg_source', { is_local_file: true, local_file: arg, looping: false, restart_on_activate: false, close_when_inactive: false, hw_decode: true }); if (s) setTimeout(() => tryReq('TriggerMediaInputAction', { inputName: s.main, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PAUSE' }), 400); return; }
        if (ty === 'VideoList') {
          let s = m.list.find(y => y.name === 'MUSIC'); if (!s) s = await newScene('MUSIC', 'ffmpeg_source', { is_local_file: true, local_file: '', restart_on_activate: false, close_when_inactive: false });
          if (!(await sceneItemOf(OV_SCENE, s.main))) await tryReq('CreateSceneItem', { sceneName: OV_SCENE, sourceName: s.main });
          const L = listOf(s) || { items: [], sel: 1, auto: true, loop: true }; if (arg && !L.items.includes(arg)) L.items.push(arg); LS.set('obsList:' + s.uuid, L); inval(); if (arg) await listSelect(s, 1, false); return;
        }
        if (ty === 'PowerPoint') {
          const r = await realFetch('/__pptimg?p=' + encodeURIComponent(arg), { cache: 'no-store' }).then(r => r.json()).catch(() => null);
          if (!r || !r.count) throw new Error((r && r.error) || 'Could not turn the presentation into slides (is PowerPoint installed?)');
          const s = await newScene(fileName, 'image_source', { file: r.dir + '\\Slide1.PNG' }); if (s) LS.set('obsPpt:' + s.uuid, { dir: r.dir, count: r.count, sel: 1, file: arg }); dirty = true; return;
        }
        if (ty === 'Capture' || ty === 'Camera') { await newScene(arg || 'Camera', obsOS === 'mac' ? 'av_capture_input_v2' : 'dshow_input', {}); return; }
        if (ty === 'NDI') { await newScene(arg || 'NDI', 'ndi_source', { ndi_source_name: arg }); return; }
        if (ty === 'Mix') throw new Error('OBS has no second mixer');
        throw new Error('OBS mode cannot add "' + ty + '" inputs');
      }
      case 'Play': case 'Pause': case 'PlayPause': case 'Restart': {
        if (!x) throw new Error('no such input');
        if (typeOf(x) === 'VideoList') { const L = listOf(x); if (fn === 'Play' && L && L.items.length) { const st = await tryReq('GetInputSettings', { inputName: x.main }); if (!st || !st.inputSettings.local_file) return listSelect(x, L.sel || 1, true); } }
        if (typeOf(x) === 'Video') LS.set('obsAuto:' + x.uuid, true);
        if (fn === 'PlayPause') { const s = await tryReq('GetMediaInputStatus', { inputName: x.main }) || {}; return media(x.main, s.mediaState === 'OBS_MEDIA_STATE_PLAYING' ? 'PAUSE' : (s.mediaState === 'OBS_MEDIA_STATE_ENDED' ? 'RESTART' : 'PLAY')); }
        if (fn === 'Play') { const s = await tryReq('GetMediaInputStatus', { inputName: x.main }) || {}; return media(x.main, s.mediaState === 'OBS_MEDIA_STATE_ENDED' || s.mediaState === 'OBS_MEDIA_STATE_STOPPED' ? 'RESTART' : 'PLAY'); }
        return media(x.main, fn === 'Restart' ? 'RESTART' : 'PAUSE');
      }
      case 'SetPosition': if (x) await tryReq('SetMediaInputCursor', { inputName: x.main, mediaCursor: Math.max(0, +p.Value || 0) }); return;
      case 'LoopOn': case 'LoopOff': {
        if (!x) return; const on = fn === 'LoopOn';
        if (typeOf(x) === 'VideoList') { const L = listOf(x) || { items: [], sel: 1 }; L.loop = on; LS.set('obsList:' + x.uuid, L); return; }
        LS.set('obsLoop:' + x.uuid, on); await tryReq('SetInputSettings', { inputName: x.main, inputSettings: { looping: on } }); return;
      }
      case 'AutoPlayOn': case 'AutoPauseOn': if (x) LS.set('obsAuto:' + x.uuid, true); return;
      case 'AutoPlayOff': case 'AutoPauseOff': if (x) LS.set('obsAuto:' + x.uuid, false); return;
      case 'AudioOn': case 'AudioOff': if (x && x.main) await tryReq('SetInputMute', { inputName: x.main, inputMuted: fn === 'AudioOff' }); return;
      case 'AudioAutoOn': case 'AudioAutoOff': case 'BusXAudio': return;
      case 'SetVolume': if (x && x.main) { clearInterval(fades[x.uuid]); await setVol(x, +p.Value || 0); } return;
      case 'SetVolumeFade': if (x && x.main) { const [v, ms] = String(p.Value).split(','); fadeVol(x, +v || 0, +ms || 1000); } return;
      case 'ListAdd': { if (!x) return; const L = listOf(x) || { items: [], sel: 1, auto: true, loop: true }; if (!L.items.includes(p.Value)) L.items.push(p.Value); LS.set('obsList:' + x.uuid, L); if (L.items.length === 1) await listSelect(x, 1, false); return; }
      case 'ListRemove': { if (!x) return; const L = listOf(x); if (!L) return; L.items.splice(+p.Value - 1, 1); if (L.sel > L.items.length) L.sel = Math.max(1, L.items.length); LS.set('obsList:' + x.uuid, L); return; }
      case 'ListRemoveAll': { if (!x) return; const L = listOf(x) || {}; LS.set('obsList:' + x.uuid, Object.assign(L, { items: [], sel: 1 })); return; }
      case 'ListShuffle': { if (!x) return; const L = listOf(x); if (!L) return; const curP = L.items[L.sel - 1]; for (let i = L.items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L.items[i], L.items[j]] = [L.items[j], L.items[i]]; } L.sel = Math.max(1, L.items.indexOf(curP) + 1); LS.set('obsList:' + x.uuid, L); return; }
      case 'AutoPlayNextOn': case 'AutoPlayNextOff': { if (!x) return; const L = listOf(x) || { items: [], sel: 1 }; L.auto = fn === 'AutoPlayNextOn'; LS.set('obsList:' + x.uuid, L); return; }
      case 'SelectIndex': case 'NextItem': case 'PreviousItem': {
        if (!x) throw new Error('no such input');
        if (pptOf(x)) { const P = pptOf(x); return pptShow(x, fn === 'SelectIndex' ? +p.Value : P.sel + (fn === 'NextItem' ? 1 : -1)); }
        const L = listOf(x); if (!L) return; return listSelect(x, fn === 'SelectIndex' ? +p.Value : (L.sel || 1) + (fn === 'NextItem' ? 1 : -1), false);
      }
      case 'StartRecording': {
        const c = await realFetch('/__reccfg', { cache: 'no-store' }).then(r => r.json()).catch(() => null);
        if (c && (c.vmixFolder || c.saveFolder)) await tryReq('SetRecordDirectory', { recordDirectory: c.vmixFolder || c.saveFolder });
        await req('StartRecord'); return;
      }
      case 'StopRecording': await tryReq('StopRecord'); return;
      case 'PauseRecording': await tryReq('PauseRecord'); return;
      case 'Snapshot': case 'SnapshotInput': { const sc = fn === 'Snapshot' ? m.program : x && x.name; if (sc && p.Value) await req('SaveSourceScreenshot', { sourceName: sc, imageFormat: 'png', imageFilePath: p.Value, imageWidth: 1920, imageHeight: 1080 }); return; }
      case 'SetOutputFullscreen': case 'SetOutputFullscreen2': {
        const mon = p.Monitor != null && p.Monitor !== '' ? +p.Monitor : LS.get('obsMon' + MON[fn], MON[fn]);   // Monitor: the camera multiview's own monitor
        // Clean (the in-house screens): only the graphic / camera itself, not its scene (every scene has OVERLAYS on top,
        // so a lower third meant for the livestream would show in the hall too)
        if (p.Value === 'Input' && x) return req('OpenSourceProjector', { sourceName: p.Clean && x.main ? x.main : x.name, monitorIndex: mon });
        return req('OpenVideoMixProjector', { videoMixType: p.Value === 'Preview' ? 'OBS_WEBSOCKET_VIDEO_MIX_TYPE_PREVIEW' : 'OBS_WEBSOCKET_VIDEO_MIX_TYPE_PROGRAM', monitorIndex: mon });
      }
      case 'FullscreenOn': return req('OpenVideoMixProjector', { videoMixType: 'OBS_WEBSOCKET_VIDEO_MIX_TYPE_PROGRAM', monitorIndex: LS.get('obsMon1', 1) });
      case 'FullscreenOff': return;
      case 'SetOutput2': case 'SetOutput3': case 'SetOutput4': case 'SetOutputExternal2':
        if (!projWarned && window.UI) { projWarned = true; UI.toast('OBS has no extra outputs: use a full-screen screen (projector) instead.', 'info'); } return;
      case 'StartStreaming': await tryReq('StartStream'); return;
      case 'StopStreaming': await tryReq('StopStream'); return;
      case 'FadeToBlack': { const b = find(m, 'BLACK'); if (b) return take(b, 'Fade', 1000); return; }
    }
    throw new Error('OBS mode does not support ' + fn);
  }

  /* ---------- events ---------- */
  function onEvent(type, d) {
    if (/^Scene(Created|Removed|NameChanged|ListChanged)$/.test(type) || type === 'InputNameChanged' || type === 'InputCreated' || type === 'InputRemoved') inval();
    else if (/^SceneItem/.test(type)) inval(d.sceneName);
    else if (type === 'CurrentProgramSceneChanged' || type === 'CurrentPreviewSceneChanged') { dirty = true; if (type === 'CurrentProgramSceneChanged') setTimeout(autoPlay, 200); }
    else if (type === 'MediaInputPlaybackEnded') musicEnded(d.inputName);
  }
  async function musicEnded(src) {
    const m = await model().catch(() => null); if (!m) return;
    const x = m.list.find(y => y.main === src); if (!x || typeOf(x) !== 'VideoList') return;
    const L = listOf(x); if (!L || !L.items.length || L.auto === false) return;
    if ((L.sel || 1) >= L.items.length && !L.loop) return;
    await listSelect(x, (L.sel || 1) + 1, true);
  }
  const VIRTUAL = /NDI Webcam|vMix Video|OBS Virtual|Virtual Cam|Snap Camera|ManyCam|XSplit|Streamlabs/i;   // software cameras, not real ones
  let wantCollection = '', obsOS = 'windows', canSetup = false;
  // camera sources and the setting that holds the chosen device (Windows: DirectShow, Mac: AVFoundation)
  const CAM_PROP = { dshow_input: 'video_device_id', av_capture_input: 'device', av_capture_input_v2: 'device' };
  // desktop app: offer to make this package's OBS scenes (OBS must be closed while they are written)
  let offered = false;
  async function offerSetup() {
    if (offered) return; offered = true;
    if (!await UI.confirm('OBS has no "' + wantCollection + '" scenes yet. Close OBS, then press "Set up OBS" to make them (OBS opens again by itself).', 'Set up OBS')) return;
    const r = await realFetch('/__obssetup', { method: 'POST', headers: { 'X-Panel': '1' } }).then(x => x.json()).catch(() => ({ error: 'The app did not answer' }));
    if (r.error) { offered = false; UI.alert(r.error, 'warning'); } else UI.toast('OBS is set up. The panel connects when OBS has opened.');
  }
  async function onConnect() {
    // this package's OBS scenes (made by Tools > Set up OBS scenes): switch OBS to them, so ANZGAC and MGSDA can share one OBS
    const cl = (await tryReq('GetSceneCollectionList')) || {}; collection = cl.currentSceneCollectionName || '';
    if (wantCollection && collection !== wantCollection && (cl.sceneCollections || []).includes(wantCollection)) {
      if (window.UI) UI.toast('Switching OBS to the "' + wantCollection + '" scenes…', 'info');
      const pl = (await tryReq('GetProfileList')) || {}; if ((pl.profiles || []).includes(wantCollection) && pl.currentProfileName !== wantCollection) await tryReq('SetCurrentProfile', { profileName: wantCollection });
      await tryReq('SetCurrentSceneCollection', { sceneCollectionName: wantCollection }); collection = wantCollection; inval(); await wait(1500);
    } else if (wantCollection && collection !== wantCollection && window.UI) {
      if (canSetup) offerSetup(); else UI.toast('OBS has no "' + wantCollection + '" scenes yet: close OBS and use Tools > Set up OBS scenes… in the app.', 'warning');
    }
    await tryReq('SetStudioModeEnabled', { studioModeEnabled: true });
    try { await refreshLyrics(); } catch (e) {}
    // cameras with no device chosen yet get the first camera on this PC
    try {
      const m = await model();
      for (const x of m.list.filter(y => CAM_PROP[y.kind])) {
        const prop = CAM_PROP[x.kind];
        const s = await tryReq('GetInputSettings', { inputName: x.main }); if (!s) continue; const curId = (s.inputSettings || {})[prop] || '';
        if (curId && !(VIRTUAL.test(curId) && LS.get('obsCamAuto:' + x.uuid, curId) === curId)) continue;   // keep a camera someone chose
        const it = await tryReq('GetInputPropertiesListPropertyItems', { inputName: x.main, propertyName: prop });
        const used = new Set(); for (const y of m.list.filter(z => CAM_PROP[z.kind] && z !== x)) { const o = await tryReq('GetInputSettings', { inputName: y.main }); const v = o && o.inputSettings[CAM_PROP[y.kind]]; if (v) used.add(v); }
        const pick = ((it && it.propertyItems) || []).find(i => i.itemEnabled !== false && i.itemValue && !used.has(i.itemValue) && !VIRTUAL.test(i.itemName));
        if (pick && pick.itemValue !== curId) { await tryReq('SetInputSettings', { inputName: x.main, inputSettings: { [prop]: pick.itemValue } }); LS.set('obsCamAuto:' + x.uuid, pick.itemValue); }
      }
    } catch (e) {}
  }

  /* ---------- fetch interception: http://<host>/api/... ---------- */
  const isApi = u => /^https?:\/\/[^/]+\/api\/?(\?|$)/i.test(u);
  const queue = []; let busy = false;
  const serial = fnc => new Promise((res, rej) => { queue.push([fnc, res, rej]); if (!busy) pump(); });
  async function pump() { busy = true; while (queue.length) { const [f, res, rej] = queue.shift(); try { res(await f()); } catch (e) { rej(e); } } busy = false; }
  window.fetch = function (input, init) {
    const u = typeof input === 'string' ? input : (input && input.url) || '';
    if (!isApi(u)) return realFetch(input, init);
    const q = new URL(u).searchParams, fn = q.get('Function');
    if (!fn) return connect().then(() => stateXML()).then(x => new Response(x, { status: 200, headers: { 'Content-Type': 'text/xml' } }), e => Promise.reject(new TypeError('OBS not reachable: ' + e.message)));
    const p = {}; q.forEach((v, k) => { if (k !== 'Function') p[k] = v; });
    return serial(() => run(fn, p)).then(() => new Response('Function completed successfully.', { status: 200 }), e => {
      console.warn('[OBS]', fn, p, e.message);
      if (window.UI && !/second mixer/.test(e.message)) UI.toast(fn + ': ' + e.message, 'warning');
      return new Response(e.message, { status: 500 });
    });
  };
  window.OBS_BRIDGE = { req, model, stateXML, run, connect };
})();
