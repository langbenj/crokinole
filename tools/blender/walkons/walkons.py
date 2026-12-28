"""People who walk about: python3 walkons.py [name ...]   (CROK_SRC as for rooms-b/people_b.py, CROK_NODE as for rooms-b/pack.mjs)

Bodies, clothes and rig come from the same CC0 MakeHuman data as the other background people (rooms-a/humans.py). New here:
 - everything a person wears is packed into ONE picture and ONE mesh: one draw call each instead of six;
 - five face shapes (blink, smile, laugh, oh, sad) as morph targets, with teeth behind the lips;
 - soft contact shading (under the chin, in the armpits, between the legs, under an apron) in the vertex colours.
"""
import sys, os, types, subprocess, io, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); names = sys.argv[1:]
os.environ.setdefault('CROK_NODE', '/tmp/crok-rooms-b/gt')
_f = os.path.join(HERE, '../rooms-b/people_b.py'); sys.argv = ['people_b.py', '_none_']; b = types.ModuleType('people_b'); b.__file__ = _f; exec(compile(open(_f).read(), _f, 'exec'), b.__dict__)
h = b.humans; O, S, H, brow, top, plain, knit, plaid = b.O, b.S, b.H, b.brow, b.top, b.plain, b.knit, b.plaid
E = 'expression/units/{r}/'
FACES = {
    'blink': {'eye-left-closure': 1, 'eye-right-closure': 1},
    'smile': {'mouth-corner-puller': 1.0, 'eye-left-slit': .35, 'eye-right-slit': .35, 'mouth-parling': .25},
    'laugh': {'mouth-corner-puller': .75, 'mouth-open': .62, 'eye-left-slit': .7, 'eye-right-slit': .7, 'eyebrows-left-up': .3, 'eyebrows-right-up': .3},
    'oh': {'mouth-open': .55, 'mouth-pursing': .25, 'eye-left-opened-up': 1, 'eye-right-opened-up': 1, 'eyebrows-left-up': 1, 'eyebrows-right-up': 1},
    'sad': {'mouth-depression': .9, 'eyebrows-left-inner-up': 1, 'eyebrows-right-inner-up': 1, 'mouth-compression': .3},
}
solid = lambda c, n=64: Image.new('RGB', (n, n), tuple(int(255 * x) for x in c))
def wool(rgb): return lambda n, m: b.weave(n, m, rgb, 9, .07)
def stripes(a, c, p=14):
    def f(n, m): y = np.mgrid[0:n, 0:m][0]; w = ((y % p) < p * .45)[..., None]; g = b.weave(n, m, a); return np.where(w, g * (np.array(c) / np.array(a)), g)
    return f
def recolour(rgb, keep=.25, gain=1.0):
    """A dyed garment: keeps its painted folds, drops its pattern colour."""
    def f(x): l = x[..., :3].mean(-1, keepdims=True); l = np.clip(l / max(float(np.median(l)), .02), .3, 1.5); q = x.copy(); q[..., :3] = np.clip(np.array(rgb) * (1 + (l - 1) * keep) * gain, 0, 1); return q
    return f
def legs01(cloth, tint):
    """Work shirt and trousers; the sheet's own background shows at the hems, so it is painted over with trouser colour."""
    def f(x):
        q = top('01', cloth, tint)(x); n, m = x.shape[:2]; hem = (np.mgrid[0:n, 0:m][1] > .34 * m) & (np.mgrid[0:n, 0:m][1] < .38 * m); q[..., :3][hem] = (x[..., :3] * np.array(tint))[hem]; bg = (np.abs(x[..., :3] - np.array((.235, .28, .39))).max(-1) < .06) & (np.mgrid[0:x.shape[0], 0:x.shape[1]][1] > .34 * x.shape[1]) & (np.mgrid[0:x.shape[0], 0:x.shape[1]][1] < .74 * x.shape[1]); q[..., :3][bg] = np.array(tint) * .27; return q
    return f
