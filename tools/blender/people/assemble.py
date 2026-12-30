"""Puts every part of the man on one skeleton and writes man_high.glb / man_low.glb directly (no exporter in between)."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, json, struct, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
import scipy.sparse as sp, scipy.sparse.linalg as spl
from wrap import D
from ras import *
OUT = MODELS
b0 = np.load(D + 'body0.npz'); X, body, W, bn, J = b0['X'].copy(), b0['body'], b0['W'], list(b0['bn']), dict(zip(b0['bn'], b0['J'])); s = np.load(D + 'split.npz'); Q = (sys.argv[1:] or ['high'])[0]; HI = Q == 'high'; hs = np.load(D + ('head_sub.npz' if HI else 'head_sub_low.npz')); pr = np.load(D + 'prep.npz'); src = np.load(D + 'scan.npz')
bi = {k: i for i, k in enumerate(bn)}
scan = trimesh.Trimesh(src['v'], src['f'], process=False)
# --- forearms: hug the scan between cuff and wrist
for sd, sg in (('l', 1), ('r', -1)):
    fam = bi['lowerarm_' + sd]; sel = np.nonzero((W[:13380, fam] > .02) & (X[:13380, 0] * sg > own('SLEEVE_X', .30)))[0]; fs = body[np.isin(body, sel).all(1)]; u = np.unique(fs); m = -np.ones(len(X), int); m[u] = np.arange(len(u)); H = m[fs]; P = X[u].copy()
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
    bodyN = normals(X, body); u = np.unique(body); t = cKDTree(X[u]); d, j = t.query(P, 12); N = normals(P, F); w = (1 / (d + .004) ** 2) * np.clip((N[:, None] * bodyN[u][j]).sum(2) + .35, .02, None); w /= w.sum(1, keepdims=True); Wx = smooth_w((W[u][j] * w[..., None]).sum(1), F, it, len(P)); d2, j2 = cKDTree(P).query(P, 16); w2 = np.exp(-(d2 / .007) ** 2); w2 /= w2.sum(1, keepdims=True)
    for _ in range(4): Wx = (Wx[j2] * w2[..., None]).sum(1) # layers that lie on each other (pocket, placket) move as one
    return Wx
HEADK, WIDE = own('SIZE', (.95, .93)); ALL = own('ALL', 1) # the generated meshes run a little large: bring head and shoulders to an average man's
def true_size(P, Wx, delta=None):
    c = J0['head']; O = np.zeros_like(P); col = lambda f: sum(Wx[:, ni[k]] for k in names if f(k))[:, None]
    hd = col(lambda k: k in ('head', 'eye_l', 'eye_r', 'neck_01'))
    if delta is not None: return delta * (1 - hd * (1 - HEADK))
    O += hd * (P - c) * (HEADK - 1)
    for sd in 'lr':
        a = col(lambda k: k.endswith('_' + sd) and k.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')); O += a * np.array([J0[f'upperarm_{sd}'][0] * (WIDE - 1), 0, 0])
        for q0, q1 in ((f'upperarm_{sd}', f'lowerarm_{sd}'), (f'lowerarm_{sd}', f'hand_{sd}')): ax = J0[q1] - J0[q0]; O += a * np.clip((P - J0[q0]) @ ax / (ax @ ax), 0, 1)[:, None] * ax * (own('ARM', 1) - 1) # the scans hold their arms short
    rest = 1 - hd - sum(col(lambda k: k.endswith('_' + sd) and k.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) for sd in 'lr'); O[:, :1] += rest * P[:, :1] * (WIDE - 1); return P + O
J0 = {k: np.array(J[k]) for k in J}
parts = []
def split_uv(P, F, U, extra):
    """One vertex per position+uv pair."""
    key = np.concatenate([F.reshape(-1, 1).astype(float), np.round(U.reshape(-1, 2), 6)], 1); k, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = F.reshape(-1)[first]; return P[vi], inv.reshape(-1, 3), U.reshape(-1, 2)[first], [e[vi] for e in extra]
def add(name, P, F, U, Wt, morphs=None, uv1=None, color=None, N=None, sized=False):
    morphs = {k: true_size(P, Wt, x) for k, x in (morphs or {}).items()}; P = P if sized else true_size(P, Wt)
    if ALL != 1: P, morphs = P * ALL, {k: x * ALL for k, x in morphs.items()}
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
    lid = lambda x: np.exp(-(np.maximum(0, np.hypot((uvp[:, 0] - x) / 62, (uvp[:, 1] - 494) / 40) - .75) / .30) ** 2)[:, None]; m['blink_l'] = E[8] * lid(698.5); m['blink_r'] = E[8] * lid(465.6); m['shut_U'] = E[8] * u * (1 - np.maximum(lid(698.5), lid(465.6))); m['shut_L'] = E[8] * (1 - u)
    if own('LIDS'): m['half_l'], m['half_r'] = (hs['half'] * lid(x) for x in (698.5, 465.6)) # see prep.py; face.ts brings them in half way
    return m
QD, inn = hs['Q'], hs['inner']; tri = lambda q: np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; HV = hs['V']; HM = layered(hs['E'], hs['uvp']); HW = tomain(hs['W'], list(hs['wn']), HV); HU = np.r_[hs['uv'][:, [0, 1, 2]], hs['uv'][:, [0, 2, 3]]]; HF = tri(QD); fi = np.r_[inn, inn]; HN = normals(HV, HF)
if own('SLIM'): z_ = HV[:, 2]; k_ = own('SLIM') * np.exp(-((z_ - 1.582) / .030) ** 2) * np.clip((np.abs(HV[:, 0] - .002) - .012) / .03, 0, 1) * np.clip((.01 - HV[:, 1]) / .03, 0, 1) * (z_ > 1.50); HV = HV.copy(); HV[:, 0] -= (HV[:, 0] - .002) * k_; HN = normals(HV, HF) # a camera at arm's length makes the cheeks broader than the portrait's
if WHO == 'vera': # rounder than the scan came: soft jowls and cheeks, a gentle double chin, a fuller neck
    L_ = np.load(D + 'wrap.npz')['Lt']; far_ = np.where(np.isin(np.arange(len(HV)), np.unique(HF[~fi])), 1., 0.); out_ = HN * [1, .55, .35]; out_[:, 0] += .35 * np.sign(HV[:, 0]); blob = lambda p, s: np.exp(-(((HV - p) / s) ** 2).sum(1))
    push = own('ROUND', 1) * .0058 * (blob(L_[136], (.024, .030, .024)) + blob(L_[365], (.024, .030, .024))) + .0030 * (blob(L_[172] + [0, -.012, .030], (.020, .026, .022)) + blob(L_[397] + [0, -.012, .030], (.020, .026, .022))); D_ = out_ * push[:, None]
    D_ += own('ROUND', 1) * np.array([0, -.35, -1.]) * (.0085 * blob(L_[152] + [0, .030, -.006], (.040, .026, .014)))[:, None]; ne_ = np.clip((1.512 - HV[:, 2]) / .02, 0, 1) * np.clip((HV[:, 2] - 1.425) / .03, 0, 1); D_ += np.c_[HV[:, 0], HV[:, 1] - .02, np.zeros(len(HV))] / (np.hypot(HV[:, 0], HV[:, 1] - .02)[:, None] + .01) * (.0045 * ne_)[:, None]
    HV = HV + D_ * far_[:, None]; HN = normals(HV, HF)
def cutq(F): u = np.unique(F); m = -np.ones(len(HV), int); m[u] = np.arange(len(u)); return u, m[F]
fc = HV[HF].mean(1); deep = np.zeros(len(HF), bool)
for sd in 'lr': deep |= (np.linalg.norm(fc - J['eye_' + sd], axis=1) < .03) & (fc[:, 1] > J['eye_' + sd][1] + (.004 if WHO == 'vera' or own('EVEN_EYES') else -.0065)) # sockets behind the balls are never seen
_h0 = np.load(D + 'head_src.npz'); _hh = np.unique(s['hairfull_F']); _hd = cKDTree(_h0['v'][_hh]).query(fc)[0]; _sd = cKDTree(_h0['v'][np.setdiff1d(np.unique(_h0['f']), _hh)]).query(fc)[0]; bald = ~fi & (_hd < (.05 if WHO == 'vera' else .025)) & (_sd > .030) & (fc[:, 2] > 1.55) & (not own('CURLS')) & (not own('TWISTS')) # scalp far under the hair
eyef = np.min([np.linalg.norm(fc - J['eye_' + sd], axis=1) for sd in 'lr'], 0) < .03 if WHO == 'vera' or own('EVEN_EYES') else np.zeros(len(HF), bool) # the flesh in the corners of the eyes is pink, not the dark of a mouth
for nm, sel in (('skin', ~fi & ~bald), ('mouth', fi & ~deep & ~eyef)) + ((('gum', fi & ~deep & eyef),) if WHO == 'vera' or own('EVEN_EYES') else ()):
    u, F2 = cutq(HF[sel]); add(nm, HV[u], F2, HU[sel], HW[u], {k: x[u] for k, x in HM.items()} if nm == 'skin' else {k: x[u] for k, x in HM.items() if k.endswith('_L') or k.startswith(('blink', 'half'))}, uv1=hs['uvp'][u] / 1168)
# --- eyes
RE = float(pr['RE']); one = lambda n, k: np.eye(len(names))[[ni[k]] * n]
def ringmesh(prof, seg=24 if HI else 16):
    P = [np.r_[0, -prof[0][1], 0]]; F = []
    for r, y in prof[1:]: a = np.arange(seg) / seg * 2 * np.pi; P += list(np.stack([np.cos(a) * r, np.full(seg, -y), np.sin(a) * r], 1))
    for i in range(seg): F.append([0, 1 + (i + 1) % seg, 1 + i][::-1] if False else [0, 1 + i, 1 + (i + 1) % seg])
    for k in range(len(prof) - 2):
        o, q = 1 + k * seg, 1 + (k + 1) * seg
        for i in range(seg): j = (i + 1) % seg; F += [[o + i, q + i, q + j], [o + i, q + j, o + j]]
    return np.array(P), np.array(F)
RI = own('IRIS', .0064); yl = np.sqrt(RE ** 2 - RI ** 2)
iris = [(0, yl - .0011)] + [(RI * t, yl - .0011 + .0007 * t ** 2) for t in (.33, .6, .85, 1.0)] + [(RE * np.sin(a), RE * np.cos(a)) for a in np.linspace(np.arcsin(RI / RE) + .01, 2.0, 12)]
RC = .0085 * RI / .0064; yc = yl - np.sqrt(RC ** 2 - RI ** 2)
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
    def way(f, k, zero): # how something that rides on the lid edge changes with shape k; for the half-way shapes: what is missing there once the straight way has been gone
        if not k.startswith('half'): return f(R0 + HM[k][r]) - zero
        h = .5 * own('LIDS'); bk = HM['blink' + k[4:]][r]; return f(R0 + h * bk + HM[k][r]) - zero - h * (f(R0 + bk) - zero)
    for k in HM: OM[k].append(way(lambda R: bands(R, (.0012, .0028, .0050), .00012), k, B0)); WM[k].append(way(lambda R: bands(R, (.0004, .0008), .00035), k, B1))
    # lashes: curved tapered hairs rooted on the margin, turning with the lid as it closes
    gap0 = np.ptp(zl)
    for up, cnt in ((True, 110), (False, 46)) if HI else ((True, 45), (False, 0)):
        ok = [t for t in rg.random(4000) if (lambda q: (up_[q % n] > .12) if up else (up_[q % n] < -.15))(np.searchsorted(par_t, t) - 1)][:cnt]
        for t in ok:
            i = min(np.searchsorted(par_t, t, side='right') - 1, n - 1); f = (t - par_t[i]) / max(par_t[i + 1] - par_t[i], 1e-9); j = (i + 1) % n; ln = (.0068 if up else .0042) * rg.uniform(.65, 1.1); wob = rg.normal(size=3) * [.16, .10, .10]; wid = rg.uniform(.00005, .00009) * own('LASH', 1)
            def hair(R):
                root = R[i] * (1 - f) + R[j] * f; cen = R.mean(0); side = np.array([(root[0] - cen[0]) / .015, 0, 0]); op = np.clip(np.ptp(R[:, 2]) / gap0, 0, 1.3); lift = (.55 * op - .55) if up else -.45
                d = np.array([0, -1., 0]) + side * .55 + [0, 0, lift] + wob; d /= np.linalg.norm(d); curl = np.array([0, 0, .55 if up else -.2]); p = [root + d * ln * s_ + curl * ln * s_ * s_ * .8 for s_ in (0, .5, 1)]; wv = np.cross(d, [0, -.3, 1.]); wv /= np.linalg.norm(wv)
                return np.array([p[0] + wv * wid, p[0] - wv * wid, p[1] + wv * wid * .7, p[1] - wv * wid * .7, p[2]])
            h0 = hair(R0); LP.append(h0); LF += [[no, no + 1, no + 2], [no + 1, no + 3, no + 2], [no + 2, no + 3, no + 4]]; no += 5
            for k in HM: LM[k].append(way(hair, k, h0))
eyeM = [k for k in HM if k.endswith('_U') or k.startswith(('blink', 'half'))]; z = lambda F: np.zeros((len(F), 3, 2)); cat = np.concatenate
LF, OF, WF = np.array(LF), np.array(OF), np.array(WF)
add('lash', cat(LP), LF, z(LF), one(no, 'head'), {k: cat(LM[k]) for k in eyeM}, N=np.tile([0, -1., 0], (no, 1)))
add('lidshade', cat(OP), OF, z(OF), cat(OW), {k: cat(OM[k]) for k in eyeM}, color=cat(OC)[:, None]); add('wet', cat(WP), WF, z(WF), cat(WW), {k: cat(WM[k]) for k in eyeM})
# --- hair lies closer to the skull than the source sculpt has it
def settle(P):
    if own('CURLS') or own('COMBED'): return P # these locks are the skull's own
    c = np.array([0, .02, 1.655]); r = P - c; n = np.linalg.norm(r, axis=1, keepdims=True); d = st_skin.query(P)[0][:, None]; k = np.clip((d - .002) / .018, 0, 1); return P - r / n * (.0015 if WHO == 'vera' else own('HAIR_IN', .0060)) * k * k * (3 - 2 * k)
_h = np.load(D + 'head_src.npz'); st_skin = cKDTree(_h['v'][np.setdiff1d(np.unique(_h['f']), np.unique(s['hairfull_F']))])
# --- hair follows the skull; the nape moves a little with the neck
hk = 'hair' if HI else 'hairlo'
def soft_hair(P, F): # light runs over hair as over one soft body: every sharp strand of the scan catching the lamp by itself looked like bark
    if not own('HAIR_SOFT'): return None
    N = normals(P, F); r = P - [0, .02, 1.655]; r /= np.linalg.norm(r, axis=1, keepdims=True); d, j = cKDTree(P).query(P, 40); n = N[j] * np.sign((N[j] * r[:, None]).sum(2, keepdims=True)); n = n.mean(1) + .35 * r; n /= np.linalg.norm(n, axis=1, keepdims=True); N = N * np.sign((N * r).sum(1, keepdims=True) + 1e-9); n = N * (1 - own('HAIR_SOFT')) + n * own('HAIR_SOFT'); return n / np.linalg.norm(n, axis=1, keepdims=True)
if own('COMBED'): s = dict(s) | dict(np.load(D + 'comb_mesh.npz')) # combed.py
if WHO != 'vera': hv = settle(s[hk + '_V']); d, j = cKDTree(HV).query(hv, 4); hw = HW[j].mean(1); lowh = np.clip((1.60 - hv[:, 2]) / .06, 0, 1)[:, None]; hw = one(len(hv), 'head') * (1 - lowh) + hw * lowh; hF_, hU_ = s[hk + '_F'], s[hk + '_U']
if own('BY_FORM'): # hair that runs into the skin would show through it in specks: over the forehead it goes, at the temples it is lifted onto the skin
    o_ = HF[~fi]; sk_ = trimesh.Trimesh(HV, o_, process=False); z_ = np.nonzero((hv[:, 1] < -.01) & (hv[:, 2] < 1.735))[0]; p_, d_, t_ = trimesh.proximity.closest_point(sk_, hv[z_]); n_ = sk_.face_normals[t_]; sd = np.full(len(hv), 1.); sd[z_] = ((hv[z_] - p_) * n_).sum(1); fore = (np.abs(hv[:, 0]) < .052) & (hv[:, 1] < -.05); gone = ((sd < .0016) & fore)[hF_].any(1); side_ = ~fore[z_] & (sd[z_] < .0014) & (sd[z_] > -.008); hv = hv.copy(); hv[z_[side_]] += n_[side_] * (.0014 - sd[z_[side_]])[:, None]; hF_, hU_ = hF_[~gone], hU_[~gone]; print('hair scraps off the forehead', gone.sum(), 'lifted', side_.sum())
    import scipy.sparse.csgraph as cg; e_ = np.r_[hF_[:, [0, 1]], hF_[:, [1, 2]]]; lb = cg.connected_components(sp.coo_matrix((np.ones(len(e_)), (e_[:, 0], e_[:, 1])), (len(hv), len(hv))), directed=False)[1][hF_[:, 0]]; n_ = np.bincount(lb); ok_ = n_[lb] > 60; hF_, hU_ = hF_[ok_], hU_[ok_]
if WHO != 'vera': add('hair', hv, hF_, hU_, hw, N=soft_hair(hv, hF_))
# --- clothes
def full(P, Wx): # her middle and upper arms, rounder than the scan: shirt and t-shirt alike
    if WHO != 'vera': return P
    z = P[:, 2]; t = np.clip((1.40 - z) / .16, 0, 1) * np.clip((z - .72) / .12, 0, 1); t = t * t * (3 - 2 * t); arm = sum(Wx[:, ni[k]] for k in names if k.split('_')[0] in ('upperarm', 'lowerarm')); k = (t * (1 - np.clip(arm * 1.6, 0, 1)))[:, None]; low = np.exp(-((z - 1.06) / .15) ** 2)[:, None]
    f = P[:, 1:2] < 0; O = P + (np.c_[P[:, 0], np.zeros(len(P)), np.zeros(len(P))] * own('ROUND', 1) ** 2 * (.07 + .05 * low) + np.c_[np.zeros(len(P)), P[:, 1], np.zeros(len(P))] * own('ROUND', 1) * np.where(f, .10 + .16 * low, .04)) * k
    for sd in 'lr':
        a, b = J0['upperarm_' + sd], J0['lowerarm_' + sd]; ax = (b - a) / np.linalg.norm(b - a); w = np.clip(sum(Wx[:, ni[q + sd]] for q in ('upperarm_', 'upperarm_twist_')), 0, 1)[:, None]; r = P - a; O += own('ROUND', 1) ** 2 * w * .06 * (r - (r @ ax)[:, None] * ax)
    return O
def patched(P, F, U): # little holes that the scan left at the collar are closed, each in the plain color beside it
    key, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); rep = np.zeros(len(key), int); rep[inv] = np.arange(len(P)); D_ = [(inv[f[a]], inv[f[(a + 1) % 3]], U[i, a]) for i, f in enumerate(F) for a in range(3)]; has = {(a, b) for a, b, _ in D_}; nx = {a: (b, u) for a, b, u in D_ if (b, a) not in has and a != b}; Fn, Un, seen, holes = [], [], set(), 0
    for a in list(nx):
        way = [a]
        while way[-1] in nx and len(way) < 16 and way[-1] not in seen:
            b = nx[way[-1]][0]
            if b == a: break
            way.append(b)
        if way[-1] in nx and nx[way[-1]][0] == a and 3 <= len(way) <= 14 and key[way][:, 2].mean() > 1.25 and not seen & set(way):
            holes += 1; seen |= set(way); m = key[way].mean(0); way = way[::-1]
            for i in range(1, len(way) - 1): Fn.append([rep[way[0]], rep[way[i]], rep[way[i + 1]]]); Un.append([nx[a][1]] * 3)
    print('holes closed', holes); return (np.r_[F, Fn], np.concatenate([U, Un])) if holes else (F, U)
for nm, it in (('cloth', 14), ('legs', 10)):
    kq = nm + ('' if HI else 'lo'); P, F = s[kq + '_V'], s[kq + '_F']; Wc = tomain(transfer(P, F, it), bn, P)
    if WHO == 'vera' and nm == 'cloth': # below the chest the shirt bends in one wide curve, at any height as one piece: hem and flaps never tear, nor throw jagged shadows. Only the trousers go with the legs
        def off_(sd): # metres from the middle line of the arm
            best = np.full(len(P), 9.)
            for a_, b_ in ((J0['upperarm_' + sd], J0['lowerarm_' + sd]), (J0['lowerarm_' + sd], J0['hand_' + sd])): t = np.clip(((P - a_) @ (b_ - a_)) / ((b_ - a_) @ (b_ - a_)), 0, 1)[:, None]; best = np.minimum(best, np.linalg.norm(P - a_ - t * (b_ - a_), axis=1))
            return best
        side_ = np.clip((np.minimum(off_('l'), off_('r')) - .088) / .014, 0, 1) * np.clip((1.315 - P[:, 2]) / .07, 0, 1); ar_ = [ni[k] for k in names if k.split('_')[0] in ('upperarm', 'lowerarm', 'hand')]; lost = Wc[:, ar_].sum(1) * side_; Wc[:, ar_] *= (1 - side_)[:, None]; Wc[:, ni['spine_03']] += lost # her side does not go along with the sleeve that hung beside it
        im_ = cv2.imread(D + 'scan_Image_0.png')[..., ::-1] / 255.; fc_ = tex(im_, s[kq + '_U'].mean(1)); pl_ = np.unique(F[own('SHIRT')(fc_)]); d_ = cKDTree(P[pl_]).query(P)[0]; own_ = np.maximum(np.clip((.055 - d_) / .03, 0, 1), np.clip((P[:, 2] - .95) / .04, 0, 1)); own_ = own_ * own_ * (3 - 2 * own_)
        on_ = ((1 - np.clip(sum(Wc[:, ni[k]] for k in names if k.split('_')[0] in ('upperarm', 'lowerarm', 'clavicle')) * 4, 0, 1)) * np.clip((1.27 - P[:, 2]) / .12, 0, 1))[:, None]; H_ = np.zeros_like(Wc); z_ = np.array([.93, 1.05, 1.14, 1.27]); bn_ = ('pelvis', 'spine_01', 'spine_02', 'spine_03')
        for i_, k in enumerate(bn_): H_[:, ni[k]] = np.interp(P[:, 2], z_, np.eye(4)[i_])
        k_ = on_ * own_[:, None]; Wc = Wc * (1 - k_) + H_ * k_; Wc /= Wc.sum(1, keepdims=True)
        ed_ = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); A_ = sp.coo_matrix((np.ones(2 * len(ed_)), (np.r_[ed_[:, 0], ed_[:, 1]], np.r_[ed_[:, 1], ed_[:, 0]])), (len(P), len(P))).tocsr(); dg_ = 1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1); ce, cn_c = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0, return_counts=True); fx_ = np.zeros(len(P), bool); fx_[np.unique(ce[cn_c == 1])] = True; hem = cKDTree(P[fx_]).query(P)[0]; sf_ = on_ * np.clip((hem - .006) / .03, 0, 1)[:, None] * np.clip((P[:, 2] - .99) / .07, 0, 1)[:, None] * HI # not the hem, nor the few points of the low set
        for _ in range(12): P = P + sf_ * (.55 * (sp.diags(dg_) @ A_ @ P - P)); P = P + sf_ * (-.45 * (sp.diags(dg_) @ A_ @ P - P)) # flat facets of the scan catch the lamp one by one; the folds stay in the normal map
    UV_ = s[kq + '_U']
    if nm == 'cloth' and own('PATCH'): F, UV_ = patched(P, F, UV_)
    P = full(P, Wc); sh_ = __import__('overshirt').shade(P, normals(P, F), [(s['clothfull_V'], s['clothfull_F'])])[:, None] if own('OLIVE') else None; add(nm, P, F, UV_, Wc, color=sh_)
    if nm == 'cloth': cloth_, cw_ = (true_size(P, Wc), F), (P, Wc)
if WHO == 'vera' or own('BY_FORM'): # neck and shoulders stay inside collar and T-shirt
    sk = next(p for p in parts if p['name'] == 'skin'); P = sk['P'] / ALL; ix = np.nonzero(P[:, 2] < 1.535)[0]; O = np.c_[np.zeros(len(ix)), np.full(len(ix), .02), P[ix, 2]]; v_ = P[ix] - O; r_ = np.linalg.norm(v_, axis=1); lo_, ry, _ = trimesh.Trimesh(*cloth_, process=False).ray.intersects_location(O, v_ / r_[:, None], multiple_hits=True); R_ = np.full(len(ix), 9.); np.minimum.at(R_, ry, np.linalg.norm(lo_ - O[ry], axis=1)); k = np.minimum(1, (R_ - .005) / r_); sk['P'][ix] = (O + v_ * k[:, None]) * ALL; print('neck held inside the collar', (k < 1).sum())
# --- a knitted neckband closes the t-shirt's cut edge; its line is a smooth curve through the opening
P_, F0_ = s['cloth_V'], s['cloth_F']; e_ = np.sort(np.r_[F0_[:, [0, 1]], F0_[:, [1, 2]], F0_[:, [2, 0]]], 1); ue_, cn_ = np.unique(e_, axis=0, return_counts=True); bp = P_[np.unique(ue_[cn_ == 1])]; bp = bp[(bp[:, 2] > own('NECKLINE', (1.43, .022))[0]) & (np.abs(bp[:, 0]) < .09)] if WHO != 'vera' else bp[(bp[:, 2] > 1.42) & (bp[:, 2] < 1.495) & (np.abs(bp[:, 0]) < .095) & (bp[:, 1] < .03)]; cy_ = own('NECKLINE', (1.43, .022))[1]; bp = bp[own('NECK_EDGE', lambda p: p[:, 2] > 0)(bp)]; an = np.arctan2(bp[:, 0], -(bp[:, 1] - cy_)); fr_ = np.abs(an) < 1.75
Ba = lambda a: np.stack([np.ones_like(a), np.cos(a), np.cos(2 * a), np.sin(a), np.cos(3 * a)], 1); rr_ = np.hypot(bp[:, 0], bp[:, 1] - cy_); fit_ = lambda y: np.linalg.lstsq(np.r_[Ba(an[fr_]), .15 * np.eye(5)], np.r_[y[fr_] - y[fr_].mean(), np.zeros(5)], rcond=None)[0]; cr, cz_ = fit_(rr_), fit_(bp[:, 2]); cr, cz_ = (cr * [1, 1, .3, 0, 0], cz_ * [1, 1, .3, 0, 0]) if own('TWISTS') else (cr, cz_); m1, m2_ = rr_[fr_].mean(), bp[fr_, 2].mean()
na, nb_ = (64, 8) if HI else (28, 5); ta = np.linspace(-own('BAND', 1.9), own('BAND', 1.9), na); R_c, Z_c = m1 + Ba(ta) @ cr + (.0150 if own('TWISTS') else .0015), m2_ + Ba(ta) @ cz_ - (.006 if own('TWISTS') else 0); NP, NU = [], []
for i, a in enumerate(ta):
    o_ = np.array([np.sin(a), -np.cos(a), 0]); up__ = np.array([0, 0, 1.]) * .93 - o_ * .37
    for j in range(nb_ + 1): b = j / nb_ * 2 * np.pi; NP.append(np.array([0, cy_, 0]) + o_ * R_c[i] + [0, 0, Z_c[i] + .002] + o_ * np.cos(b) * .0030 + up__ * np.sin(b) * .0085); NU.append([i / na * 40, j / nb_ * 1.0])
NF = np.array([t for i in range(na - 1) for j in range(nb_) for t in ((i * (nb_ + 1) + j, i * (nb_ + 1) + j + 1, (i + 1) * (nb_ + 1) + j + 1), (i * (nb_ + 1) + j, (i + 1) * (nb_ + 1) + j + 1, (i + 1) * (nb_ + 1) + j))]); NP, NU = np.array(NP), np.array(NU); Nn = normals(NP, NF); out_ = (Nn[(na // 2) * (nb_ + 1)] @ [0, -1, 0]) > 0; NF = NF if out_ else NF[:, ::-1]; add('neckband', NP, NF, NU[NF], tomain(transfer(NP, NF, 4), bn, NP)); print('   neckband r', m1, 'z', m2_)
if own('OLIVE'): # scraps of the T-shirt's cut edge that stand up inside the knitted band
    cl_ = next(p for p in parts if p['name'] == 'cloth'); nb_t = next(p for p in parts if p['name'] == 'neckband')['P']; q_ = cl_['P'][cl_['F']].mean(1); d_, k_ = cKDTree(nb_t).query(q_); im_ = cv2.imread(TEX + 'cloth_color_high.webp')[..., ::-1] / 255.; c_ = tex(im_, 1 - (1 - cl_['U'][cl_['F']].mean(1))); r_ = lambda P: np.hypot(P[:, 0], P[:, 1] - cy_)
    scrap = (((d_ < .022) & (c_[:, 2] > c_[:, 0]) & (r_(q_) < r_(nb_t)[k_] + .001)) | ((d_ < .032) & (r_(q_) < r_(nb_t)[k_] - .0005) & (np.abs(np.arctan2(q_[:, 0], cy_ - q_[:, 1])) < 2.2))) & (q_[:, 2] > nb_t[k_, 2] - .004); print('scraps inside the band', scrap.sum()); cl_['F'] = cl_['F'][~scrap]
    import scipy.sparse.csgraph as cg; wl = np.unique(np.round(cl_['P'], 5), axis=0, return_inverse=True)[1].ravel(); wf = wl[cl_['F']]; lb = cg.connected_components(sp.coo_matrix((np.ones(2 * len(wf)), (np.r_[wf[:, 0], wf[:, 1]], np.r_[wf[:, 1], wf[:, 2]])), (wl.max() + 1,) * 2), directed=False)[1][wf[:, 0]]; crumb = np.bincount(lb)[lb] < 150; hd_ = next(p for p in parts if p['name'] == 'skin'); q_ = cl_['P'][cl_['F']].mean(1); ne = (q_[:, 2] > nb_t[:, 2].min()) & (np.abs(q_[:, 0]) < .075) & (q_[:, 1] < .02); ix = np.nonzero(ne)[0]; tm_ = trimesh.Trimesh(hd_['P'], hd_['F'], process=False); p_, dd, tt = trimesh.proximity.closest_point(tm_, q_[ix]); inn_ = np.zeros(len(q_), bool); inn_[ix] = (((q_[ix] - p_) * tm_.face_normals[tt]).sum(1) < .0035) & (dd < .02); print('scraps, crumbs', crumb.sum(), 'at the neck', inn_.sum()); cl_['F'] = cl_['F'][~(crumb | inn_)]
    # and a strip of T-shirt hangs from the band behind the picture's own, so that no chink shows the inside of the shirt
    bd = next(p for p in parts if p['name'] == 'neckband'); cen = NP.reshape(na, nb_ + 1, 3)[:, :-1].mean(1); wb = tomain(transfer(cen, np.array([[i, i + 1, i + 2] for i in range(na - 2)]), 1), bn, cen); o2 = np.c_[cen[:, 0], cen[:, 1] - cy_, np.zeros(na)]; o2 /= np.linalg.norm(o2, axis=1, keepdims=True); rows = np.concatenate([cen - o2 * .0010, cen + o2 * .0015 - [0, 0, .014], cen + o2 * .006 - [0, 0, .030]]); g_ = np.array([t for r in range(2) for i in range(na - 1) for t in ((r * na + i, r * na + na + i, r * na + na + i + 1), (r * na + i, r * na + na + i + 1, r * na + i + 1))]); Wr = np.tile(wb, (3, 1)); Pr = true_size(rows, Wr) * ALL; Nr = np.tile(o2, (3, 1)); n0 = len(bd['P'])
    bd['P'], bd['F'], bd['U'], bd['N'], bd['W'] = np.r_[bd['P'], Pr], np.r_[bd['F'], g_ + n0], np.r_[bd['U'], np.c_[np.tile(np.arange(na) / na * 40, 3), np.repeat([0, .3, .6], na)]], np.r_[bd['N'], Nr], np.r_[bd['W'], Wr]
    sk = next(p for p in parts if p['name'] == 'skin'); q_ = sk['P'][sk['F']].mean(1); az_ = np.arctan2(q_[:, 0], cy_ - q_[:, 1]); rg_ = Pr[:na]; lowz = np.interp(az_, np.arctan2(rg_[:, 0], cy_ - rg_[:, 1]), rg_[:, 2]); under = (np.abs(az_) < 1.1) & (q_[:, 2] < lowz - .012); print('scraps of chest under the T-shirt', under.sum()); sk['F'] = sk['F'][~under] # nobody sees the chest: where shirt and band leave a chink it was a sliver of skin
if own('TWISTS'): # the skin stays inside the band, all along it
    nb2 = next(p for p in parts if p['name'] == 'neckband')['P'] / ALL; nb2 = nb2[:na * (nb_ + 1)].reshape(na, nb_ + 1, 3) if len(nb2) == na * (nb_ + 1) else None
    if nb2 is None: print('band not in order')
    else:
        c2_ = nb2[:, :-1].mean(1); y0_ = .02; ab_ = np.arctan2(c2_[:, 0], y0_ - c2_[:, 1]); od_ = np.argsort(ab_); rb_ = np.hypot(c2_[:, 0], c2_[:, 1] - y0_)[od_]; zb_ = c2_[od_, 2]; ab_ = ab_[od_]; sk = next(p for p in parts if p['name'] == 'skin'); P = sk['P'] / ALL; an_ = np.arctan2(P[:, 0], y0_ - P[:, 1]); r0_ = np.hypot(P[:, 0], P[:, 1] - y0_) + 1e-9; in_ = (P[:, 2] < 1.53) & (an_ > ab_[0]) & (an_ < ab_[-1])
        w2 = np.clip((np.interp(an_, ab_, zb_) + .020 - P[:, 2]) / .014, 0, 1); w2 = w2 * w2 * (3 - 2 * w2) * in_; k2 = 1 - w2 * (1 - np.minimum(1, (np.interp(an_, ab_, rb_) - .006) / r0_)); sk['P'][:, 0] = P[:, 0] * k2 * ALL; sk['P'][:, 1] = (y0_ + (P[:, 1] - y0_) * k2) * ALL; far = (r0_ > .080) & (np.abs(an_) > .8) & (P[:, 2] < 1.52); sk['P'][far, 2] -= .030 * ALL; print('skin kept inside the band', (k2 < .9999).sum(), 'by at most mm', ((1 - k2) * r0_).max() * 1e3)
# --- forearms and hands: hm08 topology carrying the detailed hand's form; the left is the right, mirrored onto the left arm's joints
def basis(a, b): a = a / np.linalg.norm(a); b = b - a * (a @ b); b /= np.linalg.norm(b); return np.stack([a, b, np.cross(a, b)], 1)
FULL = own('HAND_FULL', 1.) # soft hands: fingers and palm a little thicker than the scan's
def frames(j, m):
    fwd = (j('index_01') + j('middle_01') + j('ring_01')) / 3 - j('hand'); rad = j('index_01') - j('pinky_01'); q = basis(fwd, rad); back = np.cross(q[:, 0], q[:, 1]) * m; out = {}
    for n in ('lowerarm', 'hand') + tuple(f'{d_}_0{i}' for d_ in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)):
        nx = 'hand' if n == 'lowerarm' else 'middle_01' if n == 'hand' else n[:-1] + str(int(n[-1]) + 1); a = j(nx) - j(n); out[n] = (j(n), basis(a, back if not n.startswith('thumb') else back + .9 * rad / np.linalg.norm(rad)), np.linalg.norm(a))
    return out
hf_ = np.load(D + 'handfit.npz'); JH = {n[:-2]: p for n, p in zip(hf_['bones'], hf_['JH'])}; JH.update({f'{d}_04': hf_['tips'][i] for i, d in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky'))}); hw0 = np.load(D + 'hands_w.npz')['W']; hn = [n for n in hf_['bones']]
for sd, mx in (('r', 1), ('l', -1)):
    fl = np.array([mx, 1, 1.]); A_ = frames(lambda n: np.array(JH[n]) * fl, mx); B_ = frames(lambda n: np.array(J[f'{n}_{sd}']), mx); M_, t_ = [], []
    for n in hn:
        k = 'lowerarm' if n.startswith('lowerarm') else n[:-2]; c0, b0_, l0 = A_[k]; c1, b1, l1 = B_[k]; m_ = b1 @ np.diag([l1 / l0, FULL, FULL]) @ b0_.T; M_.append(m_); t_.append(c1 - m_ @ c0)
    Z_ = hf_['Z'] * fl; Pn = np.einsum('ij,jkl,il->ik', hw0, np.stack(M_), Z_) + hw0 @ np.stack(t_); F_ = hf_['F'] if mx > 0 else hf_['F'][:, ::-1]; Uh = np.load(D + 'hands_uv.npy'); Uh = Uh if mx > 0 else Uh[:, ::-1]
    ax = J['hand_' + sd] - J['lowerarm_' + sd]; tt = ((Pn - J['lowerarm_' + sd]) @ ax) / (ax @ ax); sel = tt[F_].min(1) > .24; WW_ = np.zeros((len(Pn), len(names)))
    for i, n in enumerate(hn): WW_[:, ni[n[:-1] + sd]] += hw0[:, i]
    # carry the forearm on past the elbow inside the sleeve, so an open cuff never shows an end
    Fs, Us = F_[sel], Uh[sel]; ed = np.r_[Fs[:, [0, 1]], Fs[:, [1, 2]], Fs[:, [2, 0]]]; eu = np.r_[Us[:, [0, 1]], Us[:, [1, 2]], Us[:, [2, 0]]]; ky = {(a, b) for a, b in ed}; bd = [(i, a, b) for i, (a, b) in enumerate(ed) if (b, a) not in ky and tt[a] < .5]; ln = np.linalg.norm(ax); axn = ax / ln; prev = {v_: v_ for _, a, b in bd for v_ in (a, b)}; base_i = dict(prev)
    for st in range(5):
        cur = {}
        for v_ in prev:
            p_ = Pn[base_i[v_]]; c_ = J['lowerarm_' + sd] + axn * ((p_ - J['lowerarm_' + sd]) @ axn); q_ = c_ + (p_ - c_) * (1 + .02 * st) - axn * .026 * (st + 1); cur[v_] = len(Pn); Pn = np.vstack([Pn, q_]); w_ = np.zeros(len(names)); k_ = np.clip((st - .3) / 3.2, 0, 1); w_[ni['upperarm_twist_' + sd]] = k_; w_[ni['lowerarm_' + sd]] = 1 - k_; WW_ = np.vstack([WW_, w_])
        for i, a, b in bd: Fs = np.vstack([Fs, [prev[b], prev[a], cur[a]], [prev[b], cur[a], cur[b]]]); ua, ub = eu[i]; Us = np.concatenate([Us, [[ub, ua, ua], [ub, ua, ub]]])
        prev = cur
    add('hands', Pn, Fs, Us, WW_)
_w = np.load(D + 'wrap.npz')['Lt']; LIP = (_w[13] - [.0041, -.1261, 1.5723]) if WHO == 'vera' else np.zeros(3) # where the lips are from Ray's
# --- teeth, gums and tongue sit 5 mm behind the lips; the lower row rides on the jaw
import teeth as tt_
from mh import Proxy
used = np.load(D + 'wrap.npz')['used']; near_chin = used[np.argsort(np.linalg.norm(pr['V'][used] - np.array(own('CHIN', [.003, -.125, 1.545])) - LIP, axis=1))[:40]]; ytip, bite = np.array(own('BITE', (-.1215 + LIP[1], 1.5697))) + own('BITE_MOVE', (0, 0)) + (0 if HI else .0020, 0)
def jawd(P, low):
    out = {}
    for k in NAMES[1:]: jaw = pr['D'][NAMES.index(k)][near_chin].mean(0); mv = np.zeros_like(P); mv[low] = [jaw[0] * .4, max(-.003, jaw[1] * .5), min(0, jaw[2]) * own('JAW', 1)]; out[k + '_L'] = mv
    return out
at_ = lambda ry, back=0: np.array([own('MOUTH_X', .0035) + LIP[0], ytip + back + ry, LIP[2]])
lo_z, lo_y = own('LOWER_AT', (-.0028, .0036)); (U1, UF, UC, UU1), (L1, LF2, LC, LU1) = tt_.row(*tt_.UPPER, own('ARCH', .0285), .044, bite, 1, HI, 3, own('GAP', 0)), tt_.row(*tt_.LOWER, own('ARCH', .0285) - .0023, .0405, bite + lo_z, -1, HI, 4); U1, L1 = U1 + at_(.044), L1 + at_(.0405, lo_y); TP, TF, TC, TU = np.r_[U1, L1], np.r_[UF, LF2 + len(U1)], np.r_[UC, LC], np.r_[UU1, LU1]; add('teeth', TP, TF, TU[TF], one(len(TP), 'head'), jawd(TP, np.arange(len(TP)) >= len(U1)), color=TC[:, None])
(G1, GF), (G2, GF2) = tt_.gum(*tt_.UPPER, own('ARCH', .0285), .044, bite, 1, HI, 3, own('GAP', 0)), tt_.gum(*tt_.LOWER, own('ARCH', .0285) - .0023, .0405, bite + lo_z, -1, HI, 4); G1, G2 = G1 + at_(.044), G2 + at_(.0405, lo_y); GP, GFa = np.r_[G1, G2], np.r_[GF, GF2 + len(G1)]; add('gum', GP, GFa, z(GFa), one(len(GP), 'head'), jawd(GP, np.arange(len(GP)) >= len(G1)), color=np.ones((len(GP), 1)))
V0 = np.load(D + 'mhface.npz')['V']; p = Proxy('tongue/tongue01', 'tongue01'); q = p.fit(np.stack([V0[:, 0], V0[:, 2], -V0[:, 1]], 1) * 10); P = np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1) * .1; P = (P - [0, P[:, 1].min(), P[:, 2].max()]) * [.9, .9, .8] + [own('MOUTH_X', .0035) + LIP[0], ytip + .0160, bite - .0060 + LIP[2]]; F = tri(p.f); add('tongue', P, F, p.uv[tri(p.fuv)], one(len(P), 'head'), jawd(P, np.ones(len(P), bool)))
for p in parts[-3:]: p['lip'] = tt_.lips(p, *(next(q for q in parts if q['name'] == n) for n in ('teeth', 'skin', 'mouth')))
if WHO != "vera": c = np.load(D + "cards.npz"); cF = c['F'] if HI else c['F'][(np.arange(len(c['F'])) // own('CARD_TRIS', 6)) % 3 == 0]; add('haircard', settle(c['V']), cF, c['U'][cF], one(len(c['V']), 'head'), color=c['C'][:, None], N=c['N'])
if own('TWISTS'): # rope twists, hung on the finished head over the finished shirt, at true size: twists.py
    import longhair as lh, twists as tw
    hd_ = true_size(HV, HW); out_f = HF[~fi]; solid = lh.Solid([cloth_, (hd_, out_f)], (-.33, -.24, 1.12), (.33, .27, 1.80)); top_ = tw.scalp_of(hd_); st_ = out_f[top_[out_f].all(1)]; w_ = np.random.default_rng(1).dirichlet([1, 1, 1], (len(st_), 6)); g_ = tw.grow(solid, np.einsum('nkj,njx->nkx', w_, hd_[st_]).reshape(-1, 3), HI)
    def hang(P):
        w, O = lh.weights(P, J0), np.zeros((len(P), len(names))); O[:, [ni['head'], ni['neck_01'], ni['spine_03']]] = w; d, j = cKDTree(cloth_[0]).query(P, 40); k = np.exp(-(d / .022) ** 2) + 1e-9; near = np.concatenate([(cw_[1][j[a_:a_ + 4000]] * k[a_:a_ + 4000, :, None]).sum(1) for a_ in range(0, len(P), 4000)]) / k.sum(1)[:, None]
        on = np.clip((.075 - d[:, 0]) / .045, 0, 1) * np.clip((1.56 - P[:, 2]) / .05, 0, 1); on = (on * on * (3 - 2 * on))[:, None]; h_ = O[:, ni['head']][:, None] * .4; return O * (1 - on) + on * (h_ * np.eye(len(names))[ni['head']] + near * (1 - h_))
    add('hair', g_['V'], g_['F'], g_['U'][g_['F']], hang(g_['Z']), sized=True, color=g_['C'][:, None], N=g_['N'])
if own('GOLD'): # thin hoops in the lobes, where the scan wore its own, and a chain on the skin
    hd_ = true_size(HV, HW); out_f = HF[~fi]; tm_ = trimesh.Trimesh(hd_, out_f, process=False); GP_, GF_, GW_, no_ = [], [], [], 0
    def tube(L, r, W_, closed=True, k=6 if HI else 4):
        global no_
        n = len(L); T = np.roll(L, -1, 0) - np.roll(L, 1, 0) if closed else np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); ref = np.array([.31, .2, .93]); X_ = np.cross(T, ref); X_ /= np.linalg.norm(X_, axis=1, keepdims=True); Y_ = np.cross(T, X_); a = np.arange(k) / k * 2 * np.pi; R_ = L[:, None] + r * (X_[:, None] * np.cos(a)[None, :, None] + Y_[:, None] * np.sin(a)[None, :, None])
        GP_.append(R_.reshape(-1, 3)); m_ = n if closed else n - 1; GF_.extend([t for i in range(m_) for j in range(k) for t in ((no_ + i * k + j, no_ + (i + 1) % n * k + j, no_ + (i + 1) % n * k + (j + 1) % k), (no_ + i * k + j, no_ + (i + 1) % n * k + (j + 1) % k, no_ + i * k + (j + 1) % k))]); GW_.append(np.repeat(W_, k, 0)); no_ += n * k
    hs2 = np.load(D + 'head_src.npz'); gc_ = tex(cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255., hs2['uv'].mean(1)); gm = hs2['v'][hs2['f']].mean(1); isg = (gc_ @ [.3, .59, .11] > .42) & (gc_[:, 0] - gc_[:, 2] > .16) & (np.abs(gm[:, 0]) > .062) & (gm[:, 2] < 1.62) & (gm[:, 2] > 1.50) & (gm[:, 1] > -.06)
    for sg in (1, -1):
        p_ = J0['head'] + (np.array([[sg * .15, y_, z_] for y_ in np.linspace(-.012, .024, 13) for z_ in np.linspace(1.588, 1.604, 7)]) - J0['head']) * HEADK; lo_, ry_, _ = tm_.ray.intersects_location(p_, np.tile([-sg, 0, 0.], (len(p_), 1)), multiple_hits=False); lobe = lo_[(lo_[:, 0] * sg - 2. * np.abs(lo_[:, 2] - lo_[:, 2].min() - .003)).argmax()]; print('hoop', sg, 'at', lobe.round(4)); R0_ = .0125; a = np.linspace(0, 2 * np.pi, 40 if HI else 18, endpoint=False)
        cen_ = lobe + [sg * .0012, 0, -R0_ + .0022]; tube(cen_ + np.stack([np.zeros_like(a) + sg * .25 * R0_ * np.sin(a) * 0, R0_ * np.sin(a), R0_ * np.cos(a)], 1), .00085, one(len(a), 'head'))
    n = 81 if HI else 33; a = np.linspace(-1.22, 1.22, n); dn = .5 + .5 * np.cos(a); z_ = 1.496 - .036 * dn ** 1.6; O_ = np.stack([np.zeros(n), np.full(n, .02), z_], 1); dr = np.stack([np.sin(a), -np.cos(a), np.zeros(n)], 1); lo_, ry_, _ = tm_.ray.intersects_location(O_, dr, multiple_hits=True); r_ = np.zeros(n); np.maximum.at(r_, ry_, np.linalg.norm(lo_ - O_[ry_], axis=1)); r_ = np.where(r_ > 0, r_, np.median(r_)); r_ = np.array([np.median(np.take(r_, range(i - 3, i + 4), mode='clip')) for i in range(n)]); L_n = O_ + dr * (r_ + .0011)[:, None]; dj, jj_ = cKDTree(hd_[np.unique(out_f)]).query(L_n, 4); Wn = HW[np.unique(out_f)][jj_].mean(1); tube(L_n, .00065, Wn, closed=False)
    p0 = L_n[n // 2] + [0, -.0012, -.0052]; m_ = 16; aa = np.arange(m_) / m_ * 2 * np.pi; disc = np.r_[[p0 + [0, -.0008, 0]], p0 + np.stack([np.cos(aa) * .0042, np.zeros(m_), np.sin(aa) * .0042], 1)]; GP_.append(disc); GF_.extend([(no_, no_ + 1 + i, no_ + 1 + (i + 1) % m_) for i in range(m_)]); GW_.append(np.tile(Wn[n // 2][None], (m_ + 1, 1))); no_ += m_ + 1; print('chain z', L_n[:, 2].min(), L_n[:, 2].max(), 'r', r_.min(), r_.max())
    GF_ = np.array(GF_); add('gold', np.concatenate(GP_), GF_, np.zeros((len(GF_), 3, 2)), np.concatenate(GW_), sized=True)
if WHO == 'vera' and not own('TWISTS'): # long hair hangs from the head and lies on neck and chest; it is laid over the shirt at true size, where both are what they will be
    import longhair as lh
    def hang(P):
        w, O = lh.weights(P, J0), np.zeros((len(P), len(names))); O[:, [ni['head'], ni['neck_01'], ni['spine_03']]] = w
        # what lies on the shirt goes along with that piece of shirt, all but the share the head still has in it
        d, j = cKDTree(cw_[0]).query(P, 40); k = np.exp(-(d / .022) ** 2) + 1e-9; near = (cw_[1][j] * k[..., None]).sum(1) / k.sum(1)[:, None]; on = np.clip((.075 - d[:, 0]) / .045, 0, 1) * np.clip((1.56 - P[:, 2]) / .05, 0, 1); on = (on * on * (3 - 2 * on))[:, None]
        hd_ = O[:, ni['head']][:, None] * .4; return O * (1 - on) + on * (hd_ * np.eye(len(names))[ni['head']] + near * (1 - hd_))
    nk = HF[~fi]; nk = nk[(HV[nk][..., 2].max(1) < 1.56) & (HV[nk][..., 2].min(1) > 1.40) & (np.hypot(HV[nk][..., 0], HV[nk][..., 1] - .02).max(1) < .10)]; body_ = lh.Solid([cloth_, (true_size(HV, HW), nk)], (-.33, -.24, 1.12), (.33, .27, 1.545))
    P, F, U = (s[hk + x] for x in ('_V', '_F', '_U')); w = hang(P); Q_ = true_size(P, w); d_ = body_.at(Q_)[0]; Q2 = body_.over(lh.comb(Q_), .008); print('hair in the shirt', (d_ < 0).sum(), 'deepest mm', -d_.min() * 1e3, 'moved at most mm', np.linalg.norm(Q2 - Q_, axis=1).max() * 1e3)
    long_ = lambda X: np.max([np.linalg.norm(X[F[:, i]] - X[F[:, i - 1]], axis=1) for i in range(3)], 0); torn = (long_(Q2) > .016) & (long_(Q2) > 2.2 * long_(Q_)); print('torn', torn.sum()); lowest = np.array([Q2[j, 2].min() for j in cKDTree(Q2[:, :2]).query_ball_point(Q2[:, :2], .011)]); fray = np.clip(1 - (Q2[:, 2] - lowest) / .075, 0, 1) * np.clip((1.50 - Q2[:, 2]) / .05, 0, 1); nb_ = cKDTree(Q2).query(Q2, 14)[1]; fray = fray[nb_].mean(1) * np.clip((.045 - Q2[:, 1]) / .03, 0, 1) # before the shoulder
    ends_ = fray; fray = fray * np.maximum(np.clip((.60 - body_.at(Q2)[1][:, 2]) / .25, 0, 1), np.clip((1.36 - Q2[:, 2]) / .03, 0, 1)) # what lies on the shoulder keeps its edge
    add('hair', Q2, F[~torn], U[~torn], w, sized=True, color=fray[:, None]) # how far the lock has thinned out into single strands: materials.ts
    # the cards lie on that shell: they go where it went, and those it would have to bend round the collar stay away
    c = np.load(D + 'cards.npz'); P, F, sg_ = c['V'], c['F'], c['K']; w = hang(P); Q_ = true_size(P, w); dd, jj = cKDTree(s[hk + '_V']).query(P, 6); k = np.exp(-(dd / .006) ** 2) + 1e-9; k /= k.sum(1, keepdims=True); Mv = ((Q2 - true_size(s[hk + '_V'], hang(s[hk + '_V'])))[jj] * k[..., None]).sum(1); Q3 = Q_ + Mv
    d_, g_ = body_.at(Q3); Q3 = Q3 + g_ * np.maximum(0, .0115 - d_)[:, None]; ln_ = lambda X: np.linalg.norm(X[F[:, 1]] - X[F[:, 2]], axis=1); size_ = lambda X: np.max([np.linalg.norm(X[F[:, i]] - X[F[:, i - 1]], axis=1) for i in range(3)], 0); bad = np.zeros(sg_.max() + 1, bool); r_ = size_(Q3) / size_(Q_); bad[sg_[F[:, 0]][(r_ > 1.6) | (r_ < .5)]] = True; bad[sg_[np.linalg.norm(Mv, axis=1) > .055]] = True
    for i in range(sg_.max() + 1): q_ = Q3[sg_ == i]; q_ = q_[:len(q_) // 2]; d1 = np.diff(q_, axis=0); d1 /= np.linalg.norm(d1, axis=1, keepdims=True) + 1e-9; bad[i] |= ((d1[1:] * d1[:-1]).sum(1) < .90).any() or (q_[0, 2] < 1.60 and d1[:, 2].max() > -.35) # no kinks, and lengths hang down
   
    ok_ = ~bad[sg_[F[:, 0]]]; ok_ &= HI | (sg_[F[:, 0]] % 3 == 0); print('cards kept', (~bad).sum(), 'of', len(bad)); F = F[ok_]; tp = lh.tips(Q2, s[hk + '_F'][~torn], ends_, body_, np.random.default_rng(21), HI); n_ = len(Q3); PA, UA = np.r_[Q3, tp['V']], np.r_[c['U'], tp['U']]; F = np.r_[F, tp['F'] + n_]; add('haircard', PA, F, UA[F], np.r_[w, hang(tp['V'])], sized=True, color=np.r_[c['C'], tp['C']][:, None], N=np.r_[c['N'], tp['N']])
hh = [p for p in parts if p['name'] == 'hands']; parts = [p for p in parts if p['name'] != 'hands']; o_ = len(hh[0]['P']); parts.append(dict(name='hands', P=np.r_[hh[0]['P'], hh[1]['P']], F=np.r_[hh[0]['F'], hh[1]['F'] + o_], U=np.r_[hh[0]['U'], hh[1]['U']], N=np.r_[hh[0]['N'], hh[1]['N']], W=np.r_[hh[0]['W'], hh[1]['W']], M={}, MN={}, uv1=None, col=None))
J1 = {k: true_size(J0[k][None], np.eye(len(names))[[ni[k]]])[0] * ALL for k in names}; J.update(J1); mv_ = np.array(own('MOVE', (0, 0, 0))); J = {k: J[k] - mv_ for k in names}; [p.update(P=p['P'] - mv_) for p in parts]; print('shoulder joints', J['upperarm_l'][0] - J['upperarm_r'][0])
if WHO and HI: np.savez(D + 'parts.npz', **{f'{p["name"]}_{k}': p[k] for p in parts for k in 'PFUW'}, names=np.array(names), J=np.array([J[k] for k in names]))
from glb import glb
glb(OUT + f'{FILE}_{Q}.glb', parts, names, par, J)
if os.environ.get('CROK_DUMP') and HI: import pickle; pickle.dump(parts, open(D + 'parts.pkl', 'wb')) # for looking at him without the game: look.py
