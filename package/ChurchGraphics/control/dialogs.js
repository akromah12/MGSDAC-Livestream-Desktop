/* Panel dialogs with SweetAlert2 (vendor/sweetalert2.all.min.js, kept locally so it works offline).
   UI.alert(text, icon)        message box            icon: 'info' | 'warning' | 'error' | 'success'
   UI.confirm(text, okText)    -> true / false         red "delete" style when okText starts with "Delete"
   UI.prompt(title, value)     -> text, or null if cancelled
   UI.toast(text, icon)        small note in the corner that fades away
   Falls back to the browser's own boxes if SweetAlert2 did not load. */
(function () {
  const css = `
  .swal2-popup.anz { background:var(--field); color: #f4ede4; border: 1px solid rgba(244,237,228,.14); border-top: 4px solid #f5821f; border-radius: 0; font-family: Montserrat, "Segoe UI", sans-serif; }
  .swal2-popup.anz .swal2-title { color: #f4ede4; font-size: 22px; font-weight: 800; }
  .swal2-popup.anz .swal2-html-container { color: rgba(244,237,228,.85); font-size: 15px; line-height: 1.5; }
  .swal2-popup.anz .swal2-input { background:var(--ink); border: 1px solid rgba(244,237,228,.2); color: #f4ede4; border-radius: 0; font-family: inherit; box-shadow: none; }
  .swal2-popup.anz .swal2-input:focus { border-color: #f5821f; box-shadow: 0 0 0 2px rgba(245,130,31,.35); }
  .swal2-popup.anz .swal2-actions button { border-radius: 0; font-family: inherit; font-weight: 700; letter-spacing: .06em; padding: 10px 22px; }
  .swal2-popup.anz .swal2-confirm { background: #f5821f !important; }
  .swal2-popup.anz .swal2-confirm.danger { background: #8a2230 !important; }
  .swal2-popup.anz .swal2-cancel { background:var(--raised2) !important; }
  .swal2-popup.anz .swal2-icon.swal2-warning { border-color: #f5821f; color: #f5821f; }
  .swal2-popup.anz .swal2-icon.swal2-info { border-color: #fca311; color: #fca311; }
  .swal2-popup.anz .swal2-icon.swal2-success .swal2-success-ring { border-color: rgba(252,163,17,.35); }
  .swal2-popup.anz .swal2-icon.swal2-success [class^=swal2-success-line] { background: #fca311; }
  .swal2-popup.anz.swal2-toast { border-top-width: 3px; }
  .swal2-container.swal2-backdrop-show { background: rgba(8,6,4,.6); }`;
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
  const S = () => window.Swal;
  const base = { customClass: { popup: 'anz' }, buttonsStyling: true, focusConfirm: true, returnFocus: true };
  window.UI = {
    async alert(text, icon) {
      if (!S()) { window.alert(text); return; }
      await S().fire(Object.assign({}, base, { text, icon: icon || 'info', confirmButtonText: 'OK' }));
    },
    async confirm(text, okText) {
      if (!S()) return window.confirm(text);
      const danger = /^delete/i.test(okText || '');
      const r = await S().fire(Object.assign({}, base, { text, icon: danger ? 'warning' : 'question', showCancelButton: true,
        confirmButtonText: okText || 'OK', cancelButtonText: 'Cancel', reverseButtons: true, focusCancel: danger,
        customClass: { popup: 'anz', confirmButton: danger ? 'danger' : '' } }));
      return !!r.isConfirmed;
    },
    async prompt(title, value) {
      if (!S()) { const v = window.prompt(title, value || ''); return v === null ? null : v.trim(); }
      const r = await S().fire(Object.assign({}, base, { title, input: 'text', inputValue: value || '', showCancelButton: true,
        confirmButtonText: 'Save', cancelButtonText: 'Cancel', reverseButtons: true,
        inputValidator: v => (!v || !v.trim()) ? 'Please type a name' : undefined }));
      return r.isConfirmed ? r.value.trim() : null;
    },
    toast(text, icon) {
      if (!S()) return;
      S().fire({ toast: true, position: 'bottom-end', timer: 2200, showConfirmButton: false, timerProgressBar: true,
        icon: icon || 'success', title: text, customClass: { popup: 'anz' } });
    },
  };
})();

/* UI.upload(url, file, kind) -> { ok, status, error, text(), json() }   (never throws)
   Sends a file to the panel server with a progress bar in the corner (name, %, MB, speed, time left, Cancel)
   and a plain-words reason when it fails, so you can see what is happening from any device.
   kind: 'image' | 'photo' | 'video' | 'music' | 'pres' | 'stinger' (size limits and the "wrong file" message). */