SQ = {'head/head-square': .3}
PEOPLE = {
    # the waitress: quick, dark, hair up, long black apron
    'ines': dict(gender='female', age=.60, muscle=.5, weight=.47, height=.52, skin='young_asian_female', race={'asian': .6, 'caucasian': .4}, eyes='darkbrown', extra={'nose/nose-scale-vert-incr': .15},
        wear=[O('female_casualsuit01', top('f', plain((.70, .68, .64)), (.42, .42, .46))), S(3), H('elvs_reverse_french_braid_bun', tint=(.34, .24, .20)), brow(6, tint=(.5, .45, .4))], apron=dict(low=.24, high=.615, colour=(.13, .105, .10))),
    # retired, light on his feet, waistcoat and hat
    'bert': dict(gender='male', age=.97, muscle=.42, weight=.40, height=.56, skin='old_caucasian_male', eyes='blue', extra={'nose/nose-scale-vert-incr': .5, 'chin/chin-prominent-incr': .3, 'ears/l-ear-scale-incr': .5, 'ears/r-ear-scale-incr': .5},
        wear=[O('male_casualsuit01', legs01(stripes((.66, .66, .62), (.42, .47, .55)), (.95, .80, .62))), S(1, tone=(.8, .75, 1)), H('short04', tone=(0, 3.4, .7)), brow(1, tone=(0, 2.6, .6)), ('hats', dict(id='fedora01', fn=recolour((.16, .13, .10), .8)))],
        waistcoat=dict(low=.545, half=2.1, colour=(.24, .10, .065))),
    # a big gentle man in checks
    'otis': dict(gender='male', age=.66, muscle=.62, weight=.80, height=.54, skin='middleage_african_male', skintone=(.85, 1.45, .92), race={'african': 1}, eyes='brown', extra={**SQ, 'neck/neck-double-incr': .4, 'stomach/stomach-pregnant-incr': .3},
        wear=[O('male_casualsuit02', top('02', plaid((.52, .36, .10), (.10, .10, .11), (.62, .58, .46), 52), (.55, .58, .68))), S(1, tone=(.7, .55, 1)), H('short01', tint=(.42, .38, .36)), brow(1, tint=(.6, .6, .6))]),
    # fifties, fair, red cardigan, the loudest laugh in the room
    'paula': dict(gender='female', age=.78, muscle=.42, weight=.68, height=.46, skin='middleage_caucasian_female', eyes='blue', extra={'head/head-round': .5, 'neck/neck-double-incr': .3},
        wear=[O('female_casualsuit01', top('f', knit((.50, .075, .06)), (.42, .42, .48))), S(3), H('toigo_curled_under_bob', tone=(.42, 1.25, .95)), brow(5, tint=(1.2, .95, .6))]),
    # first date, far too dressed up
    'tom': dict(gender='male', age=.52, muscle=.42, weight=.38, height=.56, skin='young_caucasian_male', eyes='green', extra={'ears/l-ear-scale-incr': .6, 'ears/r-ear-scale-incr': .6, 'nose/nose-scale-vert-incr': .3},
        wear=[O('toigo_suit_with_jacket_and_bowtie'), S(1, tone=(.2, .35, 1)), H('short03', tint=(.95, .70, .52), tone=(.8, 1, 1)), brow(2, tint=(1.3, .8, .5))]),
    'lena': dict(gender='female', age=.55, muscle=.45, weight=.48, height=.52, skin='young_african_female', skintone=(.8, 1.4, .92), race={'african': 1}, eyes='brown',
        wear=[O('aethelraed_flapper_dress', fn=recolour((.05, .27, .20), .35)), S(3, tone=(.3, .6, 1)), H('afro01', tint=(.62, .48, .42)), brow(6)]),
    # friends of paula
    'rolf': dict(gender='male', age=.70, muscle=.5, weight=.58, height=.60, skin='middleage_caucasian_male', eyes='grey', extra={**SQ, 'chin/chin-prominent-incr': .3},
        wear=[O('male_casualsuit06', top('06', knit((.17, .27, .31)), (.62, .60, .60))), S(1), H('short02', tone=(.2, 1.7, .8)), brow(3, tone=(.3, 1.4, .8))]),
}
def smooth_png(px): return Image.fromarray((np.clip(px, 0, 1) * 255 + .5).astype(np.uint8))
ARM = [h.KEEP.index(q) for q in h.KEEP if ('arm' in q or q[:5] in ('wrist', 'finge'))]
def apron(p, V, g, first):
    """A waist apron: a sheet laid over the front of the clothes, stretched flat from leg to leg."""
    a = p['apron']; P, W = g['pos'], g['W']; t, bot = V[:h.BODY_VERTS, 1].max(), V[:h.BODY_VERTS, 1].min(); ys = bot + (t - bot) * np.linspace(a['low'], a['high'], 22); torso = W[:, ARM].sum(1) < .1; rows, mid = [], []
    for y in ys:  # per row: the outer curve of the front half, as a string pulled round it would lie
        q = P[torso & (abs(P[:, 1] - y) < .28)]; c = q[:, 2].mean(); ang = np.arctan2(q[:, 2] - c, q[:, 0]); th = np.linspace(np.pi * -.06, np.pi * 1.06, 25); d = np.stack([np.cos(th), np.sin(th)], 1); r = (q[:, [0, 2]] - [0, c]) @ d.T; s_ = r.max(0)  # support function of the hull
        ds = np.gradient(s_, th); x = s_ * np.cos(th) - ds * np.sin(th); zz = s_ * np.sin(th) + ds * np.cos(th); rows.append(np.stack([x * 1.03, np.full(25, y), c + zz * 1.02 + .07], 1))
    X = np.stack(rows); 
    for _ in range(3): X[1:-1] = (X[:-2] + 2 * X[1:-1] + X[2:]) / 4
    low = np.linspace(1, 0, 22)[:, None]; X[..., 2] += .10 * low * np.sin(np.linspace(0, np.pi, 25))[None]; Q = X.reshape(-1, 3)
    from numpy.linalg import norm
    Wq = np.zeros((len(Q), W.shape[1])); src = np.where(torso)[0]
    for i, q in enumerate(Q): d2 = norm(P[src] - q, axis=1); k = np.argsort(d2)[:40]; w = np.exp(-(d2[k] / .9) ** 2) + 1e-9; Wq[i] = (W[src[k]] * w[:, None]).sum(0) / w.sum()
    Wg = Wq.reshape(22, 25, -1)
    for _ in range(6): Wg[:, 1:-1] = (Wg[:, :-2] + Wg[:, 1:-1] + Wg[:, 2:]) / 3; Wg[1:-1] = (Wg[:-2] + Wg[1:-1] + Wg[2:]) / 3
    i, j = np.mgrid[0:21, 0:24]; k = i * 25 + j; I = np.concatenate([np.stack([k, k + 1, k + 26], -1).reshape(-1, 3), np.stack([k, k + 26, k + 25], -1).reshape(-1, 3)])[:, ::-1]
    n = np.cross(X[1:-1, 2:] - X[1:-1, :-2], X[2:, 1:-1] - X[:-2, 1:-1]); n = np.pad(n, ((1, 1), (1, 1), (0, 0)), 'edge'); n *= np.sign(n[..., 2].mean()); n /= norm(n, axis=-1, keepdims=True); I = I if np.cross(Q[I[300, 1]] - Q[I[300, 0]], Q[I[300, 2]] - Q[I[300, 0]])[2] > 0 else I[:, ::-1]
    u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(1, 0, 22))
    if first: pic = None
    else:
        m = b.weave(256, 256, a['colour'], 4, .05); yy, xx = np.mgrid[0:256, 0:256] / 256; m *= (1 - .10 * np.sin(xx * 47 + 3 * yy) * yy)[..., None]; m[(yy < .06)] *= .75; m[(abs(xx - .5) < .17) & (abs(yy - .30) < .006)] *= .4
        pic = smooth_png(m)
    return ['apron', dict(pos=Q, nor=n.reshape(-1, 3), W=Wq, idx=I, uv=np.stack([u, v], -1).reshape(-1, 2)), pic, .93, False, None]
