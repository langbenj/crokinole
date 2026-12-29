"""Fits the hm08 body and its skeleton to the body scan, then gives the scan clean skin weights and grafts hm08 forearms and hands in place of the fused ones."""
import sys, os, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro
import scipy.sparse as sp, scipy.sparse.linalg as spl
from mh import load_base, rig, apply
from man import BODY
from wrap import D
from who import own
from ras import *
b = np.load(D + 'scan.npz'); sv, sf, suv = b['v'], b['f'], b['uv']; SB = dict(zip(b['bn'], b['bh']))
V, T, F, FT, G = load_base(); V = apply(V, {**BODY, 'hands/r-hand-fingers-diameter-incr': .25, 'hands/l-hand-fingers-diameter-incr': .25})
S = own('HEIGHT', 1.78) / np.ptp(V[:13380, 1]); fl = V[:13380, 1].min(); M = lambda P: np.stack([P[..., 0] * S, -P[..., 2] * S, (P[..., 1] - fl) * S], -1)
bones, bn, W = rig(V); H = {k: M(x['head']) for k, x in bones.items()}; TL = {k: M(x['tail']) for k, x in bones.items()}; P = M(V); bi = {k: i for i, k in enumerate(bn)}
wrapV = np.load(D + 'prep.npz')['V']
# target joints
J = dict(H); g = lambda n: np.array(SB[n])
for s, B in (('l', 'Left'), ('r', 'Right')):
    J['upperarm_' + s] = g(B + 'Arm') + [0, 0, -.004]; J['lowerarm_' + s] = g(B + 'ForeArm'); J['hand_' + s] = g(B + 'Hand'); J['thigh_' + s] = g(B + 'UpLeg'); J['calf_' + s] = g(B + 'Leg'); J['foot_' + s] = g(B + 'Foot'); J['ball_' + s] = g(B + 'ToeBase')
    J['clavicle_' + s] = np.array(own('COLLARBONE', (.028, .005, 1.425))) * [1 if s == 'l' else -1, 1, 1]
dz = g('Hips')[2] - H['pelvis'][2]; J['pelvis'] = np.array([0, own('PELVIS_Y', .025), g('Hips')[2] - .01])
_, Wb = None, W
hb = {k: M_ for k, M_ in ()}
bw = rig(np.stack([wrapV[:, 0], wrapV[:, 2], -wrapV[:, 1]], 1) * 10)[0]; un = lambda p: np.array([p[0], -p[2], p[1]]) * .1
J['head'] = un(bw['head']['head']); J['neck_01'] = un(bw['neck_01']['head']); J['neck_01'][0] = 0
for k, y_ in own('JOINT_Y', {}).items(): J[k][1] = y_
for k, p in own('JOINTS', {}).items(): J[k] = np.array(p)
print('head joint', J['head'], 'neck', J['neck_01'], 'mh', H['head'], H['neck_01'])
a, c = J['pelvis'], J['neck_01']; sp0, sp1 = H['pelvis'], H['neck_01']
for k in ('spine_01', 'spine_02', 'spine_03'): t = (H[k][2] - sp0[2]) / (sp1[2] - sp0[2]); J[k] = np.array([0, a[1] + (c[1] - a[1]) * t + (H[k][1] - (sp0[1] + (sp1[1] - sp0[1]) * t)), a[2] + (c[2] - a[2]) * t])
J['Root'] = np.array([0, 0, 0.])
kids = dict(upperarm='lowerarm', lowerarm='hand', thigh='calf', calf='foot', foot='ball')
A = {}
def aff(h0, d0, h1, d1, L0, L1, wide=1.0):
    d0, d1 = d0 / np.linalg.norm(d0), d1 / np.linalg.norm(d1); R = Ro.align_vectors([d1], [d0])[0].as_matrix(); K = np.eye(3) * wide + np.outer(d0, d0) * (L1 / L0 - wide); return R @ K, h1 - R @ K @ h0
for k in bn:
    s = k[-2:]; r = k[:-2] if s in ('_l', '_r') else k
    if r in kids: c = kids[r] + s; A[k] = aff(H[k], H[c] - H[k], J[k], J[c] - J[k], np.linalg.norm(H[c] - H[k]), np.linalg.norm(J[c] - J[k]))
    elif r == 'clavicle': c = 'upperarm' + s; A[k] = aff(H[k], H[c] - H[k], J[k], J[c] - J[k], np.linalg.norm(H[c] - H[k]), np.linalg.norm(J[c] - J[k]))
    else: A[k] = (np.eye(3), J[k] - H[k] if k in J else np.zeros(3))
