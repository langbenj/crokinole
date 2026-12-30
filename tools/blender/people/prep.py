"""Eyes and collar: places true 24 mm eyeballs behind the lids, keeps lids on their surface in every expression, tucks the neck into the t-shirt."""
import sys, os, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from mh import load_base
from wrap import D
from who import WHO, own as mine
import scipy.sparse as sp, scipy.sparse.linalg as spl
w, e = np.load(D + 'wrap.npz'), np.load(D + 'expr.npz'); V, Dv, hf = w['V'].copy(), e['D'].copy(), w['hf']
main = w['comp']; mv = np.unique(hf[main]); ov = np.unique(hf[~main]); rim = np.intersect1d(mv, ov)
scan = trimesh.Trimesh(np.load(D + 'head_src.npz')['v'], np.load(D + 'head_src.npz')['f'], process=False)
q = e['q']; R = cv2.Rodrigues(q[:3])[0]; cam = -R.T @ q[3:6]; f = 10.0 * 1000 * 1168 / 2048; L = np.load(D + 'eyes_lm.npz')
RE = mine('EYE', .0130); eyes = {}
uvp = e['uvp']
for s, ir in (('l', L['irisL']), ('r', L['irisR'])):
    d = np.array([(ir[0] - 584) / f, (ir[1] - 584) / f, 1]) @ R; d /= np.linalg.norm(d)
    r = rim[np.linalg.norm(uvp[rim] - ir, axis=1) < 75]; r = r[np.abs(uvp[r][:, 1] - ir[1]) < 45]
    print(s, 'rim', len(r), 'iris px', ir)
    lo, hi = 1.5, 3.2
    base = (V[r] - cam) @ d
    ts = np.linspace(base.min() - .01, base.max() + .03, 400); gap = [np.percentile(np.linalg.norm(V[r] - (cam + d * t), axis=1), 30) - RE for t in ts]
    # deepest... the eye sits so that most of the lid margin just clears it
    t = [t for t, g in zip(ts, gap) if g > .0004]; t = min(x for x in t if x > base.mean()); C = cam + d * t; eyes[s] = C
    print('  centre', C, 'lid margin gap mm', np.percentile(np.linalg.norm(V[r] - C, axis=1) - RE, [0, 25, 50, 100]) * 1e3)
if mine('EVEN_EYES'): # the scan had one eye deeper in than the other: both lie as deep as the two do on the average
    dy = (eyes['l'][1] + eyes['r'][1]) / 2 + mine('EVEN_EYES') - .001
    for s in 'lr': C = eyes[s]; eyes[s] = cam + (C - cam) * (dy - cam[1]) / (C[1] - cam[1]); print(s, 'even', eyes[s])
print('pupil distance mm', (eyes['l'][0] - eyes['r'][0]) * 1e3)
def clear(P, C, m=mine('LID_OUT', .0005), reach=.021):
    """Slides points out of the ball toward the viewer (-y), softly around it, so the lid keeps a margin of skin on the eye."""
    v = P - C; n = np.linalg.norm(v, axis=1); front = (v[:, 1] < .004) & (n < reach); need = np.maximum(0, RE + m - n) * front
    rxz = np.hypot(v[:, 0], v[:, 2]); ysurf = -np.sqrt(np.maximum(0, (RE + m) ** 2 - rxz ** 2)); bad = front & (n < RE + m) & (rxz < RE)
    out = P.copy(); out[bad, 1] = C[1] + ysurf[bad]; return out
lidv = np.concatenate([mv[np.linalg.norm(V[mv] - C, axis=1) < .03] for C in eyes.values()])
def fixall(P):
    Q = P.copy()
    for C in eyes.values(): Q[lidv] = clear(Q[lidv], C)
    return Q
