"""Twelve aligned expression photos -> shapes and colour changes in the plane of the neutral photo.
Landmarks (sharp at lids, lips, brows) plus smoothed optical flow carry x/z; depth comes from the nearest mix of CC0 anatomical targets.
Writes expr.npz: 3-D offsets for every hm08 vertex per expression, uv1 (plane coordinates) and expr_<i>.png colour changes."""
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
from scipy.optimize import least_squares, nnls
from mh import target
from wrap import LIDS, LIPS, D
from who import WHO
from ras import *
from who import own
from expr_names import NAMES
N = 1168; F0 = 10.0
UP_L, LO_L = [398, 384, 385, 386, 387, 388, 466], [382, 381, 380, 374, 373, 390, 249]
UP_R, LO_R = [173, 157, 158, 159, 160, 161, 246], [155, 154, 153, 145, 144, 163, 7]
def cam(q, X):
    R = cv2.Rodrigues(q[:3])[0]; Y = X @ R.T + q[3:6]; f = F0 * 1000 * N / 2048; return np.stack([N / 2 + f * Y[:, 0] / Y[:, 2], N / 2 + f * Y[:, 1] / Y[:, 2]], 1), Y[:, 2], R
w = np.load(D + 'wrap.npz'); V, Lt, ok, V0, hf = w['V'], w['Lt'], w['ok'], w['V0'], w['hf']
im = [cv2.imread(D + f'ex{i}.png').astype(np.float32) / 255 for i in range(12)]; lm = [np.load(D + f'exlm{i}.npy') for i in range(12)]
P0 = lm[0][:468, :2]
q0 = np.r_[w['q'][:5], w['q'][5] * F0 / w['q'][6]]
q = least_squares(lambda q: (cam(q, Lt[ok])[0] - P0[ok]).ravel(), q0, loss='soft_l1', f_scale=4).x
uv, dep, R = cam(q, V); e = np.linalg.norm(cam(q, Lt[ok])[0] - P0[ok], axis=1); print('neutral tile camera median px', np.median(e)); mpp = np.median(dep) / (F0 * 1000 * N / 2048); print('mm per px', mpp * 1e3)
# residual so that every vertex samples the neutral tile exactly where the photo has it
fix = RBFInterpolator(cam(q, Lt[ok])[0], P0[ok] - cam(q, Lt[ok])[0], smoothing=20, kernel='thin_plate_spline'); fc = np.clip(uv, P0.min(0), P0.max(0)); uvp = uv + fix(fc)
STILL = [168, 6, 197, 195, 127, 356, 162, 389, 234, 454, 93, 323, 21, 251, 122, 351, 193, 417]
units = [f'expression/units/caucasian/{n[:-10]}' for n in sorted(os.listdir(D + 'mpdata/targets/expression/units/caucasian')) if n.endswith('.target.gz')]
k = np.ptp(V0[:13380, 2]) / np.ptp(np.load(D + 'mhface.npz')['V'][:13380, 2])
Ud = np.stack([(lambda t: np.stack([t[:, 0], -t[:, 2], t[:, 1]], 1) * .1 * k)(target(u)) for u in units])
skin = np.setdiff1d(np.unique(hf), w['inside']); near = skin[cKDTree(uvp[skin]).query(P0)[1]]
g = 6; gy, gx = np.mgrid[0:N:g, 0:N:g]; grid = np.stack([gx.ravel(), gy.ravel()], 1).astype(float); inner = cKDTree(P0).query(grid)[0] < 90
hull = np.zeros((N, N), np.uint8); cv2.fillConvexPoly(hull, cv2.convexHull(P0.astype(np.float32)).astype(int), 255)
soft = cv2.GaussianBlur(cv2.erode(hull, np.ones((31, 31))), (0, 0), 14).astype(np.float32) / 255
def poly(L, ix, grow=0): m = np.zeros((N, N), np.uint8); cv2.fillPoly(m, [L[ix].astype(int)], 255); return cv2.dilate(m, np.ones((grow, grow))) if grow else m
eyeR, eyeL = [33, *UP_R[::-1], 133, *LO_R], [263, *UP_L[::-1], 362, *LO_L]
mouth_in = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
hull_ = hull.copy()
if own('LOOK'): cv2.fillConvexPoly(hull_, cv2.convexHull(np.r_[P0, P0[[148, 152, 377]] + [0, 60], P0[[172, 397]] + [0, 25]].astype(np.float32)).astype(int), 255) # the skin under the chin goes down with it
holes = cv2.GaussianBlur(np.maximum(poly(P0, eyeR, 3), poly(P0, eyeL, 3)), (0, 0), 1.2).astype(np.float32) / 255
UPL = [185, 40, 39, 37, 0, 267, 269, 270, 409, 191, 80, 81, 82, 13, 312, 311, 310, 415, 74, 42, 41, 38, 12, 268, 271, 272, 407, 184, 73, 72, 11, 302, 303, 304, 408]
LOL = [146, 91, 181, 84, 17, 314, 405, 321, 375, 95, 88, 178, 87, 14, 317, 402, 318, 324, 96, 89, 179, 86, 15, 316, 403, 319, 325, 77, 90, 180, 85, 16, 315, 404, 320, 307]
import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra
# lips touch in the neutral photo, so a vertex learns which lip it belongs to by walking over the skin, which cannot cross the opening
line = P0[mouth_in[:11]]; o = np.argsort(line[:, 0]); lx, ly = line[o, 0], line[o, 1]; dy = uvp[:, 1] - np.interp(uvp[:, 0], lx, ly)
of = hf[w['comp']]; ed = np.r_[of[:, [0, 1]], of[:, [1, 2]], of[:, [2, 0]]]; gr = sp.coo_matrix((np.linalg.norm(V[ed[:, 0]] - V[ed[:, 1]], axis=1), (ed[:, 0], ed[:, 1])), (len(V), len(V))).tocsr()
sv_ = np.unique(of); seed = lambda ix: sv_[cKDTree(uvp[sv_]).query(P0[ix])[1]]; dU = dijkstra(gr, directed=False, indices=seed([185, 40, 39, 37, 0, 267, 269, 270, 409]), min_only=True); dL = dijkstra(gr, directed=False, indices=seed([146, 91, 181, 84, 17, 314, 405, 321, 375]), min_only=True); islow = np.where(np.isfinite(dU) & np.isfinite(dL), dL < dU, dy > 0)
if own('LOOK'): # the photograph's line of the lips can lie beside the mesh's own: which edge is which is known by its points, and the walk starts there
    walk = lambda ix: dijkstra(gr, directed=False, indices=ix, min_only=True); dU, dL = walk([524, 525, 526, 527, 528, 531, 532, 533, 538, 539, 3709, 3730, 5359, 7269, 7270, 7271, 7272, 7273, 7276, 7277, 7278, 7282, 7283, 10398, 11961]), walk([529, 530, 534, 535, 536, 540, 7274, 7275, 7279, 7280, 7281, 10377]); islow = np.where(np.isfinite(dU) & np.isfinite(dL), dL < dU, dy > 0)
