/* Instant vMix updates. The panel server keeps vMix's TCP API (port 8099) open with SUBSCRIBE TALLY / ACTS and passes
   each change on (/__vmixev, Server-Sent Events). On a change the page sends "vmix-change", and the open page
   (Cameras, Presentations, Music, Videos, Recording) and the connection dot refresh at once instead of on their next
   poll (the polls stay as a backup). Works on this computer and from another laptop / iPad (the agent passes it on).
   vMix only: OBS mode already gets its changes from OBS WebSocket. */
(function () {
  if (!/^https?:$/.test(location.protocol) || window.PANEL_ENGINE === 'obs' || !window.EventSource) return;
  const hostEl = () => document.getElementById('host');
  let es = null, retry = 0, kickT = 0;
  const kick = () => { clearTimeout(kickT); kickT = setTimeout(() => window.dispatchEvent(new Event('vmix-change')), 40); };
  function open() {
    const h = hostEl() && hostEl().value.trim(); if (!h) return;
    if (es) es.close();
    clearTimeout(retry);
    es = new EventSource('/__vmixev?h=' + encodeURIComponent(h));
    es.onmessage = kick;
    es.onopen = kick;
    // vMix closed or not reachable: the browser gives up after an error answer, so try again every 5 s
    es.onerror = () => { if (es.readyState === 2) retry = setTimeout(open, 5000); };
  }
  window.VMIX_LIVE = () => !!es && es.readyState === 1;
  function init() { open(); const h = hostEl(); if (h) h.addEventListener('change', open); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