if mine('EVEN_EYES'): # where the ball pushes a lid out the skin beside it comes along: no ditch round the eye. Only in depth, so what the photograph shows stays in its place
    of0 = hf[main]; e0 = np.r_[of0[:, [0, 1]], of0[:, [1, 2]], of0[:, [2, 0]]]; A0 = sp.coo_matrix((np.ones(2 * len(e0)), (np.r_[e0[:, 0], e0[:, 1]], np.r_[e0[:, 1], e0[:, 0]])), (len(V), len(V))).tocsr(); A0.data[:] = 1; A0 = sp.diags(1 / np.maximum(np.asarray(A0.sum(1)).ravel(), 1)) @ A0
    r0 = np.concatenate([rim[(np.linalg.norm(V[rim] - C, axis=1) < .024) & (V[rim, 1] < C[1] + .002)] for C in eyes.values()]); d0 = cKDTree(V[r0][:, [0, 2]]).query(V[:, [0, 2]])[0]; k0 = np.clip((.019 - d0) / .008, 0, 1) * np.clip(d0 / .002, .25, 1) * (V[:, 1] < -.055) * np.isin(np.arange(len(V)), mv)
    for _ in range(14): V = fixall(V); V[:, 1] += .6 * k0 * (A0 @ V[:, 1] - V[:, 1])
V1 = fixall(V)
# close the rim gap: margin vertices sit right on the ball
def seat(P):
    for C in eyes.values():
        r = rim[np.linalg.norm(V[rim] - C, axis=1) < .02]; v = P[r] - C; n = np.linalg.norm(v, axis=1, keepdims=True); tgt = C + v / n * (RE + .0006); near = np.clip(1 - (n - RE - .0006) / .004, 0, 1); P[r] = P[r] * (1 - near) + tgt * near
    return P
V1 = seat(V1)
sock = ov[np.min([np.linalg.norm(V[ov] - C, axis=1) for C in eyes.values()], 0) < .03]; sock = np.setdiff1d(sock, rim)
def under(P): # what lies behind the lids stays behind the ball, or it shows as dark splinters on lid and corner
    if WHO == 'vera' or mine('EVEN_EYES'):
        for C in eyes.values(): v = P[sock] - C; n = np.linalg.norm(v, axis=1, keepdims=True); near = n[:, 0] < .03; P[sock[near]] = C + (v / n * np.minimum(n, RE * .90))[near] + [0, .0012, 0]
    return P
V1 = under(V1)
for i in range(1, 12):
    P = under(seat(fixall(V + Dv[i]))); Dv[i] = P - V1
