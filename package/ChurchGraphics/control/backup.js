/* Backup & restore: one file with the panel's settings, to move to another computer or to keep before a reinstall.
   It holds the app's saved files (rundowns, guests, screens, camera multiview, PTZ cameras and presets, audio watch list)
   and this panel's own settings (graphic texts, overlay numbers, input names, layouts, music, recording name, ...).
   Not in it: passwords, the iPad PIN, and the videos / pictures / music themselves (they stay in their folders).
   Restoring replaces those settings and reloads the panel. */
(function () {
  const $ = s => document.querySelector(s);
  const FILES = ['rundowns', 'guests', 'screens', 'multiview', 'multiview-obs', 'ptz-cameras', 'audio'];
  // never exported: secrets, and running state that only means something on this computer right now
  const SKIP = /pass|pw|pin|token|secret|^liveSince$|^recSince$/i;
  const APP = (document.title.split('·')[0] || 'Livestream').trim();

  const after = $('#navRM');
  if (after) after.insertAdjacentHTML('afterend', '<button id="navBK">💾 Backup &amp; restore</button>');
  const navBtn = $('#navBK');
  if (navBtn) navBtn.onclick = () => {
    try { cur = null; } catch (e) {}
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('on')); navBtn.classList.add('on');
    const main = document.querySelector('main'); setTimeout(() => main.classList.remove('wide'), 0);
    page();
  };

  function page() {
    $('#form').innerHTML = `<div class="card" id="bkPage"><h2>Backup &amp; restore</h2>
      <p class="hint">Save all the panel's settings in one file: <b>rundowns, guests, screens, camera multiview, PTZ cameras and preset names, the audio watch list</b>, and the panel's own settings (graphic texts, overlay numbers, input names, layouts, music, recording name). Use it to move to another computer, or keep one before you reinstall.</p>
      <div class="bar"><button class="sb go" id="bkOut">⬇ Save a backup file</button></div>
      <h3 class="msec">Restore</h3>
      <p class="hint">Choose a backup file: its settings replace the ones here, then the panel reloads.</p>
      <div class="bar"><button class="sb" id="bkIn">⬆ Restore from a backup file…</button><input type="file" id="bkFile" accept=".json" hidden></div>
      <p class="hint" style="font-size:12px;margin-top:14px">Not in the backup: passwords, the iPad PIN, and the videos, pictures and music themselves (copy those folders yourself). ${SERVED ? '' : '<b>This panel is not open from the desktop app, so only this browser\'s settings can be saved.</b>'}</p></div>`;
    $('#ifr').src = 'about:blank'; $('#url').textContent = '';
    $('#bkOut').onclick = exportFile;
    $('#bkIn').onclick = () => $('#bkFile').click();
    $('#bkFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };
  }

  async function exportFile() {
    const data = {};
    if (SERVED) for (const n of FILES) { try { const r = await fetch('/__data/' + n, { cache: 'no-store' }); if (r.ok) data[n] = await r.json(); } catch (e) {} }
    const local = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!SKIP.test(k)) local[k] = localStorage.getItem(k); }
    const out = { kind: 'livestream-panel-backup', version: 1, app: APP, engine: window.PANEL_ENGINE || 'vmix', saved: new Date().toISOString(), data, local };
    const d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
    a.download = APP.replace(/[^\w\- ]/g, '') + ' backup ' + stamp + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    log('✔ Backup saved: ' + Object.keys(data).length + ' files, ' + Object.keys(local).length + ' settings');
    UI.toast('Backup saved (' + a.download + ')');
  }

  async function importFile(f) {
    let b;
    try { b = JSON.parse(await f.text()); } catch (e) { b = null; }
    if (!b || b.kind !== 'livestream-panel-backup' || typeof b.local !== 'object') { UI.alert('That file is not a panel backup.', 'error'); return; }
    const other = b.app && b.app !== APP ? ' It was made by "' + b.app + '", not this app.' : '';
    if (!(await UI.confirm('Restore the backup from ' + new Date(b.saved).toLocaleString() + '? It replaces the rundowns, guests, PTZ cameras and other settings here.' + other, 'Restore'))) return;
    let bad = 0;
    for (const [k, v] of Object.entries(b.local)) { if (SKIP.test(k) || typeof v !== 'string') continue; try { localStorage.setItem(k, v); } catch (e) { bad++; } }
    if (SERVED) for (const n of FILES) {
      if (!(n in (b.data || {}))) continue;
      try { const r = await fetch('/__data/' + n, { method: 'POST', headers: { 'X-Panel': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b.data[n], null, 1) }); if (!r.ok) bad++; } catch (e) { bad++; }
    }
    if (bad) await UI.alert('Restored, but ' + bad + ' item(s) could not be written.', 'warning');
    else await UI.alert('Backup restored. The panel reloads now.', 'success');
    location.reload();
  }
})();
