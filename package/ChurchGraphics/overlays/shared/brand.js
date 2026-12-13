/* Shared runtime for all overlays.
   URL parameters fill [data-f="key"] elements. Extra controls:
     out=1      load already showing, then animate OUT (used by the Control Panel "Hide")
     hold=SEC   animate out automatically after SEC seconds
     static=1   no animation (for still exports / BibleShow)
     bg=NAME    background file name in /backgrounds without "BG - " and ".png" (e.g. bg=Scripture Navy)
*/
(function () {
  const Q = new URLSearchParams(location.search);
  const B = window.BRAND = {
    q: (k, d) => { const v = Q.get(k); return v === null || v === '' ? d : v; },
    has: k => Q.has(k) && Q.get(k) !== '',
  };

  /* Background effects (drifting particles, slow background zoom) redraw nonstop and load the
     graphics card even when a graphic is off air. Off by default; fx=1 turns them on, and pages
     whose whole purpose is movement (MOTION - ...) set <body data-fx="on">. */
  B.fx = B.has('fx') ? B.q('fx') !== '0' : (document.body && document.body.dataset.fx === 'on');
  document.documentElement.classList.toggle('fx', !!B.fx);

  /* The church's colours from the panel (Setup -> Church name, logo and colours): cc= main, ch= highlight,
     cd= dark, each 6 hex digits. They replace this file's colours, so every graphic follows. */
  (function () {
    const hx = k => { const v = B.q(k); return v && /^#?[0-9a-f]{6}$/i.test(v) ? '#' + v.replace('#', '') : null; };
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
    const rgba = (h, a) => 'rgba(' + rgb(h).join(', ') + ', ' + a + ')';
    const s = document.documentElement.style, m = hx('cc'), h = hx('ch'), d = hx('cd');
    if (m) {
      s.setProperty('--orange', m); s.setProperty('--orange-deep', mix(m, '#000000', .25));
      s.setProperty('--chip', 'radial-gradient(circle at 50% 28%, ' + mix(m, '#000000', .35) + ' 0%, ' + mix(m, '#000000', .65) + ' 55%, ' + mix(m, '#000000', .82) + ' 100%)');
    }
    if (h) { s.setProperty('--gold', h); s.setProperty('--gold-soft', mix(h, '#ffffff', .25)); }
    if (d) {
      const ink = mix(d, '#000000', .45), navy = mix(d, '#000000', .2);
      s.setProperty('--charcoal', d); s.setProperty('--ink', ink); s.setProperty('--navy', navy);
      s.setProperty('--glass', rgba(ink, .86)); s.setProperty('--glass-navy', rgba(navy, .86));
    }
  })();

  B.bind = function (defaults) {
    Object.entries(defaults).forEach(([k, d]) => {
      const v = B.q(k, d);
      document.querySelectorAll('[data-f="' + k + '"]').forEach(el => {
        el.textContent = v;
        el.classList.toggle('empty', !v || v === '-');
      });
    });
    B.images();
    B.brandbar();
  };

  /* Top-left brand bar ("ANZGAC" + event line): org=TEXT and event=TEXT replace them ("-" hides one). */
  B.brandbar = function () {
    document.querySelectorAll('.brandbar .nm').forEach(nm => {
      const b = nm.querySelector('b'); let t = null;
      nm.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) t = n; });
      if (B.has('org') && b) { const v = B.q('org'); b.textContent = v === '-' ? '' : v; b.style.display = v === '-' ? 'none' : ''; }
      if (B.has('event')) { const v = B.q('event'); if (!t) { t = document.createTextNode(''); nm.appendChild(t); } t.textContent = v === '-' ? '' : v; }
    });
  };

  /* Images you can swap:
       logo=FILE   replaces the church logo on any graphic
       <img data-img="KEY"> elements are replaced by KEY=FILE (e.g. icon=, qr=)
     FILE is a name in ChurchGraphics\images (e.g. new-qr.png), a full path
     (C:\Pictures\qr.png) or a web address. "-" hides the image. */
  B.imgSrc = function (v) {
    v = String(v).trim();
    if (/^(https?:|file:|data:)/i.test(v)) return v;
    if (/^[a-zA-Z]:[\\/]/.test(v)) return 'file:///' + encodeURI(v.replace(/\\/g, '/'));
    return '../images/' + encodeURI(v.replace(/\\/g, '/'));
  };
  B.images = function () {
    const set = (img, v) => {
      if (v === '-') { img.classList.add('empty'); return; }
      img.classList.remove('empty'); img.src = B.imgSrc(v);
    };
    if (B.has('logo')) document.querySelectorAll('img[src*="/logo/"]:not([data-img])').forEach(img => set(img, B.q('logo')));
    document.querySelectorAll('img[data-img]').forEach(img => { const k = img.dataset.img; if (B.has(k)) set(img, B.q(k)); });
  };

  B.setBg = function (def) {
    const name = B.q('bg', def);
    // built-in backgrounds by name ("Scripture Navy"), uploaded ones by file ("custom/poster.jpg", Images page)
    const file = /[\/.]/.test(name) ? encodeURI(name) : 'BG - ' + name + '.png';
    document.querySelectorAll('.scene .bg').forEach(el => {
      el.style.backgroundImage = 'url("../backgrounds/' + file + '")';
    });
    return name;
  };

  // shrink text until it fits its box
  B.fit = function (el, max, min) {
    if (!el) return;
    let s = max; el.style.fontSize = s + 'px';
    const box = el.parentElement;
    while (s > min && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2 || box.scrollHeight > box.clientHeight + 2)) {
      s -= 2; el.style.fontSize = s + 'px';
    }
  };

  B.out = function () { document.body.classList.remove('in'); document.body.classList.add('out'); };

  B.start = function (ready) {
    const go = () => {
      if (ready) ready();
      if (B.has('static')) { document.body.classList.add('static'); return; }
      if (B.has('out')) {
        document.body.classList.add('static');
        requestAnimationFrame(() => requestAnimationFrame(() => { document.body.classList.remove('static'); B.out(); }));
        return;
      }
      requestAnimationFrame(() => document.body.classList.add('in'));
      const hold = parseFloat(B.q('hold', '0'));
      if (hold > 0) setTimeout(B.out, hold * 1000);
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(go, 60));
  };

  // soft drifting bokeh / ember particles on a canvas
  B.particles = function (canvas, opts) {
    if (!canvas) return;
    if (!B.fx) { canvas.style.display = 'none'; return; }
    const o = Object.assign({ count: 46, colors: ['252,163,17', '245,130,31', '244,237,228'], rise: .25, size: [3, 26], alpha: .5 }, opts || {});
    const ctx = canvas.getContext('2d'); canvas.width = 1920; canvas.height = 1080;
    const P = Array.from({ length: o.count }, () => mk(true));
    function mk(any) {
      const r = o.size[0] + Math.random() ** 2 * (o.size[1] - o.size[0]);
      return { x: Math.random() * 1920, y: any ? Math.random() * 1080 : 1080 + r * 2, r,
        vx: (Math.random() - .5) * .25, vy: -(o.rise * (.4 + Math.random())) * (1 + 6 / r),
        c: o.colors[Math.floor(Math.random() * o.colors.length)], a: o.alpha * (.3 + Math.random() * .7),
        t: Math.random() * 6.28, blur: r > 12 };
    }
    (function frame() {
      ctx.clearRect(0, 0, 1920, 1080);
      for (const p of P) {
        p.x += p.vx + Math.sin(p.t += .006) * .15; p.y += p.vy;
        if (p.y < -60) Object.assign(p, mk(false));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        const a = p.a * (0.75 + 0.25 * Math.sin(p.t * 3));
        g.addColorStop(0, 'rgba(' + p.c + ',' + a + ')');
        g.addColorStop(p.blur ? .55 : .7, 'rgba(' + p.c + ',' + a * .55 + ')');
        g.addColorStop(1, 'rgba(' + p.c + ',0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
      requestAnimationFrame(frame);
    })();
  };
})();