HALF = np.zeros_like(V1)
if mine('LIDS'): # the photographs open and close his two eyes differently: in every shape both lid lines become the mean of the two sides, and shut lids meet at weight LIDS of the shape (face.ts goes on to 1.5)
    FULL = mine('LIDS'); own_ = np.concatenate([mv, ov]); grid_ = np.linspace(0, 1, 41); eye_ = []
    for s_, C in eyes.items():
        r = rim[(np.linalg.norm(V1[rim] - C, axis=1) < .0215) & (V1[rim, 1] < C[1] - .001)]; m_ = 1 if s_ == 'l' else -1; a_, b_ = r[(V1[r, 0] * m_).argmin()], r[(V1[r, 0] * m_).argmax()]; line_ = lambda q, a=a_, b=b_, m=m_: np.interp(q[:, 0] * m, [V1[a, 0] * m, V1[b, 0] * m], [V1[a, 2], V1[b, 2]])
        mid_ = np.setdiff1d(r, [a_, b_]); hi_ = V1[mid_, 2] > line_(V1[mid_]); nb_ = own_[np.linalg.norm(V1[own_] - C, axis=1) < .026]; eye_.append(dict(C=C, m=m_, a=a_, b=b_, up=mid_[hi_], lo=mid_[~hi_], hi=nb_[V1[nb_, 2] > line_(V1[nb_])], low=nb_[V1[nb_, 2] <= line_(V1[nb_])]))
    V_ = V1.copy() # where a point belongs is always read off the resting face
    along = lambda P, e, ix: np.clip((P[ix, 0] - P[e['a'], 0]) / (P[e['b'], 0] - P[e['a'], 0]), 0, 1)
    def shift(P, e, rimv, dz, skinv): # the skin round a lid goes with its edge, less and less
        rr = np.r_[e['a'], rimv, e['b']]; d, k = cKDTree(V_[rr]).query(V_[skinv], 3); w_ = 1 / (d + 1e-5) ** 2; P[skinv, 2] += (dz[k] * w_).sum(1) / w_.sum(1) * np.exp(-(d[:, 0] / .0065) ** 2)
    def even(P):
        prof = []
        for e in eye_:
            for k in ('up', 'lo'): ix = np.r_[e['a'], e[k], e['b']]; t = along(P, e, ix); o = np.argsort(t); prof.append(np.interp(grid_, t[o], P[ix, 2][o] - e['C'][2]))
        for n, e in enumerate(eye_):
            for q, (k, sk) in enumerate((('up', 'hi'), ('lo', 'low'))): ix = np.r_[e['a'], e[k], e['b']]; shift(P, e, e[k], np.interp(along(P, e, ix), grid_, (prof[q] + prof[q + 2]) / 2 - prof[2 * n + q]), e[sk])
        return P
    shapes_ = [even(V1 + Dv[i]) for i in range(12)]; V1 = under(seat(fixall(even(V1)))); Dv[0] = 0
    for i in range(1, 12): Dv[i] = under(seat(fixall(shapes_[i]))) - V1
    for e in eye_:
        C = e['C']; E1 = V1 + FULL * Dv[8]; ix = np.r_[e['a'], e['up'], e['b']]; lo_ = np.r_[e['a'], e['lo'], e['b']]; t = along(E1, e, lo_); o = np.argsort(t); goal = np.interp(along(E1, e, ix), t[o], E1[lo_, 2][o]) - .0004; dz = (goal - E1[ix, 2]) / FULL; dz[[0, -1]] = 0; shift(Dv[8], e, e['up'], dz, e['hi'])
        near_ = np.union1d(e['hi'], e['low']); near_ = near_[np.isin(near_, mv)]
        def out(P, lift): rr = np.hypot(P[:, 0] - C[0], P[:, 2] - C[2]); y_ = C[1] - np.sqrt(np.maximum(0, (RE + lift) ** 2 - rr ** 2)); return np.where((rr < RE * .97) & (P[:, 1] < C[1] + .002), np.minimum(P[:, 1], y_), P[:, 1])
        E1 = V1[near_] + FULL * Dv[8][near_]; Dv[8][near_, 1] = (out(E1, mine('LID_LIFT', .0010)) - V1[near_, 1]) / FULL
        for h in (.5, .3, .7): # a lid runs round the ball, a shape runs straight: half way it needs a push outward
            P = V1[near_] + h * FULL * Dv[8][near_] + 4 * h * (1 - h) * HALF[near_]; HALF[near_, 1] += (out(P, mine('LID_LIFT', .0010) * .8) - P[:, 1]) / (4 * h * (1 - h))
    if WHO == 'vera' or mine('EVEN_EYES'): # and the skin round the lids goes along without a crease of its own
        of_ = hf[main]; e_ = np.r_[of_[:, [0, 1]], of_[:, [1, 2]], of_[:, [2, 0]]]; Ad = sp.coo_matrix((np.ones(2 * len(e_)), (np.r_[e_[:, 0], e_[:, 1]], np.r_[e_[:, 1], e_[:, 0]])), (len(V1), len(V1))).tocsr(); Ad.data[:] = 1; Ad = sp.diags(1 / np.maximum(np.asarray(Ad.sum(1)).ravel(), 1)) @ Ad
        k_ = np.zeros(len(V1))
        for e in eye_: rr = np.r_[e['a'], e['up'], e['lo'], e['b']]; d_ = cKDTree(V1[rr]).query(V1)[0]; k_ = np.maximum(k_, np.clip((d_ - .0015) / .003, 0, 1) * np.clip((.030 - d_) / .010, 0, 1) * np.where(V1[:, 2] < e['C'][2], 1, .35))
        k_[~np.isin(np.arange(len(V1)), mv)] = 0; k_ = k_[:, None]
        for A_ in (Dv[8], HALF):
            for _ in range(14): A_ += k_ * .7 * (Ad @ A_ - A_)
    if WHO == 'vera' or mine('EVEN_EYES'): Dv[:, sock] = 0; HALF[sock] = 0 # the flesh behind the lids stays where it is
    print('half way out mm', np.abs(HALF).max() * 1e3)
