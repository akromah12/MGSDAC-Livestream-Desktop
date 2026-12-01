/* Phone and tablet layout for the Control Panel (iPhone, iPad, Android).
   Below 900px wide: the page list becomes a ☰ menu that slides in, pages use one column, and buttons and
   fields are bigger for fingers. Wider screens (PC, iPad in landscape) keep the normal layout. */
(function () {
  const css = `
  html { -webkit-text-size-adjust: 100%; }
  button, .b, input, select, textarea { touch-action: manipulation; }
  #menuBtn, #menuShade { display: none; }
  @media (min-width: 901px) and (max-width: 1320px) {
    /* iPad on its side, small PC windows: narrower menu, preview under the big pages */
    body { grid-template-columns: 230px 1fr; }
    main { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); padding: 18px 20px; gap: 20px; }
    main.wide { grid-template-columns: minmax(0, 1fr); }
    main > * { min-width: 0; }
    main.wide .pv { position: static; max-width: 640px; }
  }
  @media (max-width: 900px) {
    body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; height: 100vh; height: 100dvh; }
    header { flex-wrap: wrap; gap: 8px 10px; padding: 8px 12px; padding-top: max(8px, env(safe-area-inset-top)); }
    header .sq { width: 34px; height: 34px; } header .sq img { height: 26px; }
    header h1 { font-size: 14px; } header h1 span { display: none; }
    header .sp { display: none; }
    header .conn { font-size: 11px; margin-left: auto; }
    header #host { width: 130px; font-size: 16px; }
    #menuBtn { display: block; order: -1; background: var(--chip); border: 0; color: #fff; font: inherit; font-weight: 800;
      font-size: 15px; padding: 9px 12px; cursor: pointer; }
    nav { position: fixed; z-index: 60; top: 0; left: 0; bottom: 0; width: min(300px, 86vw); transform: translateX(-102%);
      transition: transform .22s ease; padding-top: max(10px, env(safe-area-inset-top)); padding-bottom: env(safe-area-inset-bottom);
      box-shadow: 0 0 40px rgba(0,0,0,.6); }
    body.menu-open nav { transform: none; }
    #menuShade { position: fixed; inset: 0; z-index: 55; background: rgba(0,0,0,.5); }
    body.menu-open #menuShade { display: block; }
    nav button { padding: 13px 20px; font-size: 15px; }
    main, main.wide { grid-template-columns: minmax(0, 1fr); padding: 14px 14px calc(24px + env(safe-area-inset-bottom)); gap: 18px; }
    main > * { min-width: 0; }
    main .card { overflow: visible; max-height: none; }
    main .card table { display: block; max-width: 100%; overflow-x: auto; }
    .pv { position: static; }
    .card h2 { font-size: 20px; }
    input[type=text], input[type=number], input[type=password], textarea, select { font-size: 16px; }
    .b { padding: 14px 16px; }
    .btns .b { flex: 1 1 auto; }
    .row { flex-wrap: wrap; } .row > div { min-width: 140px; }
    table { font-size: 13px; }
  }
  @media (max-width: 600px) {
    /* rundown rows: number, kind and title on the first line, the buttons on a second line */
    .rows > li { grid-template-columns: 44px auto minmax(0, 1fr) !important; row-gap: 6px; }
    .rows > li > .s { min-width: 0; overflow-wrap: anywhere; }
    .rows > li > .a { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
    .rows > li > .a button { min-width: 40px; min-height: 36px; }
  }
  @media (max-width: 560px) {
    header #host { display: none; }
    .pv .url { display: none; }
  }`;
  document.head.insertAdjacentHTML('beforeend', '<style id="mobileCss">' + css + '</style>');
  function init() {
    const hdr = document.querySelector('header'), nav = document.getElementById('nav'); if (!hdr || !nav) return;
    hdr.insertAdjacentHTML('afterbegin', '<button id="menuBtn" aria-label="Pages">☰ Menu</button>');
    document.body.insertAdjacentHTML('beforeend', '<div id="menuShade"></div>');
    const close = () => document.body.classList.remove('menu-open');
    document.getElementById('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
    document.getElementById('menuShade').onclick = close;
    // picking a page closes the menu and shows the page from the top
    nav.addEventListener('click', e => { if (e.target.closest('button')) { close(); const m = document.querySelector('main'); if (m) m.scrollTop = 0; } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
