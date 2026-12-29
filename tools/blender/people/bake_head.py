"""Face textures: photo projection de-lit and matched to the scan's sides, wrinkle and pore normals, roughness and thinness, plus the expression colour changes."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, gc, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from wrap import proj, D, LIDS, LIPS
from ras import *
OUT = TEX
S = 4096; h = np.load(D + 'head_sub.npz'); V, Q, uv, uvp = h['V'], h['Q'], h['uv'], h['uvp']; F = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); U = np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]]); ff = np.concatenate([~h['inner']] * 2)
N = normals(V, F); w = np.load(D + 'wrap.npz')
blur = lambda a, s: _b(np.asarray(a, np.float32), s)
_b = lambda a, s: cv2.GaussianBlur(a, (0, 0), s) if s < 24 else cv2.resize(cv2.GaussianBlur(cv2.resize(a, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), s / 8), a.shape[1::-1], interpolation=cv2.INTER_LINEAR)
def uvras(S): 
    P = np.stack([U[ff][..., 0] * S, (1 - U[ff][..., 1]) * S], 2); return raster(P, np.zeros((len(P), 3)), S, S)
def fill(img, m): # push colours past the island edges so mip levels stay clean
    img = np.where(m[..., None], img, 0).astype(np.float32); w0 = m.astype(np.float32); out = img; lv = []; a, b = img, w0
    while min(b.shape) > 4: a = cv2.resize(a * b[..., None], None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); b = cv2.resize(b, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); a = a / np.maximum(b, 1e-6)[..., None]; b = (b > 0).astype(np.float32); lv.append((a, b))
    c = lv[-1][0]
    for a, b in lv[-2::-1]: c = np.where(b[..., None] > 0, a, cv2.resize(c, a.shape[1::-1], interpolation=cv2.INTER_LINEAR))
    c = cv2.resize(c, m.shape[::-1], interpolation=cv2.INTER_LINEAR); out[~m] = c[~m]; return out
srgb = lambda n: cv2.imread(n)[..., ::-1].astype(np.float32) / 255
# --- the photo, flattened: large-scale shading is divided out in luminance, local colour and detail stay
ph = srgb(SRC['face']); lab = cv2.cvtColor(ph, cv2.COLOR_RGB2LAB); lp = np.load(D + 'photo_lm.npy')[:468, :2]
hull = np.zeros((2048, 2048), np.uint8); cv2.fillConvexPoly(hull, cv2.convexHull(lp.astype(np.float32)).astype(int), 255)
Y, X = np.mgrid[0:2048, 0:2048]; skin = ((lab[..., 1] > own('SKIN_A', 13)) & (lab[..., 0] > 38)).astype(np.float32); skin = cv2.morphologyEx(cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((9, 9))), cv2.MORPH_CLOSE, np.ones((41, 41)))
if own('FRINGE_OFF'): # locks that hang over his forehead are there in three dimensions: painted on the skin as well they would show twice
    top = np.minimum.accumulate(np.interp(np.arange(2048), *(lambda q: (q[:, 0], q[:, 1]))(lp[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300]])))[None] - 46; br = Y < top; br[:, :int(lp[70, 0]) + 30] &= Y[:, :int(lp[70, 0]) + 30] < lp[70, 1] - 110; br[:, int(lp[300, 0]) - 30:] &= Y[:, int(lp[300, 0]) - 30:] < lp[300, 1] - 110; g = cv2.morphologyEx(lab[..., 0], cv2.MORPH_CLOSE, np.ones((9, 9))) - blur(lab[..., 0], .8); lock = br & ((lab[..., 0] < 41) | (g > 4.5)); cv2.imwrite(D + 'lock.jpg', np.where(lock[..., None], ph[..., ::-1] * .5 + [0, 0, .5], ph[..., ::-1]) * 255); painted = blur(cv2.dilate(lock.astype(np.uint8), np.ones((13, 13))).astype(np.float32), 5); skin = np.maximum(skin, (cv2.erode(hull, np.ones((9, 9))) > 0) & (Y > top - 10)); face = skin * (1 - np.clip(painted * 1.4, 0, 1))
else: painted, face = None, skin
box = cv2.dilate(hull, np.ones((3, 3)), iterations=1); reach = np.zeros_like(hull); cv2.ellipse(reach, (1020, 1040), (560, 830), 0, 0, 360, 255, -1); face = face * (reach > 0)
bk = blur(face, 45) + 1e-3; low = blur(lab[..., 0] * face, 45) / bk; ref = np.median(low[(hull > 0)]); lab2 = lab.copy(); lab2[..., 0] = lab[..., 0] + (ref - low) * .72 * np.clip(bk * 1.5, 0, 1)
# specular glints of the studio light: clamp highlights above the local skin
loc = blur(lab2[..., 0] * face, 14) / (blur(face, 14) + 1e-3); hi = lab2[..., 0] - loc; lab2[..., 0] = np.where((face > 0) & (hi > 3), loc + 3 + (hi - 3) * .4, lab2[..., 0])
flat = np.clip(cv2.cvtColor(lab2, cv2.COLOR_LAB2RGB), 0, 1)
if WHO == 'vera': # painted lashes and the open eye itself would be drawn out over the lid when it closes: plain lid skin there; the lashes are modelled
    mk = np.zeros((2048, 2048), np.uint8); sh_ = np.zeros((2048, 2048), np.float32)
    for up, lo in (([33, 246, 161, 160, 159, 158, 157, 173, 133], [155, 154, 153, 145, 144, 163, 7]), ([263, 466, 388, 387, 386, 385, 384, 398, 362], [382, 381, 380, 374, 373, 390, 249])):
        cv2.fillPoly(mk, [lp[up + lo].astype(np.int32)], 255); cv2.polylines(mk, [(lp[up] - [0, 11]).astype(np.int32)], False, 255, 24); cv2.polylines(mk, [(lp[[up[0]] + lo[::-1]] + [0, 3]).astype(np.int32)], False, 255, 9); cv2.polylines(sh_, [lp[up].astype(np.int32)], False, 1., 8)
    y_, x_ = np.nonzero(mk); b_ = np.s_[y_.min() - 60:y_.max() + 60, x_.min() - 60:x_.max() + 60]; im_ = (flat[b_] * 255).astype(np.uint8).copy(); im_ = cv2.inpaint(im_, mk[b_], 14, cv2.INPAINT_TELEA).astype(np.float32) / 255; gr = np.random.default_rng(2).normal(size=im_.shape[:2]).astype(np.float32); im_ = im_ * (1 + cv2.GaussianBlur(gr, (0, 0), 1.6)[..., None] * .10 * (mk[b_] > 0)[..., None]) * (1 - .22 * np.clip(cv2.GaussianBlur(sh_, (0, 0), 5)[b_], 0, 1)[..., None] * np.array([.8, 1, 1.05])); s_ = cv2.GaussianBlur((mk[b_] > 0).astype(np.float32), (0, 0), 2)[..., None]; flat[b_] = flat[b_] * (1 - s_) + im_ * s_
cv2.imwrite(D + 'face_flat.jpg', flat[..., ::-1] * 255)
up = lambda a: cv2.resize(a, (S, S), interpolation=cv2.INTER_CUBIC)
S2 = 2048; i2, _, b2 = uvras(S2); m2 = i2 >= 0; T2 = lambda a: interp(i2, b2, a[F[ff]].astype(np.float32))
P2, N2 = T2(V), T2(N); N2 /= np.linalg.norm(N2, axis=2, keepdims=True) + 1e-9
q = w['q']; lt = w['Lt'][w['ok']]; pr = proj(q, lt); fix = RBFInterpolator(pr, lp[w['ok']] - pr, smoothing=30, kernel='thin_plate_spline')
pv = proj(q, V); pv = pv + fix(np.clip(pv, lp.min(0), lp.max(0))); vd = w['cam'] - P2; vd /= np.linalg.norm(vd, axis=2, keepdims=True) + 1e-9; fc = (vd * N2).sum(2); del vd
ids, _z, bc = uvras(S); del _z; m = ids >= 0; pt = interp(ids, bc, pv[F[ff]].astype(np.float32)); del bc; gc.collect()
Cp = np.clip(cv2.remap(flat.astype(np.float32), pt[..., 0] - .5, pt[..., 1] - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1); pt2 = cv2.resize(pt, (S2, S2), interpolation=cv2.INTER_NEAREST); del pt
wp = np.clip((fc - .30) / .34, 0, 1) * cv2.remap(blur(np.maximum(cv2.erode(face, np.ones((15, 15))), cv2.dilate(face, np.ones((9, 9)), iterations=14) * (np.mgrid[0:2048, 0:2048][0] < 820) * (0 if painted is not None else 1) * (cv2.dilate((lab[..., 0] < (90 if WHO == 'vera' else 56)).astype(np.uint8), np.ones((3, 3))) > 0)), 9), pt2[..., 0], pt2[..., 1], cv2.INTER_LINEAR); wp = wp * wp * (3 - 2 * wp); wp[~m2] = 0
if WHO == 'vera': lid_ = np.max([np.exp(-(np.maximum(0, np.linalg.norm(P2 - C, axis=2) - .021) / .003) ** 2) for C in np.load(D + 'prep.npz')['eyes']], 0) * np.clip((fc - .02) / .10, 0, 1); wp = np.maximum(wp, lid_ * m2) # the lids, steep as they are, only from the photograph
wp = wp.astype(np.float32)
# --- the scan for sides, ears, neck and scalp
s = np.load(D + 'head_src.npz'); sv, sf, su = s['v'], s['f'], s['uv']; himg = srgb(D + 'hhead_Image_0.png'); sN = normals(sv, sf)
if own('FRINGE_OFF'): hk = np.sort(np.load(D + 'split.npz')['hairfull_F'], 1) @ np.array([1, 1 << 20, 1 << 40]); lk = np.isin(np.sort(sf, 1) @ np.array([1, 1 << 20, 1 << 40]), hk) & (sv[sf][..., 1].mean(1) < -.03); sf, su = sf[~lk], su[~lk]
if WHO == 'vera': from longhair import bust; b_ = bust(D); c_ = b_[5]; ok_ = (~b_[4] | (sv[sf][..., 2].mean(1) > 1.655)) & ((c_ @ [.3, .59, .11]) > .16); sf, su = sf[ok_], su[ok_] # neck and what lies behind the ears take their colour from skin, not from the hair before them
p2, n2 = P2[m2], N2[m2]
dd, kk = cKDTree(sv[sf].mean(1)).query(p2, 6, workers=2); fn = np.cross(sv[sf[:, 1]] - sv[sf[:, 0]], sv[sf[:, 2]] - sv[sf[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
t = kk[np.arange(len(p2)), (dd + .02 * (1 - (fn[kk] * n2[:, None]).sum(2))).argmin(1)]; del dd, kk
bare = np.linalg.norm(sv[sf[t]].mean(1) - p2, axis=1) > .011
a, b, c = sv[sf[t, 0]], sv[sf[t, 1]], sv[sf[t, 2]]; v0, v1, v2 = b - a, c - a, p2 - a; d00, d01, d11, d20, d21 = [(x * y).sum(1) for x, y in ((v0, v0), (v0, v1), (v1, v1), (v2, v0), (v2, v1))]; den = d00 * d11 - d01 ** 2 + 1e-20
bv, bw = np.clip((d11 * d20 - d01 * d21) / den, 0, 1), np.clip((d00 * d21 - d01 * d20) / den, 0, 1); bs = np.maximum(1, bv + bw); bv, bw = bv / bs, bw / bs; ba = 1 - bv - bw; mixu = lambda A: A[:, 0] * ba[:, None] + A[:, 1] * bv[:, None] + A[:, 2] * bw[:, None]
Cs = np.zeros((S2, S2, 3), np.float32); Cs[m2] = tex(himg, mixu(su[t])); Cs[m2] = np.where(bare[:, None] & (p2[:, 2:] > 1.69), (.21, .157, .118), Cs[m2]) if painted is not None else Cs[m2]; hn = np.zeros((S2, S2, 3), np.float32); hn[m2] = mixu(sN[sf[t]]); del v0, v1, v2, a, b, c, d00, d01, d11, d20, d21, den; gc.collect()
Cs = fill(Cs, m2); hn = fill(hn, m2); hn /= np.linalg.norm(hn, axis=2, keepdims=True) + 1e-9
ls = cv2.cvtColor(np.clip(Cs, 0, 1), cv2.COLOR_RGB2LAB); lpc = cv2.cvtColor(cv2.resize(Cp, (S2, S2), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2LAB); isskin = (ls[..., 1] > own('SCAN_A', own('SKIN_A', 13) - 2)) & (ls[..., 0] > 42); ov = m2 & (wp > .25) & (wp < .8) & isskin
mu1, mu2 = ls[ov].mean(0), lpc[ov].mean(0); print('match', mu1, mu2); shift = np.broadcast_to(mu2 - mu1, ls.shape).astype(np.float32)
if own('FRINGE_OFF'): # the photograph is the better judge of tone wherever it is near, not only on the average
    near_ = m2 & (wp > .15) & isskin; k_ = blur(near_.astype(np.float32), 70)[..., None]; shift = (np.stack([blur((lpc[..., i] - ls[..., i]) * near_, 70) for i in range(3)], 2) + shift * .02) / (k_ + .02); w3 = (np.clip((-.012 - P2[..., 1]) / .05, 0, 1) * np.clip((P2[..., 2] - 1.548) / .03, 0, 1))[..., None]; shift = shift * w3 + (mu2 - mu1).astype(np.float32) * (1 - w3) # the same on both sides of a seam in the picture
    # dark scraps that the locks left on the scan's forehead
    top_ = m2 & (P2[..., 1] < -.062) & (P2[..., 2] > 1.672); good = (top_ & isskin & (ls[..., 0] > np.percentile(ls[..., 0][top_ & isskin], 30))).astype(np.float32); gk = blur(good, 26)[..., None] + 1e-4; mean_ = np.stack([blur(ls[..., i] * good, 26) for i in range(3)], 2) / gk; scrap = top_ & (P2[..., 2] < 1.722) & (ls[..., 0] < mean_[..., 0] - 3); sc = np.clip(blur(cv2.dilate(scrap.astype(np.uint8), np.ones((9, 9))).astype(np.float32), 4) * 1.3, 0, 1)[..., None] * (gk > .01); ls = ls * (1 - sc) + mean_ * sc; isskin = isskin | (sc[..., 0] > .5)
if own('FRINGE_OFF'): # at the temples the scan's hair ends in torn scraps: one soft outline instead, and skin where a scrap was
    ns = ~isskin & m2 & (P2[..., 2] > 1.53) & (P2[..., 1] < .02); K_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)); body_ = cv2.morphologyEx(ns.astype(np.uint8), cv2.MORPH_OPEN, K_); ear_ = (np.abs(P2[..., 0]) > .072) & (P2[..., 2] < 1.655) & (P2[..., 1] > -.035); keep_ = (blur(body_.astype(np.float32), 14) > .55) | ear_; gone = blur(cv2.dilate((ns & ~keep_).astype(np.uint8), np.ones((9, 9))).astype(np.float32), 3)[..., None]
    sk_ = (m2 & isskin & (ls[..., 0] > 50)).astype(np.float32); kk = blur(sk_, 34)[..., None] + 1e-4; near3 = np.stack([blur(ls[..., i] * sk_, 34) for i in range(3)], 2) / kk; g3 = np.minimum(1, gone * 1.8) * (kk > .004); ls = ls * (1 - g3) + near3 * g3; isskin = isskin | ((ns & ~keep_) & (g3[..., 0] > .5))
if own('FRINGE_OFF'): # no T-shirt painted on the neck: the knitted band makes that edge
    tee = m2 & (P2[..., 2] < 1.56) & (P2[..., 2] > 1.482) & ((ls[..., 2] < 8) | (ls[..., 0] < 40)); nk = (m2 & (P2[..., 2] < 1.53) & isskin & ~tee).astype(np.float32); kk = blur(nk, 60)[..., None] + 1e-4; tt = blur(cv2.dilate(tee.astype(np.uint8), np.ones((11, 11))).astype(np.float32), 3)[..., None]; base_ = ls[nk > 0].mean(0); near2 = (np.stack([blur(ls[..., i] * nk, 60) for i in range(3)], 2) + base_ * .01) / (kk + .01); ls = np.where(tt > .02, ls * (1 - np.minimum(1, tt * 1.6)) + near2 * np.minimum(1, tt * 1.6), ls); isskin = isskin | (tt[..., 0] > .3)
ls = ls + shift * blur(isskin.astype(np.float32), 10)[..., None]
hz = blur((~isskin & m2).astype(np.float32), own('HAIR_EDGE', 5)) * (P2[..., 2] > 1.52); hz = np.clip((hz + (blur(np.random.default_rng(6).normal(size=(S2, S2)).astype(np.float32), 3) * 5 * hz * (1 - hz) if own('HAIR_EDGE') else 0)) * 1.6 - .3, 0, 1)[..., None]
if WHO == 'vera': hz = hz * (1 - blur(((np.abs(P2[..., 0]) < .068) & (P2[..., 1] < -.058) & (P2[..., 2] < 1.69) | (P2[..., 2] < 1.60)).astype(np.float32), 6))[..., None] # brows and lids are no scalp, nor is the neck
hb = np.stack([blur(ls[..., i] * (~isskin & m2), 22) / (blur((~isskin & m2).astype(np.float32), 22) + 1e-3) for i in range(3)], 2); hb[..., 0] += (-9 if WHO == 'vera' else 5) + blur(np.random.default_rng(1).normal(size=(S2, S2)).astype(np.float32), 1.6) * 22; hb[..., 1:] = hb[..., 1:] * .6 + np.array([1., 3] if WHO == 'vera' else [9., 17]) * .4; hb = own('SCALP')(hb, P2) if own('SCALP') else hb; ls = ls * (1 - hz) + hb * hz # scalp under the strands: plain hair tone, not a mosaic of strand sides
Csm = up(np.clip(cv2.cvtColor(ls.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1)); W4 = np.clip(up(wp), 0, 1)[..., None]; C = np.clip(Csm * (1 - W4) + Cp * W4, 0, 1); del Csm, Cp, W4, ls, lpc, Cs; gc.collect(); C = fill(C, m)
cv2.imwrite(D + 'head_color.png', cv2.convertScaleAbs(C[..., ::-1], alpha=255))
# --- normals: scan form beyond the mesh, wrinkles and pores from the photo's fine luminance
e1, e2 = V[F[ff][:, 1]] - V[F[ff][:, 0]], V[F[ff][:, 2]] - V[F[ff][:, 0]]; u1, u2 = U[ff][:, 1] - U[ff][:, 0], U[ff][:, 2] - U[ff][:, 0]; r = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1] + 1e-15
tg = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / r[:, None]; bt = (e2 * u1[:, 0:1] - e1 * u2[:, 0:1]) / r[:, None]
acc = lambda x: (lambda A: [np.add.at(A, F[ff][:, i], x) for i in range(3)] and A)(np.zeros_like(V)); tlen = np.linalg.norm(tg, axis=1); blen = np.linalg.norm(bt, axis=1)
Tt = T2(acc(tg)); Tt -= N2 * (Tt * N2).sum(2, keepdims=True); Tt /= np.linalg.norm(Tt, axis=2, keepdims=True) + 1e-9; Bt = np.cross(N2, Tt); Bt *= np.sign((Bt * T2(acc(bt))).sum(2, keepdims=True))
lt3 = np.stack([(hn * Tt).sum(2), (hn * Bt).sum(2), (hn * N2).sum(2)], 2); lt3[..., 2] = np.maximum(lt3[..., 2], .35); lt3 /= np.linalg.norm(lt3, axis=2, keepdims=True); ks = .75 * np.clip((lt3[..., 2] - .6) / .3, 0, 1) * m2
gx, gy = up(blur((lt3[..., 0] / lt3[..., 2] * ks).astype(np.float32), 1.2)), up(blur((lt3[..., 1] / lt3[..., 2] * ks).astype(np.float32), 1.2)); del Tt, Bt, lt3, hn, P2; gc.collect()
mu = np.zeros((S, S), np.float32); mu[m] = tlen[ids[m]] / S; mv = np.zeros((S, S), np.float32); mv[m] = blen[ids[m]] / S; mu, mv = np.maximum(mu, 2e-5), np.maximum(mv, 2e-5); del ids
Lf = cv2.cvtColor(C.astype(np.float32), cv2.COLOR_RGB2LAB)[..., 0].copy(); band = (blur(Lf, 1.6) - blur(Lf, 9)) + (blur(Lf, 6) - blur(Lf, 26)) * .9; hgt = np.clip(band, -9, 5) * own('WRINKLES', 1) * 2.3e-5 * (.35 + .65 * up(wp)); del Lf
rg = np.random.default_rng(3); po = blur(rg.normal(size=(S, S)).astype(np.float32), 2.4); po /= po.std(); po2 = blur(rg.normal(size=(S, S)).astype(np.float32), 5); po2 /= po2.std(); hgt += (np.minimum(po, .3) * 9e-6 + po2 * 6e-6) * own('PORES', 1); del po
hgt = hgt.astype(np.float32)
nx = gx - np.clip(cv2.Sobel(hgt, cv2.CV_32F, 1, 0, ksize=3) / 8 / mu, -.6, .6); ny = gy + np.clip(cv2.Sobel(hgt, cv2.CV_32F, 0, 1, ksize=3) / 8 / mv, -.6, .6); del gx, gy, hgt, mu, mv; gc.collect()
nz = 1 / np.sqrt(1 + nx * nx + ny * ny); n3 = np.stack([nx * nz, ny * nz, nz], 2).astype(np.float32); del nz; n3 = fill(n3, m)
cv2.imwrite(D + 'head_normal.png', ((n3 * .5 + .5)[..., ::-1] * 255).round().clip(0, 255).astype(np.uint8)); del n3, nx, ny; gc.collect()
# --- roughness (g), thinness for light bleeding through (r), openness to the room (b)
pp = T2(uvp); g = lambda x, y, sx, sy: np.exp(-(((pp[..., 0] - x) / sx) ** 2 + ((pp[..., 1] - y) / sy) ** 2))
Lm = np.load(D + 'exlm0.npy'); at = lambda i: Lm[i, :2]; band = cv2.resize(band, (S2, S2), interpolation=cv2.INTER_AREA); po2 = cv2.resize(po2, (S2, S2), interpolation=cv2.INTER_AREA)
oil = .75 * g(*at(9), 130, 95) + .55 * g(*at(10), 160, 60) + .9 * g(*at(4), 42, 70) + .5 * g(*at(6), 30, 70) + .35 * g(*at(199), 60, 40); lips = np.clip(1.4 * g(*((at(13) + at(14)) / 2), 82, 24), 0, 1); mat = g(*at(205), 60, 60) + g(*at(425), 60, 60)
inface = np.clip(wp * 2, 0, 1); ro = .56 - .15 * np.clip(oil, 0, 1) * inface + .05 * np.clip(mat, 0, 1) * inface - .10 * lips * inface + .035 * np.clip(-band / 5, -1, 1) + .03 * po2
mesh = trimesh.Trimesh(V, F[ff], process=False); rgn = np.random.default_rng(5); acc_t = np.zeros(len(V)); esc = np.zeros(len(V))
for _ in range(8):
    dirs = -N + rgn.normal(size=N.shape) * .45; dirs /= np.linalg.norm(dirs, axis=1, keepdims=True); loc, ray, _ = mesh.ray.intersects_location(V - N * .0006, dirs, multiple_hits=False); dist = np.full(len(V), .06); dist[ray] = np.linalg.norm(loc - (V - N * .0006)[ray], axis=1); acc_t += np.exp(-dist / .0045)
for _ in range(48):
    dirs = rgn.normal(size=N.shape); dirs = N + dirs / np.linalg.norm(dirs, axis=1, keepdims=True) * .98; dirs /= np.linalg.norm(dirs, axis=1, keepdims=True); esc += ~mesh.ray.intersects_any(V + N * .0008, dirs)
orm = fill(np.stack([T2(np.clip(acc_t / 8 * 1.6, 0, 1)[:, None])[..., 0], np.clip(ro, .25, .8), np.clip(.35 + .75 * T2((esc / 48)[:, None])[..., 0], 0, 1)], 2).astype(np.float32), m2); cv2.imwrite(D + 'head_orm.png', (orm[..., ::-1] * 255).round().clip(0, 255).astype(np.uint8))
# --- expression colour changes, cropped to the face in the neutral tile's plane
x0, y0, x1, y1 = 268, 300, 900, 932; meta = [x0 / 1168, y0 / 1168, x1 / 1168, y1 / 1168]; tiles = []
# broad soft shading is the job of the moving shape; creases and flushes stay
def soften(d, i): # in a child the folds beside nose and mouth are soft and shallow: what darkens the cheeks is blurred and mostly taken away; brows, lids and lips keep theirs
    if not own('CREASE') or i not in (3, 4, 5, 7, 10): return d
    y, x = np.mgrid[0:1168, 0:1168].astype(np.float32); a_ = np.clip((y - 545) / 50, 0, 1) * (1 - np.clip(1.6 - np.hypot((x - 582) / 105, (y - 722) / 34), 0, 1)) ; l_ = d.mean(2); s_ = blur(l_, 9); t_ = np.where(s_ < 0, s_ * own('CREASE'), s_ * .6); return d + ((t_ - l_ * np.where(l_ < 0, 1, .7)) * a_)[..., None]
for i in range(1, 12): d = np.load(D + f'delta_{i}.npy').astype(np.float32); d = soften((d - .62 * blur(d, 20)), i)[y0:y1, x0:x1]; tiles.append(np.clip(cv2.resize(d, (512, 512), interpolation=cv2.INTER_AREA) * 1.25 + .5, 0, 1))
tiles.append(np.full_like(tiles[0], .5)); sheet = np.vstack([np.hstack(tiles[a:a + 4]) for a in (0, 4, 8)]); cv2.imwrite(D + 'expr_delta.png', (sheet * 255).round().astype(np.uint8)); print('delta crop', meta)
# look
tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); tg0 = [0, -.05, 1.63]; Cd = cv2.resize(C, (2048, 2048), interpolation=cv2.INTER_AREA)
cv2.imwrite(D + 'a.jpg', np.hstack([view([(V, F[ff], U[ff], Cd)], tg0, az, 0, 1.3, 13, 700) for az in (0, 40, 90)])[..., ::-1])
