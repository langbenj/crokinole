"""Puts every part of the man on one skeleton and writes man_high.glb / man_low.glb directly (no exporter in between)."""
import sys, os, json, struct, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
import scipy.sparse as sp, scipy.sparse.linalg as spl
from wrap import D
from ras import *
OUT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../../packages/client/public/models/people/') + '/'
b0 = np.load(D + 'body0.npz'); X, body, W, bn, J = b0['X'].copy(), b0['body'], b0['W'], list(b0['bn']), dict(zip(b0['bn'], b0['J'])); s = np.load(D + 'split.npz'); hs = np.load(D + 'head_sub.npz'); pr = np.load(D + 'prep.npz'); src = np.load(D + 'scan.npz')
bi = {k: i for i, k in enumerate(bn)}
scan = trimesh.Trimesh(src['v'], src['f'], process=False)
# --- forearms: hug the scan between cuff and wrist
for sd, sg in (('l', 1), ('r', -1)):
    fam = bi['lowerarm_' + sd]; sel = np.nonzero((W[:13380, fam] > .02) & (X[:13380, 0] * sg > .30))[0]; fs = body[np.isin(body, sel).all(1)]; u = np.unique(fs); m = -np.ones(len(X), int); m[u] = np.arange(len(u)); H = m[fs]; P = X[u].copy()
    E = np.unique(np.sort(np.r_[H[:, [0, 1]], H[:, [1, 2]], H[:, [2, 0]]], 1), axis=0); n = len(u); L = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); L = sp.diags(np.asarray(L.sum(1)).ravel()) - L
    ax = J['hand_' + sd] - J['lowerarm_' + sd]; ln = np.linalg.norm(ax); ax /= ln; pin = W[u, bi['hand_' + sd]] > .15
    for lam in (8, 3, 1, .5):
        N = normals(P, H); p, d, tri = trimesh.proximity.closest_point(scan, P); t = ((P - J['lowerarm_' + sd]) @ ax) / ln; w = (d < .05) * np.clip((N * scan.face_normals[tri]).sum(1), 0, 1) * np.clip((t - .45) / .15, 0, 1) * ~pin + pin * 4.; st = np.where(pin[:, None], 0, p - P); P += spl.splu((sp.diags(w + 1e-5) + lam * L @ L * .1 + lam * .02 * L).tocsc()).solve(w[:, None] * st)
    t = ((P - J['lowerarm_' + sd]) @ ax) / ln; c = J['lowerarm_' + sd] + ax * (t * ln)[:, None]; k = 1 - .16 * np.clip((.52 - t) / .1, 0, 1); P = c + (P - c) * k[:, None]; X[u] = P # slimmer inside the sleeve
# --- skeleton
par = dict(pelvis=None, spine_01='pelvis', spine_02='spine_01', spine_03='spine_02', neck_01='spine_03', head='neck_01', eye_l='head', eye_r='head')
for sd in 'lr':
    par.update({f'clavicle_{sd}': 'spine_03', f'upperarm_{sd}': f'clavicle_{sd}', f'upperarm_twist_{sd}': f'upperarm_{sd}', f'lowerarm_{sd}': f'upperarm_{sd}', f'lowerarm_twist_{sd}': f'lowerarm_{sd}', f'hand_{sd}': f'lowerarm_{sd}', f'thigh_{sd}': 'pelvis', f'calf_{sd}': f'thigh_{sd}', f'foot_{sd}': f'calf_{sd}', f'ball_{sd}': f'foot_{sd}'})
    J[f'upperarm_twist_{sd}'] = (J[f'upperarm_{sd}'] + J[f'lowerarm_{sd}']) / 2; J[f'lowerarm_twist_{sd}'] = (J[f'lowerarm_{sd}'] + J[f'hand_{sd}']) / 2
    for i, d in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky')):
        for a in range(1, 5): par[f'{d}_0{a}_{sd}'] = f'{d}_0{a - 1}_{sd}' if a > 1 else f'hand_{sd}'
        J[f'{d}_04_{sd}'] = b0['tips'][('lr'.index(sd)) * 5 + i]
    # knees and ankles go to the middle of the trouser leg
    for k in ('thigh', 'calf', 'foot'):
        z = J[f'{k}_{sd}'][2]; q = src['v'][(np.abs(src['v'][:, 2] - z) < .02) & (src['v'][:, 0] * (1 if sd == 'l' else -1) > .02) & (np.abs(src['v'][:, 0]) < .3)]; J[f'{k}_{sd}'][1] = (q[:, 1].min() + q[:, 1].max()) / 2; 
        if k != 'thigh': J[f'{k}_{sd}'][0] = (q[:, 0].min() + q[:, 0].max()) / 2