if mine('FOLDS'): # a child's cheek has no edge beside the mouth: the movement of nose, cheek and chin is spread over the neighbours; lips and lids keep theirs
    of_ = hf[main]; e_ = np.r_[of_[:, [0, 1]], of_[:, [1, 2]], of_[:, [2, 0]]]; Ad = sp.coo_matrix((np.ones(2 * len(e_)), (np.r_[e_[:, 0], e_[:, 1]], np.r_[e_[:, 1], e_[:, 0]])), (len(V1), len(V1))).tocsr(); Ad = sp.diags(1 / np.maximum(np.asarray(Ad.sum(1)).ravel(), 1)) @ Ad
    lipr = rim[(V1[rim, 2] < 1.61) & (np.abs(V1[rim, 0]) < .05)]; dl_ = cKDTree(V1[lipr]).query(V1)[0]; k_ = np.clip((dl_ - .006) / .010, 0, 1) * np.clip((1.632 - V1[:, 2]) / .012, 0, 1) * (V1[:, 1] < -.03); k_[~np.isin(np.arange(len(V1)), mv)] = 0; k_ = (k_ * mine('FOLDS'))[:, None]
    for i in (3, 4, 5, 7, 10):
        S_ = Dv[i].copy()
        for _ in range(7): S_ = S_ + k_ * (Ad @ S_ - S_)
        Dv[i] = S_
if mine('OWN_SMILE'): # lips that open wide move as one piece each: single points that ran ahead had folded the upper lip over itself
    of_ = hf[main]; e_ = np.r_[of_[:, [0, 1]], of_[:, [1, 2]], of_[:, [2, 0]]]; Ad = sp.coo_matrix((np.ones(2 * len(e_)), (np.r_[e_[:, 0], e_[:, 1]], np.r_[e_[:, 1], e_[:, 0]])), (len(V1), len(V1))).tocsr(); Ad.data[:] = 1; Ad = sp.diags(1 / np.maximum(np.asarray(Ad.sum(1)).ravel(), 1)) @ Ad
    lipr = rim[(V1[rim, 2] < 1.61) & (np.abs(V1[rim, 0]) < .05)]; k_ = (np.clip((.014 - cKDTree(V1[lipr]).query(V1)[0]) / .006, 0, 1) * np.isin(np.arange(len(V1)), mv))[:, None]
    cx_ = V1[lipr, 0]; k_ = k_ * np.clip(np.minimum(V1[:, 0] - cx_.min(), cx_.max() - V1[:, 0]) / .008, 0, 1)[:, None] # the corners stay where the photographs have them
    for i in (4, 5):
        for _ in range(10): Dv[i] += .5 * k_ * (Ad @ Dv[i] - Dv[i])
if mine('LAUGH'): # the photographed laugh pulls to one side: both corners go up and out alike, and a little less far
    ca, cb = lipr[V1[lipr, 0].argmin()], lipr[V1[lipr, 0].argmax()]
    for i, wide_ in ((4, 1.), (5, mine('LAUGH'))):
        a_, b_ = Dv[i][ca].copy(), Dv[i][cb].copy(); lv = (V1[ca, 2] + a_[2] + V1[cb, 2] + b_[2]) / 2; hx = (b_[0] - a_[0]) / 2 * wide_; print('corners', i, a_ * 1e3, b_ * 1e3, 'rest', V1[ca, 2] - V1[cb, 2])
        fix = {ca: np.array([-hx - a_[0], 0, (lv - V1[ca, 2] - a_[2]) * .85]), cb: np.array([hx - b_[0], 0, (lv - V1[cb, 2] - b_[2]) * .85])}; own2 = np.union1d(mv, ov[V1[ov, 2] < 1.61])
        for c_, t_ in fix.items(): Dv[i][own2] += t_ * np.exp(-((V1[own2] - V1[c_]) ** 2 @ np.array([.8, .3, .8])) / .021 ** 2)[:, None]
