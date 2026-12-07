/* Which computer this panel is controlling.
   - On this computer (127.0.0.1): a green "💻 This computer" chip in the header. Click it to control another computer
     (the app on the vMix / OBS PC), with the last addresses remembered.
   - Controlling another computer (Tools > Control another computer, or an iPad / phone): an orange frame round the whole
     window, an orange header with "🔗 CONTROLLING <address>", the window title starts with the address, and a
     "↩ Back to this computer" button (desktop app / PC browser only). Same file in the MGSDA and ANZGAC packages. */
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  const REMOTE = !/^(127\.0\.0\.1|localhost|\[::1\])$/i.test(location.hostname);
  const PORT = location.port || '80', ADDR = location.hostname;
  const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const touch = /iPad|iPhone|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent) && !window.__TAURI_INTERNALS__ && !window.__TAURI__);
  const HOME = 'http://127.0.0.1:' + PORT + '/control/Control%20Panel.html';

  document.head.insertAdjacentHTML('beforeend', `<style id="whereCss">
  #where { display:flex; align-items:center; gap:8px; font-weight:800; font-size:12px; letter-spacing:.03em; white-space:nowrap; }
  #where .chip { padding:6px 10px; border:1px solid; cursor:pointer; background:none; font:inherit; color:inherit; }
  #where.here .chip { color:#3ecf6e; border-color:rgba(62,207,110,.5); }
  #where.there .chip { color:#111; background:#ff9d1c; border-color:#ff9d1c; cursor:default; }
  #where .back { padding:6px 10px; background:#111; color:#ff9d1c; border:1px solid #ff9d1c; font:inherit; cursor:pointer; }
  body.cg-remote header { background:linear-gradient(90deg, #5a2a00, var(--char) 55%); border-bottom-color:#ff9d1c; }
  body.cg-remote::after { content:''; position:fixed; inset:0; border:4px solid #ff9d1c; pointer-events:none; z-index:99990; }
  @media (max-width: 900px) { #where { order:5; width:100%; justify-content:space-between; } }
  </style>`);

  function go(h) { h = String(h || '').trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, ''); if (!h) return; const r = LS.get('cgHosts', []).filter(x => x !== h); r.unshift(h); LS.set('cgHosts', r.slice(0, 5)); location.href = 'http://' + h + ':' + PORT + '/'; }
  async function pick() {
    const recent = LS.get('cgHosts', []);
    const ask = window.UI && UI.prompt ? (t, v) => UI.prompt(t, v) : (t, v) => prompt(t, v);
    const a = await ask('Control another computer: type the address of the computer running the app (shown on its "iPad / phone" page), e.g. 192.168.3.9' + (recent.length ? '\nRecent: ' + recent.join(', ') : ''), recent[0] || '');
    go(a);
  }

  function init() {
    const head = document.querySelector('header'); if (!head || document.getElementById('where')) return;
    const w = document.createElement('div'); w.id = 'where';
    if (REMOTE) {
      document.body.classList.add('cg-remote');
      document.title = '🔗 ' + ADDR + ' · ' + document.title;
      w.className = 'there';
      w.innerHTML = `<span class="chip" title="Everything you press here happens on that computer">🔗 CONTROLLING ${esc(ADDR)}</span>` + (touch ? '' : `<button class="back" type="button" title="Go back to the app on this computer (Tools > Back to this computer does the same)">↩ Back to this computer</button>`);
      const b = w.querySelector('.back'); if (b) b.onclick = () => { location.href = HOME; };
    } else {
      w.className = 'here';
      w.innerHTML = `<button class="chip" type="button" title="This panel controls vMix / OBS from this computer. Click to control another computer.">💻 This computer</button>`;
      w.querySelector('.chip').onclick = pick;
    }
    const conn = head.querySelector('.conn'); if (conn) head.insertBefore(w, conn); else head.appendChild(w);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
