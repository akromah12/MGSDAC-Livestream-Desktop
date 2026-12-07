#!/usr/bin/env python3
"""Builds the panel's icon file (package/<gfx>/control/icons.js) from Lucide (https://lucide.dev, ISC licence).

    npm pack lucide-static        # once, in an empty folder: downloads lucide-static-<version>.tgz
    (extract it)                  # the SVGs are in package/icons/
    python3 dev-tools/make_icons.py <path to lucide-static/package>

Only the icons listed in ICONS are copied, so icons.js stays small and works offline (in the app, in vMix and on the
iPad). The licence goes to control/vendor/lucide-LICENSE.txt. The same script is in both repositories.
To use another icon: add it to ICONS (its Lucide name), and to EMOJI if a character in the panel should become it.
"""
import json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GFX = 'Graphics' if os.path.isdir(os.path.join(REPO, 'package', 'Graphics')) else 'ChurchGraphics'
CONTROL = os.path.join(REPO, 'package', GFX, 'control')

# characters used in the panel's buttons, menu and hints -> the Lucide icon shown instead
EMOJI = {
    '▶': 'play', '⏸': 'pause', '⏮': 'skip-back', '⏭': 'skip-forward', '⏹': 'square', '⏺': 'circle-dot',
    '◀': 'chevron-left', '▲': 'chevron-up', '▼': 'chevron-down', '✕': 'x', '⟳': 'refresh-cw',
    '💾': 'save', '🗑': 'trash-2', '✎': 'pencil', '⬇': 'download', '⬆': 'upload', '★': 'star',
    '🔲': 'layout-grid', '👤': 'users', '🎥': 'video', '🖼': 'image', '🎵': 'music', '🌟': 'sparkles',
    '⚙': 'settings', '☰': 'menu', '🕹': 'joystick', '🔊': 'volume-2', '⚠': 'triangle-alert',
    '🎬': 'clapperboard', '📽': 'presentation', '📺': 'tv', '🎛': 'sliders-horizontal', '📱': 'tablet-smartphone',
    '✅': 'clipboard-check',
}
# icons the code asks for by name (window.ic('...'))
EXTRA = ['layout-template', 'rotate-ccw', 'house', 'arrow-up', 'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up-left', 'arrow-up-right',
         'arrow-down-left', 'arrow-down-right', 'radio', 'circle-check', 'circle-x', 'zoom-in', 'zoom-out', 'focus', 'mic', 'plus',
         'info', 'scan-eye', 'list-video', 'chevron-right']
ICONS = sorted(set(EMOJI.values()) | set(EXTRA))

def main():
    src = sys.argv[1] if len(sys.argv) > 1 else ''
    icons_dir = os.path.join(src, 'icons')
    if not os.path.isdir(icons_dir): sys.exit('Give the path of the extracted lucide-static package (the folder with icons/).')
    version = json.load(open(os.path.join(src, 'package.json')))['version']
    body = {}
    for n in ICONS:
        svg = open(os.path.join(icons_dir, n + '.svg'), encoding='utf8').read()
        inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
        body[n] = re.sub(r'\s+', ' ', re.sub(r'<!--.*?-->', '', inner, flags=re.S)).replace('> <', '><').strip()
    js = TEMPLATE.replace('__VERSION__', version).replace('__ICONS__', json.dumps(body, ensure_ascii=False, separators=(',', ':'))) \
                 .replace('__EMOJI__', json.dumps(EMOJI, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(CONTROL, 'icons.js'), 'w', encoding='utf8').write(js)
    os.makedirs(os.path.join(CONTROL, 'vendor'), exist_ok=True)
    lic = open(os.path.join(src, 'LICENSE'), encoding='utf8').read()
    open(os.path.join(CONTROL, 'vendor', 'lucide-LICENSE.txt'), 'w', encoding='utf8').write(
        'Icons in icons.js: Lucide ' + version + ' (https://lucide.dev, https://github.com/lucide-icons/lucide)\n\n' + lic)
    print('icons.js: %d Lucide %s icons, %d characters replaced' % (len(body), version, len(EMOJI)))

TEMPLATE = r"""/* Icons: Lucide __VERSION__ (https://lucide.dev), ISC licence: see vendor/lucide-LICENSE.txt.
   Made by dev-tools/make_icons.py: edit that, not this file.
   window.ic(name) gives an icon as inline SVG (it takes the text colour). The panel's buttons, menu, headings and
   hints may still be written with characters such as ▶ 💾 🎥: they are swapped for the matching icon as they appear,
   so every page looks the same. Text that cannot hold a picture (lists, the status line, typed values) keeps them. */
(function () {
  const ICONS = __ICONS__;
  const EMOJI = __EMOJI__;
  // the same character means something else on one menu button
  const OVERRIDE = { navLAY: { '🖼': 'layout-template' } };
  const ic = (name, cls) => ICONS[name] ? '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>' : '';
  window.ic = ic;
  document.head.insertAdjacentHTML('beforeend', '<style>.ic { width:1.15em; height:1.15em; vertical-align:-.2em; flex:none; display:inline-block; } .ic.big { width:1.6em; height:1.6em; } nav .ic { margin-right:.45em; opacity:.9; }</style>');
  const keys = Object.keys(EMOJI).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const RE = new RegExp('(' + keys.join('|') + ')️? ?', 'g');
  const SKIP = 'option, select, textarea, input, script, style, title, svg, #log, #url, [data-noicon], .swal2-input, pre, code';
  function swap(node) {
    const t = node.nodeValue; if (!t) return;
    RE.lastIndex = 0; if (!RE.test(t)) return;
    const p = node.parentElement; if (!p || p.closest(SKIP)) return;
    const ov = (p.closest('[id]') && OVERRIDE[p.closest('[id]').id]) || {};
    const span = document.createElement('span'); span.style.display = 'contents';
    RE.lastIndex = 0;
    span.innerHTML = t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
      .replace(RE, (m, ch) => ic(ov[ch] || EMOJI[ch]) + (m.endsWith(' ') ? ' ' : ''));
    node.replaceWith(span);
  }
  function fix(root) {
    if (root.nodeType === 3) return swap(root);
    if (root.nodeType !== 1 || root.closest && root.closest(SKIP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) list.push(n);
    list.forEach(swap);
  }
  function start() {
    fix(document.body);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') swap(m.target); else m.addedNodes.forEach(fix); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
"""

if __name__ == '__main__':
    main()