# hands: rigid fit of palm and fingers to the scan's hand, starting from the forearm's turn
col = tex(cv2.imread(D + 'scan_Image_0.png')[..., ::-1] / 255., suv.mean(1)); skinf = ~own('CLOTH')(col) if own('CLOTH') else (col[:, 0] - col[:, 2]) > .10; cen = sv[sf].mean(1)
hands = {}
for s, sg in (('l', 1), ('r', -1)):
    fam = [k for k in bn if k.endswith('_' + s) and k.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')]
    vi = np.nonzero(W[:13380][:, [bi[k] for k in fam]].sum(1) > .5)[0]; tri = skinf & (cen[:, 0] * sg > own('HAND_AT', (.42, 1.06))[0]) & (cen[:, 2] < own('HAND_AT', (.42, 1.06))[1]); pts = trimesh.sample.sample_surface(trimesh.Trimesh(sv, sf[tri], process=False), 6000, seed=1)[0]
    R0, t0 = A['lowerarm_' + s]; R0 = np.linalg.svd(R0); R0 = R0[0] @ R0[2]; X0 = P[vi]; best = None
    for tw in range(-60, 61, 20):
        ax = J['hand_' + s] - J['lowerarm_' + s]; R = Ro.from_rotvec(ax / np.linalg.norm(ax) * np.radians(tw)).as_matrix() @ R0; t = J['hand_' + s] - R @ H['hand_' + s]; tr = cKDTree(pts)
        for it in range(60):
            Y = X0 @ R.T + t; dd, j = tr.query(Y); q = cKDTree(Y); d2, j2 = q.query(pts[::4]); far = pts[::4][:, 2] < J['hand_' + s][2] + .02
            src = np.r_[X0, X0[j2[far]]]; dst = np.r_[pts[j], pts[::4][far]]; dist = np.r_[dd, d2[far]]; w = 1 / (1 + (dist / .006) ** 2)
            cs, cd = (src * w[:, None]).sum(0) / w.sum(), (dst * w[:, None]).sum(0) / w.sum(); Uu, _, Vt = np.linalg.svd(((dst - cd) * w[:, None]).T @ (src - cs)); R = Uu @ np.diag([1, 1, np.linalg.det(Uu @ Vt)]) @ Vt; t = cd - R @ cs
        e = dist.mean()
        if best is None or e < best[0]: best = (e, R, t, tw)
    print('hand', s, 'fit mm', best[0] * 1e3, 'start twist', best[3]); hands[s] = best
    for k in fam: A[k] = (best[1], best[2])
    J['hand_' + s] = best[1] @ H['hand_' + s] + best[2]
    k = 'lowerarm_' + s; A[k] = aff(H[k], H['hand_' + s] - H[k], J[k], J['hand_' + s] - J[k], np.linalg.norm(H['hand_' + s] - H[k]), np.linalg.norm(J['hand_' + s] - J[k]))
    # give the forearm the hand's roll, so skin does not wring at the graft
    ax = (J['hand_' + s] - J[k]); ax /= np.linalg.norm(ax); Rr = best[1] @ np.linalg.inv(np.linalg.svd(A[k][0])[0] @ np.linalg.svd(A[k][0])[2]); rv = Ro.from_matrix(Rr).as_rotvec(); hands[s + 'roll'] = rv @ ax
PP = np.stack([P @ A[k][0].T + A[k][1] for k in bn], 1); X = (PP * W[..., None]).sum(1)
for s in 'lr': # spread that roll along the forearm
    k = 'lowerarm_' + s; h = J[k]; ax = J['hand_' + s] - h; L = np.linalg.norm(ax); ax /= L; w = W[:, bi[k]]; t = np.clip(((X - h) @ ax) / L, 0, 1); R = Ro.from_rotvec(ax * (hands[s + 'roll'] * t)[:, None]).as_matrix(); Y = np.einsum('nij,nj->ni', R, X - h) + h; X = X + (Y - X) * w[:, None]
for k in bn:
    if k.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb'): R, t = A[k]; J[k] = R @ H[k] + t; J[k + '_tip'] = R @ TL[k] + t
body = np.array([t for i, gg in enumerate(G) if gg == 'body' for t in ((F[i][0], F[i][1], F[i][2]), (F[i][0], F[i][2], F[i][3]))])
np.savez(D + 'body0.npz', X=X, body=body, W=W, bn=np.array(bn), J=np.array([J.get(k, H[k]) for k in bn]), tips=np.array([J[f'{d}_03_{s}_tip'] for s in 'lr' for d in ('thumb', 'index', 'middle', 'ring', 'pinky')]), skinf=skinf)
im = cv2.imread(D + 'scan_Image_0.png')[..., ::-1] / 255.; t = [0, 0, 1.1]
hd = [-.57, -.05, .93]
cv2.imwrite(D + 'a.jpg', np.hstack([view([(sv, sf, suv, im)], t, 0, 0, 4, 22, 700), view([(sv, sf, suv, im * .6), (X, body, None, (.9, .7, .6))], t, 0, 0, 4, 22, 700), view([(sv, sf, None, (.3, .5, .8)), (X, body, None, (.9, .7, .6))], hd, -70, 20, 1, 16, 700)])[..., ::-1])