J['eye_l'], J['eye_r'] = pr['eyes']
names = list(par); ni = {k: i for i, k in enumerate(names)}
def tomain(Wm, cols, P):
    """Weights onto the final bone list with twist halves split off along the limb."""
    O = np.zeros((len(P), len(names)))
    for j, k in enumerate(cols): O[:, ni.get(k, ni['pelvis'])] += Wm[:, j]
    for sd in 'lr':
        for a, c, t in ((f'upperarm_{sd}', f'lowerarm_{sd}', f'upperarm_twist_{sd}'), (f'lowerarm_{sd}', f'hand_{sd}', f'lowerarm_twist_{sd}')):
            ax = J[c] - J[a]; q = np.clip(((P - J[a]) @ ax) / (ax @ ax), 0, 1); q = np.clip((q - .1) / .85, 0, 1); q = q * q * (3 - 2 * q); w = O[:, ni[a]].copy(); O[:, ni[t]] += w * q; O[:, ni[a]] = w * (1 - q)
    return O
def smooth_w(Wx, F, it, n):
    E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); dg = 1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(it): Wx = .4 * Wx + .6 * (sp.diags(dg) @ A @ Wx)
    return Wx
def transfer(P, F, it):
    bodyN = normals(X, body); u = np.unique(body); t = cKDTree(X[u]); d, j = t.query(P, 12); N = normals(P, F); w = (1 / (d + .004) ** 2) * np.clip((N[:, None] * bodyN[u][j]).sum(2) + .35, .02, None); w /= w.sum(1, keepdims=True); return smooth_w((W[u][j] * w[..., None]).sum(1), F, it, len(P))
