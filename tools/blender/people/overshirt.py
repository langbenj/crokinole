"""Milo's overshirt and T-shirt: the scan's picture of them cleaned (what is shirt and what is T-shirt is decided on the mesh, so no smear of one lands on the other), dyed the olive of his portrait,
and a tile of real twill for the shader (materials.ts, colors.twill). Calls: textures.py cloth uses paint(); `P overshirt.py weave` writes the tile."""
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from who import D, TEX, C, own
bl = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
def paint(a):
    from ras import raster; from scipy.spatial import cKDTree
    s = np.load(D + 'split.npz'); V, F, U = s['clothfull_V'], s['clothfull_F'], s['clothfull_U']; S = a.shape[0]; L = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); l, A, B = L[..., 0], L[..., 1], L[..., 2]
    ids = raster(np.stack([U[..., 0] * S, (1 - U[..., 1]) * S], 2), np.zeros((len(U), 3)), S, S)[0]; m = ids >= 0; must = (B > 24) & (l > 22); n = np.bincount(ids[m], minlength=len(F)); k = np.bincount(ids[m], must[m], minlength=len(F)); c = V[F].mean(1); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    top = c[:, 2] > own('WAIST', .98); share = np.where(n > 0, k / np.maximum(n, 1), .5); d, j = cKDTree(c).query(c, 14); w = np.exp(-(d / .006) ** 2) * np.clip((fn[j] * fn[:, None]).sum(2), .05, 1)
    for _ in range(3): share = (share[j] * w).sum(1) / w.sum(1) # neighbours that face the same way decide together
    # navy means cold as well: a face in the shade of the collar is still the shirt's
    shirt = (share > .42) & top; mid = np.array([cv2.blur(x, (3, 3)) for x in (l, A, B)]); fs = np.zeros((S, S), bool); fs[m] = shirt[ids[m]]; ft = np.zeros((S, S), bool); ft[m] = (~shirt & (c[:, 2] > own('WAIST', .98) + .05))[ids[m]]; sure = np.abs(share - .42) > .36; soft_ = bl((B > 12) & (l > 16), 1.6) > .5; at = m & top[ids] & ~sure[ids] & (np.abs(c[:, 0]) < .10)[ids]; fs = np.where(at, soft_, fs); ft = np.where(at, ~soft_, ft); print('faces shirt', shirt.sum(), 'T-shirt', (~shirt & top).sum())
    out = L.copy(); button = cv2.dilate(cv2.morphologyEx(((np.hypot(A, B) < 24) & (l > 58) & fs & (c[:, 2] < 1.455)[ids]).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((5, 5))) > 0; cnt, lab, st, _ = cv2.connectedComponentsWithStats(button.astype(np.uint8)); button = np.isin(lab, [i for i in range(1, cnt) if 90 < st[i, 4] < 1400 and .6 < st[i, 2] / st[i, 3] < 1.65 and st[i, 4] > .6 * st[i, 2] * st[i, 3]]); print('buttons', button.sum())
    def clean(face, good): # what does not belong there is filled from the same cloth around it
        g = (face & good).astype(np.float32); f = sum(q * np.stack([bl(out[..., i] * g, r) for i in range(3)], 2) for r, q in ((6, 1.), (30, .02), (120, .0004))) / (sum(q * bl(g, r) for r, q in ((6, 1.), (30, .02), (120, .0004))) + 1e-7)[..., None]; bad = bl(cv2.dilate((face & ~good).astype(np.uint8), np.ones((5, 5))), 1.5)[..., None] * face[..., None]; b_ = np.clip(bad * 1.5, 0, 1); return out * (1 - b_) + f * b_
    loc = bl(l * (fs & must), 26) / (bl(fs & must, 26) + 1e-3); out = clean(fs, (must & (l > loc - 13)) | button)
    good = ft & (B < 3) & (l < 34); out = clean(ft, good); mu = out[fs & ~button].mean(0); print('mustard', mu.round(1))
    # one even dye: folds and seams keep their light, big patches of another brightness do not
    lo = bl(out[..., 0] * fs, 40) / (bl(fs, 40) + 1e-3); h = out[..., 0] - lo * .6 - mu[0] * .4; ol = np.stack([own('OLIVE')[0] + h * 1.05, own('OLIVE')[1] + (out[..., 1] - mu[1]) * .12, own('OLIVE')[2] + (out[..., 2] - mu[2]) * .12 + h * .10], 2); out = np.where((fs & ~button)[..., None], ol, out); out = np.where(button[..., None], out * [.40, .3, .3] + [4, 1, 4], out)
    out = np.where(ft[..., None], np.stack([own('NAVY')[0] + (out[..., 0] - out[ft][:, 0].mean()) * .9, np.full((S, S), own('NAVY')[1]), np.full((S, S), own('NAVY')[2])], 2), out); leg = m & ~fs & ~ft & (B < -3); out = np.where(leg[..., None], out * [1.06, .85, .85] + [3, 0, -1], out)
    from bake_util import fill; out = fill(out, m) # a thinned face may reach over the edge of its picture: cloth there too, not the scan's skin
    return np.clip(cv2.cvtColor(out.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255
def shade(P, N, others):
    """How open every point is to the room, looking only three centimetres far: what lies under a collar, a flap or a fold is darker."""
    import trimesh; Vs, Fs, o = [], [], 0
    for v, f in others: Vs.append(v); Fs.append(f + o); o += len(v)
    t = trimesh.Trimesh(np.concatenate(Vs), np.concatenate(Fs), process=False); r = np.random.default_rng(8); acc = np.zeros(len(P)); K = 64
    for _ in range(K):
        d = r.normal(size=P.shape); d = N + d / np.linalg.norm(d, axis=1, keepdims=True) * .97; d /= np.linalg.norm(d, axis=1, keepdims=True); o_ = P + N * .0012; loc, ray, _ = t.ray.intersects_location(o_, d, multiple_hits=False); far = np.full(len(P), 1.); far[ray] = np.linalg.norm(loc - o_[ray], axis=1); acc += np.clip(far / .035, 0, 1) ** .6
    return acc / K
def weave():
    from PIL import Image; t = cv2.cvtColor(cv2.imread(C + 'look/twill.png'), cv2.COLOR_BGR2GRAY).astype(np.float32); t = t - bl(t, 40); n, e = 1536, 200; q = t[1200:1200 + n + e, 1200:1200 + n + e].copy()
    # the place where the pattern fits itself best, then a soft join
    best = min(((np.abs(t[1200:1200 + 160, 1200:1200 + 900] - t[1200 + n + dy:1200 + n + dy + 160, 1200 + dx:2100 + dx]).mean(), dy, dx) for dy in range(-24, 25) for dx in range(-12, 13))); print('join', best); h = n + best[1]; w = min((np.abs(t[1200:2100, 1200:1360] - t[1200 + dy:2100 + dy, 1200 + n + dx:1360 + n + dx]).mean(), dx, dy) for dx in range(-24, 25) for dy in range(-12, 13)); print('join', w); wd = n + w[1]
    yy, xx = np.mgrid[0:h, 0:wd].astype(np.float32); g = lambda y, x: cv2.remap(t, x + 1200, y + 1200, cv2.INTER_LINEAR); sx, sy = best[2] / h, w[2] / wd; base = lambda y, x: g(y + x * sy, x + y * sx); r = 160; kx = np.clip(1 - xx / r, 0, 1); ky = np.clip(1 - yy / r, 0, 1); a = base(yy, xx) * (1 - kx) + base(yy, xx + wd) * kx; b = base(yy + h, xx) * (1 - kx) + base(yy + h, xx + wd) * kx; o = a * (1 - ky) + b * ky
    o = cv2.resize(o, (512, 512), interpolation=cv2.INTER_AREA); o = o / o.std() * 34 + 128
    for tag, z in (('high', 512), ('low', 256)): p = f'{TEX}twill_{tag}.webp'; Image.fromarray(cv2.resize(o, (z, z), interpolation=cv2.INTER_AREA).clip(0, 255).astype(np.uint8)).save(p, quality=72); print(p, os.path.getsize(p) // 1024, 'KB')
    cv2.imwrite(D + 'weave.jpg', np.tile(cv2.resize(o, (400, 400)), (2, 2)))
if __name__ == '__main__': weave()
