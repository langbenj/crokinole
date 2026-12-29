"""Long rope twists: every one a tapering cord of two strands wound round each other, hung on the finished head by a small rope simulation. (work space: Blender axes, metres, true size of head and shirt)

grow(solid, scalp, J, ...) -> V, F, U, N, C (shade) and Z (middle of the cord under every point: weights are taken there, so a cord turns with the body but is never pinched).
texture(out)               -> hair_color / hair_normal of one turn of the winding, tiling along the cord (v) and once round it (u).
Try it on whoever stands in the scratch folder:  CROK_WHO=vera python twists.py try"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D, TEX, own
from scipy.spatial import cKDTree
# side: the shoulder they fall over (+1 her left); part: x of the parting; n: how many; r: thickness of a cord; long: length, shortest and longest; over: share of them that goes over that shoulder in front
SET = dict(side=1, part=-.030, n=78, r=.0040, long=(.40, .52), over=.74, pitch=.021, **own('TWISTS', {}))
ease = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def scalp_of(P):
    """Which points of the head bear hair: hairline over the forehead, round the temples, behind the ears, down to the nape."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; line = np.interp(y, [-.10, -.060, -.035, -.012, .012, .030, .060], [1.692, 1.690, 1.672, 1.655, 1.652, 1.600, 1.545]); return z > line + .012 * ease(.03 - x, 0, .03) * (y < -.05)
def roots(scalp, S, rg):
    """Even rows over the scalp (points n x 3 of it), one of them along either side of the parting."""
    p = scalp[rg.permutation(len(scalp))]; out = []; gap = .0135
    line = p[np.abs(np.abs(p[:, 0] - S['part']) - .0055) < .0012]; line = line[line[:, 2] > line[:, 2].max() - .055]
    for q in line[np.argsort(line[:, 1])]:
        if not out or np.min(np.linalg.norm(np.array(out) - q, axis=1)) > gap * .82: out.append(q)
    while True:
        o = list(out)
        for q in p:
            if abs(q[0] - S['part']) < .010 and q[2] > p[:, 2].max() - .05: continue
            if np.min(np.linalg.norm(np.array(o) - q, axis=1)) > gap: o.append(q)
        if len(o) <= S['n'] * 1.04: return np.array(o)
        gap *= 1.03

