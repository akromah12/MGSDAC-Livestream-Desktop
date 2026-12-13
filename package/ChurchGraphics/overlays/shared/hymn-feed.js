/* Live hymn feed from LyricDisplay (read-only).
   Connects to LyricDisplay's local server as a read-only "stage" preview client:
   it can only read lyrics, never change anything, and it does not replace the real stage display.

   URL parameters:
     ld=HOST:PORT   LyricDisplay address (default 127.0.0.1:4000)
     follow=0       keep showing even when LyricDisplay's output is switched off (default: follow it)
     book=TEXT      override the book line (default: "SDA Hymnal · English" or "· Twi", detected from the words)

   HYMN.onUpdate(fn) calls fn(info) whenever something changes:
     info = { connected, visible, number, title, book, section, text, lines[], index, songKey }
*/
(function () {
  const Q = new URLSearchParams(location.search);
  const HOST = Q.get('ld') || window.HYMN_LD || '127.0.0.1:4000';   // HYMN_LD: set by the Control Panel (gt.js)
  const FOLLOW = Q.get('follow') !== '0';
  const BOOK = Q.get('book') || '';
  const BASE = 'http://' + HOST;

  const S = { connected: false, lyrics: [], fileName: '', index: null, outputOn: true };
  const subs = [];
  const H = window.HYMN = { onUpdate: fn => { subs.push(fn); fn(info()); }, state: S, refresh: () => emit() };   // refresh: send the state again (tests)

  const TAG = /^\s*\[([^\]]{1,40})\]\s*$/;
  const TWI = /[ɛɔƐƆ]/;

  function itemText(it) {
    if (it == null) return '';
    if (typeof it === 'string') return it;
    if (Array.isArray(it)) return it.map(itemText).join('\n');
    for (const k of ['displayText', 'text', 'content', 'line', 'mainLine']) if (typeof it[k] === 'string') return it[k];
    if (Array.isArray(it.lines)) return it.lines.map(itemText).join('\n');
    if (Array.isArray(it.items)) return it.items.map(itemText).join('\n');
    return '';
  }
  function isTagItem(it) {
    if (it && typeof it === 'object' && /section|tag|header/i.test(it.type || '')) return true;
    return TAG.test(itemText(it));
  }
  function tagName(it) {
    const t = itemText(it); const m = t.match(TAG);
    return (m ? m[1] : t).trim();
  }
  function parseName(fileName) {
    const base = String(fileName || '').replace(/\.(txt|lrc|docx?|rtf|md)$/i, '').trim();
    const m = base.match(/^\s*(\d{1,4})\s*[-.:)]\s*(.+)$/);
    return m ? { number: String(parseInt(m[1], 10)), title: m[2].trim() } : { number: '', title: base };
  }

  const unbracket = s => String(s || '').trim().replace(/^[\[(]\s*/, '').replace(/\s*[\])]$/, '');
  const hasTr = it => it && typeof it === 'object' && typeof it.translation === 'string' && it.translation.trim();

  function info() {
    let { number, title } = parseName(S.fileName);
    // bilingual files are named "001 - English title · Twi title"
    let title2 = '';
    const sp = title.split(/\s+·\s+/);
    if (sp.length > 1) { title = sp[0]; title2 = sp.slice(1).join(' · '); }
    const bilingual = S.lyrics.some(hasTr);
    const all = S.lyrics.map(itemText).join('\n');
    const lang = bilingual ? 'English + Twi' : (TWI.test(all) ? 'Twi' : 'English');
    const n = parseInt(number || '0', 10);
    const book = BOOK || (!n ? '' : n > 695 ? 'Extra Songs · ' + lang : 'SDA Hymnal · ' + lang);   // no hymn number: no book line
    let section = '', text = '', translation = '';
    const i = S.index;
    if (i != null && S.lyrics[i] != null) {
      const cur = S.lyrics[i];
      if (isTagItem(cur)) { section = tagName(cur); text = ''; }
      else {
        if (hasTr(cur)) { text = String(cur.mainLine || '').trim(); translation = unbracket(cur.translation); }
        else text = itemText(cur).trim();
        for (let j = i - 1; j >= 0; j--) if (isTagItem(S.lyrics[j])) { section = tagName(S.lyrics[j]); break; }
      }
    }
    const lines = text ? text.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [];
    const visible = S.connected && !!S.fileName && (lines.length > 0 || !!translation) && (!FOLLOW || S.outputOn);
    // credit: the artists in LyricDisplay's song details; first / last lyric line of the song (for "show the credit on ...")
    const c = S.credits, credit = c && Array.isArray(c.artists) ? c.artists.filter(Boolean).join(', ') : '';
    const words = S.lyrics.map((it, j) => !isTagItem(it) && itemText(it).trim() ? j : -1).filter(j => j >= 0);
    const firstLine = i != null && i === words[0], lastLine = i != null && i === words[words.length - 1];
    return { connected: S.connected, visible, number, title, title2, book, bilingual, section, text: lines.join('\n'), translation, lines, index: i, songKey: S.fileName, credit, firstLine, lastLine };
  }
  function emit() { const x = info(); subs.forEach(fn => { try { fn(x); } catch (e) { console.error(e); } }); }

  function deviceId() {
    try { let d = localStorage.getItem('hymnFeedDevice'); if (!d) { d = 'vmix-hymn-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('hymnFeedDevice', d); } return d; }
    catch (e) { return 'vmix-hymn-' + Math.random().toString(36).slice(2, 10); }
  }
  function loadScript(src) {
    return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
  }
  async function getToken() {
    const r = await fetch(BASE + '/api/auth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientType: 'stage', deviceId: deviceId() }) });
    if (!r.ok) throw new Error('token ' + r.status);
    return (await r.json()).token;
  }

  function applyState(p) {
    if (!p || typeof p !== 'object') return;
    if (Array.isArray(p.lyrics)) S.lyrics = p.lyrics;
    if (typeof p.lyricsFileName === 'string') S.fileName = p.lyricsFileName;
    if ('selectedLine' in p) S.index = (typeof p.selectedLine === 'number') ? p.selectedLine : null;
    if (typeof p.isOutputOn === 'boolean') S.outputOn = p.isOutputOn;
    if ('songCredits' in p) S.credits = p.songCredits || null;
  }

  let sock = null, retry = 2000;
  async function connect() {
    try {
      if (!window.io) await loadScript(BASE + '/socket.io/socket.io.min.js');
      const token = await getToken();
      if (sock) { try { sock.close(); } catch (e) {} }
      sock = window.io(BASE, { auth: { token, purpose: 'vmix-graphics', preview: true, instanceId: 'vmix-graphics-' + Date.now() },
        transports: ['websocket', 'polling'], reconnection: false });
      sock.on('connect', () => { S.connected = true; retry = 2000; sock.emit('clientConnect', { type: 'stage', purpose: 'vmix-graphics' }); sock.emit('requestCurrentState'); emit(); });
      sock.on('currentState', p => { applyState(p); emit(); });
      sock.on('periodicStateSync', p => { applyState(p); emit(); });
      sock.on('lyricsLoad', p => { S.lyrics = Array.isArray(p) ? p : (p && p.lyrics) || []; if (p && typeof p.fileName === 'string') S.fileName = p.fileName; S.index = null; emit(); });
      sock.on('fileNameUpdate', f => { if (typeof f === 'string') { S.fileName = f; emit(); } });
      sock.on('lineUpdate', p => { S.index = p && typeof p.index === 'number' ? p.index : null; emit(); });
      sock.on('songCreditsUpdate', c => { S.credits = c || null; emit(); });
      sock.on('outputToggle', on => { if (typeof on === 'boolean') { S.outputOn = on; emit(); } });
      sock.on('heartbeat_ack', () => {});
      const lost = () => { if (S.connected) { S.connected = false; emit(); } schedule(); };
      sock.on('disconnect', lost);
      sock.on('connect_error', lost);
    } catch (e) {
      S.connected = false; emit(); schedule();
    }
  }
  let timer = null;
  function schedule() { if (timer) return; timer = setTimeout(() => { timer = null; connect(); }, retry); retry = Math.min(retry * 1.5, 15000); }

  setInterval(() => { if (sock && sock.connected) sock.emit('heartbeat'); }, 20000);
  connect();
})();
