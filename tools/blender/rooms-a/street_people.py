"""People for the street outside the bar and its door: coats, hoods and hats over the CC0 MakeHuman figures.
  CROK_SRC=<dir with ara3d-data/package/assets> CROK_NODE=<gltf-transform install> python3 street_people.py [name ...]
Same skeleton as humans.py, but every figure is ONE mesh with one 1024 atlas, so a passer-by costs one draw call."""
import sys, os, io, subprocess, types
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.environ.get('CROK_SRC', '/tmp/crok-rooms-a/dl/ara3d-data') + '/package/assets'; TMP = '/tmp/rb/people'; os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(HERE, '../../../packages/client/public/models/rooms/bar'); names = sys.argv[1:]; sys.argv = ['humans.py', SRC, TMP, '_none_']; sys.path.insert(0, HERE)
h = types.ModuleType('humans'); f = os.path.join(HERE, 'humans.py'); h.__file__ = f
code = open(f).read().replace("    tri = lambda x, lo", "    ages = p.get('ages', ages)\n    tri = lambda x, lo"); exec(compile(code, f, 'exec'), h.__dict__)
KEEP, NB, W0, BA = h.KEEP, h.BODY_VERTS, h.W0, h.BA; ki = {n: i for i, n in enumerate(KEEP)}
FV = BA['faceVerts'].reshape(-1, 4); FV = FV[(FV < NB).all(1)]
grp = lambda *ks: W0[:NB][:, [i for i, n in enumerate(KEEP) if any(n.startswith(k) for k in ks)]].sum(1)
ARM, HAND, HEAD, LEG = grp('upperarm', 'lowerarm'), grp('wrist', 'finger'), grp('neck02', 'neck03', 'head', 'jaw', 'eye'), grp('upperleg', 'lowerleg', 'foot', 'toe')
REG = dict(outfit=(0, 0, 512, 512), skin=(512, 0, 512, 512), hair=(0, 512, 512, 512), coat=(512, 768, 512, 256), shoes=(512, 512, 256, 256), eyes=(768, 512, 128, 128), brow=(896, 512, 128, 128), hat=(768, 640, 256, 128))
ROUGH = dict(outfit=.85, skin=.5, hair=.6, coat=.55, shoes=.45, eyes=.12, brow=.8, hat=.7)

