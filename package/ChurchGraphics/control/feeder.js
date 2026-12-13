/* The app's hidden feeder (feeder.html, opened by the app in a window nobody sees, also in agent mode).
   Keeps the GT lyric and Bible titles filled while the app runs, with or without a panel window:
   - LyricDisplay lines (overlays/shared/hymn-feed.js) go to FS / LT - Hymn Lyrics and FRAME - Lyrics Band,
     and the hymn lower third comes and goes with the words when the panel left it "following".
   - BibleShow verses (its Data output, through the app's /__bibleshow) go to the BibleShow GT titles.
   The panel leaves its settings at /__feed (vMix address, LyricDisplay computer, BibleShow folder, the graphics' settings);
   vMix is reached through the app (/__vmix), so it also works when vMix runs on another computer (vMix Web Controller on).
   The feeder says it is running every 2 s (/__feed?beat=1): the panel then leaves the feeding to it. */
(function () {
  const LW = window.LIVEWORDS, H = { 'X-Panel': '1' };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let cfg = {}, rev = null, LIST = null;
  const vals = id => (cfg.vals && cfg.vals[id]) || {};
  const live = () => !!(cfg.on && cfg.vmix);

  // ---------- vMix, through the app ----------
  const relay = q => fetch('/__vmix?h=' + encodeURIComponent(cfg.vmix) + (q ? '&' + q : ''), { cache: 'no-store' });
  const api = (fn, p) => relay(new URLSearchParams(Object.assign({ Function: fn }, p || {})).toString()).catch(() => null);
  let V = { titles: new Set(), use: [], ovs: {} };
  async function state() {
    try {
      const r = await relay(''); if (!r.ok) return V;
      const x = new DOMParser().parseFromString(await r.text(), 'text/xml'), ins = [...x.querySelectorAll('inputs > input')];
      const title = n => { const i = ins.find(e => e.getAttribute('number') === n); return i ? i.getAttribute('title') : ''; };
      const ovs = {}; x.querySelectorAll('overlays > overlay').forEach(o => { const t = title(o.textContent.trim()); if (t) ovs[o.getAttribute('number')] = t; });
      const act = title((x.querySelector('active') || {}).textContent), pvw = title((x.querySelector('preview') || {}).textContent);
      V = { titles: new Set(ins.map(i => i.getAttribute('title'))), use: [act, pvw, ...Object.values(ovs)], ovs };
    } catch (e) {}
    return V;
  }
  const load = async () => { if (!LIST) try { const r = await fetch('../titles/titles.json', { cache: 'no-store' }); if (r.ok) LIST = await r.json(); } catch (e) {} return LIST || {}; };

  // one field at a time, only what changed since the last send (reset when the panel shows a graphic again: rev)
  let sent = {};
  async function fill(input, now) {
    const was = sent[input] || (sent[input] = {});
    for (const [k, s] of Object.entries(now)) {
      if (was[k] === s) continue; was[k] = s;
      if (typeof s === 'boolean') await api(s ? 'SetImageVisibleOn' : 'SetImageVisibleOff', { Input: input, SelectedName: k + '.Source' });
      else await api('SetText', { Input: input, SelectedName: k + '.Text', Value: s });
    }
  }

  // ---------- lyrics ----------
  let hymn = null, feedFor = null, busy = false, again = false;
  function lyricFeed() {
    // LyricDisplay: the computer set on the panel's Graphics type page, else the vMix computer
    const want = cfg.feed ? 'feed ' + cfg.feed : cfg.ld || '';   // cfg.feed: the In House app on the words laptop
    if (feedFor !== null) { if (want !== feedFor) location.reload(); return; }   // another LyricDisplay: start again
    feedFor = want; if (cfg.feed) window.HYMN_FEED = cfg.feed; else if (want) window.HYMN_LD = /:\d+$/.test(want) ? want : want + ':4000';
    const s = document.createElement('script'); s.src = '../overlays/shared/hymn-feed.js';
    s.onload = () => window.HYMN.onUpdate(x => { hymn = x; lyrics(); }); document.head.appendChild(s);
  }
  async function lyrics() {
    if (!live() || !hymn) return; if (busy) { again = true; return; } busy = true;
    try {
      do {
        again = false; const L = await load();
        for (const id of Object.keys(LW.LYRIC)) {
          const t = L[id]; if (!t || !V.titles.has(t.input)) continue;
          const { txt, pic } = LW.LYRIC[id](hymn, vals(id));
          const now = { ...txt }; for (const [k, y] of Object.entries(pic || {})) now[k] = y; await fill(t.input, now);
        }
        // the hymn lower third comes and goes with the words
        const t = L['LT - Hymn Lyrics'], ch = +cfg.follow || 0;
        if (t && ch && V.titles.has(t.input)) {
          const up = V.ovs[ch] === t.input;
          if (hymn.visible && !up) { await api('OverlayInput' + ch + 'In', { Input: t.input }); V.ovs[ch] = t.input; }
          else if (!hymn.visible && up) { await api('OverlayInput' + ch + 'Out', { Input: t.input }); delete V.ovs[ch]; }
        }
      } while (again);
    } catch (e) {} finally { busy = false; }
  }

  // ---------- Bible: while a BibleShow title is in use ----------
  let verse = null, bibleOn = false;
  async function bible() {
    if (!live() || !bibleOn) return;
    try {
      const r = await fetch('/__bibleshow?d=' + encodeURIComponent(cfg.bs || ''), { cache: 'no-store', headers: H }); if (!r.ok) return;
      const v = LW.bibleParse(await r.text()); if (!v) return;
      const fresh = !verse || v.id !== verse.id; verse = v;
      const L = await load();
      for (const id of LW.BIBLE) { const t = L[id]; if (t && V.titles.has(t.input) && (fresh || !sent[t.input])) await fill(t.input, Object.fromEntries(Object.entries(await LW.bibleFields(id, v)).map(([k, s]) => [k.replace(/^pic /, ''), s]))); }
    } catch (e) {}
  }

  // ---------- settings from the panel, what is in use in vMix ----------
  async function settings() {
    try {
      const r = await fetch('/__feed', { cache: 'no-store', headers: H }); if (!r.ok) return;
      const c = (await r.json()).cfg || {};
      if (c.rev !== rev) { rev = c.rev; sent = {}; }
      cfg = c;
    } catch (e) {}
  }
  async function loop() {
    for (;;) {
      await settings();
      if (live()) {
        fetch('/__feed?beat=1', { method: 'POST', headers: H }).catch(() => {});
        await state(); const L = await load();
        const inUse = id => L[id] && V.use.includes(L[id].input);
        // a lyric title in vMix (or the hymn lower third following the words): listen to LyricDisplay
        if (feedFor !== null || +cfg.follow || Object.keys(LW.LYRIC).some(inUse)) { lyricFeed(); lyrics(); }
        bibleOn = LW.BIBLE.some(inUse);
      }
      await wait(2000);
    }
  }
  setInterval(bible, 400);
  loop();
})();