STEADY = [168, 6, 197, 33, 133, 362, 263, 127, 356, 234, 454, 162, 389]
def unposed(i): # she tilts and turns her head a little as she laughs: that is taken out in the round, from places that no look moves, so that only the movement of the face is left
    from scipy.spatial.transform import Rotation as Ro
    X, Y = lm[0][:468], lm[i][:468]; c, b = X[STEADY].mean(0), Y[STEADY].mean(0); go = lambda q, A: (Ro.from_rotvec(q[:3]).apply(A - b)) * q[3] + c + [q[4], q[5], 0]
    q = least_squares(lambda q: np.r_[(go(q, Y[STEADY]) - X[STEADY])[:, :2].ravel(), (go(q, Y[STEADY]) - X[STEADY])[:, 2] * .15], [0, 0, 0, 1, 0, 0], loss='soft_l1', f_scale=3).x; print('   head turned', np.degrees(q[:3]).round(1), 'size', q[3].round(3)); return (go(q, Y) - X)[:, :2]
dl = np.hypot(np.maximum(0, np.abs(uvp[:, 0] - (lx[0] + lx[-1]) / 2) - (lx[-1] - lx[0]) / 2), dy); lipw = np.clip((44 - dl) / 24, 0, 1); lipw = (lipw * lipw * (3 - 2 * lipw))[:, None]; allp = np.arange(468); setU, setL = np.setdiff1d(allp, LOL), np.setdiff1d(allp, UPL); np.save(D + 'islow.npy', islow)
Dv = np.zeros((12, len(V), 3)); lum = lambda a: cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
def norm8(a): b = lum(a); s = cv2.GaussianBlur(b, (0, 0), 25); return np.uint8(np.clip((b - s) * 2.6 + .5, 0, 1) * 255)
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); sheet = []
for i in range(1, 12):
    A = cv2.estimateAffine2D(lm[i][STILL, :2].astype(np.float32), P0[STILL].astype(np.float32), ransacReprojThreshold=5)[0]
    st = cv2.warpAffine(im[i], A, (N, N), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); L = lm[i][:468, :2] @ A[:, :2].T + A[:, 2]; d = L - P0
    if i == 8: # lids must really meet
        for up, lo in ((UP_L, LO_L), (UP_R, LO_R)):
            for a, b in zip(up, lo): m = L[a] * .35 + L[b] * .65; d[a] = m - P0[a]; d[b] = m - P0[b]
    dq = unposed(i) - d if own('LOOK') and i != 8 else None
    edge = np.clip(cv2.pointPolygonTest(cv2.convexHull(P0.astype(np.float32)), (0., 0.), False), 0, 0)
    f = RBFInterpolator(P0, d, smoothing=3, kernel='thin_plate_spline', neighbors=60)
    fld = np.zeros((len(grid), 2)); fld[inner] = f(grid[inner]); fld = cv2.resize(fld.reshape(gx.shape + (2,)).astype(np.float32), (N, N), interpolation=cv2.INTER_LINEAR)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); fl = np.zeros((N, N, 2), np.float32); base = norm8(im[0])
    skipm = cv2.dilate(np.maximum(np.maximum(poly(P0, eyeR), poly(P0, eyeL)), poly(P0, mouth_in)), np.ones((23, 23))); keep = cv2.GaussianBlur(255 - skipm, (0, 0), 8).astype(np.float32) / 255 * soft
    for _ in range(2):
        W = cv2.remap(st, xx + fld[..., 0] + fl[..., 0], yy + fld[..., 1] + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); r = dis.calc(base, norm8(W), None); fl += np.clip(cv2.GaussianBlur(r, (0, 0), 7), -9, 9) * keep[..., None]
    W = cv2.remap(st, xx + fld[..., 0] + fl[..., 0], yy + fld[..., 1] + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    if WHO == 'vera' and i == 2 and not own('LOOK'): hold = np.clip((yy - 545) / 75, 0, 1); hold = (1 - hold * hold * (3 - 2 * hold))[..., None]; W = im[0] + (W - im[0]) * hold; fld, fl = fld * hold, fl * hold; d = d * np.clip((620 - P0[:, 1:]) / 75, 0, 1) # the photograph pressed its lips: only eyes and brows of it count
    delta = (W - im[0]) * (soft * (1 - holes))[..., None]
    # nothing from inside an open mouth may land on the closed lips: fill the lip line from the skin around it
    ml = (cv2.dilate(poly(P0, mouth_in), np.ones((15, 13))) > 0).astype(np.float32); k1 = 1 - ml; bl = lambda a: cv2.GaussianBlur(a, (0, 0), 7); fil = bl(delta * k1[..., None]) / (bl(k1)[..., None] + 1e-3)
    ms = cv2.GaussianBlur(ml, (0, 0), 2)[..., None]; delta = delta * (1 - ms) + fil * ms
    if (WHO == 'vera' or own('LID_LINE')) and i == 8: under = np.clip((yy - 512) / 14, 0, 1) * np.clip((590 - yy) / 30, 0, 1); under = under[..., None]; delta = delta * (1 - under) + cv2.GaussianBlur(delta, (0, 0), 9) * under * .6 # the lashes' own shadow stays with the lashes
    np.save(D + f'delta_{i}.npy', delta.astype(np.float16))
    tot = fld + fl; s = np.stack([cv2.remap(tot[..., c], uvp[:, 0].astype(np.float32), uvp[:, 1].astype(np.float32), cv2.INTER_LINEAR).ravel() for c in (0, 1)], 1)
    if dq is not None: d = d + dq; s = s + RBFInterpolator(P0, dq, smoothing=30, kernel='thin_plate_spline', neighbors=60)(np.clip(uvp, P0.min(0) - 60, P0.max(0) + 60)) 
    near_l = np.nonzero(lipw[:, 0] > 0)[0]; fu, fl_ = (RBFInterpolator(P0[k], d[k], smoothing=1.5, kernel='thin_plate_spline', neighbors=50) for k in (setU, setL)); sl = np.where(islow[near_l, None], fl_(uvp[near_l]), fu(uvp[near_l])); s[near_l] = s[near_l] * (1 - lipw[near_l]) + sl * lipw[near_l]
    fade = np.clip(cv2.remap(cv2.GaussianBlur(hull_, (0, 0), 20).astype(np.float32) / 255, uvp[:, 0].astype(np.float32), uvp[:, 1].astype(np.float32), cv2.INTER_LINEAR).ravel() * 1.6 - .3, 0, 1)
    if NAMES[i] in own('MOUTH_WIDE', {}): s[:, 0] *= 1 - (1 - own('MOUTH_WIDE')[NAMES[i]]) * np.clip((95 - dl) / 70, 0, 1) # measured on finished pictures: a corner that slides back along the cheek reads wider than in the photograph
    if i == 4: grin_ = s.copy(), delta.copy()
    if NAMES[i] in own('GENTLER', {}): k_ = own('GENTLER')[NAMES[i]]; b_ = (1 - k_) * np.clip((uvp[:, 1:] - 560) / 70, 0, 1); s = s * (1 - b_) + grin_[0] * b_; c_ = (1 - k_) * np.clip((yy - 560) / 70, 0, 1)[..., None]; delta = delta * (1 - c_) + grin_[1] * c_; np.save(D + f'delta_{i}.npy', delta.astype(np.float16)) # in a game a full laugh is seen again and again: mouth and cheeks go only this share of the photograph's way, the rest is the grin
    if NAMES[i] in own('LIP_FULL', {}): s[:, 1] += own('LIP_FULL')[NAMES[i]] / mpp * ~islow * np.exp(-(dl / 14) ** 2) # the upper lip of a smile keeps its thickness
    if NAMES[i] in own('LIP_ROUND', {}): s[:, 1] += own('LIP_ROUND')[NAMES[i]] / mpp * islow * lipw[:, 0] * np.exp(-((np.abs(uvp[:, 0] - (lx[0] + lx[-1]) / 2) / (lx[-1] - lx[0]) - .34) / .11) ** 2) # an open mouth is a bowl, not a wedge: the mesh has too few points along the lower lip to follow the photograph round
    s *= fade[:, None]
    if i in own('LEVEL', {}): # the head was held a little askew in that photograph, and with it the mouth: level again
        t_ = (d[291, 1] - d[61, 1]) / (L[291, 0] - L[61, 0]); mc = P0[[61, 291]].mean(0); far = np.hypot((uvp[:, 0] - mc[0]) / 190, (uvp[:, 1] - mc[1] - 20) / 120); s[:, 1] -= own('LEVEL')[i] * t_ * (uvp[:, 0] - mc[0]) * np.exp(-far ** 4) * fade
        k_ = np.nonzero((far < 1.6) & np.isin(np.arange(len(V)), skin))[0]; mir = np.zeros((len(k_), 2)); at_ = np.c_[2 * mc[0] - uvp[k_, 0], uvp[k_, 1]] # and as wide open on the one side as on the other
        for low_ in (False, True): a_, b_ = islow[k_] == low_, k_[islow[k_] == low_]; dd_, jj_ = cKDTree(uvp[b_]).query(at_[a_], 4); ww_ = 1 / (dd_ + 1) ** 2; mir[a_] = (s[b_][jj_] * ww_[..., None]).sum(1) / ww_.sum(1)[:, None] * [-1, 1]
        s[k_] += (mir - s[k_]) * (.5 * np.exp(-far[k_] ** 4))[:, None]
    # image plane -> body axes, then depth from the anatomical mix
    M3 = (np.stack([s[:, 0], s[:, 1], np.zeros(len(s))], 1) * (dep / (F0 * 1000 * N / 2048))[:, None]) @ R
    B = Ud[:, near][:, :, [0, 2]].reshape(len(Ud), -1).T; reg = 1.5e-3 * np.eye(len(Ud)); c = nnls(np.r_[B, reg], np.r_[M3[near][:, [0, 2]].ravel(), np.zeros(len(Ud))])[0]
    fit = (Ud * c[:, None, None]).sum(0); M3[:, 1] = np.clip(fit[:, 1] * own('DEPTH', (1, .012))[0], -own('DEPTH', (1, .012))[1], own('DEPTH', (1, .012))[1]) * fade
    # mouth bag and sockets follow the anatomical mix, corrected by what their rim does
    ins = w['inside']; t = cKDTree(V[skin]); dd, j = t.query(V[ins], 6); wt = 1 / (dd + 1e-4) ** 2; wt /= wt.sum(1, keepdims=True); M3[ins] = fit[ins] + ((M3 - fit)[skin][j] * wt[..., None]).sum(1)
    helpers = np.arange(13380, len(V)); M3[helpers] = fit[helpers]; Dv[i] = M3
    print(NAMES[i], 'max mm', np.linalg.norm(M3[skin], axis=1).max() * 1e3, [(units[a].split('/')[-1], round(c[a], 2)) for a in np.argsort(-c)[:4]])
    sheet.append(np.hstack([cv2.resize(st[330:900, 280:880], None, fx=.5, fy=.5), cv2.resize(np.clip(im[0] + delta, 0, 1)[330:900, 280:880], None, fx=.5, fy=.5)]))
u = np.array(units); np.savez(D + 'expr.npz', D=Dv, uvp=uvp, q=q, names=NAMES, mpp=mpp)
cv2.imwrite(D + 'a.jpg', np.vstack([np.hstack(sheet[a:a + 3]) for a in (0, 3, 6)]) * 255)
np.savez(D + 'eyes_lm.npz', irisL=lm[0][473, :2], irisR=lm[0][468, :2], ring=np.array([lm[0][469:473, :2], lm[0][474:478, :2]]))