def normals(P, I):
    n = np.zeros_like(P); fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(n, I[:, k], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def tris(Q): return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def part(P, I, W, uv): return dict(pos=P, nor=normals(P, I), W=W, idx=I, uv=uv)
def ring_mesh(rows, closed=True):
    """rows: list of (n,3) rings -> verts, triangles"""
    n = len(rows[0]); P = np.concatenate(rows); q = []
    for r in range(len(rows) - 1):
        for k in range(n if closed else n - 1): a, b = r * n + k, r * n + (k + 1) % n; q.append([a, b, b + n, a + n])
    return P, tris(np.array(q))

def coat(V, c):
    """c: hem (height fraction of the body), flare, loose, collar, hood"""
    B = V[:NB]; top, bot = B[:, 1].max(), B[:, 1].min(); H = top - bot; N = normals(B, tris(FV)); loose = c.get('loose', .28)
    jy = lambda n: V[h.BM['joints'][n + '____head']].mean(0); waist = jy('spine04')[1] + .25; J = {n: jy(n) for n in KEEP}
    use = (HAND < .45) & (HEAD < .5) & ((B[:, 1] > waist - .35) | (ARM > .3)) & (LEG < .3)
    Q = FV[use[FV].all(1)]; P = B + N * loose * np.where(ARM > .4, .8, 1)[:, None]
    e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); e = np.concatenate([e, e[:, ::-1]]); deg = np.bincount(e[:, 0], minlength=NB)[:, None].clip(1)
    for _ in range(14):
        s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]]); P = P + (s / deg - P) * .55; d = ((P - B) * N).sum(1); P += N * np.clip(loose * .55 - d, 0, None)[:, None]
    # cloth spans hollows: below the armpits the coat follows the convex outline and falls straight from the chest
    from scipy.spatial import ConvexHull
    cz = B[(abs(B[:, 1] - waist) < .3) & (ARM < .05) & (HAND < .01)][:, 2].mean(); n = 64; a = np.linspace(-np.pi, np.pi, n, endpoint=False); D = np.stack([np.sin(a), np.cos(a)], 1); body = use & (ARM < .03) & (HAND < .01)
    y1 = J['spine01'][1] - .35; ys = np.linspace(waist - .35, y1, 12); hull = []
    for y in ys:
        o_ = abs(P[:, 1] - y) + np.where(body, 0, 1e3); s = P[np.argsort(o_)[:max(24, (o_ < .3).sum())]][:, [0, 2]] - [0, cz]; eq = ConvexHull(s).equations; den = eq[:, :2] @ D.T; hull.append(np.where(den > 1e-6, -eq[:, 2:] / np.where(den > 1e-6, den, 1), 1e9).min(0))
    hull = np.array(hull); chest = hull[4:].max(0); drape = np.maximum(hull, chest * np.linspace(c.get('straight', .93), .97, 12)[:, None]); from scipy.ndimage import gaussian_filter; drape = gaussian_filter(drape, (1.4, 1.2), mode=('nearest', 'wrap'))
    from scipy.interpolate import RegularGridInterpolator; RGI = RegularGridInterpolator((ys, np.append(a, np.pi)), np.concatenate([drape, drape[:, :1]], 1), bounds_error=False, fill_value=None)
    d = P[:, [0, 2]] - [0, cz]; rad = np.hypot(*d.T) + 1e-6; want = RGI(np.stack([np.clip(P[:, 1], ys[0], ys[-1]), np.arctan2(d[:, 0], d[:, 1])], 1)); kk = np.clip((.22 - ARM - HAND) / .18, 0, 1) * np.clip((y1 + .5 - P[:, 1]) / .7, 0, 1); f_ = 1 + (np.maximum(want / rad, 1) - 1) * kk; P[:, 0] *= f_; P[:, 2] = cz + (P[:, 2] - cz) * f_
    for _ in range(4): s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]]); P = P + (s / deg - P) * .4 * (kk > 0)[:, None]
    # creases where cloth hangs: elbows, armpits, down the chest
    r = np.random.default_rng(c.get('seed', 1)); ph = r.uniform(0, 6, 6)
    P += N * (.035 * np.sin(P[:, 1] * 2.6 + P[:, 0] * 3.1 + ph[0]) * np.sin(P[:, 0] * 1.7 + ph[1]) + .03 * (ARM[:, None] * np.sin(P * 5 + ph[2]))[:, 1])[:, None]
    u, inv = np.unique(Q, return_inverse=True); I = tris(inv.reshape(-1, 4)); Pu = P[u]; Wu = W0[u].copy(); cx = 0
    ang = lambda p: np.arctan2(p[:, 0] - cx, p[:, 2] - cz); hem = bot + H * c.get('hem', .28); vy = lambda y: np.clip((y - hem) / (B[(ARM < .1) & (HEAD < .3)][:, 1].max() - hem), 0, 1)
    arm = ARM[u] > .5; uv = np.stack([np.where(arm, .06 + .1 * (np.sin(Pu[:, 1] * 2) * .5 + .5), .5 + ang(Pu) / (2 * np.pi)), 1 - vy(Pu[:, 1]) * .97 - .015], 1); parts = [part(Pu, I, Wu, uv)]
    # skirt: hangs from the waist, folds deepen towards the hem, follows the thighs
    r0 = drape[int(np.argmin(abs(ys - waist)))] + .07
    hs = B[(abs(B[:, 1] - J['upperleg01.L'][1]) < .7) & (ARM < .02) & (HAND < .01)]; print('waist', r0.min().round(2), r0.max().round(2), 'hips', np.hypot(hs[:, 0], hs[:, 2] - cz).max().round(2), 'x', abs(hs[:, 0]).max().round(2)); ha = ang(hs); hr = np.hypot(hs[:, 0] - cx, hs[:, 2] - cz); r1 = np.array([hr[np.abs((ha - t + np.pi) % (2 * np.pi) - np.pi) < .25].max(initial=hr.mean()) for t in a]) + loose * 1.1; r1 = (np.roll(r1, 1) + r1 * 2 + np.roll(r1, -1)) / 4; r1 = np.maximum(r1, r0 * 1.02)
    rows, W = [], []; m = 14; hipy = J['upperleg01.L'][1]
    for i in range(m):
        k = i / (m - 1); y = waist + .34 + (hem - waist - .34) * k; g = np.clip((waist - y) / (waist - hipy + .4), 0, 1); g = g * g * (3 - 2 * g); rr = r0 + (r1 - r0) * g; rr = rr * (1 + c.get('flare', .13) * k * k) + k * (.10 * np.sin(a * 9 + ph[3]) + .07 * np.sin(a * 5 + ph[4]) + .04 * np.sin(a * 17 + ph[5])); rows.append(np.stack([cx + rr * np.sin(a), np.full(n, y) + .05 * k * np.sin(a * 3), cz + rr * np.cos(a)], 1))
        w = np.zeros((n, len(KEEP)), np.float32); leg = np.clip((k - .25) / .6, 0, 1) * .62; side = np.clip(.5 + np.sin(a) * .9, 0, 1); w[:, ki['upperleg01.L']] = leg * side; w[:, ki['upperleg01.R']] = leg * (1 - side); w[:, ki['spine05']] = (1 - leg) * max(0, 1 - 2.2 * k); w[:, ki['root']] = 1 - w.sum(1); W.append(w)
    Ps, Is = ring_mesh(rows); Is = Is[:, ::-1]; uvs = np.stack([np.tile(np.arange(n) / n, m), 1 - vy(Ps[:, 1]) * .97 - .015], 1); parts.append(part(Ps, Is, np.concatenate(W), uvs))
    # split the wrap-around column so the texture does not run backwards
    q = parts[-1]; bad = np.ptp(q['uv'][q['idx']][:, :, 0], axis=1) > .5; dup = q['idx'][bad].reshape(-1); o = len(q['pos']); uvd = q['uv'][dup].copy(); uvd[uvd[:, 0] < .5, 0] = 1
    q['pos'] = np.concatenate([q['pos'], q['pos'][dup]]); q['nor'] = np.concatenate([q['nor'], q['nor'][dup]]); q['W'] = np.concatenate([q['W'], q['W'][dup]]); q['uv'] = np.concatenate([q['uv'], uvd]); q['idx'][bad] = np.arange(o, o + len(dup)).reshape(-1, 3)
    def band(ys, off, W1, r=r0, u0=.0, cz_=None, front=0):
        rows = [np.stack([cx + (r + o) * np.sin(a), np.full(n, y) + front * np.cos(a), (cz if cz_ is None else cz_) + (r + o) * np.cos(a)], 1) for y, o in zip(ys, off)]; P, I = ring_mesh(rows); return part(P, I[:, ::-1] if ys[0] > ys[-1] else I, np.tile(W1, (len(P), 1)), np.stack([np.full(len(P), .03 + u0), np.full(len(P), .5)], 1))
    ws = np.zeros(len(KEEP), np.float32); ws[ki['spine05']] = .5; ws[ki['spine04']] = .5
    if c.get('belt', True): parts.append(band([waist + .32, waist + .28, waist - .02, waist - .06], [.0, .07, .08, .0], ws))
    nk = J['neck01']; neck = B[(abs(B[:, 1] - nk[1] - .25) < .22) & (ARM < .05)]; nr = np.hypot(neck[:, 0], neck[:, 2] - neck[:, 2].mean()).mean(); nr = min(nr, .72); nz = neck[:, 2].mean() - .12; wn = np.zeros(len(KEEP), np.float32); wn[ki['spine01']] = .7; wn[ki['neck01']] = .3
    if c.get('collar'):
        q = c['collar']; rr = np.full(n, nr); gap = np.exp(-(a / .42) ** 2)
        rows = [np.stack([rr2 * np.sin(a) * 1.02, y + tilt * np.cos(a) - gap * dip, nz + rr2 * np.cos(a) * np.where(np.cos(a) > 0, .62, 1.05)], 1) for y, rr2, tilt, dip in ((nk[1] - .25, rr + .62, -.30, .2), (nk[1] + .1, rr + .30, -.25, .3), (nk[1] + .1 + q, rr + .38, -.18, .55), (nk[1] + .06 + q * .98, rr + .45, -.18, .55), (nk[1] - .15 + q * .4, rr + .75, -.28, .3), (nk[1] - .32 + q * .2, rr + .95, -.35, .2))]
        P, I = ring_mesh(rows); parts.append(part(P, I, np.tile(wn, (len(P), 1)), np.stack([np.full(len(P), .97), np.full(len(P), .35)], 1)))
    if c.get('hood'):
        hd = B[HEAD > .85]; mn, mx = hd.min(0), hd.max(0); ce = (mn + mx) / 2 + [0, .12, -.10]; ra = (mx - mn) / 2 + c['hood']; ra[1] += .1; t = np.linspace(.0, 1, 18); ph_ = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        # rings round the z axis, open towards the face, the rim pulled forward like a peak
        rows = []
        for q in t:
            th = 2.42 * q; z = -np.cos(th); rad = np.sin(th) ** .85 if th < 2.6 else 0; rim = max(0, q - .8) / .2
            x_ = rad * np.sin(ph_); y_ = rad * np.cos(ph_); drop = np.clip(-y_, 0, 1); rows.append(np.stack([ce[0] + ra[0] * x_ * (1 + .10 * drop * (1 - rim)), ce[1] + ra[1] * (y_ - .22 * drop * drop) , ce[2] + ra[2] * z + .16 * rim * np.clip(y_, 0, 1) - .15 * rim * drop], 1))
        P, I = ring_mesh(rows); w = np.zeros((len(P), len(KEEP)), np.float32); k = np.clip((P[:, 1] - (mn[1] - .3)) / .9, 0, 1); w[:, ki['head']] = k; w[:, ki['neck01']] = (1 - k) * .6; w[:, ki['spine01']] = (1 - k) * .4; parts.append(part(P, I, w, np.stack([.90 + .05 * np.sin(np.arange(len(P)) * .1), np.full(len(P), .3)], 1)))
    return parts, use, waist, hem

