/* Live words for the vMix GT titles: what each lyric / Bible title shows for a LyricDisplay line or a BibleShow verse.
   Used by the panel (gt.js) and by the app's hidden feeder page (feeder.js), which keeps the titles filled with no panel open.
   LyricDisplay lines come from overlays/shared/hymn-feed.js; BibleShow verses from its Data output (Output\data1.xml). */
(function () {
  // ---------- measuring (the panel's own fonts) ----------
  let fonts = null;
  const face = (name, file, d) => new FontFace(name, `url("${new URL('../fonts/' + file, location.href).href}")`, d).load().then(f => document.fonts.add(f)).catch(() => {});
  const needFonts = () => fonts || (fonts = Promise.all([face('GT Measure', 'Montserrat.ttf', { weight: '100 900' }), face('GT Serif', 'CrimsonText-Regular.ttf', {})]));
  const cx = document.createElement('canvas').getContext('2d');
  function lineCount(s, size, max) {   // lines a Crimson text needs
    cx.font = `400 ${size}px "GT Serif", serif`; let n = 0;
    for (const par of s.split(/\r?\n/)) { let l = ''; n++; for (const w of par.split(/\s+/)) { const t = l ? l + ' ' + w : w; if (l && cx.measureText(t).width > max) { n++; l = w; } else l = t; } }
    return n;
  }

  // ---------- lyrics ----------
  const songKind = (x, v) => v.kind || (!x.number || parseInt(x.number, 10) > 695 ? 'Song' : 'Hymn');   // no number: a song
  const words = x => { const two = !!x.translation, s = x.visible ? x.text : ''; return { text: two ? '' : s, text2: two ? s : '', tr: x.visible ? x.translation || '' : '' }; };
  // the credit (artists from LyricDisplay's song details), on the lines LyricDisplay's own "Show credits" choices would use
  const CREDIT_WHEN = { 'First & last line': 'fl', 'First line': 'f', 'Last line': 'l', 'Every line': 'a', 'Off': '' };
  function credit(x, v) {   // the credit text for this line, or ''
    const w = v.credit in CREDIT_WHEN ? CREDIT_WHEN[v.credit] : 'fl';
    return x.visible && x.credit && (w === 'a' || (w.includes('f') && x.firstLine) || (w.includes('l') && x.lastLine)) ? x.credit : '';
  }
  const LYRIC = {
    // lower third: the credit inside the bar, on the right of the title line
    'LT - Hymn Lyrics': (x, v) => ({ txt: { label: songKind(x, v), num: x.number || '', meta: [x.title, x.title2].filter(Boolean).join('  ·  ') + (x.section ? '   •   ' + x.section : ''), ...words(x), credit: credit(x, v) } }),
    // full screen: the credit on the card under the title ('credit 1' takes the Twi title's place when there is none)
    'FS - Hymn Lyrics': (x, v) => { const song = x.connected && !!x.songKey, s = song ? x : { text: '', visible: false }, c = credit(s, v); return { txt: { kind: song ? songKind(x, v) : '', num: s.number || '', title: s.title || '', title2: s.title2 || '', book: song ? v.book || x.book : '', sec: s.section || '', ...words(s), 'credit 1': s.title2 ? '' : c, 'credit 2': s.title2 ? c : '' }, pic: { card: song, 'card glow': song, 'card edge': song, divider: !!(s.visible && s.translation) } }; },
    'FRAME - Lyrics Band': (x, v) => { const s = v.lyrics === 'off' || !x.visible ? { text: '' } : x; return { txt: { meta: [s.number ? songKind(s, v) + ' ' + s.number : '', s.title].filter(Boolean).join(' · ') + (s.section ? '   •   ' + s.section : ''), ...words(s) } }; },
  };

  // ---------- Bible ----------
  const BIBLE = ['BIBLESHOW - NDI', 'BIBLESHOW - Lower Third'];
  // BibleShow's data1.xml: the verse, or null when there is none / the file is old (Data output switched off)
  function bibleParse(xml) {
    const x = new DOMParser().parseFromString(xml, 'text/xml'), q = n => { const e = x.querySelector(n); return e ? e.textContent.trim() : ''; };
    const id = q('TimeCode'), age = Date.now() - (Number(id) / 1e4 - 11644473600000);   // Windows file time
    const v = { id, ref: q('Reference').replace(/\s*\([^()]*\)\s*$/, ''), text: q('Scripture').replace(/\s*⏎\s*/g, '\n'), version: q('BibleVersion') };
    return v.text && age < 6 * 3600000 ? v : null;
  }
  // what one Bible title shows: texts, and 'pic <name>' = true / false for pictures
  async function bibleFields(id, verse) {
    const now = {};
    if (id === BIBLE[1]) Object.assign(now, { ref: verse.ref, version: verse.version, text: verse.text });
    else { await needFonts(); const n = lineCount(verse.text, 76, 1520), use = n <= 2 ? 's' : n <= 4 ? 'm' : 'l'; for (const z of ['s', 'm', 'l']) { for (const k of ['ref', 'text', 'version']) now[k + ' ' + z] = z === use ? verse[k] : ''; now['pic rule ' + z] = z === use; } }
    return now;
  }

  window.LIVEWORDS = { needFonts, lineCount, LYRIC, BIBLE, bibleParse, bibleFields, CREDIT_WHEN: Object.keys(CREDIT_WHEN) };
})();
