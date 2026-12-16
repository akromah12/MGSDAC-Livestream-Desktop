/* vMix requests never pile up. The panel asks vMix for its state about once a second (cameras, presentations, music,
   videos, recording). When vMix is slow or out of reach those questions used to wait, more were sent each second, and
   the browser (6 connections at once to one address) queued the buttons' commands behind them: a click went out late.
   Now: a question already on its way is not asked again (the second one shares the answer), every vMix request gives
   up after a few seconds, and commands (Function=...) always go out at once. Loaded before every other script. */
(function () {
  if (window.__vmixNet) return; window.__vmixNet = true;
  const f0 = window.fetch.bind(window);
  const urlOf = i => typeof i === 'string' ? i : (i && i.url) || '';
  const isVmix = u => /^\/__vmix\?/.test(u) || /^https?:\/\/[^/]+\/api\/?(\?|$)/i.test(u);
  const busy = new Map();
  function send(input, init, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    const theirs = init && init.signal;
    if (theirs) { if (theirs.aborted) ac.abort(); else theirs.addEventListener('abort', () => ac.abort(), { once: true }); }
    return f0(input, Object.assign({}, init || {}, { signal: ac.signal })).finally(() => clearTimeout(t));
  }
  window.fetch = (input, init) => {
    const u = urlOf(input);
    if (!isVmix(u)) return f0(input, init);
    const method = ((init && init.method) || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
    if (/[?&]Function=/i.test(u) || method !== 'GET') return send(input, init, 6000);
    let p = busy.get(u);
    if (!p) { p = send(input, init, 4000); busy.set(u, p); p.then(() => busy.delete(u), () => busy.delete(u)); }
    return p.then(r => r.clone());
  };
})();