def hang(solid, R, S, rg, steps=420):
    """Chains of points: held at the root, combed away from the parting, drawn to the shoulder they belong to, heavy, and thick, so that they lie on head, neck, shirt and each other."""
    n, m = len(R), 34; s = S['side']; r = S['r'] * rg.uniform(.88, 1.14, n); L = rg.uniform(*S['long'], n); seg = L / (m - 1); near = (R[:, 0] - S['part']) * s > 0
    order = np.argsort(-(R[:, 0] * s) - 1.1 * (R[:, 2] - 1.70) + np.maximum(0, R[:, 1] - .06) * .6 + rg.normal(0, .008, n)); front = np.zeros(n, bool); front[order[:round(n * S['over'])]] = True; way = np.where(front, s, -s)
    g = solid.at(R)[1]; fore = ease(.03 - R[:, 1], 0, .07); comb = np.stack([np.where(near, s, -s) * (1 - .45 * fore), .25 + .95 * fore, np.full(n, -.2)], 1) # off the forehead they go back first; comb -= g * (comb * g).sum(1, keepdims=True); comb /= np.linalg.norm(comb, axis=1, keepdims=True)
    P = np.zeros((n, m, 3)); P[:, 0] = R + g * (.35 * r)[:, None]
    for i in range(1, m): # first laying: along the scalp, then down outside everything
        q = P[:, i - 1]; d, gi = solid.at(q); down = np.array([0, 0, -1.]); t = ease(i, 2 + 3 * fore, 9 + 3 * fore)[:, None]; v = comb * (1 - t) + (down + np.c_[way * .25, np.where(front, -.18, .12), np.zeros(n)]) * t; v -= gi * np.minimum(0, (v * gi).sum(1, keepdims=True)); v /= np.linalg.norm(v, axis=1, keepdims=True); q = q + v * seg[:, None]; d, gi = solid.at(q); P[:, i] = q + gi * np.maximum(0, r * 1.1 - d)[:, None]
    lay = rg.normal(size=(n, 2)); lay /= np.maximum(1, np.linalg.norm(lay, axis=1, keepdims=True)); Q = P.copy(); a = np.linspace(0, 1, m); ix = np.repeat(np.arange(n), m)
    for it in range(steps):
        warm = 1 - it / steps; v = (P - Q) * .90; Q = P.copy(); P = P + v; P[:, :, 2] -= .00022
        # the bundle: beside the neck, over the collar bone, down the chest; those behind only spread out
        z = P[:, :, 2]; bx = np.interp(z, [1.28, 1.40, 1.50, 1.60], [.088, .098, .090, .092]) * way[:, None]; by = np.where(front[:, None], np.interp(z, [1.28, 1.40, 1.46, 1.54, 1.62], [-.115, -.085, -.035, .010, .025]), .095); wide = np.interp(z, [1.30, 1.45, 1.60], [.034, .030, .050]); k = .020 * (.35 + .65 * warm) * ease(1.66 - z, 0, .10); P[:, :, 0] += (bx + lay[:, :1] * wide - P[:, :, 0]) * k; P[:, :, 1] += (by + lay[:, 1:] * wide * .55 - P[:, :, 1]) * k
        P[:, 1:4] += comb[:, None] * .0006 * np.array([1, .6, .3])[None, :, None] * warm
        x_, y_, z_ = P[:, :, 0], P[:, :, 1], P[:, :, 2]; clear = (np.abs(x_) < np.interp(z_, [1.44, 1.52, 1.60, 1.70, 1.73], [.058, .066, .084, .078, .060])) & (y_ < np.interp(z_, [1.50, 1.60, 1.71, 1.74], [.0, .0, -.050, -.075])) & (z_ < 1.735) & (z_ > 1.44); clear[:, :2] = False # face and throat stay free
        P[:, :, 0] += clear * (way[:, None] * .088 - x_) * .12; P[:, :, 1] += clear * .0022
        X = P.reshape(-1, 3); pr = cKDTree(X).query_pairs(2.25 * r.max(), output_type='ndarray'); pr = pr[(ix[pr[:, 0]] != ix[pr[:, 1]])]
        if len(pr): # cords do not pass through each other
            e = X[pr[:, 0]] - X[pr[:, 1]]; l = np.linalg.norm(e, axis=1) + 1e-9; want = (r[ix[pr[:, 0]]] + r[ix[pr[:, 1]]]) * .96; f = (e / l[:, None]) * (np.maximum(0, want - l) * .32)[:, None]; np.add.at(X, pr[:, 0], f); np.add.at(X, pr[:, 1], -f)
        P = X.reshape(n, m, 3)
        for _ in range(5): # their length stays
            P[:, 0] = R + g * (.35 * r)[:, None]
            for o in (1, 2): i = np.arange(o, m, 2); e = P[:, i] - P[:, i - 1]; l = np.linalg.norm(e, axis=2, keepdims=True); c = e * (1 - seg[:, None, None] / l) * np.where(i == 1, 1., .5)[None, :, None]; P[:, i] -= c; P[:, i - 1] += np.where(i == 1, 0., 1.)[None, :, None] * c
        P[:, 1:-1] += .10 * (.5 * (P[:, :-2] + P[:, 2:]) - P[:, 1:-1]); d, gi = solid.at(P.reshape(-1, 3)); push = np.maximum(0, np.repeat(r, m) * 1.12 + .0008 - d); push[::m] = 0; P = P + (gi * push[:, None]).reshape(n, m, 3); Q += (P - Q) * (.5 * (push.reshape(n, m) > 0))[..., None] # and what touches is slowed
    print('twists', n, 'over the shoulder', front.sum(), 'under the surface at most mm', (np.repeat(r, m)[np.arange(n * m) % m > 0] - solid.at(P.reshape(-1, 3))[0][np.arange(n * m) % m > 0]).max() * 1e3); return P, r, front