def vest(V, c):
    """sleeveless, zipped, padded: a life jacket or an angler's waistcoat"""
    B = V[:NB]; N = normals(B, tris(FV)); lo = V[h.BM['joints']['spine05____head']].mean(0)[1] + c.get('low', 0); hi = V[h.BM['joints']['neck01____head']].mean(0)[1] - .1
    use = (ARM < .30) & (HAND < .05) & (HEAD < .05) & (LEG < c.get('leg', .4)) & (B[:, 1] > lo) & (B[:, 1] < hi + .5); Q = FV[use[FV].all(1)]; pad = c.get('loose', .4)
    P = B + N * pad; e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); e = np.concatenate([e, e[:, ::-1]]); deg = np.bincount(e[:, 0], minlength=NB)[:, None].clip(1)
    for _ in range(9): s_ = np.zeros_like(P); np.add.at(s_, e[:, 0], P[e[:, 1]]); P = P + (s_ / deg - P) * .5; d = ((P - B) * N).sum(1); P += N * np.clip(pad * .7 - d, 0, None)[:, None]
    P += N * (.09 * np.sin((P[:, 1] - lo) * c.get('ribs', 3.2)) ** 2)[:, None]; u, inv = np.unique(Q, return_inverse=True); q = P[u]; cz = B[use][:, 2].mean(); vv = (q[:, 1] - lo) / (hi + .5 - lo)
    return [part(q, tris(inv.reshape(-1, 4)), W0[u].copy(), np.stack([.5 + np.arctan2(q[:, 0], q[:, 2] - cz) / (2 * np.pi), 1 - np.clip(vv, 0, 1) * .97 - .015], 1))], np.zeros(NB, bool), 0, -99