def waistcoat(p, V, g, first):
    """A second skin over the shirt; its outline is cut in the picture, so the edges are clean."""
    a = p['waistcoat']; P, N, I = g['pos'], g['nor'], g['idx']; t, bot = V[:h.BODY_VERTS, 1].max(), V[:h.BODY_VERTS, 1].min()
    if first is None: yy = (P[I].mean(1)[:, 1] - bot) / (t - bot); p['wcI'] = I[(yy > a['low'] - .04) & (yy < .90) & (g['W'][I][:, :, ARM].sum(2).mean(1) < .75)]; p['wcF'] = N[p['wcI']].mean(1)[:, 2] > 0; J = p['wcI']; q = P[np.unique(J)]; p['wcB'] = q[:, :2].min(0), q[:, :2].max(0)
    J, F, (lo, hi) = p['wcI'], p['wcF'], p['wcB']; pos, nor, uv, W, idx = [], [], [], [], []; base = 0
    if first is None: p['wcU'] = {}
    for front in (True, False):
        u, inv = np.unique(J[F == front], return_inverse=True); q = (P[u][:, :2] - lo) / (hi - lo)
        if first is None: p['wcU'][front] = np.stack([q[:, 0] * .48 + (.01 if front else .51), 1 - q[:, 1]], 1)
        pos.append(P[u] + N[u] * .075); nor.append(N[u]); uv.append(p['wcU'][front]); W.append(g['W'][u]); idx.append(inv.reshape(-1, 3) + base); base += len(u)
    pic = None
    if first is None:
        hh, ww = 420, 840; y, x = np.mgrid[0:hh, 0:ww]; fr = x < ww / 2; xx = (np.where(fr, x / ww - .01, x / ww - .51)) / .48; X = lo[0] + xx * (hi[0] - lo[0]); Y = lo[1] + (1 - y / hh) * (hi[1] - lo[1]); r = (Y - bot) / (t - bot)
        half = a['half'] * np.interp(r, [.45, .58, .70, .745, .80, .84], [9, 9, 9, .66, .50, .56]); hem = a['low'] + np.where(fr, .020 * np.abs(np.abs(X) / a['half'] - .35) / .35 - .012, 0); vee = np.where(fr, np.abs(X) > np.clip((r - .672) * 5.2, 0, 9), r < .825)
        ok = (np.abs(X) < half) & (r > hem) & vee; m = b.weave(hh, ww, a['colour'], 6, .06); m[~fr] = b.weave(hh, ww, np.array(a['colour']) * .62, 7, .02)[~fr]
        edge = ok & ~(np.roll(ok, 5, 0) & np.roll(ok, -5, 0) & np.roll(ok, 5, 1) & np.roll(ok, -5, 1)); m[edge] *= .6; m[fr & (np.abs(X) < .012 * 10) & (np.abs(X) > .006 * 10)] *= .7
        for k in range(5): m[fr & ((X / 1) ** 2 + (Y - (bot + (t - bot) * (a['low'] + .022 + k * .031))) ** 2 < .045 ** 2)] = (.10, .08, .06)
        pic = Image.fromarray((np.clip(np.concatenate([m, ok[..., None].astype(float)], -1), 0, 1) * 255).astype(np.uint8), 'RGBA')
    return ['waistcoat', dict(pos=np.concatenate(pos), nor=np.concatenate(nor), uv=np.concatenate(uv), W=np.concatenate(W), idx=np.concatenate(idx)), pic, .9, True, None]