# lips meet in the neutral face: the two margins are drawn together with a hair of overlap
islow = np.load(D + 'islow.npy'); mr = rim[(V1[rim, 2] < 1.61) & (np.abs(V1[rim, 0]) < .05)]; up_, lo_ = mr[~islow[mr]], mr[islow[mr]]; print('lip margin', len(up_), len(lo_)); own = np.zeros(len(V1), bool); own[mv] = own[ov] = True
for A_, B_, sg in ((up_, lo_, -1), (lo_, up_, 1)):
    o_ = np.argsort(V1[B_, 0]); gap = np.interp(V1[A_, 0], V1[B_[o_], 0], V1[B_[o_], 2]) - V1[A_, 2]; dn, kn = cKDTree(V1[A_]).query(V1); V1[:, 2] += np.where(own & (islow == (sg > 0)), np.exp(-(dn / .0035) ** 2) * np.clip((gap[kn] * .5 + sg * .00025) * sg, 0, .003) * sg, 0)
# the mouth bag hangs from the lips: its depth is pushed back and its movement is the smoothest continuation of the lip margin's
from scipy.sparse.csgraph import dijkstra
bag = ov[(V1[ov, 2] < 1.61) & (np.abs(V1[ov, 0]) < .06)]; bt = hf[np.isin(hf, bag).all(1)]; ix = -np.ones(len(V1), int); ix[bag] = np.arange(len(bag)); E_ = np.unique(np.sort(np.r_[ix[bt][:, [0, 1]], ix[bt][:, [1, 2]], ix[bt][:, [2, 0]]], 1), axis=0); nb = len(bag)
le = np.linalg.norm(V1[bag[E_[:, 0]]] - V1[bag[E_[:, 1]]], axis=1); G_ = sp.coo_matrix((np.r_[le, le], (np.r_[E_[:, 0], E_[:, 1]], np.r_[E_[:, 1], E_[:, 0]])), (nb, nb)).tocsr(); fixed = np.isin(bag, rim); geo = dijkstra(G_, indices=np.nonzero(fixed)[0], min_only=True); geo[~np.isfinite(geo)] = .05
V1[bag, 1] += np.minimum(.011, .9 * geo); cx = V1[bag[fixed], 0].mean(); V1[bag, 0] = cx + (V1[bag, 0] - cx) * (1 - .30 * np.clip(geo / .012, 0, 1)); A_ = sp.coo_matrix((np.ones(2 * len(E_)), (np.r_[E_[:, 0], E_[:, 1]], np.r_[E_[:, 1], E_[:, 0]])), (nb, nb)).tocsr(); L_ = sp.diags(np.asarray(A_.sum(1)).ravel() + 1e-6) - A_; fr = np.nonzero(~fixed)[0]; fx = np.nonzero(fixed)[0]; lu = spl.splu(L_[fr][:, fr].tocsc()); print('mouth bag', nb, 'margin', len(fx))
for i in range(1, 12): Dv[i][bag[fr]] = lu.solve(-L_[fr][:, fx] @ Dv[i][bag[fx]])
if mine('OWN_SMILE'): # stretched lips are thinner: what lies behind them makes room
    for i in (3, 4, 5): Dv[i][bag[fr], 1] += .0030 * np.minimum(1, geo[fr] / .004)