HEADK, WIDE = .95, .93 # the generated meshes run a little large: bring head and shoulders to an average man's
def true_size(P, Wx, delta=None):
    c = J0['head']; O = np.zeros_like(P); col = lambda f: sum(Wx[:, ni[k]] for k in names if f(k))[:, None]
    hd = col(lambda k: k in ('head', 'eye_l', 'eye_r', 'neck_01'))
    if delta is not None: return delta * (1 - hd * (1 - HEADK))
    O += hd * (P - c) * (HEADK - 1)
    for sd in 'lr':
        a = col(lambda k: k.endswith('_' + sd) and k.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')); O += a * np.array([J0[f'upperarm_{sd}'][0] * (WIDE - 1), 0, 0])
    rest = 1 - hd - sum(col(lambda k: k.endswith('_' + sd) and k.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) for sd in 'lr'); O[:, :1] += rest * P[:, :1] * (WIDE - 1); return P + O
J0 = {k: np.array(J[k]) for k in J}
parts = []
def split_uv(P, F, U, extra):
    """One vertex per position+uv pair."""
    key = np.concatenate([F.reshape(-1, 1).astype(float), np.round(U.reshape(-1, 2), 6)], 1); k, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = F.reshape(-1)[first]; return P[vi], inv.reshape(-1, 3), U.reshape(-1, 2)[first], [e[vi] for e in extra]
def add(name, P, F, U, Wt, morphs=None, uv1=None, color=None, N=None):
    morphs = {k: true_size(P, Wt, x) for k, x in (morphs or {}).items()}; P = true_size(P, Wt)
    N = normals(P, F) if N is None else N; mk = list(morphs or {}); mN = [normals(P + morphs[k], F) - N for k in mk]
    ex = [N, Wt] + [morphs[k] for k in mk] + mN + ([uv1] if uv1 is not None else []) + ([color] if color is not None else [])
    P2, F2, U2, ex = split_uv(P, F, U, ex); i = 2 + len(mk); col = ex.pop() if color is not None else None; u1 = ex.pop() if uv1 is not None else None
    parts.append(dict(name=name, P=P2, F=F2, U=U2, N=ex[0], W=ex[1], M=dict(zip(mk, ex[2:i])), MN=dict(zip(mk, ex[i:])), uv1=u1, col=col)); print(f'{name:8s} {len(F2):6d} tris {len(P2):6d} verts')
# --- expressions, split into brow/eye and mouth halves so they can be layered; blink per eye
NAMES = ['neutral', 'concentrate', 'breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'shut', 'down', 'smirk', 'brow']
sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
def upper(uvp): return 1 - sm((uvp[:, 1] - 540) / 90)     # 1 above the cheek line, 0 below (neutral tile pixels)
def layered(E, uvp):
    u = upper(uvp)[:, None]; m = {}
    for i in range(1, 12):
        if i == 8: continue
        m[NAMES[i] + '_U'] = E[i] * u; m[NAMES[i] + '_L'] = E[i] * (1 - u)
    lid = lambda x: np.exp(-(np.maximum(0, np.hypot((uvp[:, 0] - x) / 62, (uvp[:, 1] - 494) / 40) - .75) / .30) ** 2)[:, None]; m['blink_l'] = E[8] * lid(698.5); m['blink_r'] = E[8] * lid(465.6); m['shut_U'] = E[8] * u * (1 - np.maximum(lid(698.5), lid(465.6))); m['shut_L'] = E[8] * (1 - u); return m
Q, inn = hs['Q'], hs['inner']; tri = lambda q: np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; HV = hs['V']; HM = layered(hs['E'], hs['uvp']); HW = tomain(hs['W'], list(hs['wn']), HV); HU = np.r_[hs['uv'][:, [0, 1, 2]], hs['uv'][:, [0, 2, 3]]]; HF = tri(Q); fi = np.r_[inn, inn]; HN = normals(HV, HF)
def cutq(F): u = np.unique(F); m = -np.ones(len(HV), int); m[u] = np.arange(len(u)); return u, m[F]
fc = HV[HF].mean(1); deep = np.zeros(len(HF), bool)
for sd in 'lr': deep |= (np.linalg.norm(fc - J['eye_' + sd], axis=1) < .03) & (fc[:, 1] > J['eye_' + sd][1] - .0065) # sockets behind the balls are never seen
deep |= (fc[:, 1] > -.055) # nor is the throat
for nm, sel in (('skin', ~fi), ('mouth', fi & ~deep)):
    u, F2 = cutq(HF[sel]); add(nm, HV[u], F2, HU[sel], HW[u], {k: x[u] for k, x in HM.items()} if nm == 'skin' else {k: x[u] for k, x in HM.items() if k.endswith('_L') or k.startswith('blink')}, uv1=hs['uvp'][u] / 1168)
# --- eyes
RE = float(pr['RE']); one = lambda n, k: np.eye(len(names))[[ni[k]] * n]
def ringmesh(prof, seg=40):
    P = [np.r_[0, -prof[0][1], 0]]; F = []
    for r, y in prof[1:]: a = np.arange(seg) / seg * 2 * np.pi; P += list(np.stack([np.cos(a) * r, np.full(seg, -y), np.sin(a) * r], 1))
    for i in range(seg): F.append([0, 1 + (i + 1) % seg, 1 + i][::-1] if False else [0, 1 + i, 1 + (i + 1) % seg])
    for k in range(len(prof) - 2):
        o, q = 1 + k * seg, 1 + (k + 1) * seg
        for i in range(seg): j = (i + 1) % seg; F += [[o + i, q + i, q + j], [o + i, q + j, o + j]]
    return np.array(P), np.array(F)
RI = .0064; yl = np.sqrt(RE ** 2 - RI ** 2)
iris = [(0, yl - .0011)] + [(RI * t, yl - .0011 + .0007 * t ** 2) for t in (.33, .6, .85, 1.0)] + [(RE * np.sin(a), RE * np.cos(a)) for a in np.linspace(np.arcsin(RI / RE) + .01, 2.0, 12)]
RC = .0085; yc = yl - np.sqrt(RC ** 2 - RI ** 2)
corn = [(0, yc + RC)] + [(RC * np.sin(a), yc + RC * np.cos(a)) for a in np.linspace(.12, np.arcsin(RI / RC) - .03, 6)] + [((RE + .00008) * np.sin(a), (RE + .00008) * np.cos(a)) for a in np.linspace(np.arcsin(RI / RE) + .05, 1.7, 9)]
for nm, prof in (('eye', iris), ('cornea', corn)):
    PP, FF, UU, WW = [], [], [], []; o = 0
    for sd in 'lr':
        P, F = ringmesh(prof); PP.append(P + J['eye_' + sd]); FF.append(F + o); UU.append(P[F][..., [0, 2]] / (2 * RE) + .5); WW.append(one(len(P), 'eye_' + sd)); o += len(P)
    P, F = np.concatenate(PP), np.concatenate(FF); n = normals(P, F); flip = (n[1:40] @ [0, -1, 0]).mean() < 0; F = F[:, ::-1] if flip else F; UU = np.concatenate(UU); add(nm, P, F, UU[:, ::-1] if flip else UU, np.concatenate(WW))
# --- lid margin: lashes, wet line and the soft shadow the lids drop on the eye
w = np.load(D + 'wrap.npz'); E1 = np.unique(np.sort(np.r_[HF[:, [0, 1]], HF[:, [1, 2]], HF[:, [2, 0]]], 1), axis=0); outer_v = np.unique(HF[~fi]); in_v = np.unique(HF[fi]); rim = np.intersect1d(outer_v, in_v)
allm = {'': np.zeros_like(HV), **{k: x for k, x in HM.items()}}; rg = np.random.default_rng(11); LP, LF, LU, LM, LW = [], [], [], {k: [] for k in HM}, []; OP, OF, OC, OM, OW = [], [], [], {k: [] for k in HM}, []; WP, WF, WM, WW = [], [], {k: [] for k in HM}, []; no = oo = wo = 0
for sd, cx in (('l', 698.5), ('r', 465.6)):
    C = J['eye_' + sd]; r = rim[(np.linalg.norm(HV[rim] - C, axis=1) < .0215) & (HV[rim, 1] < C[1] - .001)]; a = np.arctan2(HV[r, 2] - C[2], HV[r, 0] - C[0]); r = r[np.argsort(a)]; R0 = HV[r]; n = len(r)
    loop = np.arange(n + 1) % n; par_t = np.r_[0, np.cumsum(np.linalg.norm(R0[loop[1:]] - R0[loop[:-1]], axis=1))]; par_t /= par_t[-1]
    zl = R0[:, 2]; xl = R0[:, 0]; i0, i1 = xl.argmin(), xl.argmax()
    def bands(R, widths, lift): # rings from the lid edge over the ball toward the opening
        cen = R.mean(0); out = [R + (C - R) * 0]
        for wd in widths:
            d = cen - R; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; q = R + d * np.minimum(wd, .48 * np.linalg.norm(cen - R, axis=1, keepdims=True)); v = q - C; out.append(C + v / np.linalg.norm(v, axis=1, keepdims=True) * (RE + lift))
        v = out[0] - C; out[0] = C + v / np.linalg.norm(v, axis=1, keepdims=True) * np.maximum(np.linalg.norm(v, axis=1, keepdims=True), RE + lift); return np.concatenate(out)
    def strip(k, nr, o):
        return [[o + a_ * n + i, o + a_ * n + (i + 1) % n, o + (a_ + 1) * n + i] for a_ in range(nr - 1) for i in range(n)] + [[o + a_ * n + (i + 1) % n, o + (a_ + 1) * n + (i + 1) % n, o + (a_ + 1) * n + i] for a_ in range(nr - 1) for i in range(n)]
    B0 = bands(R0, (.0012, .0028, .0050), .00012); OP.append(B0); OF += strip(0, 4, oo); up_ = np.clip((zl - np.interp(xl, [xl.min(), xl.max()], [zl[i0], zl[i1]])) / .004, -1, 1); base = .30 + .32 * np.clip(up_, 0, 1); OC.append(np.concatenate([base, base * .62, base * .24, base * 0])); OW.append(one(4 * n, 'head')); oo += 4 * n
    B1 = bands(R0, (.0004, .0008), .00035); WP.append(B1); WF += strip(0, 3, wo); WW.append(one(3 * n, 'head')); wo += 3 * n
    for k in HM: R = R0 + HM[k][r]; OM[k].append(bands(R, (.0012, .0028, .0050), .00012) - B0); WM[k].append(bands(R, (.0004, .0008), .00035) - B1)
    # lashes: curved tapered hairs rooted on the margin, turning with the lid as it closes
    gap0 = np.ptp(zl)
    for up, cnt in ((True, 110), (False, 46)):
        ok = [t for t in rg.random(4000) if (lambda q: (up_[q % n] > .12) if up else (up_[q % n] < -.15))(np.searchsorted(par_t, t) - 1)][:cnt]
        for t in ok:
            i = min(np.searchsorted(par_t, t, side='right') - 1, n - 1); f = (t - par_t[i]) / max(par_t[i + 1] - par_t[i], 1e-9); j = (i + 1) % n; ln = (.0068 if up else .0042) * rg.uniform(.65, 1.1); wob = rg.normal(size=3) * [.16, .10, .10]; wid = rg.uniform(.00005, .00009)
            def hair(R):
                root = R[i] * (1 - f) + R[j] * f; cen = R.mean(0); side = np.array([(root[0] - cen[0]) / .015, 0, 0]); op = np.clip(np.ptp(R[:, 2]) / gap0, 0, 1.3); lift = (.55 * op - .55) if up else -.45
                d = np.array([0, -1., 0]) + side * .55 + [0, 0, lift] + wob; d /= np.linalg.norm(d); curl = np.array([0, 0, .55 if up else -.2]); p = [root + d * ln * s_ + curl * ln * s_ * s_ * .8 for s_ in (0, .5, 1)]; wv = np.cross(d, [0, -.3, 1.]); wv /= np.linalg.norm(wv)
                return np.array([p[0] + wv * wid, p[0] - wv * wid, p[1] + wv * wid * .7, p[1] - wv * wid * .7, p[2]])
            h0 = hair(R0); LP.append(h0); LF += [[no, no + 1, no + 2], [no + 1, no + 3, no + 2], [no + 2, no + 3, no + 4]]; no += 5
            for k in HM: LM[k].append(hair(R0 + HM[k][r]) - h0)
eyeM = [k for k in HM if k.endswith('_U') or k.startswith('blink')]; z = lambda F: np.zeros((len(F), 3, 2)); cat = np.concatenate
LF, OF, WF = np.array(LF), np.array(OF), np.array(WF)
add('lash', cat(LP), LF, z(LF), one(no, 'head'), {k: cat(LM[k]) for k in eyeM}, N=np.tile([0, -1., 0], (no, 1)))
add('lidshade', cat(OP), OF, z(OF), cat(OW), {k: cat(OM[k]) for k in eyeM}, color=cat(OC)[:, None]); add('wet', cat(WP), WF, z(WF), cat(WW), {k: cat(WM[k]) for k in eyeM})
# --- hair lies closer to the skull than the source sculpt has it
def settle(P): c = np.array([0, .02, 1.655]); r = P - c; n = np.linalg.norm(r, axis=1, keepdims=True); d = st_skin.query(P)[0][:, None]; k = np.clip((d - .002) / .018, 0, 1); return P - r / n * .0060 * k * k * (3 - 2 * k)
_h = np.load(D + 'head_src.npz'); st_skin = cKDTree(_h['v'][np.setdiff1d(np.unique(_h['f']), np.unique(s['hairfull_F']))])
# --- hair follows the skull; the nape moves a little with the neck
hv = settle(s['hair_V']); d, j = cKDTree(HV).query(hv, 4); hw = HW[j].mean(1); lowh = np.clip((1.60 - hv[:, 2]) / .06, 0, 1)[:, None]; hw = one(len(hv), 'head') * (1 - lowh) + hw * lowh; add('hair', hv, s['hair_F'], s['hair_U'], hw)
# --- clothes
for nm, it in (('cloth', 14), ('legs', 10)):
    P, F = s[nm + '_V'], s[nm + '_F']; add(nm, P, F, s[nm + '_U'], tomain(transfer(P, F, it), bn, P))
# --- forearms and hands (their own UVs from hm08)
from mh import load_base
_, T, Fq, FT, G = load_base(); hf = []; hu = []
af = {k for k in bn if k.split('_')[0] in ('lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')}; wa = W[:, [bi[k] for k in af]].sum(1); tt = np.zeros(len(X))
for sd in 'lr': ax = J['hand_' + sd] - J['lowerarm_' + sd]; q = ((X - J['lowerarm_' + sd]) @ ax) / (ax @ ax); on = np.sign(X[:, 0]) == (1 if sd == 'l' else -1); tt[on] = q[on]
for i, g in enumerate(G):
    if g == 'body' and wa[Fq[i]].min() > .5 and tt[Fq[i]].min() > .22: q, u = Fq[i], T[FT[i]]; hf += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]; hu += [[u[0], u[1], u[2]], [u[0], u[2], u[3]]]
hf, hu = np.array(hf), np.array(hu); u = np.unique(hf); mm = -np.ones(len(X), int); mm[u] = np.arange(len(u)); add('hands', X[u], mm[hf], hu, tomain(W[u], bn, X[u])); np.savez(D + 'hands.npz', V=X[u], F=mm[hf], U=hu, W=tomain(W[u], bn, X[u]), names=np.array(names), J=np.array([J[k] for k in names]))
# --- teeth and tongue: undistorted hm08 assets at true size, set 6 mm behind the lips; the lower row rides on the jaw
from mh import Proxy
V0 = np.load(D + 'mhface.npz')['V']; mh0 = np.stack([V0[:, 0], V0[:, 2], -V0[:, 1]], 1) * 10; WR = np.load(D + 'wrap.npz'); used = WR['used']; PV = pr['V']; near_chin = used[np.argsort(np.linalg.norm(PV[used] - [.003, -.125, 1.545], axis=1))[:40]]
tp = Proxy('teeth/teeth_base', 'teeth_base').fit(mh0); tp = np.stack([tp[:, 0], -tp[:, 2], tp[:, 1]], 1) * .1; kT = .057 / np.ptp(tp[:, 0]); midz = None
for nm, px_ in (('teeth', ('teeth/teeth_base', 'teeth_base')), ('tongue', ('tongue/tongue01', 'tongue01'))):
    p = Proxy(*px_); q = p.fit(mh0); P = np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1) * .1; F = tri(p.f); U = p.uv[tri(p.fuv)]
    if nm == 'teeth':
        from scipy.sparse.csgraph import connected_components
        cc = connected_components(sp.coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P))), directed=False)[1]; zc = np.array([P[cc == c, 2].mean() for c in range(cc.max() + 1)]); midz = (P[:, 2].min() + P[:, 2].max()) / 2; low = zc[cc] < midz; edge = np.percentile(P[~low, 2], 1); org = np.array([0, P[:, 1].min(), edge])
    P = (P - org) * kT + [.0035, -.1190, 1.5722]; Dl = {}
    for k in NAMES[1:]:
        jaw = pr['D'][NAMES.index(k)][near_chin].mean(0); mv = np.zeros_like(P); mv[low if nm == 'teeth' else slice(None)] = [jaw[0] * .4, max(-.003, jaw[1] * .5), min(0, jaw[2])]; Dl[k + '_L'] = mv
    if nm == 'teeth': # only the outer faces near the front are ever seen
        n = normals(P, F); c = P[F].mean(1); fn = n[F].mean(1); axis = np.array([.0035, -.09, 0]); radial = (c - axis) * [1, 1, 0]; radial /= np.linalg.norm(radial, axis=1, keepdims=True); vis = ((fn * radial).sum(1) > -.1) & (c[:, 1] < -.078) & (np.abs(c[:, 2] - 1.5722) < .0135); F, U = F[vis], U[vis]
    add(nm, P, F, U, one(len(P), 'head'), Dl); print('   box', P[np.unique(F)].min(0).round(4), P[np.unique(F)].max(0).round(4))