def parts_of(p, V, first=None):
    """[(kind, geometry, picture, roughness, alpha)] for a body; with `first` only the positions are rebuilt in the same order."""
    out = []; hide = np.zeros(h.BM['vertexCount'], bool)
    wear = p['wear'] + [('teeth', dict(id='teeth_base'))]
    for kind, spec in wear:
        spec = dict(spec); c = h.cat(kind, spec['id']); m, g, dele = h.proxy(c['file'], V); mat = c['material']
        if kind in ('outfits', 'shoes'): hide[dele] = True
        pic = None if first else Image.open(io.BytesIO(h.img(mat['diffuse'], spec.get('tint'), spec.get('tone'), fn=spec.get('fn'))))
        nor = mat.get('normal'); out.append([kind, g, pic, {'hair': .62, 'eyebrows': .8, 'shoes': .5, 'teeth': .35, 'hats': .92}.get(kind, .9), mat['alpha'] == 'mask', nor])
        if kind == 'outfits' and p.get('apron'): out.append(apron(p, V, g, first))
        if kind == 'outfits' and p.get('waistcoat'): out.append(waistcoat(p, V, g, first))
    _, eg, _ = h.proxy(h.CAT['eyeMesh'], V); out.append(['eyes', eg, None if first else Image.open(io.BytesIO(h.img(h.cat('eyes', p.get('eyes', 'brown'))['material']['diffuse'], size=256))), .12, True, None])
    fv = h.BA['faceVerts'].reshape(-1, 4); ft = h.BA['faceUVs'].reshape(-1, 4); ok = p.get('skinfaces')
    if first is None: ok = p['skinfaces'] = (fv < h.BODY_VERTS).all(1) & ~hide[fv].all(1)
    fv, ft = fv[ok], ft[ok]; g = h.expand(V, h.W0, np.full(len(fv), 4), fv.reshape(-1), ft.reshape(-1), h.BA['uvs']); W = g['W']; col = lambda *k: W[:, [h.KEEP.index(q) for q in k]].sum(1)
    head = col('neck02', 'neck03', 'head', 'jaw', 'eye.L', 'eye.R') > .5; handL = col('wrist.L', *[q for q in h.KEEP if q.startswith('finger') and q.endswith('L')]) > .5; handR = col('wrist.R', *[q for q in h.KEEP if q.startswith('finger') and q.endswith('R')]) > .5
    pic = None if first else Image.open(io.BytesIO(h.img(h.cat('skins', p['skin'])['material']['diffuse'], tone=p.get('skintone'))))
    cls = np.where(head, 0, np.where(handL, 1, np.where(handR, 2, 3))); tri = cls[g['idx']]; tc = np.where((tri == tri[:, :1]).all(1), tri[:, 0], 3)
    for k, nm in enumerate(('head', 'handL', 'handR', 'body')):
        I = g['idx'][tc == k]
        if not len(I): continue
        u, inv = np.unique(I, return_inverse=True); out.append([nm, dict(pos=g['pos'][u], nor=g['nor'][u], uv=g['uv'][u], W=W[u], idx=inv.reshape(-1, 3)), pic, .56, False, None])
    return out
