/* Light / dark for the panel (theme.css). The choice is kept on this computer; dark the first time. Runs in <head> so
   the page never flashes the other theme; the switch goes at the right end of the header. */
(function () {
  const KEY = 'panelTheme', root = document.documentElement;
  const get = () => { try { return localStorage.getItem(KEY) || 'dark'; } catch (e) { return 'dark'; } };
  const set = t => { root.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch (e) {} };
  set(get());
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>';
  function add() {
    const h = document.querySelector('header'); if (!h || h.querySelector('.themebtn')) return;
    const b = document.createElement('button'); b.className = 'themebtn'; b.setAttribute('data-noicon', '');
    const draw = () => { const dark = root.dataset.theme !== 'light'; b.innerHTML = dark ? SUN : MOON; b.title = dark ? 'Light look' : 'Dark look'; };
    b.onclick = () => { set(root.dataset.theme === 'light' ? 'dark' : 'light'); draw(); };
    draw(); h.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
