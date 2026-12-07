"""Stinger pack (kept in the repo, not in the app): blurred church background + logo/name, transparent outside
the animation. All 1920x1080, 30 fps, 1.2 s, fully covered at the cut point (600 ms). QuickTime PNG with alpha,
so vMix and OBS both play it with transparency.
usage: python3 make_stingers.py CONFIG.json OUT_DIR [name ...]
CONFIG: {"logo": path (logo with the church name under it), "logo_h": px,
         "jobs": [[name, style, background path], ...]}   style: one of STYLES below"""
import sys, os, json, subprocess, numpy as np
from PIL import Image, ImageFilter

CFG, OUT = json.load(open(sys.argv[1])), sys.argv[2]
W, H, FPS, DUR, CUT = 1920, 1080, 30, 1.2, 0.6
N = int(round(FPS * DUR))
os.makedirs(OUT, exist_ok=True)
ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)

def cl(x, a=0.0, b=1.0): return min(max(x, a), b)
def ease(t): t = cl(t); return 4 * t ** 3 if t < .5 else 1 - (-2 * t + 2) ** 3 / 2
def eout(t): t = cl(t); return 1 - (1 - t) ** 3
def ein(t): t = cl(t); return t ** 3
def sm(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def phase_in(t, end=0.5): return t / end                      # 0..1 while coming in
def phase_out(t): return (t - CUT) / (DUR - CUT - 1.5 / FPS) if t > CUT else -1   # 0..1 while going out (done on the last frame)

LOGO = Image.open(CFG['logo']).convert('RGBA')
lh = CFG.get('logo_h', 300); LOGO = LOGO.resize((round(LOGO.width * lh / LOGO.height), lh), Image.LANCZOS)

def background(path):
    bg = Image.open(path).convert('RGB').resize((W + 240, H + 140), Image.LANCZOS)
    B = np.asarray(bg.filter(ImageFilter.GaussianBlur(46)), np.float32) / 255
    B = np.clip(B * 0.92 + 0.04, 0, 1)
    glow = np.clip(B.reshape(-1, 3).mean(0) * .35 + np.array([1.0, .93, .78]) * .75, 0, 1)
    return B, glow

def frame_bg(B, t, dx=1.0, dy=0.0, zoom=0.0):
    ox = int(120 + 100 * dx * (ease(t / DUR) - .5) * 2); oy = int(70 + 60 * dy * (ease(t / DUR) - .5) * 2)
    rgb = B[oy:oy + H, ox:ox + W].copy()
    if zoom:
        s = 1 + zoom * ease(t / DUR)
        img = Image.fromarray((rgb * 255).astype(np.uint8)); cw, ch = int(W / s), int(H / s)
        rgb = np.asarray(img.crop(((W - cw) // 2, (H - ch) // 2, (W - cw) // 2 + cw, (H - ch) // 2 + ch)).resize((W, H), Image.BILINEAR), np.float32) / 255
    return rgb

def streak(rgb, a, dist, glow, k=1.0):
    """light line where dist == 0 (dist in px), with a soft halo"""
    g = np.exp(-(dist / 9) ** 2) * k; h = np.exp(-(dist / 60) ** 2) * .35 * k
    s = np.clip(g + h, 0, 1)[..., None]
    rgb[:] = rgb * (1 - s * .8) + glow * s
    return np.maximum(a, np.clip(g * .95 + h, 0, 1))

def logo(rgb, a, t, t_in=.34, t_out=.62, fade=.16, scale=(0.94, 1.02), extra=None):
    la = cl((t - t_in) / fade) * (1 - cl((t - t_out) / fade))
    if la <= 0: return
    sc = scale[0] + (scale[1] - scale[0]) * ease((t - t_in) / (t_out + fade - t_in))
    if extra: sc, la = extra(t, sc, la)
    if sc <= 0 or la <= 0: return
    L = LOGO.resize((max(1, round(LOGO.width * sc)), max(1, round(LOGO.height * sc))), Image.LANCZOS)
    x0, y0 = (W - L.width) // 2, (H - L.height) // 2
    # crop to the frame (the logo can grow past it)
    lx0, ly0 = max(0, -x0), max(0, -y0); x0c, y0c = max(0, x0), max(0, y0)
    wv, hv = min(L.width - lx0, W - x0c), min(L.height - ly0, H - y0c)
    if wv <= 0 or hv <= 0: return
    arr = np.asarray(L, np.float32)[ly0:ly0 + hv, lx0:lx0 + wv] / 255
    m = arr[..., 3:4] * la * a[y0c:y0c + hv, x0c:x0c + wv, None]
    rgb[y0c:y0c + hv, x0c:x0c + wv] = rgb[y0c:y0c + hv, x0c:x0c + wv] * (1 - m) + arr[..., :3] * m

# ---------- styles: each returns (rgb, alpha) for time t ----------
SKEW, F = 420.0, 70.0
DIAG = xs + SKEW * (1 - ys / H)

def blur_sweep(B, glow, t):                       # diagonal frosted panel, left to right
    LO, HI = -F - 260, W + SKEW + F + 260
    lead = LO + (HI - LO) * ease(phase_in(t)); trail = LO + (HI - LO) * ease(phase_out(t)) if t > CUT else -1e9
    a = sm((lead - DIAG) / F) * sm((DIAG - trail) / F)
    rgb = frame_bg(B, t)
    a = streak(rgb, a, DIAG - lead + F * .5, glow)
    if t > CUT: a = streak(rgb, a, DIAG - trail - F * .5, glow)
    logo(rgb, a, t); return rgb, a

R = np.sqrt((xs - W / 2) ** 2 + (ys - H / 2) ** 2); RMAX = np.sqrt((W / 2) ** 2 + (H / 2) ** 2) + 140

def frosted_iris(B, glow, t):                     # a circle grows from the centre, then a hole opens from the centre
    rin = RMAX * eout(phase_in(t, .52)) ; rout = RMAX * ein(phase_out(t)) * 1.02 if t > CUT else -1
    a = sm((rin - R) / 60) * (sm((R - rout) / 60) if t > CUT else 1)
    rgb = frame_bg(B, t, dx=0, zoom=.08)
    a = streak(rgb, a, R - rin + 30, glow, .9 * (1 - cl((t - .45) / .1)))
    if t > CUT: a = streak(rgb, a, R - rout - 30, glow, .9)
    logo(rgb, a, t, t_in=.3, scale=(.8, 1.04)); return rgb, a

NB = 6; BH = H / NB; BAND = np.floor(ys / BH).astype(int); BSK = 180.0
BX = xs + BSK * (1 - (ys % BH) / BH)

def glass_bars(B, glow, t):                       # 6 angled glass strips, staggered
    a = np.zeros((H, W), np.float32); rgb = frame_bg(B, t, dx=.6)
    LO, HI = -F - 300, W + BSK + F + 300
    dist_lead = np.full((H, W), 1e9, np.float32); dist_trail = np.full((H, W), 1e9, np.float32)
    for b in range(NB):
        d = (b if b % 2 == 0 else NB - b) * 0.028       # stagger, outside-in look
        lead = LO + (HI - LO) * ease((t - d) / (0.5 - 0.028 * NB)) ; trail = LO + (HI - LO) * ease((t - CUT - d) / (DUR - CUT - 0.028 * NB - 1.5 / FPS)) if t > CUT else -1e9
        m = BAND == b
        a[m] = (sm((lead - BX) / 40) * sm((BX - trail) / 40))[m]
        dist_lead[m] = (BX - lead + 20)[m]; dist_trail[m] = (BX - trail - 20)[m]
    # a thin line between the bars
    edge = np.abs((ys % BH) - BH / 2) / (BH / 2)
    sep = np.clip((edge - .985) / .015, 0, 1)[..., None]; rgb[:] = rgb * (1 - sep * .35)
    a = streak(rgb, a, dist_lead, glow, .8)
    if t > CUT: a = streak(rgb, a, dist_trail, glow, .8)
    logo(rgb, a, t); return rgb, a

rng = np.random.default_rng(7)
BOK = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(40, 150), rng.uniform(.25, .7), rng.uniform(-1, 1)) for _ in range(26)]

def light_leak(B, glow, t):                       # warm light washes over (no edges), bokeh drifts, then dissolves
    cin = ease(phase_in(t, .52)); cout = ease(phase_out(t)) if t > CUT else 0
    # the light comes in from the top-left and leaves to the bottom-right
    cx, cy = -400 + 2900 * (0.5 * cin + 0.5 * cout), -200 + 1500 * (0.5 * cin + 0.5 * cout)
    flare = np.exp(-(((xs - cx) / 1100) ** 2 + ((ys - cy) / 800) ** 2))
    a = np.clip(cin * 1.15 - cout * 1.15 + flare * .25 * (1 - cout), 0, 1) if t <= CUT else np.clip(1 - cout * 1.1 + flare * .3 * (1 - cout), 0, 1)
    if t > CUT and cout >= .999: a = np.zeros_like(a)
    rgb = frame_bg(B, t, dx=.5, dy=.5, zoom=.06)
    warm = np.array([1.0, .78, .45]); w = (flare * .55)[..., None]; rgb = rgb * (1 - w) + warm * w
    for (bx, by, br, bi, sp) in BOK:
        px, py = bx + sp * 160 * t, by - 90 * t
        d = np.sqrt((xs - px) ** 2 + (ys - py) ** 2)
        k = np.clip((br - d) / 6, 0, 1) * bi * .35 * (cin * (1 - cout))
        rgb[:] = rgb + (glow * k[..., None]) * (1 - rgb)
        a = np.maximum(a, k * .9)
    logo(rgb, a, t, t_in=.3, fade=.2, scale=(1.0, 1.0)); return rgb, a

def logo_zoom(B, glow, t):                        # logo flies in, blur fills behind it, then the logo zooms through the camera
    ain = sm(np.full((H, W), cl((t - .1) / .38), np.float32)) * np.clip((RMAX * eout(phase_in(t, .5)) * 1.1 - R) / 200 + 1, 0, 1)
    a = ain if t <= CUT else ain * (1 - ease(phase_out(t)))
    rgb = frame_bg(B, t, dx=0, zoom=.12)
    def z(t, sc, la):
        if t < .5: return .2 + .8 * eout(t / .5), cl(t / .25)
        if t <= CUT: return 1.0, 1.0
        p = phase_out(t); return 1 + 14 * ein(p), 1 - cl((p - .55) / .45)
    # the logo sits on top of the panel ("over"), so it shows even where the panel is thin or gone
    white = np.ones((H, W, 3), np.float32); blank = np.zeros((H, W, 3), np.float32)
    lw = blank.copy(); logo(lw, np.ones_like(a), t, t_in=0, t_out=9, fade=.001, extra=z)      # logo alpha, from a black canvas...
    lc = white.copy(); logo(lc, np.ones_like(a), t, t_in=0, t_out=9, fade=.001, extra=z)      # ...and from a white one
    m = np.clip(1 - (lc - lw).mean(2), 0, 1)                                                  # coverage
    col = np.where(m[..., None] > 1e-3, lw / np.maximum(m[..., None], 1e-3), 0)                # the logo's own colour
    ao = m + a * (1 - m)
    rgb = np.where(ao[..., None] > 1e-4, (col * m[..., None] + rgb * (a * (1 - m))[..., None]) / np.maximum(ao[..., None], 1e-4), rgb)
    if t > CUT and phase_out(t) >= .999: ao = np.zeros_like(ao)
    return rgb, ao

def blur_rise(B, glow, t):                        # frosted panel rises from the bottom and carries on up
    LO, HI = -F - 260, H + F + 260
    lead = LO + (HI - LO) * ease(phase_in(t)); trail = LO + (HI - LO) * ease(phase_out(t)) if t > CUT else -1e9
    Y = (H - ys) + 120 * np.sin(xs / W * np.pi) * 0  # straight edge
    a = sm((lead - Y) / F) * sm((Y - trail) / F)
    rgb = frame_bg(B, t, dx=0, dy=1)
    a = streak(rgb, a, Y - lead + F * .5, glow)
    if t > CUT: a = streak(rgb, a, Y - trail - F * .5, glow)
    logo(rgb, a, t); return rgb, a

STYLES = {'Blur Sweep': blur_sweep, 'Frosted Iris': frosted_iris, 'Glass Bars': glass_bars,
          'Light Leak': light_leak, 'Logo Zoom': logo_zoom, 'Blur Rise': blur_rise}

def render(name, style, bg):
    B, glow = background(bg)
    if os.environ.get('PREVIEW'):                                  # one still at the cut, for checking
        rgb, a = STYLES[style](B, glow, CUT)
        Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)]) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name + '.png')); return
    out = os.path.join(OUT, f'Stinger - {name} (30fps, cut at 600ms).mov')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'png', '-pred', 'mixed', '-compression_level', '9', '-pix_fmt', 'rgba', out], stdin=subprocess.PIPE)
    for i in range(N):
        t = i / FPS
        rgb, a = STYLES[style](B, glow, t)
        if i == 0 or i == N - 1: a = np.zeros_like(a)        # clean first and last frame
        ff.stdin.write((np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)]) * 255 + .5).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait(); print('made', os.path.basename(out), flush=True)

for name, style, bg in CFG['jobs']:
    if not sys.argv[3:] or name in sys.argv[3:]: render(name, style, bg)
