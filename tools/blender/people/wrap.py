"""Wraps the clean MakeHuman head topology (lids, mouth bag, ears) onto the high-detail head of the approved man.
Writes wrap.npz: all hm08 vertices in body space (metres, Blender axes) plus the camera that took man_face.png."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
from scipy.optimize import least_squares
import scipy.sparse as sp, scipy.sparse.csgraph, scipy.sparse.linalg as spl, trimesh
from mh import load_base
from ras import *
D = _D
LIDS = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]
LIPS = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
W = 2048
def proj(q, X):
    R = cv2.Rodrigues(q[:3])[0]; Y = X @ R.T + q[3:6]; return np.stack([W / 2 + q[6] * 1000 * Y[:, 0] / Y[:, 2], W / 2 + q[6] * 1000 * Y[:, 1] / Y[:, 2]], 1)

EAR_AT = [0, 0, 1.62]
def ear_points(X, px, az):
    m = np.sign(az); f = 400 / np.tan(np.radians(.8)); d = 6 - X[:, 0] * m; u = 400 + f * X[:, 1] * m / d; v = 400 - f * (X[:, 2] - EAR_AT[2]) / d; out = []
    for x, y in px: q = np.hypot(u - x, v - y) + (X[:, 0] * m < .045) * 1e6; k = np.nonzero(q < q.min() + 7)[0]; out.append(X[k[np.argmax(X[k, 0] * m)]])
    return np.array(out)

def main():
    h = np.load(D + 'head_src.npz'); sv, sf, suv, Ls = h['v'], h['f'], h['uv'], h['lm']
    if WHO == 'vera': from longhair import bust; b_ = bust(D); sf_, suv_ = sf, suv; sf, suv = sf[~b_[4]], suv[~b_[4]] # only skin: the skull under all that hair keeps its own shape
    V0 = np.load(D + 'mhface.npz')['V']; _, T, F, FT, G = load_base()
    body = [i for i, g in enumerate(G) if g == 'body']
    Ft = np.array([t for i in body for t in ((F[i][0], F[i][1], F[i][2]), (F[i][0], F[i][2], F[i][3]))])
    hf = Ft[(V0[:, 2] > .52)[Ft].all(1)]
    lm_m, lm_p = np.load(D + 'mh0.npy')[:468], np.load(D + 'photo_lm.npy')[:468, :2]
    xz = np.stack([(lm_m[:, 0] / 1280 - .5) * .32, (float(np.load(D + 'mhc.npy')) if os.path.exists(D + 'mhc.npy') else 0.7793824980049442) - (lm_m[:, 1] / 1280 - .5) * .32], 1)
    mh = trimesh.Trimesh(V0, hf, process=False); scan = trimesh.Trimesh(sv, sf, process=False) if not own('THIN') else trimesh.Trimesh(*(np.load(D + 'head_thin.npz')[k] for k in 'vf'), process=False)
    loc, ray, _ = mh.ray.intersects_location(np.stack([xz[:, 0], np.full(468, -1.), xz[:, 1]], 1), np.tile([0, 1., 0], (468, 1)), multiple_hits=False)
    Lm = np.full((468, 3), np.nan); Lm[ray] = loc; t = cKDTree(xz)
    for i in range(468): # points that fell into the eye or mouth opening take the depth of their neighbours
        med = np.nanpercentile(Lm[t.query(xz[i], 14)[1], 1], 35)
        if not np.isfinite(Lm[i, 1]) or Lm[i, 1] > med + .006: Lm[i] = [xz[i, 0], med, xz[i, 1]]
    good = np.isfinite(Ls[:, 0])
    q0 = np.r_[cv2.Rodrigues(np.array([[1, 0, 0], [0, 0, -1.], [0, 1., 0]]))[0].ravel(), 0, 1.62, 1.6]
    best = None
    for fl in (4, 5.5, 7.5, 10, 14):
        r = least_squares(lambda q: (proj(np.r_[q, fl], Ls[good]) - lm_p[good]).ravel(), np.r_[q0[:5], fl * .22], loss='soft_l1', f_scale=10)
        if best is None or r.cost < best[0]: best = (r.cost, np.r_[r.x, fl])
    q = best[1]; e = np.linalg.norm(proj(q, Ls[good]) - lm_p[good], axis=1); print('photo camera median px', np.median(e), 'focal', q[6], 'dist', q[5])
    R = cv2.Rodrigues(q[:3])[0]; cam = -R.T @ q[3:6]
    d = np.stack([(lm_p[:, 0] - W / 2) / (q[6] * 1000), (lm_p[:, 1] - W / 2) / (q[6] * 1000), np.ones(468)], 1) @ R; d /= np.linalg.norm(d, axis=1, keepdims=True)
    loc, ray, _ = scan.ray.intersects_location(np.tile(cam, (468, 1)), d, multiple_hits=False); Lt = np.full((468, 3), np.nan); Lt[ray] = loc
    ok = good & np.isfinite(Lt[:, 0]) & (np.linalg.norm(Lt - Ls, axis=1) < .012); print('landmarks', ok.sum(), 'photo vs head mm', np.linalg.norm(Lt - Ls, axis=1)[ok].mean() * 1e3)
    a, b = Lm[ok], Lt[ok]; ca, cb = a.mean(0), b.mean(0); k = np.sqrt(((b - cb) ** 2).sum() / ((a - ca) ** 2).sum())
    A = (a - ca) * k + cb; Vs = (V0 - ca) * k + cb
    ears_ = []
    for az, on_scan, on_mh in own('EARS', ()): # pairs of places round the ears, read off side views (ears(): 800 pixels, 6 m away, 1.6 degrees): without them an ear slides off
        e, g = ear_points(Vs, on_mh, az), ear_points(sv, on_scan, az); far = (cKDTree(e).query(A)[0] > .024) & (cKDTree(g).query(b)[0] > .036); A, b = np.r_[A[far], e], np.r_[b[far], g]; ears_.append((e, g)); print('ear', az, g.round(3).tolist())
    near = np.exp(-(np.maximum(0, cKDTree(A).query(Vs)[0] - .015) / .05) ** 2)[:, None]
    V = Vs + RBFInterpolator(A, b - A, smoothing=1e-6, kernel='thin_plate_spline', degree=1)(Vs) * near + RBFInterpolator(A, b - A, smoothing=1e-2, kernel='linear', degree=0)(Vs) * (1 - near)
    ear_w = np.zeros(len(V))
    if own('THIN'): # an ear is two sheets a few millimetres apart: it is moved, turned and sized as one piece, and does not chase the surface after that, or front and back would meet on it
        for e, g in ears_:
            ce, cg = e.mean(0), g.mean(0); U_, S_, Vt_ = np.linalg.svd((g - cg).T @ (e - ce)); R_ = U_ @ np.diag([1, 1, np.linalg.det(U_ @ Vt_)]) @ Vt_; k_ = np.sqrt(((g - cg) ** 2).sum() / ((e - ce) ** 2).sum()); T_ = (Vs - ce) @ R_.T * k_ + cg; hl = cv2.convexHull((e[:, 1:] * 1e3).astype(np.float32)); near_ = np.nonzero(np.linalg.norm(Vs - ce, axis=1) < .06)[0]
            out_ = -np.array([cv2.pointPolygonTest(hl, (float(a), float(b)), True) for a, b in Vs[near_][:, 1:] * 1e3]) / 1e3; ss = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1)); w_ = ss(1 - (out_ - .002) / .010) * ss((Vs[near_, 0] * np.sign(ce[0]) - np.abs(e[:, 0]).min() + .030) / .010); V[near_] += (T_[near_] - V[near_]) * w_[:, None]; ear_w[near_] = np.maximum(ear_w[near_], w_); print('ear turned', np.degrees(np.arccos((np.trace(R_) - 1) / 2)), 'size', k_, 'off mm', np.linalg.norm((e - ce) @ R_.T * k_ + cg - g, axis=1).max() * 1e3)
    V1_ = V.copy(); used = np.unique(hf); idx = -np.ones(len(V), int); idx[used] = np.arange(len(used)); H = idx[hf]; n = len(used)
    E = np.unique(np.sort(np.concatenate([H[:, [0, 1]], H[:, [1, 2]], H[:, [2, 0]]]), 1), axis=0)
    L = sp.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); L = sp.diags(np.asarray(L.sum(1)).ravel()) - L; L2 = L @ L
    soft = cKDTree(Lt[[i for i in LIDS + LIPS if ok[i]]]); sn = scan.face_normals; X = V[used].copy()
    mcut = trimesh.Trimesh(X, H, process=False); N = normals(X, H); rg = np.random.default_rng(1); esc = np.zeros(n)
    for _ in range(80):
        r = rg.normal(size=(n, 3)); r /= np.linalg.norm(r, axis=1, keepdims=True); r *= np.sign((r * N).sum(1, keepdims=True)); esc += ~mcut.ray.intersects_any(X + N * .0008, r)
    esc /= 80; open_ = np.clip((esc - .10) / .25, 0, 1); print('enclosed vertices', (open_ == 0).sum())
    # faces outside the main face UV island are mouth bag, gums and sockets
    TV = np.array([t for i in body for t in ((FT[i][0], FT[i][1], FT[i][2]), (FT[i][0], FT[i][2], FT[i][3]))])[(V0[:, 2] > .52)[Ft].all(1)]
    par = sp.coo_matrix((np.ones(len(TV) * 2), (np.r_[TV[:, 0], TV[:, 1]], np.r_[TV[:, 1], TV[:, 2]])), (len(T), len(T))); comp = sp.csgraph.connected_components(par, directed=False)[1][TV[:, 0]]
    ids, comp = np.unique(comp, return_inverse=True); outc = np.array([esc[np.unique(H[comp == c])].mean() > .3 for c in range(len(ids))]); face_c = np.bincount(comp[X[H].mean(1)[:, 2] > 1.6]).argmax()
    for c in range(len(ids)): u = T[TV[comp == c]]; print('island', c, 'faces', (comp == c).sum(), 'open', outc[c], 'uv', u.min((0, 1)).round(3), u.max((0, 1)).round(3), 'z', X[H[comp == c]][..., 2].min().round(3), X[H[comp == c]][..., 2].max().round(3))
    outer_f = outc[comp]; inside = np.ones(n, bool); inside[np.unique(H[outer_f])] = False; open_ = open_ * ~inside; print('islands', len(np.unique(comp)), 'inside', inside.sum())
    # concavities that see themselves (sockets, nostrils, mouth bag, behind the ears) follow their neighbours instead of chasing the surface
    open_ = open_ * np.clip(1 - ear_w[used] * 1.6, 0, 1)
    for lam in (60, 25, 10, 4, 1.5, .7, .3, .15):
        N = normals(X, H); p, dist, tri = trimesh.proximity.closest_point(scan, X)
        w = (dist < .03) * np.clip((N * sn[tri]).sum(1), 0, 1) ** 2 * np.clip(soft.query(X)[0] / .010, .05, 1) * open_
        st = ((p - X) * sn[tri]).sum(1, keepdims=True) * sn[tri] * .85 + (p - X) * .15
        M = (sp.diags(w + 1e-6) + lam * L2 * .05 + lam * .01 * L).tocsc(); X = X + spl.splu(M).solve(w[:, None] * st)
        print(lam, 'fit mm', (dist * w).sum() / w.sum() * 1e3)
    if ears_: # where the ear goes over into the cheek the skin is laid smooth again
        near_ = np.min([np.linalg.norm(X - g[2] - [0, 0, -.006], axis=1) for _, g in ears_], 0); r_ = (np.clip((.026 - near_) / .010, 0, 1) * np.clip(1 - ear_w[used] * 1.25, 0, 1) * ~inside)[:, None]; dg_ = 1 / np.asarray(L.diagonal()); X0_ = X.copy()
        for _ in range(40): X = X - r_ * .6 * (dg_[:, None] * (L @ X))
        print('cheek below the ear smoothed, at most mm', np.linalg.norm(X - X0_, axis=1).max() * 1e3)
    # keep the mouth bag and the sockets under the skin, deeper the further they are from the opening
    from scipy.sparse.csgraph import dijkstra
    ln = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1); g = sp.coo_matrix((np.r_[ln, ln], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr()
    outer = (open_ > .3) & ~inside; geo = dijkstra(g, indices=np.nonzero(outer)[0], min_only=True); inn = np.nonzero(~outer & (geo < .2) & (inside | (not own('THIN'))))[0]
    for _ in range(3):
        p, dist, tri = trimesh.proximity.closest_point(scan, X[inn]); sd = ((X[inn] - p) * sn[tri]).sum(1); want = -np.minimum(.0045, .9 * np.maximum(0, geo[inn] - .003)); push = np.minimum(0, want - sd); X[inn] += sn[tri] * push[:, None] * .9
    V[used] = X
    if WHO == 'vera' or own('LID_LINE') or own('LID_EDGE'): # the edge of the lids goes exactly where the photograph has it: along both arcs from corner to corner, each point by its share of the way
        lt_ = Lt[ok]; pr_ = proj(q, lt_); fx = RBFInterpolator(pr_, lm_p[ok] - pr_, smoothing=30, kernel='thin_plate_spline'); px = lambda A: (lambda p: p + fx(np.clip(p, lm_p.min(0), lm_p.max(0))))(proj(q, A)); of_ = np.unique(hf[outer_f]); rim_ = np.intersect1d(of_, np.unique(hf[~outer_f])); skin_ = np.setdiff1d(of_, rim_)
        for up, lo in (([33, 246, 161, 160, 159, 158, 157, 173, 133], [33, 7, 163, 144, 145, 153, 154, 155, 133]), ([263, 466, 388, 387, 386, 385, 384, 398, 362], [263, 249, 390, 373, 374, 380, 381, 382, 362])) + ((([78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]),) if own('LID_EDGE') else ()):
            cen = lm_p[up + lo].mean(0); r = rim_[np.linalg.norm(proj(q, Vs[rim_]) - cen, axis=1) < (130 if up[0] != 78 else 210)]; p0 = proj(q, Vs[r]); sg = np.sign(lm_p[up[-1], 0] - lm_p[up[0], 0]); a, b = (p0[:, 0] * sg).argmin(), (p0[:, 0] * sg).argmax(); ax = p0[b] - p0[a]; side = (p0[:, 1] - p0[a, 1]) - (p0[:, 0] - p0[a, 0]) * ax[1] / ax[0]; goal = np.zeros((len(r), 2))
            for arc, m_ in ((up, side <= 0), (lo, side > 0)):
                m_ = m_.copy(); m_[[a, b]] = True; ix = np.nonzero(m_)[0]; ix = ix[np.argsort(p0[ix, 0] * sg)]; s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p0[ix], axis=0), axis=1))]; s_ /= s_[-1]; from scipy.interpolate import PchipInterpolator; t_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(lm_p[arc], axis=0), axis=1))]; goal[ix] = PchipInterpolator(t_ / t_[-1], lm_p[arc])(s_)
            mv = goal - px(V[r]); Yz = (V[r] @ R.T + q[3:6])[:, 2]; D3 = np.c_[mv, np.zeros(len(r))] * (Yz / (q[6] * 1000))[:, None] @ R; print('lid edge, points', len(r), 'moved at most mm', np.linalg.norm(D3, axis=1).max() * 1e3); d_, j_ = cKDTree(V[r]).query(V[skin_], 5); k_ = np.exp(-(d_ / .004) ** 2) + 1e-12; V[skin_] += (D3[j_] * k_[..., None]).sum(1) / k_.sum(1)[:, None] * np.exp(-(d_[:, :1] / .0065) ** 2); V[r] += D3
    np.savez(D + 'wrap.npz', V=V, Lt=Lt, ok=ok, q=q, cam=cam, used=used, hf=hf, comp=outer_f, isl=comp, face_c=face_c, ears=np.array([g for _, g in ears_]).reshape(-1, 5, 3), inside=used[inside], V0=Vs, V1=V1_, esc=esc)
    img = cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255.; ph = cv2.imread(SRC['face'])[..., ::-1] / 255.
    puv = proj(q, V) / W; puv[:, 1] = 1 - puv[:, 1]; tg = [0, -.05, 1.63]
    row = lambda az: np.hstack([view([(sv, sf, suv, img)], tg, az, 5, 1.3, 13, 560), view([(V, hf, None, (.8, .62, .54))], tg, az, 5, 1.3, 13, 560), view([(V, hf, puv[hf], ph)], tg, az, 5, 1.3, 13, 560)])
    cv2.imwrite(D + 'a.jpg', np.vstack([row(0), row(45)])[..., ::-1])
if __name__ == '__main__': main()