(function () {
  const LIMIT = { image: [40, 'a PNG, JPG, WEBP, GIF or BMP picture'], photo: [15, 'a PNG or JPG photo'], video: [8192, 'a video (mp4, mov, m4v, avi, mkv, wmv, webm, mpg, ts, mxf)'],
                  music: [200, 'an audio file (mp3, wav, m4a, aac, wma, flac, ogg)'], pres: [300, 'a PowerPoint file (.pptx, .ppt)'], stinger: [1024, 'a video (.mov, .webm, .mp4)'] };
  const mbs = n => n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  const secs = s => s >= 90 ? Math.round(s / 60) + ' min' : Math.max(1, Math.round(s)) + ' s';
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  document.head.insertAdjacentHTML('beforeend', `<style>
  #upq { position:fixed; left:12px; bottom:12px; z-index:99999; width:min(380px, calc(100vw - 24px)); display:flex; flex-direction:column; gap:8px; font-family:Montserrat,"Segoe UI",sans-serif; }
  #upq .u { background:var(--raised); color:#f5f1e6; border:1px solid rgba(245,241,230,.18); border-left:4px solid #ffc23d; padding:10px 12px; box-shadow:0 6px 24px rgba(0,0,0,.45); font-size:13px; }
  #upq .u.ok { border-left-color:#3ecf6e; } #upq .u.bad { border-left-color:#e0485a; }
  #upq .t { display:flex; gap:8px; align-items:center; } #upq .n { flex:1; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  #upq .x { background:none; border:1px solid rgba(245,241,230,.3); color:inherit; font:inherit; font-size:11px; padding:2px 8px; cursor:pointer; }
  #upq .bar { height:8px; background:rgba(245,241,230,.12); margin:8px 0 6px; overflow:hidden; } #upq .bar i { display:block; height:100%; width:0; background:#ffc23d; transition:width .2s; }
  #upq .u.ok .bar i { background:#3ecf6e; } #upq .u.bad .bar i { background:#e0485a; }
  #upq .s { font-size:12px; opacity:.85; line-height:1.4; } #upq .u.bad .s { opacity:1; color:#ffb3bc; }
  </style>`);
  function box() { let q = document.getElementById('upq'); if (!q) { q = document.createElement('div'); q.id = 'upq'; document.body.appendChild(q); } return q; }
  function reason(status, kind, file, net) {
    const [max, what] = LIMIT[kind] || [0, 'a supported file'];
    if (net === 'abort') return 'Cancelled. Nothing was saved.';
    if (net === 'timeout') return 'The computer stopped answering during the upload (Wi-Fi too slow or dropped). Try again closer to the router, or on a cable.';
    if (status === 0) return 'Could not reach the computer running the app. Check that this device is on the same network, that the app is open, then try again.';
    if (status === 400) return 'The app refused this file: it takes ' + what + (max ? ' up to ' + mbs(max * 1048576) : '') + '. This one is “' + file.name + '”, ' + mbs(file.size) + '.';
    if (status === 401) return 'The PIN has expired on this device. The page will reload: enter the PIN, then try again.';
    if (status === 403) return 'The app refused the upload from this device (403). Reload the page and try again.';
    if (status === 413) return 'The file is too big for the app (' + mbs(file.size) + ').';
    if (status >= 500) return 'The computer could not save the file (' + status + '). Its disk may be full, or the data folder is not writable (for example an iCloud / OneDrive folder that is still syncing).';
    return 'Upload failed (' + status + ').';
  }
  window.UI = window.UI || {};
  UI.upload = function (url, file, kind) {
    return new Promise(done => {
      const [max] = LIMIT[kind] || [0];
      const el = document.createElement('div'); el.className = 'u';
      el.innerHTML = `<div class="t"><span class="n">${esc(file.name)}</span><button class="x" type="button">Cancel</button></div><div class="bar"><i></i></div><div class="s">Starting… (${mbs(file.size)})</div>`;
      box().appendChild(el);
      const bar = el.querySelector('.bar i'), st = el.querySelector('.s'), x = el.querySelector('.x');
      const finish = (ok, status, text, msg) => {
        el.classList.add(ok ? 'ok' : 'bad'); bar.style.width = '100%';
        st.textContent = ok ? 'Saved on the computer (' + mbs(file.size) + ')' : msg;
        x.textContent = 'Close'; x.onclick = () => el.remove();
        if (ok) setTimeout(() => el.remove(), 4000);
        if (status === 401) setTimeout(() => location.reload(), 3500);
        done({ ok, status, error: ok ? '' : msg, text: async () => text, json: async () => { try { return JSON.parse(text); } catch (e) { return null; } } });
      };
      if (max && file.size > max * 1048576) { finish(false, 400, '', reason(400, kind, file)); return; }
      const xhr = new XMLHttpRequest(), t0 = performance.now();
      xhr.open('POST', url); xhr.setRequestHeader('X-Panel', '1');
      xhr.upload.onprogress = e => {
        if (!e.lengthComputable) return;
        const p = e.loaded / e.total, dt = (performance.now() - t0) / 1000, sp = e.loaded / Math.max(dt, .001);
        bar.style.width = (p * 100).toFixed(1) + '%';
        st.textContent = Math.floor(p * 100) + '% · ' + mbs(e.loaded) + ' of ' + mbs(e.total) + (dt > .5 ? ' · ' + mbs(sp) + '/s · ' + secs((e.total - e.loaded) / sp) + ' left' : '');
        if (p >= 1) st.textContent = 'Saving on the computer…';
      };
      xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? finish(true, xhr.status, xhr.responseText) : finish(false, xhr.status, xhr.responseText, reason(xhr.status, kind, file));
      xhr.onerror = () => finish(false, 0, '', reason(0, kind, file));
      xhr.ontimeout = () => finish(false, 0, '', reason(0, kind, file, 'timeout'));
      xhr.onabort = () => finish(false, 0, '', reason(0, kind, file, 'abort'));
      x.onclick = () => xhr.abort();
      xhr.send(file);
    });
  };
})();
