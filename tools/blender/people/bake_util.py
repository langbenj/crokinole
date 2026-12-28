"""Pieces shared by the texture bakes."""
import numpy as np, cv2
from scipy.spatial import cKDTree
from ras import interp, normals
def fill(img, m):
    """Pushes colours past the island edges so mip levels stay clean."""
    img = np.where(m[..., None], img, 0).astype(np.float32); out = img; lv = []; a, b = img, m.astype(np.float32)
    while min(b.shape) > 4: a = cv2.resize(a * b[..., None], None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); b = cv2.resize(b, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); a = a / np.maximum(b, 1e-6)[..., None]; b = (b > 0).astype(np.float32); lv.append((a, b))
    c = lv[-1][0]
    for a, b in lv[-2::-1]: c = np.where(b[..., None] > 0, a, cv2.resize(c, a.shape[1::-1], interpolation=cv2.INTER_LINEAR))
    c = cv2.resize(c, m.shape[::-1], interpolation=cv2.INTER_LINEAR); out[~m] = c[~m]; return out
def closest(sv, sf, su, sN, P, N):
    """uv and normal of a mesh at the closest point that also faces the same way."""
    dd, kk = cKDTree(sv[sf].mean(1)).query(P, 6, workers=2); fn = np.cross(sv[sf[:, 1]] - sv[sf[:, 0]], sv[sf[:, 2]] - sv[sf[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    t = kk[np.arange(len(P)), (dd + .02 * (1 - (fn[kk] * N[:, None]).sum(2))).argmin(1)]; a, b, c = sv[sf[t, 0]], sv[sf[t, 1]], sv[sf[t, 2]]; v0, v1, v2 = b - a, c - a, P - a; d00, d01, d11, d20, d21 = [(x * y).sum(1) for x, y in ((v0, v0), (v0, v1), (v1, v1), (v2, v0), (v2, v1))]; den = d00 * d11 - d01 ** 2 + 1e-20
    bv, bw = np.clip((d11 * d20 - d01 * d21) / den, 0, 1), np.clip((d00 * d21 - d01 * d20) / den, 0, 1); bs = np.maximum(1, bv + bw); bv, bw = bv / bs, bw / bs; ba = 1 - bv - bw; mix = lambda A: A[:, 0] * ba[:, None] + A[:, 1] * bv[:, None] + A[:, 2] * bw[:, None]
    return mix(su[t]), mix(sN[sf[t]])
def tangent_normal(V, F, U, ids, bc, m, hn, C, form, micro):
    """Tangent-space normal map: `form` of the detailed normals hn plus fine relief read from the colour's luminance (micro metres per L)."""
    S = ids.shape[0]; e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; u1, u2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; r = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1] + 1e-15; tg, bt = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / r[:, None], (e2 * u1[:, 0:1] - e1 * u2[:, 0:1]) / r[:, None]
    def acc(x):
        A = np.zeros_like(V); [np.add.at(A, F[:, i], x) for i in range(3)]; return A
    T = lambda a: interp(ids, bc, a[F].astype(np.float32)); nz = lambda a: a / (np.linalg.norm(a, axis=2, keepdims=True) + 1e-9); N = nz(T(normals(V, F))); Tt = T(acc(tg)); Tt = nz(Tt - N * (Tt * N).sum(2, keepdims=True)); Bt = np.cross(N, Tt); Bt *= np.sign((Bt * T(acc(bt))).sum(2, keepdims=True)); hn = nz(hn)
    x, y, z = (hn * Tt).sum(2), (hn * Bt).sum(2), np.maximum((hn * N).sum(2), .35); k = form * np.clip((z - .5) / .3, 0, 1); gx, gy = x / z * k, y / z * k
    L = cv2.cvtColor(C.astype(np.float32), cv2.COLOR_RGB2LAB)[..., 0]; bl = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); h = np.clip(bl(L, 1) - bl(L, 7), -8, 6).astype(np.float32) * micro
    mu = np.zeros((S, S), np.float32); mu[m] = np.linalg.norm(tg, axis=1)[ids[m]] / S; mv = np.zeros((S, S), np.float32); mv[m] = np.linalg.norm(bt, axis=1)[ids[m]] / S; dx, dy = cv2.Sobel(h, cv2.CV_32F, 1, 0) / 8 / np.maximum(mu, 2e-5), cv2.Sobel(h, cv2.CV_32F, 0, 1) / 8 / np.maximum(mv, 2e-5)
    nx, ny = bl(gx, .8) - np.clip(dx, -.6, .6), bl(gy, .8) + np.clip(dy, -.6, .6); n = np.stack([nx, ny, np.ones_like(nx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); n = fill(np.where(m[..., None], n, 0), m); return (n * .5 + .5) * 255
