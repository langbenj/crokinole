"""Puts the high-detail head source into the body mesh's space (metres) and finds its face landmarks in 3-D."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mediapipe as mp, trimesh
from ras import *
D = _D
fm = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, min_detection_confidence=.2)
def marks3d(V, F, uv, img, c, h, az=0, size=1400):
    im = view([(V, F, uv, img)], c, az, 0, h * 5, 14, size); r = fm.process(im); L = np.array([(p.x * size, p.y * size) for p in r.multi_face_landmarks[0].landmark])[:468]
    a = np.radians(az); back = np.array([np.sin(a), -np.cos(a), 0]); right = np.array([np.cos(a), np.sin(a), 0]); cam = np.array(c) + back * h * 5; f = size / 2 / np.tan(np.radians(7))
    d = -back + right * ((L[:, :1] - size / 2) / f) + np.array([0, 0, 1.]) * (-(L[:, 1:] - size / 2) / f); m = trimesh.Trimesh(V, F, process=False)
    loc, ray, _ = m.ray.intersects_location(np.tile(cam, (468, 1)), d, multiple_hits=False); P = np.full((468, 3), np.nan); P[ray] = loc; return P, L
if __name__ == '__main__':
    s = np.load(D + 'scan.npz'); simg = cv2.imread(D + 'scan_Image_0.png')[..., ::-1] / 255.
    h = np.load(D + 'hhead.npz'); himg = cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255.
    key, inv = np.unique(np.round(h['v'], 5), axis=0, return_inverse=True); v = key; f = inv.ravel()[h['f']]; g = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, uv = f[g], h['uv'][g]
    if own('BUST'): f, uv = (lambda k: (f[k], uv[k]))(~own('BUST')(v, f, uv, himg)) # the scan came with a shirt on
    c = (v.min(0) + v.max(0)) / 2
    A, _ = marks3d(v, f, uv, himg, c, np.ptp(v[:, 2])); B, _ = marks3d(s['v'], s['f'], s['uv'], simg, [0, 0, 1.63], .36)
    ok = np.isfinite(A[:, 0]) & np.isfinite(B[:, 0]); a, b = A[ok], B[ok]
    for _ in range(4):
        ca, cb = a.mean(0), b.mean(0); U, S, Vt = np.linalg.svd((b - cb).T @ (a - ca)); R = U @ np.diag([1, 1, np.linalg.det(U @ Vt)]) @ Vt; k = np.trace(np.diag(S)) / ((a - ca) ** 2).sum()
        e = np.linalg.norm((a - ca) @ R.T * k + cb - b, axis=1); g = e < np.percentile(e, 90); a, b = a[g], b[g]
    to = lambda X: (X - ca) @ R.T * k + cb
    if WHO == 'vera': # her head came as large as a man's: the eyes as far apart as Ray's are, about the place between them; assemble.py gives the true size
        L_ = to(A); m = [(L_[a] + L_[b]) / 2 for a, b in ((33, 133), (362, 263))]; z_ = .0683 / np.linalg.norm(m[0] - m[1]); mid = (m[0] + m[1]) / 2; print('head scaled', z_, 'eyes', mid); t0 = to; to = lambda X: (t0(X) - mid) * z_ + [0, *(mid[1:])]
    print('scale', k, 'landmark error mm', e.mean() * 1e3); v2 = to(v); print(v2.min(0), v2.max(0), 'body top', s['v'][:, 2].max())
    np.savez(D + 'head_src.npz', v=v2, f=f, uv=uv, lm=to(A))
    t = [0, -.02, 1.6]; cv2.imwrite(D + 'a.jpg', np.hstack([view([(v2, f, uv, himg), (s['v'], s['f'], s['uv'], simg)], t, az, 0, 2, 14, 600) for az in (0, 60)] + [view([(s['v'], s['f'], s['uv'], simg)], t, 0, 0, 2, 14, 600)])[..., ::-1])