def cords(P, r, S, rg, HI, seen):
    """The meshes: a cross-section of two lobes that turns along the cord; in the low set a plain cord, whose winding is only painted."""
    V, F, U, N, C, Z = [], [], [], [], [], []; o = 0
    for c, (p, ri) in enumerate(zip(P, r)):
        for _ in range(3 if HI else 1): p = np.concatenate([p[:1], np.stack([.75 * p[:-1] + .25 * p[1:], .25 * p[:-1] + .75 * p[1:]], 1).reshape(-1, 3), p[-1:]]) # corners cut
        a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; ln = a[-1]; step = (.0046 if seen[c] else .011) if HI else (.013 if seen[c] else .024); k = (7 if seen[c] else 5) if HI else 4; m = max(6, int(ln / step)); t = np.linspace(0, ln, m); q = np.stack([np.interp(t, a, p[:, j]) for j in range(3)], 1); u = t / ln
        T = np.gradient(q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); X = np.zeros_like(q); x = np.cross(T[0], [.3, .2, .9]); X[0] = x / np.linalg.norm(x)
        for i in range(1, m): x = X[i - 1] - T[i] * (X[i - 1] @ T[i]); X[i] = x / np.linalg.norm(x) # a frame that does not spin of itself
        Y = np.cross(T, X); curl = ease(u, 1 - .055 / ln, 1); w = rg.uniform(0, 6.28) + (t - ln + .055) / .0065; ro = curl * .0055 * rg.uniform(.6, 1.2); q = q + (X * np.cos(w)[:, None] + Y * np.sin(w)[:, None]) * ro[:, None] # the last bit is left untwisted and curls
        th = ri * (.62 + .38 * ease(t, 0, .025)) * (1 - .30 * u ** 1.5) * (1 - .72 * ease(u, 1 - .045 / ln, 1)); f = np.linspace(0, 2 * np.pi, k, endpoint=False); turn = 2 * np.pi * t / S['pitch'] + rg.uniform(0, 6.28) * 0; lobe = (.18 if HI and seen[c] else 0) * (1 - curl)
        G = f[None] + 0 * t[:, None]; rad = th[:, None] * (1 + lobe[:, None] * np.cos(2 * (G - turn[:, None]))); ring = q[:, None] + X[:, None] * (np.cos(G) * rad)[..., None] + Y[:, None] * (np.sin(G) * rad)[..., None]; nor = X[:, None] * np.cos(G)[..., None] + Y[:, None] * np.sin(G)[..., None]
        ring, nor = np.concatenate([ring, ring[:, :1]], 1), np.concatenate([nor, nor[:, :1]], 1); uu = np.stack([np.broadcast_to(np.arange(k + 1) / k, (m, k + 1)), np.broadcast_to((t / S['pitch'])[:, None], (m, k + 1))], 2)
        V.append(ring.reshape(-1, 3)); N.append(nor.reshape(-1, 3)); U.append(uu.reshape(-1, 2)); C.append(np.repeat(rg.uniform(.80, 1.15) * (.55 + .45 * ease(t, .004, .035)), k + 1)); Z.append(np.repeat(q, k + 1, 0)); i, j = np.meshgrid(np.arange(m - 1), np.arange(k), indexing='ij'); A = (o + i * (k + 1) + j).ravel(); B = A + k + 1; F.append(np.concatenate([np.stack([A, A + 1, B + 1], 1), np.stack([A, B + 1, B], 1)])); o += m * (k + 1)
    return dict(V=np.concatenate(V), F=np.concatenate(F), U=np.concatenate(U), N=np.concatenate(N), C=np.concatenate(C), Z=np.concatenate(Z))

def grow(solid, scalp, HI=True, seed=5):
    rg = np.random.default_rng(seed); S = SET; key = D + 'twist_paths.npz'
    if HI or not os.path.exists(key): R = roots(scalp, S, rg); P, r, front = hang(solid, R, S, rg); np.savez(key, P=P, r=r, front=front) # the low set wears the same hair
    else: z = np.load(key); P, r, front = z['P'], z['r'], z['front']
    seen = (P[:, 8:, 1].min(1) < .035) | (P[:, 0, 1] < .02); g = cords(P, r, S, np.random.default_rng(seed + 1), HI, seen); print('cords', len(P), 'seen from the front', seen.sum(), 'triangles', len(g['F']), 'points', len(g['V'])); return g

