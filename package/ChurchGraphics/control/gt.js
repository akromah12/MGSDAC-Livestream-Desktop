/* vMix GT titles: a light replacement for the HTML graphics (no hidden browser per input).
   Setup > "Graphics type" switches between HTML (default) and GT. With GT on, every graphic that has a title in ../titles
   (made by dev-tools/make-gt-titles.ps1, listed in titles.json) is filled with SetText / SetImage and uses the title's own
   animations. Each title is its own vMix input ("GT - Speaker", "GT FS - Welcome" ...), added the first time it is used.
   Some graphics have several files ("variants": colour, corner, ticker speed ...) because a title cannot change those itself.
   IN-HOUSE / BOTH use the GT titles too. In BOTH the in-house screens get their own copy ("IH GT - Speaker" ...) with
   the same text, so a later LIVE-only change never alters the hall picture.
   The HTML graphic is still used for: OBS, graphics without a GT title (MOTION, logo animations), a typed
   "vMix input name", pictures from the web, and choices or texts the GT title cannot show (pick() returns null). */
(function () {
  let LIST = null;
  const load = async () => { if (!LIST) try { const r = await fetch(new URL('../titles/titles.json', location.href), { cache: 'no-store' }); if (r.ok) LIST = await r.json(); } catch (e) {} return LIST || {}; };
  const isObs = () => window.PANEL_ENGINE === 'obs';
  const on = () => !isObs() && store.get('gfxType', 'html') === 'gt';
  const dest = () => window.panelDest ? window.panelDest() : 'live';
  // a file of the graphics folder, as a path on the computer that runs vMix
  const pcPath = rel => { const p = decodeURIComponent(new URL('../' + rel, BASE).pathname); return /^\/\w:/.test(p) ? p.slice(1).replace(/\//g, '\\') : p; };
  const encPath = s => s.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/');
  const isWeb = v => /^(https?:|data:)/i.test(v), isFull = v => /^[a-z]:[\\/]|^\\\\|^file:/i.test(v);
  const picPath = v => /^file:/i.test(v) ? decodeURIComponent(new URL(v).pathname).slice(1).replace(/\//g, '\\') : isFull(v) ? v.replace(/\//g, '\\') : pcPath('images/' + encPath(v));
  const bgRel = n => /[\/.]/.test(n) ? n : 'BG - ' + n + '.png';   // the same rule as BRAND.setBg

  // ---------- measuring (the panel's own fonts) ----------
  const LW = window.LIVEWORDS, needFonts = LW.needFonts, lineCount = LW.lineCount;   // live-words.js
  const cx = document.createElement('canvas').getContext('2d');
  const widthOf = (s, f) => { cx.font = `${f.weight} ${f.size}px "GT Measure", sans-serif`; return cx.measureText(f.upper ? s.toUpperCase() : s).width; };
  const allFit = (list, txt) => Object.entries(list || {}).every(([k, f]) => widthOf(txt[k] || '', f) <= f.max);
  async function shapeOf(url) { return new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth / i.naturalHeight); i.onerror = () => ok(0); i.src = url; setTimeout(() => ok(0), 3000); }); }
  const picShape = v => shapeOf(isFull(v) ? '/__file?p=' + encodeURIComponent(picPath(v)) : new URL('../images/' + encPath(v), location.href).href);
  const wide = r => Math.abs(r - 16 / 9) < .06;   // fills the screen without visible stretching
  // GT has no "fill and crop": a title can hold a picture at several zooms ("photo", "photo 135" ...). Picks the zoom that
  // fills the box for this picture's shape; null = not known or too long, so the HTML graphic is used
  async function zoomFor(list, v) {
    if (!v) return list[0];
    const r = await picShape(v); if (!r) return null;
    const need = Math.max(r, 1 / r) * 100; return list.find(z => z >= need - 2) || null;
  }

  // ---------- which file of a graphic, from its settings. null = GT cannot do this one: HTML ----------
  const dash = s => s === '-', has = s => !!s && s !== '-';
  const corner = v => (!v.opacity || Math.abs(parseFloat(v.opacity) - .92) < .04) && (v.pos || 'tr');
  const VARIANT = {
    'FS - Bible Verse': (v, t) => { const n = lineCount(v.text || t.text.text, 76, 1520); return n <= 2 ? 'short' : n <= 4 ? 'medium' : 'long'; },
    'FS - Offering': (v, t) => dash(v.qr) || !(v.qr || t.images.qr) ? 'plain' : 'qr',
    'FS - Image': async v => !v.img ? null : v.fit === 'cover' ? (wide(await picShape(v.img)) ? 'cover' : null) : has(v.caption) ? 'caption' : 'contain',
    'LT - Ticker': v => ['once', 'rotate'].includes(v.mode) || dash(v.label) ? null : (v.pos || 'bottom') + ' ' + (v.speed || 'normal'),
    'LT - Custom': (v, t) => (v.pos && v.pos !== 'left') || v.chip === 'none' ? null : (v.style || t.variants[0].split(' ')[0]) + ' ' + (v.size || 'm'),
    'LOGO - Bug': corner, 'LOGO - Camp Bug': corner,
    'LOGO - Camp Meeting': v => v.v || 'anzgac',
    'FRAME - Highlights': v => v.orient === 'portrait' ? 'portrait' : has(v.desc) || has(v.date) ? 'full' : dash(v.title) ? 'none' : 'title',
  };
  // settings that are not a text or picture of the title itself
  const PREPARE = {
    'LT - Custom': v => { const c = v.chip || 'logo'; return { ...v, logo: c === 'logo' ? v.logo : '-', camp: c === 'camp' || c === 'full' ? '' : '-', photo: c === 'photo' ? v.photo : '-', chiptext: c === 'text' ? v.chiptext : '-' }; },
    'LT - Ticker': (v, t) => {
      const list = (v.items || t.text.items).split(/\s*\|\s*|\r?\n/).map(s => s.trim()).filter(Boolean);
      if (v.mode === 'static') return { ...v, items: '-', still: list[0] || '-' };
      const one = list.join('     •     ') + '     •     ';   // repeated, because vMix waits for the end of the text before it starts again
      const w = widthOf(one, { weight: 700, size: 28 }); if (w > 15000) return null;   // a ticker wider than about 16000 px stays empty in vMix
      return { ...v, items: one.repeat(Math.max(1, Math.floor(15000 / w))), still: '-' };
    },
  };
  const SEP = { when: '   ·   ', social: '  ' };

  // everything needed to show this graphic as GT now, or null = use the HTML graphic
  async function pick(g, v0) {
    if (!on() || !['lt', 'fs', 'bug', 'layout'].includes(g.kind) || customInput(g)) return null;
    const t = (await load())[g.id]; if (!t) return null;
    await needFonts();
    const no = why => { if (why) UI.toast(why + ': using the HTML graphic for this one'); return null; };
    let variant = ''; if (t.variants) { variant = await (VARIANT[g.id] || (() => t.variants[0]))(v0, t); if (!t.variants.includes(variant)) return no(g.id === 'FS - Image' && !v0.img ? '' : 'This setting is not in the GT title'); }
    const v = PREPARE[g.id] ? PREPARE[g.id](v0, t) : v0; if (!v) return no('Long text');
    if (Object.keys(t.images || {}).some(k => isWeb(v[k] || ''))) return no('Picture from the web');
    // blank = the graphic's default, "-" = hidden, the same as the HTML graphics
    const keys = new Set([...Object.keys(t.text), ...(g.id === 'LT - Ticker' ? ['still'] : [])]);
    const txt = Object.fromEntries([...keys].map(k => { const x = v[k] == null || v[k] === '' ? t.text[k] || '' : String(v[k]); return [k, dash(x) ? '' : x]; }));
    for (const [k, parts] of Object.entries(t.join || {})) { const s = parts.map(p => txt[p]).filter(Boolean).join(SEP[k] || ' '); parts.forEach(p => delete txt[p]); txt[k] = s; }
    if (g.id === 'FS - Announcement' && !txt.when) return no('');   // the tag behind date and place cannot be hidden
    const fits = (variant && t.fits[variant]) || (variant && t.variants.some(x => t.fits[x]) ? {} : t.fits);
    if (!allFit(fits, txt) || !allFit(t.limit, txt)) return no('Long text');
    const zoom = {};
    for (const [k, list] of Object.entries(t.zooms || {})) { const x = String(v[k] || '').trim(); if (dash(x)) continue; if (!(zoom[k] = await zoomFor(list, x))) return no('Shape of this photo'); }
    let bg = null;
    if (t.bg) { bg = v.bg || t.bg; if (bg !== 'none' && /[\/.]/.test(bg) && !wide(await shapeOf(new URL('../backgrounds/' + encPath(bg), location.href).href))) return no('Shape of this background'); }
    return { g, t, v, txt, zoom, fits, bg, file: g.id + (variant ? ' (' + variant + ')' : ''), input: t.input + (variant && variant !== t.variants[0] ? ' (' + variant + ')' : '') };
  }

  // ---------- vMix ----------
  const adding = {};
  async function ensure(file, input) {
    await vmixState(); if (VMIX.titles.has(input)) return true;
    return adding[input] || (adding[input] = (async () => {
      const before = await vmixKeys(); if (!before) return false;
      await api('AddInput', { Value: 'Title|' + pcPath('titles/' + encodeURIComponent(file) + '.gtzip') });
      for (let i = 0; i < 20; i++) {
        await wait(250); const k = (await vmixKeys() || []).find(x => !before.includes(x));
        if (k) { await api('SetInputName', { Input: k, Value: input }); await wait(250); await vmixState(); return VMIX.titles.has(input); }
      }
      return false;
    })().finally(() => { delete adding[input]; }));
  }
  async function fill({ g, t, v, txt, zoom, fits, bg, input }) {
    const set = (name, s) => api('SetText', { Input: input, SelectedName: name + '.Text', Value: s });
    const pic = (name, path) => api('SetImage', { Input: input, SelectedName: name + '.Source', Value: path });
    const see = (name, yes) => api(yes ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: input, SelectedName: name + '.Source' });
    if (bg) { for (const n of t.bgs) { if (bg !== 'none') await pic(n, pcPath('backgrounds/' + encPath(bgRel(bg)))); if (t.scene) await see(n, bg !== 'none'); } for (const n of t.scene || []) await see(n, bg !== 'none'); }
    // full-screen hymn: "Footer: Hide" takes away the church name, the theme and the small logo (a "-" hides one text)
    if (g.id === 'FS - Hymn Lyrics') { const off = v.footer === 'Hide'; if (off) { txt.left = ''; txt.right = ''; } await see('logo', !off); }
    // lines listed in fits have an invisible copy ("name box") that the panel behind the text follows
    for (const [k, s] of Object.entries(txt)) { if (fits[k]) await set(k + ' box', s); await set(k, s); }
    for (const [k, def] of Object.entries(t.images || {})) {
      const x = String(v[k] || '').trim(), any = !dash(x) && !!(x || def);
      for (const z of (t.zooms || {})[k] || [100]) {
        const name = z === 100 ? k : k + ' ' + z, use = any && z === (zoom[k] || 100);
        if (use) await pic(name, x ? picPath(x) : pcPath(def));
        await see(name, use);
      }
    }
    if (g.id === 'FS - Countdown') await countdown(input, v);
  }
  // a full screen that is on PROGRAM is never changed under the viewers: its twin ("... B") is used for the next one
  const slotFor = async p => { if (p.g.kind !== 'fs' || LYRIC[p.g.id]) return p.input; await vmixState(); return VMIX.active === p.input ? p.input + ' B' : p.input; };
  // reveals with "Replay every N seconds": vMix plays the title's own animation again while it is on air
  const replay = {};
  function replayEvery(p, v) {
    const s = parseFloat(v.loop || '0'); clearInterval(replay[p.input]); delete replay[p.input]; if (!(s > 0)) return;
    replay[p.input] = setInterval(async () => {
      await vmixState(); if (!VMIX.titles.has(p.input)) { clearInterval(replay[p.input]); delete replay[p.input]; return; }
      if (VMIX.active === p.input || Object.values(VMIX.ovs).includes(p.input)) api('TitleBeginAnimation', { Input: p.input, Value: 'TransitionIn' });
    }, Math.max(4, s) * 1000);
  }
  async function ready(g, v) {   // title in vMix, filled and up to date
    const p = await pick(g, v); if (!p) return null;
    p.input = await slotFor(p);
    if (!await ensure(p.file, p.input)) { UI.toast('vMix did not add the GT title: using the HTML graphic', 'warning'); return null; }
    await fill(p); lastFill[p.input] = p; if (LYRIC[g.id]) { await lyricFeed(); await lyricPush(g.id, true); }
    // BOTH: an in-house copy already in use follows the new text (as the HTML graphics' mirror does)
    if (dest() === 'both' && twins[p.input]) await fill({ ...p, input: twins[p.input] });
    if (/^LOGO - (Camp )?Reveal$/.test(g.id)) replayEvery(p, v);
    return p;
  }
  // the in-house copy of a GT title (BOTH): its own input from the same file, with the same text. null = not a GT title
  const lastFill = {}, twins = {};
  window.gtTwin = async input => {
    const p = lastFill[input]; if (!p || LYRIC[p.g.id]) return null;
    const n = 'IH ' + input; if (!await ensure(p.file, n)) return null;
    await fill({ ...p, input: n }); twins[input] = n; await wait(250); return n;
  };
  const music = (p, v) => { if (window.musArm && p.g.f && p.g.f.some(f => f[0] === 'music')) window.musArm(p.g, v, p.input); };

  // ---------- countdown: vMix's own timer, so it keeps running when the panel is closed. The text at zero comes from here ----------
  const cdT = {};   // one timer per title (the live one and its in-house copy)
  const CLOCKS = ['clock', 'clock long'];
  async function cdDone(c) {
    const put = (n, s) => api('SetText', { Input: c.input, SelectedName: n + '.Text', Value: s });
    for (const n of CLOCKS) { await api('StopCountdown', { Input: c.input, SelectedName: n + '.Text' }); await put(n, ''); }
    await put('done', c.done); await put('kicker', c.kicker); store.set('gtCount', null);
  }
  function cdWatch(c) { clearTimeout(cdT[c.input]); cdT[c.input] = setTimeout(async () => { await vmixState(); if (VMIX.titles.has(c.input)) cdDone(c); }, Math.max(0, c.end - Date.now())); }
  async function countdown(input, v) {
    let end; const at = String(v.at || '').match(/^(\d{1,2}):(\d{2})$/);
    if (at) { end = new Date(); end.setHours(+at[1], +at[2], 0, 0); end = +end; } else end = Date.now() + (parseFloat(v.min || '10') || 10) * 60000;
    const c = { input, end, done: v.done || 'We are live!', kicker: v.donekicker || 'Welcome' }, left = Math.round((end - Date.now()) / 1000);
    clearTimeout(cdT[input]); if (left <= 0) return cdDone(c);
    const two = n => String(n).padStart(2, '0'), name = CLOCKS[left >= 3600 ? 1 : 0], other = CLOCKS[left >= 3600 ? 0 : 1];
    await api('StopCountdown', { Input: input, SelectedName: other + '.Text' });
    for (const n of [other, 'done']) await api('SetText', { Input: input, SelectedName: n + '.Text', Value: '' });
    await api('StopCountdown', { Input: input, SelectedName: name + '.Text' });
    await api('SetCountdown', { Input: input, SelectedName: name + '.Text', Value: two(Math.floor(left / 3600)) + ':' + two(Math.floor(left % 3600 / 60)) + ':' + two(left % 60) });
    await api('StartCountdown', { Input: input, SelectedName: name + '.Text' });
    if (!/^IH /.test(input)) store.set('gtCount', c); cdWatch(c);
  }
  { const c = store.get('gtCount', null); if (c && c.end > Date.now() - 600000) setTimeout(() => { if (on()) cdWatch(c); }, 3000); }   // panel opened again while one is running

  // ---------- lyrics: the panel listens to LyricDisplay and sends each line to the titles ----------
  const LYRIC = LW.LYRIC;   // what each lyric title shows (live-words.js, shared with the app's feeder)
  let hymn = null, feeding = null; const sent = {};
  const lyVals = {};   // settings the graphic was shown with
  const follow = { get ch() { try { return +sessionStorage.getItem('gtFollow') || 0; } catch (e) { return 0; } }, set ch(x) { try { sessionStorage.setItem('gtFollow', x); } catch (e) {} } };   // overlay of the lower third that is shown while there are words (0 = off)
  // where the words come from: LyricDisplay / BibleShow as before, or the In House app on the words laptop (its Share feed)
  const wordsUrl = () => { const v = store.get('words', ''); return v ? 'http://' + (/:\d+$/.test(v) ? v : v + ':8200') : ''; };
  window.wordsUrl = wordsUrl;   // the hall's slides (FS - Presentation, Presentations page)
  const lyFromApp = () => store.get('lySrc', 'ld') === 'ih' && !!wordsUrl();
  const bsWhere = () => store.get('biSrc', store.get('words', '') ? 'ih' : 'bs') === 'ih' && wordsUrl() ? wordsUrl() : store.get('bsDir', '');
  function lyricFeed() {
    return feeding || (feeding = new Promise(ok => {
      const own = store.get('ldHost', ''), h = own || $('#host').value.trim().split(':')[0];   // LyricDisplay: the computer set on the Graphics type page, else the vMix computer
      if (lyFromApp()) window.HYMN_FEED = wordsUrl();
      else if (own || !/^(127\.|localhost)/.test(h)) window.HYMN_LD = /:\d+$/.test(h) ? h : h + ':4000';
      const start = () => { window.HYMN.onUpdate(x => { hymn = x; lyricAll(); }); ok(); };
      if (window.HYMN) return start();
      const s = document.createElement('script'); s.src = new URL('../overlays/shared/hymn-feed.js', location.href).href; s.onload = start; s.onerror = () => { feeding = null; ok(); }; document.head.appendChild(s);
    }));
  }
  async function lyricPush(id, all) {
    const t = (await load())[id]; if (!t || !hymn || !VMIX.titles.has(t.input)) return;
    const { txt, pic } = LYRIC[id](hymn, lyVals[id] || store.get('vals:' + id, {})), was = all ? {} : sent[id] || {}; sent[id] = { ...was };
    for (const [k, s] of Object.entries(txt)) if (was[k] !== s) { sent[id][k] = s; await api('SetText', { Input: t.input, SelectedName: k + '.Text', Value: s }); }
    for (const [k, yes] of Object.entries(pic || {})) if (was['pic ' + k] !== yes) { sent[id]['pic ' + k] = yes; await api(yes ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: t.input, SelectedName: k + '.Source' }); }
  }
  async function lyricBar() {   // the lower third comes and goes with the words
    const g = byId('LT - Hymn Lyrics'), t = (await load())[g.id], ch = follow.ch; if (!t || !ch || !hymn) return;
    await vmixState(); const up = VMIX.ovs[ch] === t.input;
    if (hymn.visible && !up) { await api('OverlayInput' + ch + 'In', { Input: t.input }); OVSHOWN[ch] = g.id; }
    else if (!hymn.visible && up) await api('OverlayInput' + ch + 'Out', { Input: t.input });
  }
  let busy = false, again = false;
  async function lyricAll() {   // one round at a time, so lines never arrive out of order
    if (!on() || feederOn) return; if (busy) { again = true; return; } busy = true;
    try { do { again = false; for (const id of Object.keys(LYRIC)) await lyricPush(id); await lyricBar(); } while (again); } catch (e) {} finally { busy = false; }
  }

  // ---------- the app's feeder (control/feeder.html, a hidden window of the app): it keeps feeding with no panel open ----------
  // The panel leaves its settings at /__feed. While the feeder runs (it beats every 2 s) the panel does not feed by itself;
  // rev changes when a lyric / Bible title is shown again, so the feeder sends everything once more.
  let feederOn = false, feedLast = '', feedRev = Date.now();
  async function feedSync(force) {
    if (!SERVED) return; if (force) feedRev = Date.now();
    try {
      const own = store.get('ldHost', ''), h = $('#host').value.trim(), hn = h.split(':')[0];
      const vals = {}; for (const id of Object.keys(LYRIC)) vals[id] = lyVals[id] || store.get('vals:' + id, {});
      const cfg = { on: on(), vmix: h, ld: own || (/^(127\.|localhost)/.test(hn) ? '' : hn), feed: lyFromApp() ? wordsUrl() : '', bs: bsWhere(), follow: follow.ch, vals, rev: feedRev };
      const body = JSON.stringify(cfg);
      if (body !== feedLast) { const r = await fetch('/__feed', { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body }); if (r.ok) feedLast = body; }
      const r = await fetch('/__feed', { cache: 'no-store', headers: { 'X-Panel': '1' } }), b = r.ok ? await r.json() : {};
      feederOn = cfg.on && typeof b.beat === 'number' && b.beat < 6000;
    } catch (e) { feederOn = false; }
  }
  setInterval(() => feedSync(false), 2000); setTimeout(() => feedSync(false), 1500);

  // after a page reload: follow LyricDisplay again when a lyrics title is in use
  setInterval(async () => { if (!on()) return; const L = await load(), use = [VMIX.active, VMIX.preview, ...Object.values(VMIX.ovs)]; if (!bibleT && BIBLE.some(id => L[id] && use.includes(L[id].input))) bibleFollow(); if (feeding) return; if (follow.ch || Object.keys(LYRIC).some(id => L[id] && use.includes(L[id].input)) || (use.includes('LAYOUT') && L['FRAME - Lyrics Band'] && VMIX.titles.has(L['FRAME - Lyrics Band'].input))) lyricFeed(); }, 4000);

  // ---------- BibleShow and LyricDisplay without NDI video: the NDI graphics' own buttons show GT titles with the live text ----------
  // Bible: BibleShow writes each verse to a file (Options > Configure > Data output), the app's /__bibleshow hands it over.
  // Lyrics: the same titles as the Hymn Lyrics graphics. No text to be had: the NDI input is used, as before.
  const rawApi = api, BIBLE = LW.BIBLE;
  let verse = null, bibleT = null, bibleBusy = false; const bibleSent = {};
  async function bibleRead() {
    try {
      const r = await fetch('/__bibleshow?d=' + encodeURIComponent(bsWhere()), { cache: 'no-store', headers: { 'X-Panel': '1' } }); if (!r.ok) return null;
      return LW.bibleParse(await r.text());   // null: no verse, or an old file (Data output switched off)
    } catch (e) { return null; }
  }
  async function biblePush(all) {
    const L = await load();
    for (const id of BIBLE) {
      const t = L[id]; if (!t || !VMIX.titles.has(t.input)) continue;
      const was = all ? {} : bibleSent[id] || {}, now = await LW.bibleFields(id, verse);
      for (const [k, s] of Object.entries(now)) if (was[k] !== s) {
        if (typeof s === 'boolean') await api(s ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: t.input, SelectedName: k.slice(4) + '.Source' });
        else await api('SetText', { Input: t.input, SelectedName: k + '.Text', Value: s });
      }
      bibleSent[id] = now;
    }
  }
  // follows BibleShow while one of its titles is in use
  function bibleFollow() {
    if (bibleT) return; let n = 0;
    bibleT = setInterval(async () => {
      if (bibleBusy) return; bibleBusy = true;
      try {
        if (++n % 20 === 0) { await vmixState(); const L = await load(), use = [VMIX.active, VMIX.preview, ...Object.values(VMIX.ovs)]; if (!on() || !BIBLE.some(id => L[id] && use.includes(L[id].input))) { clearInterval(bibleT); bibleT = null; return; } }
        if (feederOn) return; const v = await bibleRead(); if (v && (!verse || v.id !== verse.id)) { verse = v; await biblePush(); }
      } catch (e) {} finally { bibleBusy = false; }
    }, 300);
  }
  // the GT input to use instead of the NDI input; '' = done, nothing more to send; null = use NDI
  async function liveTitle(fn, input) {
    const ov = fn.match(/^OverlayInput(\d)(In|Out)$/), lyr = { 'LYRICS - NDI Lower Third': 'LT - Hymn Lyrics', 'LYRICS - NDI Full Screen': 'FS - Hymn Lyrics' }[input], L = await load();
    if (lyr) {
      const g = byId(lyr), t = L[lyr]; if (!t) return null;
      if (ov && ov[2] === 'Out') { await vmixState(); const was = follow.ch === +ov[1]; if (was) follow.ch = 0; return VMIX.ovs[ov[1]] === t.input ? t.input : was ? '' : null; }
      await lyricFeed(); for (let i = 0; i < 12 && !(hymn && hymn.connected); i++) await wait(250);
      if (!(hymn && hymn.connected)) { UI.toast('LyricDisplay was not reached: using its NDI picture', 'warning'); return null; }
      const v = store.get('vals:' + lyr, {}); lyVals[lyr] = v; const p = await ready(g, v); if (!p) return null;
      if (ov) { follow.ch = +ov[1]; feedSync(true); await lyricBar(); return ''; }   // the lower third comes and goes with the words
      feedSync(true);
      return p.input;
    }
    const id = BIBLE[ov ? 1 : 0], t = L[id]; if (!t) return null;
    if (ov && ov[2] === 'Out') { await vmixState(); return VMIX.ovs[ov[1]] === t.input ? t.input : null; }
    const v = await bibleRead(); if (!v) { UI.toast('No text from BibleShow (Options > Configure > Data output): using its NDI picture', 'warning'); return null; }
    verse = v; if (!await ensure(id, t.input)) return null;
    if (t.bg) { const bg = store.get('vals:FS - Bible Verse', {}).bg; await api('SetImage', { Input: t.input, SelectedName: 'bg.Source', Value: pcPath('backgrounds/' + encPath(bgRel(bg && !/[\/.]/.test(bg) && bg !== 'none' ? bg : t.bg))) }); }
    await biblePush(true); bibleFollow(); feedSync(true); return t.input;
  }
  api = async function (fn, p) {
    if (p && /^(BIBLESHOW|LYRICS) - /.test(p.Input || '') && /^(OverlayInput\d(In|Out)|PreviewInput|Fade|CutDirect|Stinger\d)$/.test(fn) && on()) {
      const n = await liveTitle(fn, p.Input); if (n === '') return;
      if (n) { if (/^(Fade|CutDirect|Stinger\d)$/.test(fn)) { await vmixState(); if (VMIX.active === n) return; await wait(250); } return rawApi(fn, { ...p, Input: n }); }
    }
    return rawApi(fn, p);
  };
  window.api = api;

  // ---------- the panel's actions ----------
  const html = { show, hide, update, take, fade };
  const isOverlay = g => g.kind === 'lt' || g.kind === 'bug';
  const ofTitle = (t, name) => !!name && (name === t.input || name.startsWith(t.input + ' ('));
  // hide / update follow what is really on the overlay, so they are right after a page reload or a change of setting
  const onAirGt = async g => {
    if (isObs() || !isOverlay(g)) return null; const t = (await load())[g.id]; if (!t) return null;
    await vmixState(); const n = VMIX.ovs[g.ch]; if (ofTitle(t, n)) return n;
    return dest() === 'inhouse' && on() && VMIX.titles.has(t.input) ? t.input : null;   // in-house only: not on the live overlay
  };
  show = async function (g) {
    const v = { ...vals }; if (LYRIC[g.id]) { lyVals[g.id] = v; setTimeout(() => feedSync(true), 1500); }
    const p = await ready(g, v); if (!p) { if (g.id === 'LT - Hymn Lyrics') follow.ch = 0; return html.show(g); }
    if (isOverlay(g)) {
      if (g.id === 'LT - Hymn Lyrics') { follow.ch = g.ch; await lyricBar(); log('✔ ' + p.input + (hymn && hymn.visible ? ' shown' : ' ready: it comes up when LyricDisplay shows a line')); return; }
      await api('OverlayInput' + g.ch + 'In', { Input: p.input }); OVSHOWN[g.ch] = g.id; log('✔ ' + p.input + ' updated and shown');
    } else { await wait(250); await api('PreviewInput', { Input: p.input }); music(p, v); log('✔ ' + p.input + ' updated and sent to PREVIEW'); }
  };
  hide = async function (g) {
    if (g.id === 'LT - Hymn Lyrics') { follow.ch = 0; feedSync(true); }
    const n = await onAirGt(g); if (!n) return html.hide(g);
    await api('OverlayInput' + g.ch + 'Out', { Input: n }); if (OVSHOWN[g.ch] === g.id) delete OVSHOWN[g.ch];
    log('✔ ' + n + ' hidden');
  };
  update = async function (g) {
    const v = { ...vals }, n = await onAirGt(g), p = await pick(g, v);
    if (!p) return n ? show(g) : html.update(g);   // GT is on air but the new text needs HTML: replace it
    if (n && n !== p.input) return show(g);        // another colour, corner or speed is another input
    if (!n && isOverlay(g) && VMIX.ovs[g.ch] && OVSHOWN[g.ch] === g.id) return html.update(g);   // the HTML version is on air
    if (g.kind === 'layout') { await vmixState(); if (!VMIX.titles.has(p.input)) return html.update(g); }
    if (LYRIC[g.id]) lyVals[g.id] = v;
    const r = await ready(g, v); if (!r) return html.update(g);
    log('✔ ' + r.input + ' updated'); return r.input;
  };
  const toProgram = (name, fn, extra, done) => async function (g) {
    if (g.kind !== 'fs') return html[name](g);
    const v = { ...vals }; if (LYRIC[g.id]) lyVals[g.id] = v;
    const p = await ready(g, v); if (!p) return html[name](g);
    await wait(250); await api(fn, { Input: p.input, ...extra }); music(p, v); log('✔ ' + done + ' ' + p.input);
  };
  take = toProgram('take', 'Stinger1', {}, 'stinger to'); fade = toProgram('fade', 'Fade', { Duration: 1000 }, 'faded to');
  // rundown "Preview" (extras.js): true = done with GT
  window.gtPreview = async g => { const v = { ...vals }; if (LYRIC[g.id]) lyVals[g.id] = v; const p = await ready(g, v); if (!p) return false; await wait(250); await api('PreviewInput', { Input: p.input }); if (g.kind === 'fs') music(p, v); return true; };
  // layouts (extras.js): the frame as a GT input, or null = the HTML frame
  window.gtEnsure = (file, input) => ensure(file, input);   // camera multiview labels (multiview.js)
  window.gtFrame = async (g, v) => { v = { ...v }; if (LYRIC[g.id]) lyVals[g.id] = v; const p = await ready(g, v); return p ? p.input : null; };

  // ---------- Setup > Graphics type ----------
  const btn = document.createElement('button'); btn.textContent = '▤ Graphics type (GT / HTML)'; btn.onclick = page; $('#nav').appendChild(btn);
  async function page() {
    cur = null; document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); btn.classList.add('on');
    const L = await load(), n = Object.keys(L).length, obs = isObs(), gt = on();
    $('#form').innerHTML = `<div class="card"><h2>Graphics type</h2>
      <p class="hint"><b>GT</b>: vMix's own titles for ${n} graphics: lower thirds, full screens, countdown, lyrics, ticker, logos (also the animated ones), the branded background, frames and the camera multiview names. The turning logo (Spin Loop) keeps vMix redrawing it, so it costs more than the others. Much lighter on the computer, because vMix does not need a hidden browser for them. <b>HTML</b>: the original graphics, for everything.</p>
      <p class="hint">With GT on, these still use HTML by themselves: motion backgrounds (in GT they would load the graphics card about twice as much), the in-house screens, a Custom lower third in the centre or on the right, a ticker that runs once or one message at a time, and very long texts. Lyrics need this panel to stay open: it passes the lines from LyricDisplay to vMix.</p>
      ${obs ? '<div class="note">OBS always uses the HTML graphics. GT titles are for vMix.</div>' : `
      <label>Graphics in vMix</label><select id="gtSel"><option value="html">HTML (original)</option><option value="gt" ${gt ? 'selected' : ''}>GT titles (light)</option></select>
      <p class="hint">GT needs the fonts Montserrat and Crimson Text on the vMix computer. Without them the text shows in Segoe UI. Titles that were already in vMix before the fonts were installed need to be added again (or restart vMix).</p>
      <div class="btns"><button class="b" id="gtFonts">Install the fonts on the vMix computer</button><button class="b go" id="gtLoad">Add the GT titles to vMix</button></div>
      <p class="hint">Titles are also added by themselves the first time they are shown (about a second). After adding: vMix → <b>Save Preset</b>.</p>`}
      ${obs ? '' : `<h3 style="margin:18px 0 4px">BibleShow and LyricDisplay</h3>
      <p class="hint">With GT on, the <b>BibleShow</b> and <b>LYRICS - NDI</b> buttons use GT titles with the live text, full screen and lower third. They do not need NDI video. When the text cannot be reached, the NDI input is used as before.</p>
      <p class="hint"><b>In BibleShow, once:</b> Options → Configure → display window / output: tick <b>Data</b>. HIDE in BibleShow does not take the title off: use OFF in this panel.</p>
      <label>Words laptop (In House app: press Share there and type what it shows, for example 192.168.1.20:8200)</label><input type="text" id="gtWords" placeholder="blank = set LyricDisplay and BibleShow below" value="${esc(store.get('words', ''))}">
      <label>Lyrics from</label><select id="gtLySrc"><option value="ld">LyricDisplay</option><option value="ih" ${store.get('lySrc', 'ld') === 'ih' ? 'selected' : ''}>In House app (on the words laptop)</option></select>
      <label>Bible from</label><select id="gtBiSrc"><option value="bs">BibleShow</option><option value="ih" ${store.get('biSrc', store.get('words', '') ? 'ih' : 'bs') === 'ih' ? 'selected' : ''}>In House app (on the words laptop)</option></select>
      <p class="hint">In House app: its own songs and Bible, or what it passes on from LyricDisplay / BibleShow on that laptop (set in that app). Needs the Words laptop box above.</p>
      <label>LyricDisplay computer (blank = the vMix computer)</label><input type="text" id="gtLd" placeholder="for example 192.168.1.20" value="${esc(store.get('ldHost', ''))}">
      <label>BibleShow Output folder (blank = BibleShow on this computer)</label><input type="text" id="gtBs" placeholder="a shared folder (\\\\BIBLE-PC\\Output) or http://ADDRESS:PORT" value="${esc(store.get('bsDir', ''))}">
      <div class="btns"><button class="b" id="gtTest">Test both</button></div>`}
      <div id="gtLog" class="hint" style="margin-top:10px;white-space:pre-line"></div></div>`;
    if (obs) return;
    const out = t => { const e = $('#gtLog'); if (e) e.textContent += t + '\n'; };
    $('#gtSel').onchange = e => { store.set('gfxType', e.target.value); UI.toast(e.target.value === 'gt' ? 'Graphics now use GT titles' : 'Graphics now use HTML'); };
    $('#gtLd').onchange = e => { store.set('ldHost', e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')); if (window.HYMN) location.reload(); };
    $('#gtBs').onchange = e => store.set('bsDir', e.target.value.trim());
    $('#gtLySrc').onchange = e => { store.set('lySrc', e.target.value); if (window.HYMN) location.reload(); };
    $('#gtBiSrc').onchange = e => store.set('biSrc', e.target.value);
    // Words laptop: LyricDisplay on that computer (its own port 4000) and the Bible from the In House app's words feed
    $('#gtWords').onchange = e => {
      const v = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''), host = v.split(':')[0];
      store.set('words', v);
      if (!v) return;
      if (!store.get('ldHost', '')) { store.set('ldHost', host); $('#gtLd').value = host; }
      out('Words laptop set: ' + wordsUrl() + '. Choose Lyrics from / Bible from, then press Test both.');
      if (window.HYMN) setTimeout(() => location.reload(), 1500);
    };
    $('#gtTest').onclick = async () => {
      const v = await bibleRead(); out(v ? '✔ Bible: ' + v.ref : bsWhere().startsWith('http') ? '✕ Bible: no verse from the In House app. Is it open, with Share on, and a verse shown?' : '✕ BibleShow: no text. Tick Data output in BibleShow and show a verse.');
      await lyricFeed(); for (let i = 0; i < 12 && !(hymn && hymn.connected); i++) await wait(250);
      const who = lyFromApp() ? 'In House app' : 'LyricDisplay';
      out(hymn && hymn.connected ? '✔ ' + who + ': connected' + (hymn.title ? ', ' + hymn.title : '') : '✕ ' + who + ': not reached. Is it open on that computer?');
    };
    $('#gtFonts').onclick = async () => {
      let r; try { r = await fetch('/__fonts', { method: 'POST', headers: { 'X-Panel': '1' } }).then(x => x.ok ? x.json() : { error: 'This version of the app cannot install fonts.' }); } catch (e) { r = { error: 'The app did not answer.' }; }
      out(r.error ? '✕ ' + r.error : '✔ ' + r.message);
    };
    $('#gtLoad').onclick = async e => {
      e.target.disabled = true; let made = 0, bad = 0;
      for (const [id, t] of Object.entries(L)) { await vmixState(); if (VMIX.titles.has(t.input)) { out('· ' + t.input + ' is already there'); continue; } if (await ensure(id + (t.variants ? ' (' + t.variants[0] + ')' : ''), t.input)) { made++; out('✔ ' + t.input); } else { bad++; out('✕ ' + t.input + ': not added'); } }
      out(`Added ${made}${bad ? ', not added ' + bad : ''}.`); e.target.disabled = false;
    };
  }
})();
