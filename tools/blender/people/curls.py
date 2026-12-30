"""Curly hair, thinned: the sculpted locks come as one dense mesh cut into hundreds of picture islands, and a thinner that must keep every island's edge eats the locks instead.
Here faces that nobody across the table can ever see go first, then the shape is thinned without regard to the picture, and every new face gets its place in the picture back from the old face under its middle.
Calls, two pythons: `P curls.py see`, `B curls.py thin`, `P curls.py paint`, working in place on split.npz; then `P curls.py cards` instead of hair.py: loose fine hairs that follow the locks."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from who import D, own
job = sys.argv[1]; TAGS = ('hair', 'hairlo')
if job == 'see':
    from ras import raster; from scipy.spatial import cKDTree
    s = dict(np.load(D + 'split.npz')); V, F, U = s['hair_V'], s['hair_F'], s['hair_U']; seen = np.zeros(len(F), int); front = np.zeros(len(F), int); h = np.load(D + 'head_src.npz'); hf = h['f']; own_ = {tuple(t) for t in np.sort(F, 1)}; rest = np.array([tuple(t) not in own_ for t in np.sort(hf, 1)]); A = np.r_[F, hf[rest]] # the head itself hides hair too
    for el in (-25, 0, 25, 50, 75):
        for az in range(-120, 121, 20):
            a, e = np.radians(az), np.radians(el); back = np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)]); right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(back, right); q = V - [0, -.02, 1.68]; p = np.stack([700 + 4600 * (q @ right), 700 - 4600 * (q @ up)], 1); ids = raster(p[A], -(q @ back)[A], 1400, 1400)[0]; i = ids[(ids >= 0) & (ids < len(F))]; n_ = np.bincount(i, minlength=len(F)); seen += n_; front += n_ * (abs(az) <= 60 and -10 < el < 60)
    keep = seen > 1; print('hair faces somebody can see', keep.sum(), 'of', len(F)); F, U, front = F[keep], U[keep], front[keep]; u = np.unique(F); m = -np.ones(len(V), int); m[u] = np.arange(len(u)); V = V[u]; F = m[F]
    # the last few millimetres of the fringe's locks were thick ribbons with a cut end: away with them, fine hairs go on from there (cards)
    c_ = V[F].mean(1); ar_ = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2; zone = (c_[:, 1] < -.045) & (c_[:, 2] < 1.742) & (c_[:, 2] > 1.66); iz = np.nonzero(zone)[0]; tr = cKDTree(c_); a_ = np.array([ar_[tr.query_ball_point(c_[i], .0042)].sum() for i in iz]) * 1e6; print('lock area mm2 within 4.2 mm', np.percentile(a_, [2, 5, 10, 25, 50]).round())
    thin_ = iz[a_ < own('TIPS', 0)]; cut = np.zeros(len(F), bool); cut[thin_] = True; ends, dirs = [], []
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    kf = np.nonzero(~cut)[0]; _, lab_ = connected_components(coo_matrix((np.ones(2 * len(kf)), (np.r_[F[kf, 0], F[kf, 1]], np.r_[F[kf, 1], F[kf, 2]])), (len(V), len(V))), directed=False); n_ = np.bincount(lab_[F[kf, 0]], minlength=lab_.max() + 1); crumb = (n_[lab_[F[kf, 0]]] < 400) & zone[kf]; cut[kf[crumb]] = True # what hung on a cut lock goes with it
    left = list(thin_[np.argsort(a_[a_ < own('TIPS', 0)])])
    while left:
        i = left[0]; q = [j for j in left if np.linalg.norm(c_[j] - c_[i]) < .006]; left = [j for j in left if j not in set(q)]; root = tr.query_ball_point(c_[i], .012); root = [j for j in root if not cut[j]]
        if len(root) < 5: continue
        if np.linalg.norm(c_[root] - c_[i], axis=1).min() > .006: continue
        d_ = c_[i] - c_[root].mean(0); near_ = np.array(root)[np.argsort(np.linalg.norm(c_[root] - c_[i], axis=1))[:12]]; ends.append(c_[near_].mean(0)); dirs.append(d_ / np.linalg.norm(d_))
    print('tips softened', len(ends), 'faces', cut.sum()); F, U, front = F[~cut], U[~cut], front[~cut]; u = np.unique(F); m = -np.ones(len(V), int); m[u] = np.arange(len(u)); V = V[u]; F = m[F]
    # the front and the crown keep more points than the back
    w = np.clip((V[:, 1] + .01) / .06, 0, 1) * np.clip((1.76 - V[:, 2]) / .04, 0, 1); np.savez(D + 'curls_src.npz', V=V, F=F, U=U, w=w, lo=front > 6, ends=np.array(ends).reshape(-1, 3), dirs=np.array(dirs).reshape(-1, 3)); print('for the small model', (front > 6).sum())
elif job == 'thin':
    import bpy; s = np.load(D + 'curls_src.npz'); V, F = s['V'], s['F']; out = {}
    for tag, n in zip(TAGS, own('CURLS')):
        me = bpy.data.meshes.new('c'); F_ = F if tag == 'hair' else F[s['lo']]; u_ = np.unique(F_); m_ = -np.ones(len(V), int); m_[u_] = np.arange(len(u_)); me.from_pydata(V[u_].tolist(), [], m_[F_].tolist()); o = bpy.data.objects.new('c', me); bpy.context.collection.objects.link(o); g = o.vertex_groups.new(name='k'); [g.add([i], float(x) * .9 + .1, 'REPLACE') for i, x in enumerate(s['w'][u_])]
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, n / len(F_)); d.vertex_group = 'k'; d.vertex_group_factor = .6 if tag == 'hair' else .15; o.modifiers.new('t', 'TRIANGULATE'); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', v); f = np.zeros(len(e.polygons) * 3, int); e.polygons.foreach_get('vertices', f); out[tag + '_V'], out[tag + '_F'] = v.reshape(-1, 3), f.reshape(-1, 3); print(tag, len(F_), '->', len(f) // 3)
    np.savez(D + 'curls_thin.npz', **out)
elif job == 'paint':
    from ras import normals, tex; from scipy.spatial import cKDTree; import cv2
    def places(V, F, U, P, Q, most):
        """Picture places for the corners of the faces Q on P, each carried on from the face of the dense mesh under its middle; and that face."""
        mid = V[F].mean(1); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ln = np.linalg.norm(fn, axis=1, keepdims=True); fn /= ln + 1e-15; ok = ln[:, 0] > 2e-9; at = np.nonzero(ok)[0]
        c = P[Q].mean(1); n = np.cross(P[Q[:, 1]] - P[Q[:, 0]], P[Q[:, 2]] - P[Q[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-15; d, j = cKDTree(mid[ok]).query(c, 12); j = at[j]; j = j[np.arange(len(Q)), (d + .004 * (1 - (fn[j] * n[:, None]).sum(2)) + .0015 * (ln[j][..., 0] < 1e-6)).argmin(1)]
        e1, e2 = V[F[j, 1]] - V[F[j, 0]], V[F[j, 2]] - V[F[j, 0]]; u1, u2 = U[j][:, 1] - U[j][:, 0], U[j][:, 2] - U[j][:, 0]; d11, d12, d22 = (e1 * e1).sum(1), (e1 * e2).sum(1), (e2 * e2).sum(1); den = d11 * d22 - d12 ** 2 + 1e-24; uc = U[j].mean(1); mc = V[F[j]].mean(1); K = []
        for k in range(3): q = P[Q[:, k]] - mc; x, y = (q * e1).sum(1), (q * e2).sum(1); b, w = (d22 * x - d12 * y) / den, (d11 * y - d12 * x) / den; du = u1 * b[:, None] + u2 * w[:, None]; r = np.linalg.norm(du, axis=1, keepdims=True); K.append(uc + du * np.minimum(1, most / (r + 1e-9))) # never far out of its island
        return np.clip(np.stack(K, 1), .001, .999), j
    s = np.load(D + 'curls_src.npz'); t = np.load(D + 'curls_thin.npz'); out = dict(np.load(D + 'split.npz'))
    for tag in TAGS:
        P, Q = t[tag + '_V'], t[tag + '_F']; Q = Q[np.linalg.norm(np.cross(P[Q[:, 1]] - P[Q[:, 0]], P[Q[:, 2]] - P[Q[:, 0]]), axis=1) > 1e-12]; out[tag + '_V'], out[tag + '_F'], out[tag + '_U'] = P, Q, places(s['V'], s['F'], s['U'], P, Q, .02)[0]; print(tag, len(Q))
    # the clothes keep the places the thinner gave them, except where a face now lies across two islands and shows a third thing
    im = cv2.imread(D + 'scan_Image_0.png')[..., ::-1] / 255.; spots = np.array([(.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7), (.45, .45, .1), (.1, .45, .45), (.45, .1, .45), (.92, .04, .04), (.04, .92, .04), (.04, .04, .92)])
    for tag in ('cloth', 'clothlo'):
        P, Q, W_ = out[tag + '_V'], out[tag + '_F'], out[tag + '_U'].copy(); src = cKDTree(out['clothfull_V'][out['clothfull_F']].mean(1)); cs = tex(im, out['clothfull_U'].mean(1)); want = [cs[src.query((P[Q] * a[None, :, None]).sum(1), 3)[1]] for a in spots]
        wrong = lambda X: np.max([np.abs(w - tex(im, (X * a[None, :, None]).sum(1))[:, None]).max(2).min(1) for w, a in zip(want, spots)], 0); err = wrong(W_); n0 = (err > .2).sum()
        for most in (.03, .012, .004, .001): K = places(out['clothfull_V'], out['clothfull_F'], out['clothfull_U'], P, Q, most)[0]; e = wrong(K); bad = (err > .2) & (e < err - .05); W_[bad] = K[bad]; err[bad] = e[bad] # a smaller and smaller piece of the right island
        out[tag + '_U'] = W_; print(tag, 'faces that showed something else', n0, 'and now', (err > .2).sum())
    np.savez(D + 'split.npz', **out)
if job == 'strands': # hair by hair: noise drawn out along the way every lock runs, laid over the broad light and dark of the scan's own picture, or a lock is a rope of clay
    import cv2, numba as nb; from ras import raster, interp, normals; from scipy.spatial import cKDTree
    s, o = np.load(D + 'curls_src.npz'), np.load(D + 'split.npz'); V, F = s['V'], s['F']; fc = V[F].mean(1); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); tr = cKDTree(fc); P, Q, U = o['hair_V'], o['hair_F'], o['hair_U']; S = 4096; rg = np.random.default_rng(12); nz = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
    T_ = np.zeros((len(P), 3)); sure = np.zeros(len(P)) # the direction in which the surface of a lock turns least
    for i, near in enumerate(tr.query_ball_point(P, .0042, workers=2)):
        if len(near) > 8: near = near[:400]; q = fn[near]; e, E = np.linalg.eigh(q.T @ q); T_[i] = E[:, 0]; sure[i] = (e[1] - e[0]) / (e[2] + 1e-20)
    ref = np.c_[np.zeros(len(P)), np.zeros(len(P)), -np.ones(len(P))] + (P - [0, .0, 1.74]) * [9, 9, 0]; T_ *= np.where((T_ * ref).sum(1) < 0, -1, 1)[:, None]; d, j = cKDTree(P).query(P, 14)
    for _ in range(3): w = sure[j] * np.exp(-(d / .004) ** 2) + 1e-6; q = T_[j] * np.sign((T_[j] * T_[:, None]).sum(2) + 1e-9)[..., None]; T_ = nz((q * w[..., None]).sum(1))
    ids, _, bc = raster(np.stack([U[..., 0] * S, (1 - U[..., 1]) * S], 2), np.zeros((len(Q), 3)), S, S); m = ids >= 0; t = ids[m]; c0 = T_[Q[:, 0]]; al = np.stack([T_[Q[:, i]] * np.sign((T_[Q[:, i]] * c0).sum(1) + 1e-9)[:, None] for i in range(3)], 1); dirs = interp(ids, bc, al.astype(np.float32))[m]
    # the same direction in the picture: solve d = a e1 + b e2 on the face
    e1, e2 = P[Q[:, 1]] - P[Q[:, 0]], P[Q[:, 2]] - P[Q[:, 0]]; g11, g12, g22 = (e1 * e1).sum(1), (e1 * e2).sum(1), (e2 * e2).sum(1); den = g11 * g22 - g12 ** 2 + 1e-24; x, y = (dirs * e1[t]).sum(1), (dirs * e2[t]).sum(1); a, b = (g22[t] * x - g12[t] * y) / den[t], (g11[t] * y - g12[t] * x) / den[t]; du = (U[:, 1] - U[:, 0])[t] * a[:, None] + (U[:, 2] - U[:, 0])[t] * b[:, None]; du = np.c_[du[:, 0], -du[:, 1]]; ln = np.linalg.norm(du, axis=1); print('texel mm', np.median(1 / (ln * S + 1e-9)) * 1e3)
    W = np.zeros((S, S, 2), np.float32); W[m] = du / (ln[:, None] + 1e-12); noise = cv2.GaussianBlur(rg.normal(size=(S, S)).astype(np.float32), (0, 0), .75)
    @nb.njit(parallel=True)
    def drawn(N, W, m, n):
        O = np.zeros_like(N); H = N.shape[0]
        for y in nb.prange(H):
            for x in range(H):
                if not m[y, x]: continue
                a = 0.; k = 0.
                for sg in (-1., 1.):
                    px, py = float(x), float(y); dx, dy = W[y, x, 0] * sg, W[y, x, 1] * sg
                    for i in range(n):
                        ix, iy = int(px + .5), int(py + .5)
                        if ix < 0 or iy < 0 or ix >= H or iy >= H or not m[iy, ix]: break
                        w = 1. - i / n; a += N[iy, ix] * w; k += w; ex, ey = W[iy, ix, 0], W[iy, ix, 1]
                        if ex * dx + ey * dy < 0: ex, ey = -ex, -ey
                        dx, dy = ex, ey; px += dx; py += dy
                O[y, x] = a / np.sqrt(k + 1e-6)
        return O
    fine = drawn(noise, W, m, 46); wide = drawn(cv2.GaussianBlur(rg.normal(size=(S, S)).astype(np.float32), (0, 0), 3.2), W, m, 80); fine /= fine[m].std(); wide /= wide[m].std(); h = fine * .75 + wide * .6
    im = cv2.imread(D + 'hhead_Image_0.png').astype(np.float32) / 255; im = cv2.resize(im, (S, S)) if im.shape[0] != S else im; L = cv2.cvtColor(im, cv2.COLOR_BGR2LAB); mk = (m & (L[..., 0] < 46)).astype(np.float32); bl = lambda a, q: cv2.GaussianBlur(a, (0, 0), q); lo = bl(L[..., 0] * mk, 7) / (bl(mk, 7) + 1e-3); mu, sd = lo[m & (mk > 0)].mean(), lo[m & (mk > 0)].std(); print('hair picture', mu, sd)
    tone = own('HAIR_TONE'); l = tone[0] + np.clip((lo - mu) / sd, -2, 2) * own('LOCKS', 3.2) + np.clip(h, -2.2, 2.8) * own('HAIRS', 4.2); l = np.clip(l, 1.5, 46); ab = np.stack([tone[1] + (l - tone[0]) * .10, tone[2] + (l - tone[0]) * .22], 2); out = np.dstack([l, ab]).astype(np.float32); out = np.clip(cv2.cvtColor(out, cv2.COLOR_LAB2BGR), 0, 1) * 255
    from bake_util import fill; cv2.imwrite(D + 'hair_strands.png', fill(out.astype(np.float32), m).round().clip(0, 255).astype(np.uint8)); np.save(D + 'hair_relief.npy', cv2.resize(np.where(m, h, 0).astype(np.float32), (2048, 2048), interpolation=cv2.INTER_AREA))
if job == 'relief': # a scan without a normal map of its own: the dense mesh's normals, and the strands painted on it as fine relief, for the thinned locks
    import cv2; from ras import raster, interp, normals; from scipy.spatial import cKDTree; from bake_util import fill
    s, o = np.load(D + 'curls_src.npz'), np.load(D + 'split.npz'); V, F, U = o['hair_V'], o['hair_F'], o['hair_U']; S = 2048; uv = np.stack([U[..., 0] * S, (1 - U[..., 1]) * S], 2); ids, _, bc = raster(uv, np.zeros((len(F), 3)), S, S); m = ids >= 0; T = lambda a: interp(ids, bc, a.astype(np.float32))[m]; nz = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
    P, N = T(V[F]), nz(T(normals(V, F)[F])); sN = normals(s['V'], s['F']); u = np.unique(s['F']); d, j = cKDTree(s['V'][u]).query(P, 6, workers=2); w = np.exp(-(d / .0007) ** 2) * np.clip((sN[u][j] * N[:, None]).sum(2), 0, 1) + 1e-9; hn = nz((sN[u][j] * w[..., None]).sum(1))
    e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; u1, u2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; r = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; r = np.where(np.abs(r) < 1e-14, 1e-14, r); tg, bt = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / r[:, None], (e2 * u1[:, 0:1] - e1 * u2[:, 0:1]) / r[:, None]; t = ids[m]; size = np.sqrt(np.linalg.norm(tg, axis=1) * np.linalg.norm(bt, axis=1))[t] / S
    Tt = nz(tg[t] - N * (tg[t] * N).sum(1, keepdims=True)); Bt = np.cross(N, Tt); Bt *= np.sign((Bt * bt[t]).sum(1, keepdims=True)); z = np.maximum((hn * N).sum(1), .4); gx, gy = np.zeros((S, S), np.float32), np.zeros((S, S), np.float32); gx[m], gy[m] = (hn * Tt).sum(1) / z, (hn * Bt).sum(1) / z
    im = cv2.resize(cv2.imread(D + 'hhead_Image_0.png'), (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; l = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)[..., 0]; bl = lambda a, q: cv2.GaussianBlur(a, (0, 0), q); h = np.clip(bl(l, .6) - bl(l, 5), -7, 7) * own('STRANDS', 2.2e-5) if not own('HAIRS') else np.load(D + 'hair_relief.npy') * own('STRANDS', 5e-5); px = np.full((S, S), 1., np.float32); px[m] = np.maximum(size, 3e-5); gx -= np.clip(cv2.Sobel(h, cv2.CV_32F, 1, 0) / 8 / px, -.7, .7) * m; gy += np.clip(cv2.Sobel(h, cv2.CV_32F, 0, 1) / 8 / px, -.7, .7) * m
    n = nz(np.stack([gx, gy, np.ones_like(gx)], 2)); n = fill(n, m); cv2.imwrite(D + 'hhead_normal.png', ((nz(n) * .5 + .5)[..., ::-1] * 255).round().clip(0, 255).astype(np.uint8)); print('relief', m.mean())
if job == 'cards':
    from ras import normals; from scipy.spatial import cKDTree
    s = np.load(D + 'curls_src.npz'); V, F = s['V'], s['F']; N = normals(V, F); fc = V[F].mean(1); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ar = np.linalg.norm(fn, axis=1); fn /= ar[:, None] + 1e-15; rg = np.random.default_rng(9); tree = cKDTree(fc); sk = np.load(D + 'head_src.npz'); full = np.unique(np.load(D + 'split.npz')['hairfull_F']); skin = cKDTree(sk['v'][np.setdiff1d(np.unique(sk['f']), full)]); C0 = np.array([0, .0, 1.67])
    def along(p, old=None): # a lock is a tube: its line is the direction in which its surface turns least
        k = tree.query_ball_point(p, .0055)
        if len(k) < 8: return None, None
        M = (fn[k] * ar[k, None]).T @ fn[k]; w, E = np.linalg.eigh(M); t = E[:, 0]; n = (fn[k] * ar[k, None]).sum(0); n /= np.linalg.norm(n) + 1e-12; ref = old if old is not None else np.array([0, -.25, -1.]) + (p - C0) * [6, 6, 0]; return t * np.sign(t @ ref + 1e-9), n
    O = dict(V=[], F=[], U=[], N=[], C=[]); o = 0
    def card(p, ln, wd, lift, shade, tile, seg=5):
        global o
        q = p.copy(); d, n = along(q); pts, nn = [], []
        if d is None: return False
        curl = rg.normal(size=3) * .5
        for i in range(seg + 1):
            t = i / seg; pts.append(q + n * (lift[0] + lift[1] * t ** 1.5)); nn.append(n); q = q + d * ln / seg; e, m = along(q, d)
            if e is not None: d = d * .35 + e * .65; n = n * .4 + m * .6; k = tree.query(q)[1]; q = q + n * np.clip((fc[k] - q) @ n, -.002, .002)
            else: d = d + curl / seg + [0, 0, -.25 / seg]
            d /= np.linalg.norm(d); n = n - d * (n @ d); n /= np.linalg.norm(n) + 1e-12
        pts, nn = np.array(pts), np.array(nn); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; sd = np.cross(d, nn); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-9; tw = rg.normal() * .4; sd = sd * np.cos(tw) + nn * np.sin(tw); t = np.linspace(0, 1, seg + 1); ty, tx = divmod(tile, 4); w = wd * (1 - .75 * t)[:, None]; n = seg + 1
        O['V'].append(np.r_[pts - sd * w / 2, pts + sd * w / 2]); O['N'].append(np.r_[nn, nn]); v0 = 1 - (ty + 1) / 2 + .004; O['U'].append(np.stack([np.r_[np.full(n, (tx + .03) / 4), np.full(n, (tx + .97) / 4)], np.r_[v0 + t * .49, v0 + t * .49]], 1)); O['C'].append(np.full(2 * n, shade))
        for i in range(seg): O['F'].extend([[o + i, o + n + i, o + n + i + 1], [o + i, o + n + i + 1, o + i + 1]])
        o += 2 * n; return True
    out_ = ((fc - C0) * fn).sum(1) > .3 * np.linalg.norm(fc - C0, axis=1); r = np.linalg.norm(fc - C0, axis=1); pick = rg.permutation(len(fc))
    def scatter(sel, n, ln, wd, lift, tiles):
        got = 0
        for i in pick:
            if got >= n: break
            if out_[i] and sel(fc[i], fn[i]) and rg.random() < .7: got += card(fc[i], rg.uniform(*ln), rg.uniform(*wd), (.0002, rg.uniform(*lift)), rg.uniform(.75, 1.35), rg.integers(*tiles))
        print('cards', got)
    a, b = own('LOOSE', (420, 260)); front = lambda p: p[1] < .03
    scatter(lambda p, n: front(p) and p[2] > 1.70, a, (.018, .036), (.004, .008), (.0004, .004), (1, 8)); scatter(lambda p, n: p[2] <= 1.72 and p[2] > 1.58 and p[1] < .05, b, (.012, .024), (.003, .006), (.0004, .0025), (0, 5)); scatter(lambda p, n: p[2] > 1.755, 90, (.022, .045), (.003, .006), (.004, .014), (0, 3)); scatter(lambda p, n: abs(p[0]) > .085 and p[2] > 1.64, 60, (.014, .03), (.003, .005), (.003, .010), (0, 3))
    th = np.load(D + 'curls_thin.npz'); hp_ = th['hair_V'][th['hair_F']]; hp_ = np.concatenate([hp_.mean(1), hp_[:, 0], hp_[:, 1], (hp_[:, 0] + hp_[:, 1]) / 2, (hp_[:, 1] + hp_[:, 2]) / 2]); ht_ = cKDTree(hp_); pairs = []
    for e_, d_ in zip(s['ends'], s['dirs']): # they start inside what the thinning left of the lock, or not at all
        k = ht_.query(e_ + d_ * .002, 6); q = hp_[k[1]].mean(0)
        if k[0][0] < .0022 and d_[2] < -.1: pairs.append((q, d_))
    print('locks carried on', len(pairs), 'of', len(s['ends']))
    for e_, d_ in pairs: # a dozen hairs carry each cut lock to its end, close together at the root and parting toward the tip
        for _ in range(own('TIP_CARDS', 10)):
            seg = 5; n = np.array([0, -1., .15]); d0 = d_ - n * (d_ @ n) * .7; d0 /= np.linalg.norm(d0); side = np.cross(d0, n); side /= np.linalg.norm(side); t = np.linspace(0, 1, seg + 1); ln = rg.uniform(.012, .022); off = rg.normal() * .0010; sp_ = -off * .5 + rg.normal() * .0009; cu = rg.normal() * .0016
            pts = e_ - d0 * .007 + np.outer(t * ln, d0) + np.outer(off + sp_ * t + cu * t * t, side) + np.outer(-.0012 + rg.uniform(0, .0010) + .0016 * np.minimum(1, t * 2.5) - .0008 * t, n); w = (rg.uniform(.0018, .0030) * (1 - .75 * t))[:, None]; tile = rg.integers(4, 8); ty, tx = divmod(int(tile), 4); v0 = 1 - (ty + 1) / 2 + .004; k = seg + 1
            O['V'].append(np.r_[pts - side * w / 2, pts + side * w / 2]); O['N'].append(np.tile(n / np.linalg.norm(n), (2 * k, 1))); O['U'].append(np.stack([np.r_[np.full(k, (tx + .03) / 4), np.full(k, (tx + .97) / 4)], np.r_[v0 + t * .49, v0 + t * .49]], 1)); O['C'].append(np.full(2 * k, rg.uniform(.8, 1.2)))
            for i in range(seg): O['F'].extend([[o + i, o + k + i, o + k + i + 1], [o + i, o + k + i + 1, o + i + 1]])
            o += 2 * k
    np.savez(D + 'cards.npz', V=np.concatenate(O['V']), F=np.array(O['F']), U=np.concatenate(O['U']), N=np.concatenate(O['N']), C=np.concatenate(O['C'])); print('tris', len(O['F']))