def cap(V):
    """a rubber bathing cap"""
    B = V[:NB]; N = normals(B, tris(FV)); hd = HEAD > .95; e = V[h.BM['joints']['eye.L____head']].mean(0); use = hd & (B[:, 1] > e[1] + .55 - (e[2] - B[:, 2]) * .42); Q = FV[use[FV].all(1)]; u, inv = np.unique(Q, return_inverse=True); q = (B + N * .07)[u]
    return part(q, tris(inv.reshape(-1, 4)), W0[u].copy(), np.stack([np.full(len(u), .9), np.full(len(u), .3)], 1))

def coat_tex(c):
    w, h_ = 1024, 512; r = np.random.default_rng(4); y, x = np.mgrid[0:h_, 0:w]; col = np.array(c['color'], float); import cv2
    big = cv2.GaussianBlur(r.normal(0, 1, (h_, w)), (0, 0), 24); big /= big.std(); mid = cv2.GaussianBlur(r.normal(0, 1, (h_, w)), (0, 0), 9, sigmaY=30); mid /= mid.std()
    g = 1 + .05 * big + .05 * mid + (0 if c.get('rubber') else 1) * r.normal(0, .06, (h_, w)); v = y / h_; wet = np.clip((.36 + .06 * big - v) / .12, 0, 1) * c.get('wet', 1); g *= 1 - (.12 if c.get('rubber') else .42) * wet; g *= 1 - .22 * np.clip((v - .9) / .1, 0, 1)
    a = col[None, None] * g[..., None]; m = w // 2
    def line(x0, y0, x1, y1, k, t=3): cv2.line(a, (int(x0), int(y0)), (int(x1), int(y1)), tuple((col * k).tolist()), t, cv2.LINE_AA)
    line(m + 26, 60, m + 26, h_, .35, 4); line(m + 21, 60, m + 21, h_, 1.25, 2); line(m - 20, 60, m - 20, h_, .8, 1)
    for i in range(6): cv2.circle(a, (m + 3, 120 + i * 66), 7, tuple((np.array(c.get('button', (.05, .04, .03)))).tolist()), -1, cv2.LINE_AA)
    for s in (-1, 1): line(m + s * 150 - 42, 300, m + s * 150 + 42, 290 + 6 * s, .4, 4); line(m + s * 150 - 42, 326, m + s * 150 + 42, 316, .6, 2); line(m + s * 250, 40, m + s * 256, h_, .7, 2)
    line(4, 260, 4, h_, .4, 5)
    return np.clip(a, 0, 1)
