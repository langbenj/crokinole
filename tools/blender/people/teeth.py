"""Teeth and gums made from measurements: every tooth a crown of ordinary human size and shape (narrow neck, touching its neighbour in the lower third, rounded corners, thin edge) on an elliptic arch.
Blender axes, metres. The picture places (uv) are places on the tooth: u across the front, 0 and 1 where it meets its neighbours, v 0 at the gum and 1 at the biting edge; materials.ts paints lines, neck and edge from them."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import own
FILL, CORNER, SMALL = own('TEETH', (1.0, .22, 1)); UNEVEN = own('UNEVEN', 0); ARC = own('SMILE_ARC', .0010)
UPPER = own('UPPER', ([.0086, .0068, .0076, .0070, .0067, .0098], [.0102, .0092, .0101, .0086, .0080, .0075]))
LOWER = [.0054, .0060, .0069, .0070, .0070, .0106], [.0078, .0079, .0086, .0072, .0066, .0060]
def _arch(rx, ry): th = np.linspace(0, np.pi / 2 * .98, 400); return th, np.r_[0, np.cumsum(np.hypot(np.diff(rx * np.sin(th)), np.diff(-ry * np.cos(th))))]
def _at(m, sg, rx, ry): # place, way along the arch and way out of the mouth, m metres from the middle
    th, arc = _arch(rx, ry); t = np.interp(m, arc, th); tan = np.array([rx * np.cos(t) * sg, ry * np.sin(t), 0]); nor = np.array([np.sin(t) * sg / rx, -np.cos(t) / ry, 0]); return np.array([sg * rx * np.sin(t), -ry * np.cos(t), 0]), tan / np.linalg.norm(tan), nor / np.linalg.norm(nor)
def lift(x): return ARC * np.minimum((x / .012) ** 2, 2.6) # the row of edges is a shallow bowl, like the lower lip of a smile
def plan(widths, heights, gap, seed): # width, height and distance from the middle of every tooth, both sides
    r = np.random.default_rng(seed + 40); out = []
    for sg in (-1, 1):
        q = gap / 2
        for i, (w, h) in enumerate(zip(widths, heights)): w, h = w * SMALL * (1 + UNEVEN * r.normal() * .4), h * SMALL; out.append((sg, i, w, h, q + w / 2, UNEVEN * r.normal() * .005, UNEVEN * r.normal())); q += w
    return out
def row(widths, heights, rx, ry, edge, up, fine, seed, gap=0):
    """up = +1 for the upper row (crowns grow upward from the biting edge), -1 for the lower."""
    V = np.array([0, .22, .48, .70, .85, .945, 1.] if fine else [0, .45, .80, 1.]); X = np.array([-1, -.90, -.62, -.22, .22, .62, .90, 1] if fine else [-1, -.7, 0, .7, 1]); nb = 3 if fine else 2; n = len(X) + nb
    PP, FF, CC, UU = [], [], [], []; o = 0
    for sg, i, w, h, m, dz, turn in plan(widths, heights, gap, seed):
        c, tan, nor = _at(m, sg, rx, ry); front, dog = i < 2, i == 2; R = [] # x runs from the side toward the middle of the mouth (-1) to the far side (+1)
        thick = lambda v: np.interp(v, [0, .5, 1], [.0050, .0042, .0013 if front else .0018 if dog else .0040]); out = lambda v: np.interp(v, [0, .25, .5, .8, 1], [-.0042, -.0019, -.0003, -.0002, -.0009 if front else -.0012]) # the face of a tooth is curved from neck to edge
        for v in V:
            wide = np.interp(v, [0, .25, .5, .72, 1], [.89, .95, .985, 1, .985]); k = np.clip((v - (1 - CORNER)) / CORNER, 0, 1); near, far = 1 - (.10 if front else .30) * k ** 2.5, 1 - (.20 if front else .34) * k ** 2.2
            x = X * np.where(X < 0, near, far) * wide * w * FILL / 2; y = out(v) - (np.abs(X) ** 3.2) * (.0008 if front else .0010) - (X ** 2) * (.0002 if front else .0006)
            tip = 0 if front else np.abs(X) ** 1.3 * (.0007 if dog else .0003) * np.clip((v - .6) / .4, 0, 1) # canines and premolars come to a soft point
            z = (1 - v) * h + tip + np.clip((v - .8) / .2, 0, 1) * np.abs(X) ** 5 * .0004; xb = np.linspace(.8, -.8, nb) * wide * w * FILL / 2; R += [np.r_[np.c_[x, y, z], np.c_[xb, np.full(nb, out(v) - thick(v)), np.full(nb, (1 - v) * h + (0 if front else .0004))]]]
            UU += [np.c_[np.r_[(X + 1) / 2, np.linspace(1, 0, nb)], np.full(n, v)]]
        cap = R[-1].mean(0); Q = np.r_[np.concatenate(R), [cap]]; UU += [[[.5, 1.]]]; a = turn * .5; Q[:, 0], Q[:, 1] = Q[:, 0] + a * Q[:, 1], Q[:, 1] - a * Q[:, 0]; short = (.0005 if i == 1 else 0) + (.0004 if i > 2 else 0)
        P = c + tan * Q[:, :1] + nor * Q[:, 1:2] + np.array([0, 0, up]) * Q[:, 2:]; P[:, 2] += edge + (lift(c[0]) if up > 0 else -.9 * lift(c[0])) + up * short + dz; nr = len(V); F = []
        for r in range(nr - 1):
            for j in range(n): q = (j + 1) % n; F += [(r * n + j, r * n + q, r * n + n + q), (r * n + j, r * n + n + q, r * n + n + j)]
        F += [((nr - 1) * n + j, (nr - 1) * n + (j + 1) % n, nr * n) for j in range(n)]; F = np.array(F); a_, b_, d_ = (P[F[:, k]] - P.mean(0) for k in range(3)); F = F if (a_ * np.cross(b_, d_)).sum() > 0 else F[:, ::-1]
        PP.append(P); FF.append(F + o); o += len(P); CC.append(np.full(len(P), own('TEETH_SHADE', [1, .975, .93, .92, .90, .86])[i] * (1 + turn * .02) * up)) # below zero: the lower row
    return np.concatenate(PP), np.concatenate(FF), np.concatenate(CC), np.concatenate(UU)
def gum(widths, heights, rx, ry, edge, up, fine, seed, gap=0):
    """Hugs the necks: an arch over every tooth, a point between two, and a bulge above."""
    T = sorted((sg * m, w, h, i) for sg, i, w, h, m, _, _ in plan(widths, heights, gap, seed)); S = np.array([-1, -.6, 0, .6] if fine else [-1, 0]); PP = []
    for s, w, h, i in T:
        for a in S:
            m = s + a * w / 2; c, tan, nor = _at(abs(m), np.sign(m) or 1, rx, ry); arch = abs(a) ** 2.4; z0 = h * (.93 - .20 * arch); z0 += up * lift(c[0]) * (1 if up > 0 else -.9)
            for out, z in ((-.0044 - .0010 * arch, z0), (-.0035 - .0006 * arch, z0 + .0009), (-.0042 - .0002 * arch, z0 + .0020), (-.0058 - .0025 * (up < 0), h + .0028 - .0024 * (up < 0)), (-.0075, h + .0030), (-.0065, h * .85)): PP.append(c + nor * out + [0, 0, up * z + edge])
    P = np.array(PP); n, k = len(P) // 6, 6; F = np.array([q for i in range(n - 1) for j in range(k - 1) for q in ((i * k + j, i * k + j + 1, i * k + k + j + 1), (i * k + j, i * k + k + j + 1, i * k + k + j))]); m = (n // 2) * 2 * (k - 1) + 4; a, b, c = P[F[m]]; F = F if np.cross(b - a, c - a)[1] < 0 else F[:, ::-1]; return P, F
def lifted(P, r, l, mid):
    """What packages/client/src/people/smile.ts adds to smile, grin (and 0.9 of it to laugh) when a person is loaded: keep the numbers alike."""
    up, out, back, cheek, dip = np.array([.0046, .0004, .0008, .0026, .0009]) * own('LIFT', 1); bell = lambda d2, w: np.exp(-d2 / (w * w)); x, y, z = P[:, 0], P[:, 2], -P[:, 1]; O = np.zeros_like(P) # its axes: y up, z toward the board
    for c in (r, l): sg = np.sign(c[0] - mid[0]); w = bell((x - c[0]) ** 2 * .75 + (y - c[1]) ** 2 * .9 + (z - c[2]) ** 2 * .4, .0165); h = bell((x - c[0] - sg * .008) ** 2 + (y - c[1] - .031) ** 2 + (z - c[2]) ** 2 * .3, .0175); O += np.c_[sg * out * w, back * w - .0011 * h, up * w + cheek * h]
    O[:, 2] -= dip * bell((x - mid[0]) ** 2 + (y - mid[1]) ** 2 * .8 + (z - mid[2]) ** 2 * .4, .013); return O
def lips(p, teeth, skin, mouth):
    """How far every point of p lies below the upper lip and above the lower one, in the resting face and what each look adds (16 mm = 1): the shader darkens what lies deep behind nearly closed lips."""
    from scipy.spatial import cKDTree
    d, _ = cKDTree(mouth['P']).query(skin['P']); mid = teeth['P'].mean(0); r = np.nonzero((d < 1e-6) & (np.abs(skin['P'] - [mid[0], teeth['P'][:, 1].min(), mid[2]]) < [.05, .03, .03]).all(1))[0]; R = skin['P'][r]; a, b = R[:, 0].argmin(), R[:, 0].argmax()
    # the rim is one loop: walk it from corner to corner, once above and once below
    F = skin['F']; e = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); e, n = np.unique(e, axis=0, return_counts=True); e = e[(n == 1) & np.isin(e, r).all(1)]; at = {v: i for i, v in enumerate(r)}; near = {i: [] for i in range(len(r))}
    for i, j in e: near[at[i]].append(at[j]); near[at[j]].append(at[i])
    ways = []
    for first in near[a]:
        w = [a, first]
        while w[-1] != b: w.append(next(x for x in near[w[-1]] if x != w[-2]))
        ways.append(w)
    dn, up = sorted(ways, key=lambda w: sum((skin['P'][r[w]] + skin['M']['laugh_L'][r[w]])[:, 2]) / len(w))
    def line(D, s): q = (R + D)[s]; q = q[np.argsort(q[:, 0])]; return np.interp(p['P'][:, 0], q[:, 0], q[:, 2])
    K = ['breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'smirk']; U0, L0 = line(0, up), line(0, dn); L0 = np.minimum(L0, U0); z = p['P'][:, 2]; U, L = [U0 - z], [z - L0]
    y_up = lambda q: np.array([q[0], q[2], -q[1]]); c1, c0 = y_up(R[b]), y_up(R[a]); more = lifted(R, c1, c0, [(c1[0] + c0[0]) / 2, (c1[1] + c0[1]) / 2, -R[:, 1].min()]) * own('LIFT', 1) # 0 for whoever has ownSmile in cast.ts
    if own('OWN_SMILE'): more = more * 0
    for k in K: D = skin['M'][k + '_L'][r] + more * {'smile': 1, 'grin': 1, 'laugh': .9}.get(k, 0); dz = p['M'][k + '_L'][:, 2]; U.append(line(D, up) - U0 - dz); L.append(dz - line(D, dn) + L0)
    return np.stack(U + L, 1) / .016
