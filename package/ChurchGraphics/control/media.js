/* Pictures, logos, backgrounds, file / folder pickers and Stinger 1 / 2 for the Control Panel.
   - 🖼 Images page: add pictures, backgrounds and logos from any folder (they are copied into the package),
     show a picture full screen (FS - Image), use a logo on every graphic, delete.
   - Every picture field (logo, icon, photo, QR, picture) gets a "Choose..." button: pick a file, it is uploaded
     and its name filled in. Background lists include your own backgrounds and have "+ Add background...".
   - Recording page: "Browse..." buttons open the computer's folder window (on this computer only).
   - Header: Stinger 1 / Stinger 2. Every Stinger button in the panel plays the one chosen.
   Same file in the MGSDA and ANZGAC packages and in both desktop apps. */
(function () {
  const SERVED = /^https?:$/.test(location.protocol);
  const REMOTE = !!window.PANEL_REMOTE;
  const IMG_KEY = /^(img|image|picture|logo|icon|photo|qr)$/i;
  const $ = s => document.querySelector(s);
  const escH = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const getJSON = u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const toast = (t, k) => window.UI ? UI.toast(t, k) : console.log(t);

  /* ---------- lists of uploaded pictures ---------- */
  const BUILTIN = BGS.slice();
  let lib = { images: [], logos: [], backgrounds: [] };
  async function refresh() {
    if (!SERVED) return;
    const [i, l, b] = await Promise.all(['images', 'logos', 'backgrounds'].map(k => getJSON('/__images?in=' + k)));
    lib = { images: i || [], logos: l || [], backgrounds: b || [] };
    BGS.length = 0; BUILTIN.forEach(x => BGS.push(x)); lib.backgrounds.forEach(x => BGS.push(x.rel));
    let dl = document.getElementById('cg-imgs');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'cg-imgs'; document.body.appendChild(dl); }
    dl.innerHTML = lib.images.concat(lib.logos).map(x => `<option value="${escH(x.rel)}">`).join('');
  }
  async function upload(file, to) {
    const r = await fetch('/__images?to=' + to + '&f=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'X-Panel': '1' }, body: file });
    if (!r.ok) throw new Error(r.status === 400 ? 'Use a PNG, JPG, WEBP, GIF or BMP picture under 40 MB.' : 'Upload failed (' + r.status + ')');
    return r.json();
  }
  function pickFiles(multiple) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = !!multiple;
      i.onchange = () => res([...i.files]); i.click();
    });
  }
  const bgLabel = v => /^custom\//.test(v) ? '★ ' + v.slice(7).replace(/\.\w+$/, '') : v;

  /* ---------- form fields: Choose... buttons, own backgrounds ---------- */
  const origField = fieldHTML;
  fieldHTML = function (f, v) {
    let h = origField(f, v); const [k, lbl, t] = f;
    if (t === 'bg') {
      h = h.replace(/(<option value="custom\/[^"]*"[^>]*>)custom\/([^<]*)</g, (m, a, n) => a + '★ ' + n.replace(/\.\w+$/, '') + '<');
      if (SERVED) h = h.replace(/(<select[^>]*>[\s\S]*<\/select>)$/, `<div class="cg-pick">$1<button type="button" class="b cg-sm" data-addbg="${k}">+ Add background&hellip;</button></div>`);
    } else if (!t && (IMG_KEY.test(k) || /image|photo|picture/i.test(lbl))) {
      h = h.replace('<input type="text"', '<input type="text" list="cg-imgs"');
      if (SERVED) h = h.replace(/(<input type="text"[^>]*>)$/, `<div class="cg-pick">$1<button type="button" class="b cg-sm" data-pick="${k}" data-to="${k === 'logo' ? 'logos' : 'images'}">Choose&hellip;</button></div>`);
    }
    return h;
  };

  document.addEventListener('click', async e => {
    const pk = e.target.closest('[data-pick]'), ab = e.target.closest('[data-addbg]');
    if (!pk && !ab) return;
    e.preventDefault();
    const [file] = await pickFiles(false); if (!file) return;
    try {
      if (pk) {
        const r = await upload(file, pk.dataset.to);
        const inp = pk.parentElement.querySelector('input[data-k]');
        inp.value = r.rel; inp.dispatchEvent(new Event('input', { bubbles: true }));
        toast('Added ' + file.name);
      } else {
        const r = await upload(file, 'backgrounds');
        const sel = ab.parentElement.querySelector('select[data-k]');
        if (![...sel.options].some(o => o.value === r.rel)) sel.insertAdjacentHTML('beforeend', `<option value="${escH(r.rel)}">${escH(bgLabel(r.rel))}</option>`);
        sel.value = r.rel; sel.dispatchEvent(new Event('input', { bubbles: true }));
        toast('Background added');
      }
      refresh();
    } catch (err) { UI.alert(err.message, 'warning'); }
  });

  /* ---------- one logo for every graphic ---------- */
  const origUrl = urlFor;
  urlFor = function (g, extra, base, v0) {
    const all = store.get('logoAll', '');
    const v = v0 || vals || {};
    if (all && g && g.f && g.f.some(f => f[0] === 'logo') && !v.logo) extra = Object.assign({ logo: all }, extra || {});
    return origUrl(g, extra, base, v0);
  };

  /* ---------- Stinger 1 / Stinger 2 ---------- */
  const origApi = api;
  api = function (fn, p) { if (fn === 'Stinger1' && +store.get('stinger', 1) === 2) fn = 'Stinger2'; return origApi(fn, p); };

  /* ---------- styles ---------- */
  document.head.insertAdjacentHTML('beforeend', `<style id="cgMediaCss">
  .cg-pick { display:flex; gap:8px; align-items:stretch; } .cg-pick > input, .cg-pick > select { flex:1; min-width:0; }
  .b.cg-sm { padding:8px 12px; font-size:12px; white-space:nowrap; }
  #stingSel { width:auto; padding:6px 8px; font:inherit; font-size:12px; font-weight:700; background:var(--ink); color:var(--cream); border:1px solid var(--line); }
  .cg-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(180px, 1fr)); gap:12px; margin:10px 0 18px; }
  .cg-tile { background:rgba(255,255,255,.04); border:1px solid var(--line); display:flex; flex-direction:column; }
  .cg-tile img { width:100%; aspect-ratio:16/9; object-fit:contain; background:#000 repeating-conic-gradient(#222 0 25%, #111 0 50%) 0 0/16px 16px; display:block; }
  .cg-tile .nm { font-size:12px; padding:6px 8px 2px; word-break:break-all; }
  .cg-tile .nm i { font-style:normal; color:var(--mut); }
  .cg-tile .ac { display:flex; flex-wrap:wrap; gap:4px; padding:6px 8px 8px; margin-top:auto; }
  .cg-tile .ac button { flex:1 1 auto; padding:6px 8px; font-size:11px; }
  .cg-tile.on { outline:2px solid var(--orange); }
  </style>`);

  /* ---------- 🖼 Images page ---------- */
  function imagesPage() {
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); $('#navIMG').classList.add('on');
    document.querySelector('main').classList.add('wide'); cur = null;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    if (!SERVED) { $('#form').innerHTML = '<div class="card"><h2>Images</h2><p class="hint">Open the panel with Start Control Panel (or the desktop app) to add pictures.</p></div>'; return; }
    const logoAll = store.get('logoAll', '');
    const tile = (x, kind) => `<div class="cg-tile ${kind === 'logos' && x.rel === logoAll ? 'on' : ''}"><img src="${escH(x.url)}" loading="lazy" alt="">
      <div class="nm">${escH(kind === 'backgrounds' ? bgLabel(x.rel).replace('★ ', '') : x.name)} <i>${x.mb} MB</i></div><div class="ac">
      ${kind === 'images' ? `<button class="b go" data-fs="${escH(x.rel)}">Full screen</button><button class="b" data-copy="${escH(x.rel)}">Copy name</button>` : ''}
      ${kind === 'logos' ? `<button class="b go" data-logo="${escH(x.rel)}">${x.rel === logoAll ? '✔ On all graphics' : 'Use on all graphics'}</button>` : ''}
      ${kind === 'backgrounds' ? `<button class="b go" data-bgfs="${escH(x.rel)}">Use on FS - Image</button>` : ''}
      <button class="b stop" data-del="${kind}|${escH(x.name)}">Delete</button></div></div>`;
    const sec = (title, kind, empty) => `<h3 class="msec">${title}</h3>${lib[kind].length ? `<div class="cg-grid">${lib[kind].map(x => tile(x, kind)).join('')}</div>` : `<p class="hint">${empty}</p>`}`;
    $('#form').innerHTML = `<div class="card"><h2>Images</h2>
      <p class="hint">Add pictures from any folder, USB stick or phone: they are copied into the package, so vMix / OBS always find them. Pictures can be shown full screen (FS - Image) or chosen in any graphic's picture box; backgrounds appear in every Background list (marked ★); a logo can replace the church logo on every graphic.</p>
      <div class="bar"><button class="b go" id="imAdd">+ Add pictures</button><button class="b" id="bgAdd">+ Add backgrounds</button><button class="b" id="lgAdd">+ Add logo</button></div>
      ${sec('Pictures', 'images', 'No pictures yet. Press + Add pictures.')}
      ${sec('Backgrounds', 'backgrounds', 'No backgrounds of your own yet. The built-in backgrounds are always available.')}
      ${sec('Logos', 'logos', 'No logos of your own yet.')}
      <p class="hint">Logo on all graphics: <b>${logoAll ? escH(logoAll) : 'the church logo (built in)'}</b> ${logoAll ? '<button class="b cg-sm" id="lgReset">Use the church logo again</button>' : ''}</p></div>`;
    const add = async (to) => { const files = await pickFiles(true); let n = 0; for (const f of files) { try { await upload(f, to); n++; } catch (e) { UI.alert(f.name + ': ' + e.message, 'warning'); } } if (n) { toast(n + ' added'); await refresh(); imagesPage(); } };
    $('#imAdd').onclick = () => add('images'); $('#bgAdd').onclick = () => add('backgrounds'); $('#lgAdd').onclick = () => add('logos');
    if ($('#lgReset')) $('#lgReset').onclick = () => { store.set('logoAll', ''); imagesPage(); };
    $('#form').querySelectorAll('[data-fs], [data-bgfs]').forEach(b => b.onclick = () => {
      const g = byId('FS - Image'); if (!g) return;
      const v = store.get('vals:FS - Image', {}); if (b.dataset.fs) v.img = b.dataset.fs; if (b.dataset.bgfs) v.bg = b.dataset.bgfs;
      store.set('vals:FS - Image', v); document.querySelector('main').classList.remove('wide'); render(g);
      toast('Press PREVIEW, Fade or Stinger to show it');
    });
    $('#form').querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy); toast('Name copied: paste it into a picture box'); });
    $('#form').querySelectorAll('[data-logo]').forEach(b => b.onclick = () => { store.set('logoAll', b.dataset.logo); toast('This logo now shows on every graphic (a graphic\'s own Logo box still wins)'); imagesPage(); });
    $('#form').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const [k, name] = b.dataset.del.split('|');
      if (!await UI.confirm('Delete ' + name + '? Graphics that use it will show their default picture.', 'Delete')) return;
      await fetch('/__imgdel?in=' + k + '&f=' + encodeURIComponent(name), { method: 'POST', headers: { 'X-Panel': '1' } });
      if (k === 'logos' && store.get('logoAll', '') === 'logos/' + name) store.set('logoAll', '');
      await refresh(); imagesPage();
    });
  }

  /* ---------- Recording page: Browse... for folders ---------- */
  function addBrowse() {
    if (!SERVED || REMOTE) return;
    ['#recV', '#recS'].forEach(id => {
      const inp = document.querySelector(id); if (!inp || inp.dataset.browse) return;
      inp.dataset.browse = '1';
      const wrap = document.createElement('div'); wrap.className = 'cg-pick'; inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'b cg-sm'; b.innerHTML = 'Browse&hellip;'; wrap.appendChild(b);
      b.onclick = async () => {
        b.disabled = true; toast('Choose the folder in the window that opened (it may be behind this one)');
        const r = await fetch('/__pick?kind=folder&start=' + encodeURIComponent(inp.value), { method: 'POST', headers: { 'X-Panel': '1' } }).then(x => x.json()).catch(() => null);
        b.disabled = false;
        if (r && r.path) { inp.value = r.path; inp.dispatchEvent(new Event('input', { bubbles: true })); toast('Folder chosen: press Save folders'); }
      };
    });
  }

  function init() {
    const nav = $('#nav'); if (!nav) return;
    const b = document.createElement('button'); b.id = 'navIMG'; b.textContent = '🖼 Images'; b.onclick = async () => { await refresh(); imagesPage(); };
    const after = $('#navMUS') || $('#navVID'); if (after) after.after(b); else nav.prepend(b);
    // Stinger 1 / 2 in the header
    const conn = document.querySelector('header .conn');
    if (conn) {
      conn.insertAdjacentHTML('beforebegin', '<select id="stingSel" title="Which stinger every Stinger button plays"><option value="1">Stinger 1</option><option value="2">Stinger 2 · Reveal</option></select>');
      const s = $('#stingSel'); s.value = String(store.get('stinger', 1)); s.onchange = () => { store.set('stinger', +s.value); toast('Stinger buttons now play ' + s.options[s.selectedIndex].text); };
    }
    new MutationObserver(addBrowse).observe($('#form'), { childList: true, subtree: true });
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