def loadtex(name, size, tint=None, tone=None, fn=None):
    b = h.img(name, tint, tone, fn=fn); im = Image.open(io.BytesIO(b)); return np.asarray(im.convert('RGBA').resize(size, Image.LANCZOS)).astype(np.float32) / 255

def build(name, p):
    V = h.body(p); atlas = np.zeros((1024, 1024, 4), np.float32); atlas[..., :3] = .3; atlas[..., 3] = 1; out = []; hide = np.zeros(h.BM['vertexCount'], bool)
    def put(k, img): x, y, w, hh = REG[k]; atlas[y:y + hh, x:x + w, :img.shape[2]] = img
    def add(k, g): x, y, w, hh = REG[k]; uv = np.clip(g['uv'], 0, 1) if k != 'coat' else np.clip(g['uv'], .002, .998); g = dict(g); g['uv'] = np.stack([(x + 2 + uv[:, 0] * (w - 4)) / 1024, (y + 2 + uv[:, 1] * (hh - 4)) / 1024], 1); out.append((k, g))
    cps = None
    if p.get('coat'): cps, use, waist, hem = (vest if p['coat'].get('vest') else coat)(V, p['coat'])
    if p.get('cap'): cps = (cps or []) + [cap(V)]; use = use if p.get('coat') else np.zeros(NB, bool); p.setdefault('coat', dict(color=p['cap'], vest=1, rubber=1, rough=.3))
    for kind, s in p['wear']:
        s = dict(s); c = h.cat(kind, s['id']); m, g, dele = h.proxy(c['file'], V); k = dict(outfits='outfit', shoes='shoes', hair='hair', eyebrows='brow', hats='hat')[kind]
        if kind in ('outfits', 'shoes'): hide[dele] = True
        if kind == 'outfits' and cps and not p['coat'].get('vest'):  # the coat hides the jacket: drop all that is under it
            W = g['W']; a = W[:, [i for i, n in enumerate(KEEP) if n.split('.')[0] in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'clavicle', 'shoulder01', 'wrist')]].sum(1); inside = (a > .35) | (g['pos'][:, 1] > hem + (waist - hem) * .55) & (W[:, [ki['neck02'], ki['neck03'], ki['head']]].sum(1) < .2); g['idx'] = g['idx'][~inside[g['idx']].all(1)]
        if kind == 'hats' and s.get('grow'): c0 = g['pos'].mean(0); g['pos'] = c0 + (g['pos'] - c0) * np.array(s['grow']) + np.array(s.get('move', (0, 0, 0)))
        x, y, w, hh = REG[k]; put(k, loadtex(c['material'].get('diffuse'), (w, hh), s.get('tint'), s.get('tone'), s.get('fn'))); add(k, g)
    _, eg, _ = h.proxy(h.CAT['eyeMesh'], V); put('eyes', loadtex(h.cat('eyes', p.get('eyes', 'brown'))['material']['diffuse'], (128, 128))); add('eyes', eg)
    put('skin', loadtex(h.cat('skins', p['skin'])['material']['diffuse'], (512, 512), tone=p.get('skintone'))[..., :3])
    fv = BA['faceVerts'].reshape(-1, 4); ft = BA['faceUVs'].reshape(-1, 4); ok = (fv < NB).all(1) & ~hide[fv].all(1)
    if cps and not p['coat'].get('vest'): cov = np.zeros(h.BM['vertexCount'], bool); cov[:NB] = use & (HAND < .3); ok &= ~cov[fv].all(1)
    fv, ft = fv[ok], ft[ok]; add('skin', h.expand(V, W0, np.full(len(fv), 4), fv.reshape(-1), ft.reshape(-1), BA['uvs']))
    if cps:
        put('coat', np.asarray(Image.fromarray((coat_tex(p['coat']) * 255).astype(np.uint8)).resize((512, 256), Image.LANCZOS)) / 255.)
        for g in cps: add('coat', g)
    floor = min(g['pos'][:, 1].min() for _, g in out); fix = lambda P: (P - [0, floor, 0]) * .1; cat = {k: np.concatenate([g[k] for _, g in out]) for k in ('pos', 'nor', 'uv', 'W')}; o = 0; idx = []
    for _, g in out: idx.append(g['idx'] + o); o += len(g['pos'])
    idx = np.concatenate(idx); rough = np.zeros((256, 256, 3), np.float32)
    for k, (x, y, w, hh) in REG.items(): rough[y // 4:(y + hh) // 4, x // 4:(x + w) // 4, 1] = p['coat'].get('rough', .55) if k == 'coat' and p.get('coat') else ROUGH[k]
    png = lambda a: (lambda b: (Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'PNG'), b.getvalue())[1])(io.BytesIO())
    G = h.Glb(); J = G.j; joints = np.array([fix(V[h.BM['joints'][n + '____head']].mean(0)) for n in KEEP])
    for i, n in enumerate(KEEP):
        pr = h.PARENTS[i]; node = dict(name=n.replace('.', '_'), translation=(joints[i] - (joints[pr] if pr >= 0 else 0)).tolist()); ch = [k for k in range(len(KEEP)) if h.PARENTS[k] == i]
        if ch: node['children'] = ch
        J['nodes'].append(node)
    ibm = np.tile(np.eye(4, dtype='<f4'), (len(KEEP), 1, 1)); ibm[:, 3, :3] = -joints; J['skins'] = [dict(joints=list(range(len(KEEP))), skeleton=0, inverseBindMatrices=G.acc(ibm.reshape(-1, 16).astype('<f4'), 5126, 'MAT4'))]
    W = cat['W']; t4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, t4, 1); w4 /= w4.sum(1, keepdims=True); t4 = np.where(w4 > 0, t4, 0)
    J['materials'] = [dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=G.tex(png(atlas)), metallicRoughnessTexture=G.tex(png(rough)), metallicFactor=0, roughnessFactor=1), doubleSided=True, alphaMode='MASK', alphaCutoff=.4)]
    at = dict(POSITION=G.acc(fix(cat['pos']).astype('<f4'), 5126, 'VEC3', True), NORMAL=G.acc(cat['nor'].astype('<f4'), 5126, 'VEC3'), TEXCOORD_0=G.acc(cat['uv'].astype('<f4'), 5126, 'VEC2'), JOINTS_0=G.acc(t4.astype('<u2'), 5123, 'VEC4'), WEIGHTS_0=G.acc(w4.astype('<f4'), 5126, 'VEC4'))
    J['meshes'] = [dict(name=name, primitives=[dict(attributes=at, indices=G.acc(idx.reshape(-1).astype('<u4'), 5125, 'SCALAR'), material=0)])]; J['nodes'].append(dict(name=name, mesh=0, skin=0)); J['scenes'][0]['nodes'] = [0, len(J['nodes']) - 1]
    G.save(f'{TMP}/{name}.glb'); print(name, 'height %.2f' % fix(V[:NB]).max(0)[1], len(idx), 'tris')