# the skull is smaller than the hair that covers it
hh = np.load(D + 'split.npz')['hairfull_F']; hsv = np.load(D + 'head_src.npz')['v']; ht = cKDTree(hsv[np.unique(hh)]); sk0 = np.setdiff1d(np.unique(np.load(D + 'head_src.npz')['f']), np.unique(hh)); st = cKDTree(hsv[sk0]); up = mv[V1[mv, 2] > 1.53]
dh, ds = ht.query(V1[up])[0], st.query(V1[up])[0]; cov = np.clip((ds - .004) / .022, 0, 1) * (dh < .02); cov = cov * cov * (3 - 2 * cov) * (0 if mine('SKULL') else 1); cen = np.array([0, .02, 1.655]); r = cen - V1[up]; V1[up] += r / np.linalg.norm(r, axis=1, keepdims=True) * (cov * .0095)[:, None]; print('scalp vertices tucked', (cov > .1).sum())
if mine('SKULL'): # her twists lie on the skull itself, so above forehead and temples it has to be one: a dome through the forehead as it is (middle, half axes, power), not what the wrapping made up under the scan's hair
    c_, a_, p_ = mine('SKULL'); c_, a_ = np.array(c_), np.array(a_); hi = mv[V1[mv, 2] > c_[2] - .03]; v_ = V1[hi] - c_; l_ = np.linalg.norm(v_, axis=1, keepdims=True); d_ = v_ / l_; R_ = 1 / ((np.abs(d_) / a_) ** p_).sum(1) ** (1 / p_); g_ = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); fr = g_(-V1[hi, 1], .03, .08); k_ = fr * g_(V1[hi, 2], 1.700, 1.728) + (1 - fr) * g_(V1[hi, 2], 1.668, 1.700); V1[hi] += d_ * ((R_ - l_[:, 0]) * k_)[:, None]; print('skull rounded', (k_ > 0).sum(), 'by at most mm', np.abs((R_ - l_[:, 0]) * k_).max() * 1e3)
elif WHO == 'vera': # and wherever hair lies outside it, the scalp stays well under that
    hm = trimesh.Trimesh(hsv, hh, process=False); d_ = V1[up] - cen; l_ = np.linalg.norm(d_, axis=1); lo_, ry, _ = hm.ray.intersects_location(np.tile(cen, (len(up), 1)), d_ / l_[:, None], multiple_hits=False); far = np.full(len(up), 9.); far[ry] = np.linalg.norm(lo_ - cen, axis=1); k_ = np.where((far < 9) & (st.query(V1[up])[0] > .006), np.minimum(1, (far - .007) / l_), 1); V1[up] = cen + d_ * k_[:, None]; print('scalp pushed in', (k_ < 1).sum())
# neck and shoulders go inside the body scan's t-shirt
b = np.load(D + 'scan.npz'); body = trimesh.Trimesh(b['v'], b['f'], process=False)
low = mv[(V1[mv, 2] < mine('TUCK', 1.50))]; import trimesh.proximity as px
im = cv2.imread(D + 'scan_Image_0.png')[..., ::-1].astype(float)
from ras import tex
print(len(low), np.isnan(V1[mv]).sum(), V1[mv].min(0), V1[mv].max(0), body.bounds)
body = trimesh.Trimesh(b['v'], b['f'][(b['v'][b['f'], 2].min(1) > 1.2)], process=False); fmap = np.nonzero(b['v'][b['f'], 2].min(1) > 1.2)[0]
p, dist, tri = px.closest_point(body, V1[low]); n = body.face_normals[tri]; c = tex(im, np.array([b['uv'][fmap[t]].mean(0) for t in tri])); cloth = mine('CLOTH')(c / 255) if mine('CLOTH') else (c[:, 0] - c[:, 2]) < (45 if WHO == 'vera' else 12)
sd = ((V1[low] - p) * n).sum(1); push = np.where(cloth & (dist < .05), np.minimum(0, -.005 - sd), 0); print('collar vertices tucked', (push < 0).sum(), 'lowest neck z of skin', V1[low][~cloth, 2].min())
V1[low] += n * push[:, None]
np.savez(D + 'prep.npz', V=V1, D=Dv, eyes=np.array([eyes['l'], eyes['r']]), RE=RE, uvp=uvp, HALF=HALF, collar=low[cloth])
