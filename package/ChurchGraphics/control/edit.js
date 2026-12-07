/* Basic editing for pictures and videos, from any device (PC, iPad, phone):
   rotate, flip, crop (free or 16:9 / 9:16 / 1:1 / 4:3), brightness / contrast / saturation, and for videos a start / end trim.
   MediaEdit.open({ kind: 'image' | 'video', url, name }) -> Promise<File | null>
   - pictures: the edited picture (same name to replace the original, or "<name>-edited")
   - videos: the browser plays the video once (at normal speed) and records the edited copy ("<name>-edited.webm" or .mp4),
     so a 3 minute video takes about 3 minutes. The original file is never changed.
   The caller uploads the file. Same file in the MGSDA and ANZGAC packages. */
(function () {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const mmss = s => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s - m * 60)).padStart(2, '0'); };
  const FILTER_OK = (() => { try { const x = document.createElement('canvas').getContext('2d'); x.filter = 'blur(1px)'; return x.filter === 'blur(1px)'; } catch (e) { return false; } })();
  const ASPECTS = [['Free', 0], ['16:9', 16 / 9], ['9:16', 9 / 16], ['1:1', 1], ['4:3', 4 / 3]];

  document.head.insertAdjacentHTML('beforeend', `<style id="medCss">
  .med-bg { position:fixed; inset:0; z-index:9000; background:rgba(0,0,0,.72); display:flex; align-items:center; justify-content:center; padding:12px; }
  .med { background:var(--ink, #0b1712); color:var(--cream, #f5f1e6); border:1px solid var(--line, rgba(255,255,255,.15)); width:min(880px, 100%); max-height:100%; overflow:auto; padding:14px 16px; font-size:13px; }
  .med-h { display:flex; align-items:center; gap:10px; margin-bottom:10px; } .med-h b { flex:1; font-size:15px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .med-stage { display:flex; justify-content:center; background:#000 repeating-conic-gradient(#1c1c1c 0 25%, #111 0 50%) 0 0/16px 16px; padding:10px; touch-action:none; }
  .med-wrap { position:relative; overflow:hidden; line-height:0; } .med-wrap canvas { display:block; }
  .med-crop { position:absolute; border:2px solid #ffc23d; box-shadow:0 0 0 9999px rgba(0,0,0,.55); cursor:move; touch-action:none; }
  .med-crop i { position:absolute; width:18px; height:18px; background:#ffc23d; border:2px solid #000; touch-action:none; }
  .med-crop i.tl { left:-10px; top:-10px; cursor:nwse-resize; } .med-crop i.tr { right:-10px; top:-10px; cursor:nesw-resize; }
  .med-crop i.bl { left:-10px; bottom:-10px; cursor:nesw-resize; } .med-crop i.br { right:-10px; bottom:-10px; cursor:nwse-resize; }
  .med-row { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:10px 0 0; } .med-row .lb { color:var(--mut, #aaa); margin-right:2px; }
  .med-row button { padding:7px 10px; font-size:12px; } .med-row input[type=range] { flex:1; min-width:140px; }
  .med-sl { display:grid; grid-template-columns:90px 1fr 46px; gap:4px 10px; align-items:center; margin-top:10px; }
  .med-f { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:14px; border-top:1px solid var(--line, rgba(255,255,255,.15)); padding-top:12px; }
  .med-f input[type=text] { flex:1; min-width:180px; } .med-msg { margin-top:8px; min-height:18px; color:#ffc23d; }
  .med-msg.bad { color:#ffb3bc; } .med-pg { height:8px; background:rgba(255,255,255,.12); margin-top:6px; } .med-pg i { display:block; height:100%; width:0; background:#ffc23d; }
  </style>`);

  // draw the source rotated / flipped / filtered, cropped to cp (pixels in the rotated frame), into an ow x oh canvas
  function paint(ctx, src, sw, sh, st, cp, ow, oh) {
    const rw = st.rot % 180 ? sh : sw, rh = st.rot % 180 ? sw : sh;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ow, oh);
    if (FILTER_OK) ctx.filter = filt(st);
    ctx.scale(ow / cp.w, oh / cp.h); ctx.translate(-cp.x, -cp.y);
    ctx.translate(rw / 2, rh / 2); ctx.rotate(st.rot * Math.PI / 180); ctx.scale(st.fh ? -1 : 1, st.fv ? -1 : 1);
    ctx.drawImage(src, -sw / 2, -sh / 2, sw, sh); ctx.restore();
    if (!FILTER_OK && (st.b !== 100 || st.c !== 100 || st.s !== 100)) pixels(ctx, ow, oh, st);
  }
  const filt = st => `brightness(${st.b}%) contrast(${st.c}%) saturate(${st.s}%)`;
  function pixels(ctx, w, h, st) {   // same maths as the CSS filters, for browsers without canvas filters
    const im = ctx.getImageData(0, 0, w, h), d = im.data, b = st.b / 100, c = st.c / 100, s = st.s / 100;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] * b, g = d[i + 1] * b, bl = d[i + 2] * b;
      r = (r - 127.5) * c + 127.5; g = (g - 127.5) * c + 127.5; bl = (bl - 127.5) * c + 127.5;
      const l = .2126 * r + .7152 * g + .0722 * bl;
      d[i] = l + (r - l) * s; d[i + 1] = l + (g - l) * s; d[i + 2] = l + (bl - l) * s;
    }
    ctx.putImageData(im, 0, 0);
  }

  // MediaRecorder WebM files have no duration, so vMix / OBS show 0:00 and cannot seek: write it into the Info element
  async function fixWebm(blob, ms) {
    const head = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
    let i = -1; for (let k = 0; k < head.length - 4; k++) if (head[k] === 0x15 && head[k + 1] === 0x49 && head[k + 2] === 0xA9 && head[k + 3] === 0x66) { i = k; break; }
    if (i < 0) return blob;
    const f = head[i + 4]; let len = 1; while (len <= 8 && !(f & (0x80 >> (len - 1)))) len++;
    if (len > 8) return blob;
    let size = f & (0xFF >> len); for (let k = 1; k < len; k++) size = size * 256 + head[i + 4 + k];
    const p = i + 4 + len, e = p + size; if (e > head.length) return blob;
    const pay = head.slice(p, e);
    for (let k = 0; k < pay.length - 1; k++) if (pay[k] === 0x44 && pay[k + 1] === 0x89) return blob;   // already has one
    const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, ms);
    const n = pay.length + dur.length, sz = new Uint8Array(8); sz[0] = 0x01; for (let k = 7, v = n; k >= 1; k--, v = Math.floor(v / 256)) sz[k] = v & 255;
    return new Blob([head.slice(0, i + 4), sz, pay, dur, blob.slice(e)], { type: blob.type });
  }

  function open({ kind, url, name }) {
    const video = kind === 'video';
    return new Promise(done => {
      const st = { rot: 0, fh: false, fv: false, b: 100, c: 100, s: 100, ar: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, t0: 0, t1: 0 };
      const base = name.replace(/\.[^.]*$/, ''), ext = (name.match(/\.[^.]*$/) || ['.png'])[0];
      const bg = document.createElement('div'); bg.className = 'med-bg';
      bg.innerHTML = `<div class="med">
        <div class="med-h"><b>Edit: ${esc(name)}</b><button class="b" data-m="close">✕</button></div>
        <div class="med-stage"><div class="med-wrap"><canvas></canvas><div class="med-crop"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div></div></div>
        ${video ? `<div class="med-row"><input type="range" data-m="t" min="0" max="1000" value="0"><span data-m="tt">0:00</span></div>
          <div class="med-row"><span class="lb">Trim</span><button class="b" data-m="in">⇤ Start here</button><button class="b" data-m="out">End here ⇥</button><span data-m="trim"></span><button class="b" data-m="trimx">Whole video</button></div>` : ''}
        <div class="med-row"><span class="lb">Turn</span><button class="b" data-m="l">⟲ Left</button><button class="b" data-m="r">⟳ Right</button><button class="b" data-m="fh">⇋ Flip</button><button class="b" data-m="fv">⇵ Upside down</button></div>
        <div class="med-row"><span class="lb">Crop</span>${ASPECTS.map(([n, a]) => `<button class="b ${a ? '' : 'go'}" data-ar="${a}">${n}</button>`).join('')}<button class="b" data-m="reset">Undo all</button></div>
        ${FILTER_OK || !video ? `<div class="med-sl">${[['b', 'Brightness'], ['c', 'Contrast'], ['s', 'Colour']].map(([k, l]) => `<span>${l}</span><input type="range" data-f="${k}" min="0" max="200" value="100"><span data-fv="${k}">100%</span>`).join('')}</div>` : ''}
        <div class="med-f"><span>Save as</span><input type="text" data-m="name" value="${esc(base + '-edited')}"><span>${video ? '' : esc(ext)}</span>
          ${video ? '' : `<label class="mtog"><input type="checkbox" data-m="repl"> Replace the original</label>`}
          <button class="b" data-m="close">Cancel</button><button class="b go" data-m="save">${video ? 'Make edited copy' : 'Save'}</button></div>
        <div class="med-msg"></div>${video ? '<div class="med-pg" hidden><i></i></div>' : ''}</div>`;
      document.body.appendChild(bg);
      const q = s => bg.querySelector(s), cv = q('canvas'), ctx = cv.getContext('2d'), box = q('.med-crop'), msg = q('.med-msg');
      const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); };
      let src, sw = 0, sh = 0, busy = false, stop = null;
      const close = r => { if (busy && !r) { if (stop) stop(); return; } bg.remove(); if (src && video) { src.removeAttribute('src'); src.load(); } done(r || null); };
      bg.querySelectorAll('[data-m="close"]').forEach(b => b.onclick = () => close(null));
      const rot = () => st.rot % 180 ? [sh, sw] : [sw, sh];

      // preview size and drawing
      let pw = 0, ph = 0;
      function layout() {
        const [rw, rh] = rot(); if (!rw) return;
        const maxW = Math.min(840, q('.med-stage').clientWidth - 20), maxH = Math.max(200, Math.min(460, innerHeight - 380));
        const k = Math.min(maxW / rw, maxH / rh); pw = Math.round(rw * k); ph = Math.round(rh * k);
        const dpr = Math.min(2, devicePixelRatio || 1); cv.width = pw * dpr; cv.height = ph * dpr; cv.style.width = pw + 'px'; cv.style.height = ph + 'px';
        draw();
      }
      function draw() {
        const [rw, rh] = rot(); if (!rw) return;
        paint(ctx, src, sw, sh, st, { x: 0, y: 0, w: rw, h: rh }, cv.width, cv.height);
        const c = st.crop; Object.assign(box.style, { left: c.x * pw + 'px', top: c.y * ph + 'px', width: c.w * pw + 'px', height: c.h * ph + 'px' });
      }
      function fitAspect() {   // biggest centred box with the chosen shape
        const [rw, rh] = rot(); if (!st.ar) { st.crop = { x: 0, y: 0, w: 1, h: 1 }; return; }
        let w = 1, h = rw / (st.ar * rh); if (h > 1) { h = 1; w = st.ar * rh / rw; }
        st.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
      }

      // crop box: drag to move, corners to resize (mouse and touch)
      box.onpointerdown = e => {
        e.preventDefault(); const h = e.target.tagName === 'I' ? e.target.className : '', c0 = Object.assign({}, st.crop), x0 = e.clientX, y0 = e.clientY;
        const [rw, rh] = rot(); box.setPointerCapture(e.pointerId);
        box.onpointermove = m => {
          const dx = (m.clientX - x0) / pw, dy = (m.clientY - y0) / ph; let { x, y, w, h: hh } = c0;
          if (!h) { x = Math.min(1 - w, Math.max(0, x + dx)); y = Math.min(1 - hh, Math.max(0, y + dy)); }
          else {
            const L = h[1] === 'l', T = h[0] === 't', ax = L ? x + w : x, ay = T ? y + hh : y;   // the fixed corner
            w = Math.max(.05, Math.min(L ? ax : 1 - ax, w + (L ? -dx : dx)));
            hh = st.ar ? w * rw / (st.ar * rh) : Math.max(.05, Math.min(T ? ay : 1 - ay, hh + (T ? -dy : dy)));
            if (st.ar && hh > (T ? ay : 1 - ay)) { hh = T ? ay : 1 - ay; w = hh * st.ar * rh / rw; }
            x = L ? ax - w : ax; y = T ? ay - hh : ay;
          }
          st.crop = { x, y, w, h: hh }; draw();
        };
        box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
      };
      const turn = d => { st.rot = (st.rot + d + 360) % 360; fitAspect(); layout(); };
      q('[data-m="l"]').onclick = () => turn(-90); q('[data-m="r"]').onclick = () => turn(90);
      q('[data-m="fh"]').onclick = () => { st.fh = !st.fh; draw(); }; q('[data-m="fv"]').onclick = () => { st.fv = !st.fv; draw(); };
      bg.querySelectorAll('[data-ar]').forEach(b => b.onclick = () => { st.ar = +b.dataset.ar; bg.querySelectorAll('[data-ar]').forEach(o => o.classList.toggle('go', o === b)); fitAspect(); draw(); });
      bg.querySelectorAll('[data-f]').forEach(r => r.oninput = () => { st[r.dataset.f] = +r.value; q(`[data-fv="${r.dataset.f}"]`).textContent = r.value + '%'; draw(); });
      q('[data-m="reset"]').onclick = () => {
        Object.assign(st, { rot: 0, fh: false, fv: false, b: 100, c: 100, s: 100, ar: 0 }); fitAspect();
        bg.querySelectorAll('[data-f]').forEach(r => { r.value = 100; q(`[data-fv="${r.dataset.f}"]`).textContent = '100%'; });
        bg.querySelectorAll('[data-ar]').forEach(o => o.classList.toggle('go', o.dataset.ar === '0'));
        if (video) { st.t0 = 0; st.t1 = src.duration; showTrim(); }
        layout();
      };
      const repl = q('[data-m="repl"]'); if (repl) repl.onchange = () => { q('[data-m="name"]').disabled = repl.checked; };
      window.addEventListener('resize', layout);

      // size of the result, in pixels
      function outSize(lim) {
        const [rw, rh] = rot(), c = st.crop, cp = { x: c.x * rw, y: c.y * rh, w: c.w * rw, h: c.h * rh };
        const k = Math.min(1, lim / Math.max(cp.w, cp.h)); let w = Math.round(cp.w * k), h = Math.round(cp.h * k);
        if (video) { w -= w % 2; h -= h % 2; }
        return { cp, w: Math.max(2, w), h: Math.max(2, h) };
      }
      const fname = () => (q('[data-m="name"]').value.trim().replace(/[\\/:*?"<>|]+/g, '') || base + '-edited');

      // ----- pictures -----
      if (!video) {
        src = new Image();
        src.onload = () => { sw = src.naturalWidth; sh = src.naturalHeight; layout(); };
        src.onerror = () => say('This device could not open the picture.', true);
        src.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
        q('[data-m="save"]').onclick = async () => {
          if (!sw) return;
          const { cp, w, h } = outSize(3840), c = document.createElement('canvas'); c.width = w; c.height = h;
          paint(c.getContext('2d'), src, sw, sh, st, cp, w, h);
          const jpg = /\.jpe?g$/i.test(ext), type = jpg ? 'image/jpeg' : 'image/png', e2 = jpg ? ext : '.png';
          const blob = await new Promise(r => c.toBlob(r, type, 0.92));
          if (!blob) { say('Could not make the picture on this device.', true); return; }
          const nm = repl && repl.checked && e2 === ext ? name : fname() + e2;
          close(new File([blob], nm, { type }));
        };
        return;
      }

      // ----- videos -----
      src = document.createElement('video'); src.preload = 'auto'; src.muted = true; src.playsInline = true; src.src = url;
      const tr = q('[data-m="t"]'), tt = q('[data-m="tt"]');
      const showTrim = () => { q('[data-m="trim"]').textContent = mmss(st.t0) + ' → ' + mmss(st.t1) + ' (' + mmss(st.t1 - st.t0) + ')'; };
      src.onloadedmetadata = () => { sw = src.videoWidth; sh = src.videoHeight; st.t1 = src.duration || 0; showTrim(); src.currentTime = Math.min(1, st.t1 / 2); };
      src.onseeked = () => { if (!busy) { if (!pw) layout(); else draw(); tt.textContent = mmss(src.currentTime) + ' / ' + mmss(src.duration); } };
      src.onerror = () => say('This device cannot play this video, so it cannot edit it. Try on another device (an iPhone, iPad or Mac opens .mov files; a PC opens .mp4).', true);
      tr.oninput = () => { if (src.duration) src.currentTime = tr.value / 1000 * src.duration; };
      q('[data-m="in"]').onclick = () => { st.t0 = Math.min(src.currentTime, st.t1 - .5); showTrim(); };
      q('[data-m="out"]').onclick = () => { st.t1 = Math.max(src.currentTime, st.t0 + .5); showTrim(); };
      q('[data-m="trimx"]').onclick = () => { st.t0 = 0; st.t1 = src.duration; showTrim(); };

      q('[data-m="save"]').onclick = async () => {
        if (!sw || busy) return;
        if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { say('This browser cannot make video copies. Use Chrome or Edge on a PC, or Safari on an iPad / Mac.', true); return; }
        const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
        if (!mime) { say('This browser cannot record video.', true); return; }
        const AC = window.AudioContext || window.webkitAudioContext, ac = AC ? new AC() : null;   // made on the click so it may play
        busy = true; bg.querySelectorAll('button, input').forEach(el => { if (el.dataset.m !== 'close') el.disabled = true; });
        const pg = q('.med-pg'), pgi = pg.querySelector('i'); pg.hidden = false;
        const { cp, w, h } = outSize(1920), c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d');
        const v = document.createElement('video'); v.preload = 'auto'; v.playsInline = true; v.src = url;   // a second player: the sound goes only into the copy
        const total = st.t1 - st.t0;
        try {
          await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('could not open the video')); });
          let audio = [];
          if (ac) { try { const s = ac.createMediaElementSource(v), d = ac.createMediaStreamDestination(); s.connect(d); audio = d.stream.getAudioTracks(); await ac.resume(); } catch (e) {} }
          if (!audio.length) v.muted = true;   // never play the sound out loud in the room
          v.currentTime = st.t0; await new Promise(ok => { v.onseeked = ok; });
          paint(cx, v, sw, sh, st, cp, w, h);
          const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...audio]);
          const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: h * w >= 1500000 ? 10e6 : 6e6, audioBitsPerSecond: 192000 });
          const parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
          const stopped = new Promise(ok => { rec.onstop = ok; });
          let cancelled = false, ended = false;
          const end = () => { if (ended) return; ended = true; v.pause(); if (rec.state !== 'inactive') rec.stop(); };
          stop = () => { cancelled = true; end(); };
          const frame = () => {
            if (ended) return;
            paint(cx, v, sw, sh, st, cp, w, h);
            const p = Math.min(1, (v.currentTime - st.t0) / total); pgi.style.width = (p * 100).toFixed(1) + '%';
            say('Making the edited copy: ' + mmss(v.currentTime - st.t0) + ' of ' + mmss(total) + '. Keep this page open and on screen. Close (✕) cancels.');
            if (v.currentTime >= st.t1 || v.ended) { end(); return; }
            if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(frame); else requestAnimationFrame(frame);
          };
          v.onended = end; v.ontimeupdate = () => { if (v.currentTime >= st.t1) end(); };
          rec.start(1000); await v.play(); frame();
          await stopped;
          stream.getTracks().forEach(t => t.stop()); if (ac) ac.close();
          busy = false; stop = null;
          if (cancelled) { say('Cancelled. Nothing was saved.'); pg.hidden = true; bg.querySelectorAll('button, input').forEach(el => { el.disabled = false; }); return; }
          const isMp4 = /mp4/.test(mime); let blob = new Blob(parts, { type: isMp4 ? 'video/mp4' : 'video/webm' });
          if (!isMp4) blob = await fixWebm(blob, total * 1000);
          close(new File([blob], fname() + (isMp4 ? '.mp4' : '.webm'), { type: blob.type }));
        } catch (e) {
          busy = false; stop = null; if (ac) ac.close().catch(() => {});
          pg.hidden = true; bg.querySelectorAll('button, input').forEach(el => { el.disabled = false; });
          say('Could not make the copy: ' + (e.message || e) + '. If the video does not play on this device, try another device.', true);
        }
      };
    });
  }
  window.MediaEdit = { open };
})();