c = np.load(D + 'cards.npz'); add('haircard', settle(c['V']), c['F'], c['U'][c['F']], one(len(c['V']), 'head'), color=c['C'][:, None], N=c['N'])
# ---------------------------------------------------------------- GLB
def glb(path, parts):
    B = bytearray(); acc = []; views = []; meshes = []; nodes = []
    def put(a, ct, ty, norm=False, target=None, mm_=False):
        while len(B) % 4: B.append(0)
        o = len(B); raw = a.tobytes(); B.extend(raw); st = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1); v = dict(buffer=0, byteOffset=o, byteLength=len(raw)); 
        if target: v['target'] = target
        if a.ndim > 1 and st % 4: raise ValueError('stride')
        views.append(v); x = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=ty)
        if norm: x['normalized'] = True
        if mm_: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(x); return len(acc) - 1
    y = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32) # blender -> glTF
    q8 = lambda N: np.hstack([np.round(np.clip(y(N), -1, 1) * 127), np.zeros((len(N), 1))]).astype(np.int8)
    for p in parts:
        W_ = p['W'].copy(); ix = np.argsort(-W_, 1)[:, :4]; w4 = np.take_along_axis(W_, ix, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.floor(w4 * 255 + .5); w8[:, 0] += 255 - w8.sum(1)
        at = dict(POSITION=put(y(p['P']), 5126, 'VEC3', mm_=True, target=34962), NORMAL=put(q8(p['N']), 5120, 'VEC3', True, 34962), TEXCOORD_0=put(np.stack([p['U'][:, 0], 1 - p['U'][:, 1]], 1).astype(np.float32), 5126, 'VEC2', target=34962), JOINTS_0=put(ix.astype(np.uint8), 5121, 'VEC4', target=34962), WEIGHTS_0=put(w8.clip(0, 255).astype(np.uint8), 5121, 'VEC4', True, 34962))
        views[acc[at['NORMAL']]['bufferView']]['byteStride'] = 4
        if p['uv1'] is not None: at['TEXCOORD_1'] = put(p['uv1'].astype(np.float32), 5126, 'VEC2', target=34962)
        if p['col'] is not None: at['_SHADE'] = put(p['col'].astype(np.float32).reshape(-1), 5126, 'SCALAR')
        tg = []
        for k in p['M']:
            d = y(p['M'][k]); d[np.abs(d) < 2e-5] = 0; dn = np.hstack([np.round(np.clip(y(p['MN'][k]), -1, 1) * 127), np.zeros((len(d), 1))]).astype(np.int8); dn[:, :3][np.abs(d).sum(1) == 0] *= 1
            tg.append(dict(POSITION=put(d, 5126, 'VEC3', mm_=True), NORMAL=put(dn, 5120, 'VEC3', True))); views[-1]['byteStride'] = 4
        prim = dict(attributes=at, indices=put(p['F'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', target=34963), material=len(meshes))
        if tg: prim['targets'] = tg
        me = dict(name=p['name'], primitives=[prim])
        if tg: me['extras'] = dict(targetNames=list(p['M'])); me['weights'] = [0] * len(tg)
        meshes.append(me)
    jn = {}; jy = {k: y(np.array([J[k]]))[0] for k in names}
    for k in names: jn[k] = len(nodes); nodes.append(dict(name=k, translation=(jy[k] - (jy[par[k]] if par[k] else 0)).tolist()))
    for k in names:
        if par[k]: nodes[jn[par[k]]].setdefault('children', []).append(jn[k])
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1)); 
    for i, k in enumerate(names): ibm[i, 3, :3] = -jy[k]
    ib = put(ibm.reshape(len(names), 16), 5126, 'MAT4'); root = len(nodes); nodes.append(dict(name='man', children=[jn['pelvis']]))
    for i, m in enumerate(meshes): nodes[root]['children'].append(len(nodes)); nodes.append(dict(name=m['name'], mesh=i, skin=0))
    js = dict(asset=dict(version='2.0', generator='crokinole people'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[root])], nodes=nodes, meshes=meshes, materials=[dict(name=m['name']) for m in meshes], skins=[dict(joints=[jn[k] for k in names], inverseBindMatrices=ib)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))])
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B.extend(b'\0' * (-len(B) % 4)); js_len = len(j)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + js_len + len(B))); f.write(struct.pack('<II', js_len, 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(B), 0x004E4942)); f.write(B)
    print(path, os.path.getsize(path) / 1e6, 'MB', sum(len(p['F']) for p in parts), 'tris')
J1 = {k: true_size(J0[k][None], np.eye(len(names))[[ni[k]]])[0] for k in names}; J.update(J1); print('shoulder joints', J['upperarm_l'][0] - J['upperarm_r'][0])
glb(OUT + 'man_high.glb', parts)