# width, height of each picture in the 1024 sheet
ROOM = {'outfits': (608, 608), 'head': (408, 544), 'hair': (408, 264), 'shoes': (200, 200), 'handL': (152, 152), 'handR': (152, 152), 'body': (240, 200), 'apron': (120, 120), 'waistcoat': (400, 200), 'hats': (200, 120), 'eyes': (96, 96), 'eyebrows': (128, 48), 'teeth': (96, 64)}
def sheet(parts, normals):
    """Shelf packing; returns the sheet, its roughness and normal sheets, and moves the UVs."""
    n = 1024; A = np.zeros((n, n, 4), np.float32); A[..., 3] = 1; R = np.full((n, n), .9, np.float32); N = np.zeros((n, n, 3), np.float32); N[:] = (.5, .5, 1)
    free = [(0, 0, n, n)]; pad = 4
    for i in sorted(range(len(parts)), key=lambda i: -ROOM[parts[i][0]][1] * 1000 - ROOM[parts[i][0]][0]):
        kind, g, pic, rough, alpha, nor = parts[i]; w, hh = ROOM[kind]
        fit = [f for f in free if f[2] >= w and f[3] >= hh]; assert fit, (kind, free); f = min(fit, key=lambda f: (min(f[2] - w, f[3] - hh), f[1])); free.remove(f); x, y, fw, fh = f
        r1, r2 = (x + w, y, fw - w, hh), (x, y + hh, fw, fh - hh); r3, r4 = (x + w, y, fw - w, fh), (x, y + hh, w, fh - hh)
        cut = (r1, r2) if max(r1[2] * r1[3], r2[2] * r2[3]) > max(r3[2] * r3[3], r4[2] * r4[3]) else (r3, r4); free += [q for q in cut if q[2] > 8 and q[3] > 8]
        uv = g['uv']; lo, hi = uv.min(0), uv.max(0); hi = np.maximum(hi, lo + 1e-3)
        def grab(im):
            im = im.convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255; H_, W_ = a.shape[:2]; tw, th = w - 2 * pad, hh - 2 * pad; up = 2
            u = lo[0] + (np.arange(-pad * up, (tw + pad) * up) + .5) / (tw * up) * (hi[0] - lo[0]); v = lo[1] + (np.arange(-pad * up, (th + pad) * up) + .5) / (th * up) * (hi[1] - lo[1])
            q = a[np.clip(((v % 1) * H_).astype(int), 0, H_ - 1)][:, np.clip(((u % 1) * W_).astype(int), 0, W_ - 1)]
            sx, sy = (hi[0] - lo[0]) * W_ / (tw * up), (hi[1] - lo[1]) * H_ / (th * up)
            if max(sx, sy) > 1.5:  # shrink first, so nothing sparkles
                s = Image.fromarray((a * 255).astype(np.uint8)).resize((max(8, int(W_ / max(1, sx))), max(8, int(H_ / max(1, sy)))), Image.LANCZOS); a = np.asarray(s).astype(np.float32) / 255; H_, W_ = a.shape[:2]
                q = a[np.clip(((v % 1) * H_).astype(int), 0, H_ - 1)][:, np.clip(((u % 1) * W_).astype(int), 0, W_ - 1)]
            return q.reshape(hh, up, w, up, 4).mean((1, 3))
        q = grab(pic)
        if not alpha: q[..., 3] = 1
        else:  # colour bleeds under the cut-out, or the edges go dark
            m = q[..., 3:]; mean = (q[..., :3] * m).sum((0, 1)) / max(m.sum(), 1e-3); q[..., :3] = q[..., :3] * np.clip(m * 1.6, 0, 1) + mean * (1 - np.clip(m * 1.6, 0, 1))
        A[y:y + hh, x:x + w] = q; R[y:y + hh, x:x + w] = rough
        if nor and normals: N[y:y + hh, x:x + w] = grab(Image.open(os.path.join(h.DATA, 'textures', nor)))[..., :3]
        g['uv'] = ((uv - lo) / (hi - lo) * [w - 2 * pad, hh - 2 * pad] + [x + pad, y + pad]) / n
    return A, R, N