_a, sys.argv = sys.argv, ['people_b.py', '_none_']; os.environ.setdefault('CROK_SRC', '/tmp/crok-rooms-b/src'); b = types.ModuleType('people_b'); b.__file__ = os.path.join(HERE, '../rooms-b/people_b.py'); _s = os.environ['CROK_SRC']; os.environ['CROK_SRC'] = os.environ.get('CROK_SRC_B', '/tmp/crok-rooms-b/src'); exec(compile(open(b.__file__).read(), b.__file__, 'exec'), b.__dict__); os.environ['CROK_SRC'] = _s; sys.argv = _a
U = 'expression/units/caucasian/'; GREY = (0, 2.6, .8); O = lambda id, **k: ('outfits', dict(id=id, **k)); S = lambda i, **k: ('shoes', dict(id=f'shoes{i:02d}', **k)); HA = lambda id, **k: ('hair', dict(id=id, **k)); BR = lambda i, **k: ('eyebrows', dict(id=f'eyebrow{i:03d}', **k)); HAT = lambda id, **k: ('hats', dict(id=id, **k))
PEOPLE = {
    # the man who pushes: tall, thin, long mackintosh, brown hat
    'street-push': dict(gender='male', age=.82, muscle=.35, weight=.32, height=.55, skin='middleage_caucasian_male', eyes='grey', extra={'nose/nose-scale-vert-incr': .5, 'nose/nose-hump-incr': .5, 'head/head-rectangular': .5, 'cheek/l-cheek-volume-decr': .5, 'cheek/r-cheek-volume-decr': .5, 'ears/l-ear-scale-incr': .5, 'ears/r-ear-scale-incr': .5}, coat=dict(color=(.50, .38, .25), hem=.24, collar=.75, seed=2, rough=.5),
        wear=[O('male_casualsuit02', tone=(.2, .5, 1)), S(1, tone=(.6, .5, 1)), HA('short04', tint=(.7, .66, .62)), BR(1), HAT('fedora01', tint=(.30, .22, .15), grow=(1.04, 1, 1.04))]),
    # walked by her dog: small, sixty, yellow oilskin with the hood up
    'street-ada': dict(gender='female', age=.86, muscle=.45, weight=.62, height=.40, skin='middleage_caucasian_female', eyes='blue', extra={'head/head-round': .5}, coat=dict(color=(.86, .56, .05), hem=.30, collar=.45, hood=.20, rubber=1, belt=False, flare=.2, seed=5, rough=.32, button=(.25, .18, .05)),
        wear=[O('female_casualsuit01', tone=(.3, .5, 1)), S(3, tint=(1.6, .3, .2)), HA('short03', tone=GREY), BR(5, tone=(0, 2, .6))]),
    # the man with the umbrella: stout, grey overcoat, bald with a rim of hair
    'street-bram': dict(gender='male', age=.84, muscle=.5, weight=.92, height=.48, skin='old_caucasian_male', eyes='brown', extra={'neck/neck-double-incr': .7, 'stomach/stomach-pregnant-incr': .5, 'head/head-round': .5}, coat=dict(color=(.37, .40, .46), hem=.27, collar=.55, belt=False, flare=.08, seed=7, rough=.7),
        wear=[O('male_elegantsuit01', tone=(.4, .6, 1)), S(1, tone=(.4, .4, 1)), HA('short04', tint=(.55, .52, .5)), BR(3)]),
    # a girl of eight in a red raincoat: the nose on the glass
    'street-kid': dict(gender='female', ages=[('child', .92), ('young', .08)], muscle=.5, weight=.5, height=.45, skin='young_african_female', race={'african': 1}, eyes='darkbrown', extra={'head/head-round': .4}, coat=dict(color=(.62, .06, .05), hem=.32, collar=.35, hood=.16, rubber=1, belt=False, flare=.22, loose=.22, seed=9, rough=.3, button=(.7, .7, .65)),
        wear=[O('female_casualsuit02'), S(4), HA('braid01', tint=(.35, .28, .25)), BR(6)]),
    # passers-by
    'street-lena': dict(gender='female', age=.6, muscle=.45, weight=.42, height=.62, skin='middleage_asian_female', race={'asian': 1}, eyes='brown', coat=dict(color=(.52, .15, .17), hem=.22, collar=.7, seed=11, rough=.75), wear=[O('female_casualsuit01', tone=(.2, .3, 1)), S(1, tone=(.3, .4, 1)), HA('toigo_blunt_bob_with_bangs', tint=(.55, .47, .44)), BR(6)]),
    'street-ken': dict(gender='male', age=.55, muscle=.6, weight=.5, height=.48, skin='young_african_male', race={'african': 1}, eyes='brown', coat=dict(color=(.22, .33, .29), hem=.45, collar=.4, hood=.22, belt=False, flare=.05, loose=.36, seed=13, rough=.6), wear=[O('male_casualsuit04', tone=(.8, .8, 1)), S(4), HA('short01', tint=(.35, .3, .28)), BR(2)]),
    # the cottage: an angler, a boy in a life jacket, a lady who swims the lake every evening
    'lake-angler': dict(gender='male', age=.98, muscle=.4, weight=.62, height=.44, skin='old_caucasian_male', eyes='blue', extra={'neck/neck-double-incr': .4, 'nose/nose-scale-vert-incr': .5}, coat=dict(vest=1, color=(.52, .50, .36), loose=.46, ribs=1.1, rough=.85, low=-.6, button=(.3, .28, .2)),
        wear=[O('male_casualsuit02', fn=lambda x: b.top('02', b.plaid((.55, .22, .16), (.75, .70, .58), (.2, .2, .22)), (1.0, .92, .72))(x)), S(5), HA('short04', tone=(0, 3.2, .7)), BR(1, tone=(0, 2.4, .6)), HAT('fedora01', tone=(.7, 3.4, .75), grow=(1.16, .92, 1.16))]),
    'lake-boy': dict(gender='male', ages=[('child', .96), ('young', .04)], muscle=.5, weight=.45, height=.42, skin='young_caucasian_male', eyes='blue', extra={'ears/l-ear-scale-incr': .4, 'ears/r-ear-scale-incr': .4}, coat=dict(vest=1, color=(.95, .36, .06), loose=.42, ribs=3.4, rough=.6),
        wear=[O('male_casualsuit04', fn=lambda x: b.top('04', b.plain((.30, .55, .72)))(x)), S(4), HA('short02', tint=(1.5, 1.05, .6)), BR(2, tint=(1.3, 1, .6))]),
    'lake-swimmer': dict(gender='female', age=.9, muscle=.55, weight=.62, height=.5, skin='old_caucasian_female', eyes='green', cap=(.92, .90, .84), coat=dict(vest=1, color=(.08, .17, .34), loose=.07, ribs=0, low=-2.4, leg=.55, rubber=1, rough=.4, button=(.08, .17, .34)), wear=[BR(5, tone=(0, 2, .6))]),
    # the hall: the caretaker in his grey dust coat, the lady who runs it all, her granddaughter
    'hall-caretaker': dict(gender='male', age=.9, muscle=.5, weight=.55, height=.52, skin='old_african_male', race={'african': 1}, eyes='brown', extra={'head/head-square': .3}, coat=dict(color=(.42, .46, .50), hem=.33, collar=.35, belt=False, flare=.05, loose=.3, seed=21, rough=.85, wet=0),
        wear=[O('male_casualsuit02', tone=(.3, .6, 1)), S(1, tone=(.5, .4, 1)), HA('short01', tone=(0, 3.0, .75)), BR(1, tone=(0, 2.2, .7))]),
    'hall-organiser': dict(gender='female', age=.84, muscle=.45, weight=.66, height=.56, skin='middleage_caucasian_female', eyes='blue', extra={'head/head-round': .3, 'chin/chin-prominent-incr': .3},
        wear=[O('female_elegantsuit01', fn=b.top and (lambda x: np.concatenate([np.clip(np.array((.62, .10, .16)) * (.55 + .9 * x[..., :3].mean(-1, keepdims=True) / max(.05, float(x[..., :3].mean()))) * .8, 0, 1), x[..., 3:]], -1).astype(np.float32))), S(3), HA('elvs_reverse_french_braid_bun', tone=(.35, 1.5, .85)), BR(5)]),
    'hall-girl': dict(gender='female', ages=[('child', .97), ('young', .03)], muscle=.5, weight=.42, height=.40, skin='young_caucasian_female', eyes='green', extra={'head/head-round': .3},
        wear=[O('female_casualsuit02', fn=lambda x: b.top('f', b.stripes((.92, .78, .22), (.95, .92, .85)) if hasattr(b, 'stripes') else b.plain((.93, .74, .16)))(x)), S(4), HA('ponytail01', tint=(1.7, .95, .5)), BR(5, tint=(1.4, 1, .6))]),
}
if __name__ == '__main__':
    for n, p in PEOPLE.items():
        if names and n not in names: continue
        build(n, p)
        for suf, a in (('', ['--tex', '1024', '--q', '80', '--simplify', '.40', '--error', '.004']), ('-low', ['--tex', '512', '--q', '72', '--simplify', '.16', '--error', '.02'])): print(subprocess.run(['node', f'{HERE}/../rooms-b/pack.mjs', f'{TMP}/{n}.glb', f"{OUT + ('/../cottage' if n.startswith('lake') else '/../hall' if n.startswith('hall') else '')}/{n}{suf}.glb", *a], capture_output=True, text=True).stdout.strip().split('\n')[-1])