def texture(out, shape=(256, 512)):
    """One turn of two wound strands: how high they stand, which way their fibres run, and the dark line between them."""
    import cv2; from PIL import Image; W, H = shape; y, x = np.mgrid[0:H, 0:W]; u, v = (x + .5) / W, 1 - (y + .5) / H; rg = np.random.default_rng(3); ph = 2 * (u - v); d = np.abs((ph % 1) - .5) * 2; h = np.sqrt(np.clip(1 - d ** 2, 0, 1)) # d: 0 on the back of a strand, 1 in the groove
    def noise(a, b, seed): # tiles, long along a strand
        n = np.random.default_rng(seed).normal(size=(H, W)); f = np.fft.fft2(n); fy, fx = np.fft.fftfreq(H)[:, None] * H, np.fft.fftfreq(W)[None] * W; al, ac = (fx + fy) / 1.414, (fx - fy) / 1.414; q = np.fft.ifft2(f * np.exp(-(al / a) ** 2 - (ac / b) ** 2)).real; return q / q.std()
    fib = noise(5, 70, 1) * .6 + noise(9, 34, 2) * .5; H_ = h * 1.0 + fib * .035; T = np.tile(H_, (3, 3)); g = cv2.GaussianBlur(T.astype(np.float32), (0, 0), .9); gy, gx = np.gradient(g); gx, gy = gx[H:2 * H, W:2 * W] * W / 6.28 * .55, gy[H:2 * H, W:2 * W] * H / 5.25 * .55; n = np.stack([-gx, gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
    tone = np.array(own('TWIST_TONE', [38, 29, 26.])); c = tone * ((.42 + .62 * h ** .8) * (1 + .20 * fib))[..., None]
    for tag, k in (('high', 1), ('low', 2)): Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((W // k, H // k), Image.LANCZOS).save(f'{out}hair_color_{tag}.webp', quality=90); Image.fromarray(np.clip((n * .5 + .5) * 255, 0, 255).astype(np.uint8)).resize((W // k, H // k), Image.LANCZOS).save(f'{out}hair_normal_{tag}.webp', quality=92)
    return c, n
if __name__ == '__main__' and sys.argv[1:] == ['try']:
    import cv2, longhair as lh; from ras import view; from who import own; p = np.load(D + 'parts.npz'); A = own('ALL', 1); sk, cl = (None, None), (p['cloth_P'] / A, p['cloth_F']); hs_ = np.load(D + 'head_sub.npz'); q_ = hs_['Q'][~hs_['inner']]; h0 = np.array([-.0005, .0035, 1.594]); hv_ = h0 + (hs_['V'] - h0) * own('SIZE')[0]; sk = (hv_, np.r_[q_[:, [0, 1, 2]], q_[:, [0, 2, 3]]]); solid = lh.Solid([cl, sk], (-.33, -.24, 1.12), (.33, .27, 1.80)); hd = sk[0]
    top = scalp_of(hd); print('scalp points', top.sum())
    tris = sk[1][top[sk[1]].all(1)]; w = np.random.default_rng(1).dirichlet([1, 1, 1], (len(tris), 6)); sc = np.einsum('nkj,njx->nkx', w, hd[tris]).reshape(-1, 3); T_ = '/tmp/crok-vera/tw/'; os.makedirs(T_, exist_ok=True); col, _ = texture(T_)
    for hi in (True, False):
        g = grow(solid, sc, hi); uv = g['U'][g['F']] % 1.0; m = [(cl[0], cl[1], None, (.36, .20, .32)), (hd, sk[1], None, (.42, .27, .19)), (g['V'], g['F'], None, (.16, .12, .11))]; cv2.imwrite(D + ('tw.jpg' if hi else 'tw_low.jpg'), np.hstack([view(m, [0, 0, 1.52], az, e, 1.7, 22, 760, cull=False) for az, e in ((0, 6), (45, 6), (-50, 6))])[..., ::-1])
    np.savez(D + 'tw_try.npz', **g)
