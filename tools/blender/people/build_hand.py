"""The player's own right arm: detailed hand on hm08's finger skeleton, rolled sweatshirt sleeve to the shoulder, and corrective shapes for the loaded grip."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
import scipy.sparse as sp
from wrap import D
from ras import *
from glb import glb
OUT = MODELS
h, th = np.load(D + 'handfit.npz'), np.load(D + 'handthin.npz'); bones = [str(b) for b in h['bones']]; J = dict(zip(bones, h['JH'])); DG = ('thumb', 'index', 'middle', 'ring', 'pinky')
for i, d in enumerate(DG): J[f'{d}_04_r'] = h['tips'][i]
J['lowerarm_r'] = np.array([0, .004, -.262]); J['lowerarm_twist_r'] = np.array([0, .002, -.131]); J['upperarm_r'] = np.array([0, .012, -.262 - .285])
par = {'upperarm_r': None, 'lowerarm_r': 'upperarm_r', 'lowerarm_twist_r': 'lowerarm_r', 'hand_r': 'lowerarm_r'}
for d in DG:
    for a in range(1, 5): par[f'{d}_0{a}_r'] = f'{d}_0{a - 1}_r' if a > 1 else 'hand_r'
names = list(par); ni = {k: i for i, k in enumerate(names)}
def split_uv(P, F, U, ex):
    key = np.concatenate([F.reshape(-1, 1).astype(float), np.round(U.reshape(-1, 2), 6)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = F.reshape(-1)[first]; return P[vi], inv.reshape(-1, 3), U.reshape(-1, 2)[first], [e[vi] for e in ex]
def part(name, P, F, U, W, M=None):
    N = normals(P, F); mk = list(M or {}); P2, F2, U2, ex = split_uv(P, F, U, [N, W] + [M[k] for k in mk] + [normals(P + M[k], F) - N for k in mk]); n = len(mk); print(f'{name:8s} {len(F2)} tris'); return dict(name=name, P=P2, F=F2, U=U2, N=ex[0], W=ex[1], M=dict(zip(mk, ex[2:2 + n])), MN=dict(zip(mk, ex[2 + n:])), uv1=None, col=None)
def handpart(q):
    P, F, U = th[q + 'V'], th[q + 'F'], th[q + 'U']; d, j = cKDTree(h['v']).query(P, 4); w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True); W0 = (h['W'][j] * w[..., None]).sum(1); W = np.zeros((len(P), len(names)))
    for i, b in enumerate(bones): W[:, ni[b]] += W0[:, i]
    M = {}; pf = D + 'loaded.json'
    if os.path.exists(pf): # skin that LBS squashes is rebuilt by delta mush at the loaded grip, then carried back to the bind pose
        L = json.load(open(pf)); E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); n = len(P); A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        def mush(X, it):
            for _ in range(it): X = .3 * X + .7 * (A @ X)
            return X
        def fr(X):
            N = normals(X, F); nb = np.zeros((n, 3)); e0 = np.full(n, -1); e0[E[:, 0]] = E[:, 1]; e0[E[:, 1]] = E[:, 0]; t = X[e0] - X; t -= N * (t * N).sum(1, keepdims=True); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; return np.stack([t, np.cross(N, t), N], 2)
        for nm, pose in L.items():
            Mb = np.zeros((n, 3, 3)); tb = np.zeros((n, 3))
            for b, (R, t) in pose.items():
                if b in ni: R = np.array(R).reshape(3, 3); Mb += W[:, ni[b], None, None] * R; tb += W[:, ni[b], None] * np.array(t)
            X = np.einsum('nij,nj->ni', Mb, P) + tb; it = 26 if q == 'high' else 9; S0, S1 = mush(P, it), mush(X, it); loc = np.einsum('nji,nj->ni', fr(S0), P - S0); Y = S1 + np.einsum('nij,nj->ni', fr(S1), loc)
            # smoothing shrinks bent fingers: put their girth back by pushing out to the rest thickness
            dv = Y - X; act = np.clip(np.linalg.norm(mush(dv, 3), axis=1) / .0006, 0, 1)[:, None]; Y = X + mush(dv, 2) * act; M[nm] = np.linalg.solve(Mb, (Y - tb)[..., None])[..., 0] - P; bad = np.linalg.norm(M[nm], axis=1); M[nm] = mush(M[nm] * np.minimum(1, .0032 / np.maximum(bad, 1e-9))[:, None], 5 if q == 'high' else 2); print(nm, 'corrective max mm', bad.max() * 1e3, 'mean', bad.mean() * 1e3)
    return part('myhand', P, F, U, W, M)
def sleeve(seg, dens):
    """Rolled cuff 7 cm above the wrist, then soft folds up to the shoulder. Profile rows run from inside the cuff outward and up."""
    rg = np.random.default_rng(6); rows = [(-.090, .0335, 0), (-.074, .0345, 0), (-.0665, .0365, 0), (-.0645, .0400, 0), (-.0665, .0440, 0), (-.074, .0460, .2), (-.088, .0468, .4), (-.102, .0466, .4), (-.110, .0452, .2), (-.1135, .0425, 0)]
    z0, z1 = -.117, -.262 - .315
    for t in np.linspace(0, 1, dens): z = z0 + (z1 - z0) * t; rows.append((z, np.interp(z, [-.60, -.47, -.36, -.262, -.19, -.117], [.070, .064, .058, .0545, .0505, .0425]), 1))
    n = len(rows); a = np.arange(seg + 1) / seg * 2 * np.pi; P = np.zeros((n, seg + 1, 3)); U = np.zeros((n, seg + 1, 2)); s = 0; fold = [(rg.uniform(-.56, -.13), rg.uniform(0, 6.28), rg.uniform(-.018, .018), rg.uniform(.005, .012), rg.uniform(.5, 1.3), rg.uniform(.0014, .0036)) for _ in range(46)]
    for i, (z, r, k) in enumerate(rows):
        if i: s += np.hypot(z - rows[i - 1][0], r - rows[i - 1][1])
        d = np.zeros(seg + 1)
        for fz, fa, sl, wd, ln, amp in fold: da = np.arctan2(np.sin(a - fa), np.cos(a - fa)); near = 1.5 if abs(fz + .262) < .06 else 1; d += amp * near * np.exp(-((z - fz - sl * da) / wd) ** 2) * np.exp(-(da / ln) ** 2)
        rr = r + d * k - .0012 * k; P[i] = np.stack([np.cos(a) * rr * 1.04, .004 * np.clip(-z / .26, 0, 1) + np.sin(a) * rr * .94, np.full(seg + 1, z)], 1); U[i] = np.stack([a / (2 * np.pi) * 4, np.full(seg + 1, s / .075)], 1)
    P[:, -1] = P[:, 0]; w = seg + 1; idx = lambda i, j: i * w + j; F = np.array([t for i in range(n - 1) for j in range(seg) for t in ((idx(i, j), idx(i, j + 1), idx(i + 1, j + 1)), (idx(i, j), idx(i + 1, j + 1), idx(i + 1, j)))]); V = P.reshape(-1, 3); mrg = np.arange(len(V)); mrg[seg::w] = np.arange(0, len(V), w); UU = U.reshape(-1, 2)[F]; F = mrg[F]
    if ((normals(V, F)[idx(n // 2, 0)]) @ [1, 0, 0]) < 0: F, UU = F[:, ::-1], UU[:, ::-1]
    W = np.zeros((len(V), len(names))); z = V[:, 2]; e = np.clip((z + .262 + .05) / .10, 0, 1); e = e * e * (3 - 2 * e); tw = np.clip((z + .24) / .17, 0, 1); tw = tw * tw * (3 - 2 * tw); W[:, ni['upperarm_r']] = 1 - e; W[:, ni['lowerarm_r']] = e * (1 - tw); W[:, ni['lowerarm_twist_r']] = e * tw; return part('sleeve', V, F, UU, W)
for q, seg, dens in (('high', 56, 62), ('low', 26, 26)): glb(OUT + f'hand_{q}.glb', [handpart(q), sleeve(seg, dens)], names, par, J, 'hand')