def occlusion(P, N, I):
    f = f'{b.TMP}/ao'; np.savez(f + '.npz', P=P, N=N, I=I); subprocess.run([os.environ.get('CROK_BPY', '/home/claude/tools/bl/bin/python'), f'{HERE}/ao.py', f + '.npz', f + '.npy'], check=True, capture_output=True); return np.load(f + '.npy')
def build(name, p, out):
    race = p.get('race', {'caucasian': 1}); rr = max(race, key=race.get); T = h.TM['targets']
    V = h.body(p); parts = parts_of(p, V)
    hat = next((q for q in parts if q[0] == 'hats'), None)
    if hat:  # no hair through the hat
        for q in parts:
            if q[0] == 'hair': brim = hat[1]['pos'][:, 1].min(); q[1]['idx'] = q[1]['idx'][q[1]['pos'][q[1]['idx']].mean(1)[:, 1] < brim + .22]
    normals = True; A, R, N = sheet(parts, normals)
    scale = .1; floor = min(q[1]['pos'][:, 1].min() for q in parts); fix = lambda P: (P - [0, floor, 0]) * scale
    off = np.cumsum([0] + [len(q[1]['pos']) for q in parts]); cat = lambda k: np.concatenate([q[1][k] for q in parts])
    P, Nn, UV, W = fix(cat('pos')), cat('nor'), cat('uv'), cat('W'); I = np.concatenate([q[1]['idx'] + o for q, o in zip(parts, off)])
    solid_ = np.concatenate([np.full(len(q[1]['idx']), q[0] not in ('waistcoat', 'eyes')) for q in parts]); ao = occlusion(P, Nn, I[solid_])
    for q, a, z in zip(parts, off, off[1:]):
        if q[0] in ('eyes', 'teeth'): ao[a:z] = .75 if q[0] == 'eyes' else .6
        if q[0] == 'hair': ao[a:z] = .45 + .55 * ao[a:z]
    col = np.clip(.28 + .72 * ao ** 1.15, 0, 1); C = np.stack([np.clip(col ** .92, 0, 1), col, col ** 1.04, np.ones_like(col)], 1)
    G = h.Glb(); J = G.j; joints = np.array([fix(V[h.BM['joints'][n + '____head']].mean(0)) for n in h.KEEP])
    for i, n in enumerate(h.KEEP):
        pr = h.PARENTS[i]; node = dict(name=n.replace('.', '_'), translation=(joints[i] - (joints[pr] if pr >= 0 else 0)).tolist()); ch = [k for k in range(len(h.KEEP)) if h.PARENTS[k] == i]
        if ch: node['children'] = ch
        J['nodes'].append(node)
    ibm = np.tile(np.eye(4, dtype='<f4'), (len(h.KEEP), 1, 1)); ibm[:, 3, :3] = -joints
    J['skins'] = [dict(joints=list(range(len(h.KEEP))), skeleton=0, inverseBindMatrices=G.acc(ibm.reshape(-1, 16).astype('<f4'), 5126, 'MAT4'))]
    def pic(a, mode): f = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), mode).save(f, 'PNG'); return G.tex(f.getvalue())
    orm = np.stack([np.ones_like(R), R, np.zeros_like(R)], -1)
    J['materials'] = [dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=pic(A, 'RGBA'), metallicRoughnessTexture=pic(orm[::4, ::4], 'RGB'), metallicFactor=0, roughnessFactor=1), normalTexture={**pic(N, 'RGB'), 'scale': .9}, alphaMode='MASK', alphaCutoff=.42, doubleSided=True)]
    top4 = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top4, 1); w /= w.sum(1, keepdims=True); top4 = np.where(w > 0, top4, 0)
    at = dict(POSITION=G.acc(P.astype('<f4'), 5126, 'VEC3', True), NORMAL=G.acc(Nn.astype('<f4'), 5126, 'VEC3'), TEXCOORD_0=G.acc(UV.astype('<f4'), 5126, 'VEC2'), COLOR_0=G.acc(C.astype('<f4'), 5126, 'VEC4'), JOINTS_0=G.acc(top4.astype('<u2'), 5123, 'VEC4'), WEIGHTS_0=G.acc(w.astype('<f4'), 5126, 'VEC4'))
    tg = []
    for f, mix in FACES.items():
        X = V.copy()
        for k, a in mix.items():
            t = E.format(r=rr) + k
            if t not in T: t = E.format(r='caucasian') + k
            X = X + h.target(t) * a
        Q = fix(np.concatenate([q[1]['pos'] for q in parts_of(p, X, True)])) - P; Q[np.linalg.norm(Q, axis=1) < 1e-5] = 0
        tg.append(dict(POSITION=G.acc(Q.astype('<f4'), 5126, 'VEC3', True)))
    J['meshes'] = [dict(name=name, primitives=[dict(attributes=at, targets=tg, indices=G.acc(I.reshape(-1).astype('<u4'), 5125, 'SCALAR'), material=0)], weights=[0] * len(tg), extras=dict(targetNames=list(FACES)))]
    J['nodes'].append(dict(name=name, mesh=0, skin=0)); J['scenes'][0]['nodes'] = [0, len(J['nodes']) - 1]
    raw = f'{b.TMP}/w_{name}.glb'; G.save(raw); print(name, 'height %.2f' % (P[:, 1].max()), len(I), 'tris')
    Image.fromarray((np.clip(A[..., :3], 0, 1) * 255).astype(np.uint8)).save(f'{b.TMP}/w_{name}.jpg')
    for suf, a in (('', ['--tex', '1024', '--q', '84', '--simplify', '.45', '--error', '.0016']), ('-low', ['--tex', '512', '--q', '78', '--simplify', '.18', '--error', '.02'])):
        r = subprocess.run(['node', f'{HERE}/../rooms-b/pack.mjs', raw, f'{out}/{name}{suf}.glb', *a], capture_output=True, text=True); print(r.stdout.strip().split('\n')[-1], r.stderr[-300:])
if __name__ == '__main__':
    out = os.path.abspath(os.path.join(HERE, '../../../packages/client/public/models/rooms/common/people'))
    for n, p in PEOPLE.items():
        if not names or n in names: build(n, p, out)
