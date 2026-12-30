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
Y, X = np.mgrid[0:2048, 0:2048]; skin = ((lab[..., 1] > own('SKIN_A', 13)) & (lab[..., 0] > own('SKIN_L', 42) - 4)).astype(np.float32); skin = cv2.morphologyEx(cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((9, 9))), cv2.MORPH_CLOSE, np.ones((41, 41)))
if own('FRINGE_OFF'): # locks that hang over his forehead are there in three dimensions: painted on the skin as well they would show twice
    top = np.minimum.accumulate(np.interp(np.arange(2048), *(lambda q: (q[:, 0], q[:, 1]))(lp[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300]])))[None] - 46; br = Y < top; br[:, :int(lp[70, 0]) + 30] &= Y[:, :int(lp[70, 0]) + 30] < lp[70, 1] - 110; br[:, int(lp[300, 0]) - 30:] &= Y[:, int(lp[300, 0]) - 30:] < lp[300, 1] - 110; g = cv2.morphologyEx(lab[..., 0], cv2.MORPH_CLOSE, np.ones((9, 9))) - blur(lab[..., 0], .8); lock = br & ((lab[..., 0] < 41) | (g > 4.5)); cv2.imwrite(D + 'lock.jpg', np.where(lock[..., None], ph[..., ::-1] * .5 + [0, 0, .5], ph[..., ::-1]) * 255); painted = blur(cv2.dilate(lock.astype(np.uint8), np.ones((13, 13))).astype(np.float32), 5); skin = np.maximum(skin, (cv2.erode(hull, np.ones((9, 9))) > 0) & (Y > top - 10)); face = skin * (1 - np.clip(painted * 1.4, 0, 1))
else: painted, face = None, np.maximum(skin, cv2.erode(hull, np.ones((31, 31))) > 0).astype(np.float32) if own('LOOKS') else skin # inside the face all is skin, grey stubble too
if own('BY_FORM') and painted is not None: # under the fringe the forehead is painted on from what shows of it between the locks, so photograph and scan do not meet in the middle of it
    zone_ = cv2.dilate(hull, np.ones((61, 61))) > 0; bad_ = np.clip(painted * 1.6 + (blur(((skin < .5) | (lab[..., 0] < 47)).astype(np.float32), 4) * 1.6) * (Y < top + 6), 0, 1) * (Y < top + 30); ok_ = ((bad_ < .02) & (skin > .5) & zone_ & (lab[..., 0] > 50)).astype(np.float32); fl_ = sum(k_ * np.stack([blur(lab[..., i] * ok_, r_) for i in range(3)], 2) for r_, k_ in ((14, 1.), (44, .05), (130, .002))) / (sum(k_ * blur(ok_, r_) for r_, k_ in ((14, 1.), (44, .05), (130, .002))) + 1e-6)[..., None]
    lab = (lab * (1 - bad_[..., None]) + fl_ * bad_[..., None]).astype(np.float32); face = np.maximum(skin * (1 - np.clip(painted * 1.4, 0, 1)), ((bad_ > .3) & zone_).astype(np.float32)); painted = np.zeros_like(painted)
box = cv2.dilate(hull, np.ones((3, 3)), iterations=1); reach = np.zeros_like(hull); cv2.ellipse(reach, (1020, 1040), (560, 830), 0, 0, 360, 255, -1); face = face * (reach > 0)
if own('SKULL'): # a photograph with the whole hairline: the first centimeter of hair behind it, combed back from the skin, comes from there too
    lone = cv2.connectedComponents((skin > 0).astype(np.uint8))[1]; into = cv2.distanceTransform((lone != lone[1000, 1020]).astype(np.uint8), cv2.DIST_L2, 5); band_ = np.clip((125 - into) / 60, 0, 1) * (Y < 880); face = np.maximum(face * (lone == lone[1000, 1020]), band_).astype(np.float32)
bk = blur(face, 45) + 1e-3; low = blur(lab[..., 0] * face, 45) / bk; ref = np.median(low[(hull > 0)]); lab2 = lab.copy(); lab2[..., 0] = lab[..., 0] + (ref - low) * own('FLAT', .72) * np.clip(bk * 1.5, 0, 1)
# specular glints of the studio light: clamp highlights above the local skin
loc = blur(lab2[..., 0] * face, 14) / (blur(face, 14) + 1e-3); hi = lab2[..., 0] - loc; lab2[..., 0] = np.where((face > 0) & (hi > 3), loc + 3 + (hi - 3) * .4, lab2[..., 0])
flat = np.clip(cv2.cvtColor(lab2, cv2.COLOR_LAB2RGB), 0, 1)
if own('FOLD_SHADE'): # folds beside nose and mouth: the form has them, so of the shade the photograph drew there only a part stays; lips, nostrils and brows keep theirs
    lf = cv2.cvtColor(flat.astype(np.float32), cv2.COLOR_RGB2LAB); no = np.zeros((2048, 2048), np.uint8)
    for ix in ([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276], [98, 97, 2, 326, 327, 294, 278, 344, 1, 115, 48, 64]): cv2.fillPoly(no, [cv2.convexHull(lp[ix].astype(np.int32))], 1)
    ok_ = (cv2.dilate(no, np.ones((25, 25))) == 0) & (cv2.erode(hull, np.ones((41, 41))) > 0) & (Y > lp[168, 1]); ok_ = blur(ok_.astype(np.float32), 9); g = (cv2.dilate(no, np.ones((9, 9))) == 0).astype(np.float32); a_, b_ = ((lambda k: np.stack([blur(lf[..., i] * g, k) for i in range(3)], 2) / (blur(g, k) + 1e-3)[..., None])(k) for k in (10, 42)); up_ = np.clip(b_ - a_, [0, -9, -9], [22, 9, 9]) * [own('FOLD_SHADE'), .5, .5]; lf = lf + up_ * (np.clip((b_ - a_)[..., 0] / 2, 0, 1) * ok_)[..., None]
    # and the dark line between closed lips: on lips that open it would hang as rags from both of them
    ln_ = np.zeros((2048, 2048), np.float32); q_ = lp[[61, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 291]].astype(np.int32); cv2.polylines(ln_, [q_], False, .75, 15); [cv2.circle(ln_, tuple(int(v) for v in lp[i]), 24, 1., -1) for i in (61, 291)]
    lb_ = lf.astype(np.float32); cl_ = blur(cv2.morphologyEx(blur(lb_, 1.2), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))), 4); w_ = blur(ln_, 4)[..., None]; lf = lb_ * (1 - w_) + (cl_ - [2, 0, 0]) * w_; flat = np.clip(cv2.cvtColor(lf.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1).astype(np.float32)
if WHO == 'vera' or own('LID_LINE'): # painted lashes and the open eye itself would be drawn out over the lid when it closes: plain lid skin there; the lashes are modelled
    mk = np.zeros((2048, 2048), np.uint8); sh_ = np.zeros((2048, 2048), np.float32)
    for up, lo in (([33, 246, 161, 160, 159, 158, 157, 173, 133], [155, 154, 153, 145, 144, 163, 7]), ([263, 466, 388, 387, 386, 385, 384, 398, 362], [382, 381, 380, 374, 373, 390, 249])):
        cv2.fillPoly(mk, [lp[up + lo].astype(np.int32)], 255); cv2.polylines(mk, [(lp[up] - [0, 13]).astype(np.int32)], False, 255, 32); cv2.polylines(mk, [(lp[[up[0]] + lo[::-1]] + [0, 3]).astype(np.int32)], False, 255, 9); cv2.polylines(sh_, [lp[up].astype(np.int32)], False, 1., 8)
    fold = np.zeros((2048, 2048), np.float32); [cv2.polylines(fold, [(lp[up] - [0, 40]).astype(np.int32)], False, 1., 66) for up in ([33, 246, 161, 160, 159, 158, 157, 173, 133], [263, 466, 388, 387, 386, 385, 384, 398, 362])]; close_ = cv2.morphologyEx(blur(flat, 1.5), cv2.MORPH_CLOSE, np.ones((31, 31))); flat = (flat - np.minimum(flat - blur(close_, 5), 0) * .45 * blur(fold, 7)[..., None]).astype(np.float32) # the fold over the lid is deep already in the form: painted at half strength
    if own('CORNERS'): # the photograph's shade in both corners of an eye lies in the form already: drawn on steep skin as well it became a black ring
        lf = cv2.cvtColor(flat.astype(np.float32), cv2.COLOR_RGB2LAB); wd = np.maximum.reduce([np.exp(-(((X - lp[i, 0] - dx) / rx) ** 2 + ((Y - lp[i, 1] + dy) / ry) ** 2) ** 1.5) for i, dx, dy, rx, ry in ((133, 22, 22, 62, 78), (362, -22, 22, 62, 78), (33, -16, 6, 50, 52), (263, 16, 6, 50, 52))]).astype(np.float32); lw = blur(lf[..., 0], 11); lf[..., 0] += np.maximum(0, own('CORNERS') - lw) * .8 * wd; lf[..., 1:] += (np.array([14., 17.5]) - lf[..., 1:]) * (.5 * wd * np.clip((own('CORNERS') - lw) / 12, 0, 1))[..., None]; flat = np.clip(cv2.cvtColor(lf.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1).astype(np.float32)
    y_, x_ = np.nonzero(mk); b_ = np.s_[y_.min() - 90:y_.max() + 90, x_.min() - 90:x_.max() + 90]; im_, mk_ = flat[b_].astype(np.float32), mk[b_] > 0; Lb = cv2.cvtColor(im_, cv2.COLOR_RGB2LAB)[..., 0]
    good = (~(cv2.dilate(mk_.astype(np.uint8), np.ones((5, 5))) > 0) & (Lb > cv2.GaussianBlur(Lb, (0, 0), 30) - 1.5) & (Lb > (52 if not own('SKIN_L') else own('SKIN_L') + 4))).astype(np.float32); fill_ = sum(k_ * cv2.GaussianBlur(im_ * good[..., None], (0, 0), g_) for g_, k_ in ((14, 1.), (34, .05))) / (sum(k_ * cv2.GaussianBlur(good, (0, 0), g_) for g_, k_ in ((14, 1.), (34, .05))) + 1e-5)[..., None]
    gr = np.random.default_rng(2).normal(size=mk_.shape).astype(np.float32); gr = cv2.GaussianBlur(gr, (0, 0), 2.2); fill_ = fill_ * (1 + (gr / gr.std() * .007)[..., None]) * (.965 - own('LASH_LINE', 1) * (.14 * np.clip(cv2.GaussianBlur(sh_, (0, 0), 6)[b_], 0, 1) + .42 * np.clip(cv2.GaussianBlur(sh_, (0, 0), 2)[b_], 0, 1))[..., None] * np.array([.85, 1, 1.05])); s_ = cv2.GaussianBlur(mk_.astype(np.float32), (0, 0), 3)[..., None]; flat[b_] = im_ * (1 - s_) + fill_ * s_
cv2.imwrite(D + 'face_flat.jpg', flat[..., ::-1] * 255)
up = lambda a: cv2.resize(a, (S, S), interpolation=cv2.INTER_CUBIC)
S2 = 2048; i2, _, b2 = uvras(S2); m2 = i2 >= 0; T2 = lambda a: interp(i2, b2, a[F[ff]].astype(np.float32))
P2, N2 = T2(V), T2(N); N2 /= np.linalg.norm(N2, axis=2, keepdims=True) + 1e-9
q = w['q']; lt = w['Lt'][w['ok']]; pr = proj(q, lt); fix = RBFInterpolator(pr, lp[w['ok']] - pr, smoothing=30, kernel='thin_plate_spline')
pv = proj(q, V); pv = pv + fix(np.clip(pv, lp.min(0), lp.max(0))); vd = w['cam'] - P2; vd /= np.linalg.norm(vd, axis=2, keepdims=True) + 1e-9; fc = (vd * N2).sum(2); del vd
ids, _z, bc = uvras(S); del _z; m = ids >= 0; pt = interp(ids, bc, pv[F[ff]].astype(np.float32)); del bc; gc.collect()
Cp = np.clip(cv2.remap(flat.astype(np.float32), pt[..., 0] - .5, pt[..., 1] - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1); pt2 = cv2.resize(pt, (S2, S2), interpolation=cv2.INTER_NEAREST); del pt
wp = np.clip((fc - .30) / .34, 0, 1) * cv2.remap(blur(np.maximum(cv2.erode(face, np.ones((15, 15))), cv2.dilate(face, np.ones((9, 9)), iterations=14) * (np.mgrid[0:2048, 0:2048][0] < 820) * (0 if painted is not None else 1) * (cv2.dilate((lab[..., 0] < (90 if WHO == 'vera' else 56)).astype(np.uint8), np.ones((3, 3))) > 0)), 9), pt2[..., 0], pt2[..., 1], cv2.INTER_LINEAR); wp = wp * wp * (3 - 2 * wp); wp[~m2] = 0
if WHO == 'vera' or own('LID_LINE'): lid_ = np.max([np.exp(-(np.maximum(0, np.linalg.norm(P2 - C, axis=2) - .021) / .003) ** 2) for C in np.load(D + 'prep.npz')['eyes']], 0) * np.clip((fc - .02) / .10, 0, 1); wp = np.maximum(wp, lid_ * m2) # the lids, steep as they are, only from the photograph
wp = wp.astype(np.float32)
# --- the scan for sides, ears, neck and scalp
s = np.load(D + 'head_src.npz'); sv, sf, su = s['v'], s['f'], s['uv']; himg = srgb(D + 'hhead_Image_0.png'); sN = normals(sv, sf)
if own('FRINGE_OFF'): hk = np.sort(np.load(D + 'split.npz')['hairfull_F'], 1) @ np.array([1, 1 << 20, 1 << 40]); lk = np.isin(np.sort(sf, 1) @ np.array([1, 1 << 20, 1 << 40]), hk) & (sv[sf][..., 1].mean(1) < -.03); sf, su = sf[~lk], su[~lk]
if WHO == 'vera': from longhair import bust; b_ = bust(D); c_ = b_[5]; ok_ = (~b_[4] | (sv[sf][..., 2].mean(1) > 1.655)) & ((c_ @ [.3, .59, .11]) > .11); sf, su = sf[ok_], su[ok_] # neck and what lies behind the ears take their colour from skin, not from the hair before them
p2, n2 = P2[m2], N2[m2]
if own('BY_FORM'): # what is hair and what is skin the scan knows by its form; the color of a shaded chin or ear does not tell
    hk = np.sort(np.load(D + 'split.npz')['hairfull_F'], 1) @ np.array([1, 1 << 20, 1 << 40]); ish = np.isin(np.sort(sf, 1) @ np.array([1, 1 << 20, 1 << 40]), hk); mid_ = sv[sf].mean(1); q_ = (p2 - 0); dh_, ds_ = cKDTree(mid_[ish]).query(q_, workers=2)[0], cKDTree(mid_[~ish]).query(q_, workers=2)[0]; er = np.zeros(len(p2), bool)
    for g_ in w['ears']: c_ = g_.mean(0); er |= (np.hypot((p2[:, 1] - c_[1]) / .026, (p2[:, 2] - c_[2] + .001) / .037) < 1) & (p2[:, 0] * np.sign(c_[0]) > np.abs(g_[:, 0]).min() - .004)
    rim_ = np.zeros((S2, S2), np.float32); rim_[m2] = np.exp(-(dh_ / .0045) ** 2) * ~er; form = np.zeros((S2, S2), bool); form[m2] = ((ds_ < dh_ + np.where(np.abs(p2[:, 0]) > .050, -.003, .001)) & (p2[:, 2] < 1.716)) | er | ((p2[:, 2] < 1.56) & (p2[:, 1] < .03)) | ((p2[:, 2] < 1.592) & (p2[:, 1] < .004)); earm = np.zeros((S2, S2), np.float32); earm[m2] = er; sf, su = sf[~ish], su[~ish]; del mid_, ish, hk
dd, kk = cKDTree(sv[sf].mean(1)).query(p2, 6, workers=2); fn = np.cross(sv[sf[:, 1]] - sv[sf[:, 0]], sv[sf[:, 2]] - sv[sf[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
t = kk[np.arange(len(p2)), (dd + .02 * (1 - (fn[kk] * n2[:, None]).sum(2))).argmin(1)]; del dd, kk
bare = np.linalg.norm(sv[sf[t]].mean(1) - p2, axis=1) > .011
a, b, c = sv[sf[t, 0]], sv[sf[t, 1]], sv[sf[t, 2]]; v0, v1, v2 = b - a, c - a, p2 - a; d00, d01, d11, d20, d21 = [(x * y).sum(1) for x, y in ((v0, v0), (v0, v1), (v1, v1), (v2, v0), (v2, v1))]; den = d00 * d11 - d01 ** 2 + 1e-20
bv, bw = np.clip((d11 * d20 - d01 * d21) / den, 0, 1), np.clip((d00 * d21 - d01 * d20) / den, 0, 1); bs = np.maximum(1, bv + bw); bv, bw = bv / bs, bw / bs; ba = 1 - bv - bw; mixu = lambda A: A[:, 0] * ba[:, None] + A[:, 1] * bv[:, None] + A[:, 2] * bw[:, None]
Cs = np.zeros((S2, S2, 3), np.float32); Cs[m2] = tex(himg, mixu(su[t])); Cs[m2] = np.where(bare[:, None] & (p2[:, 2:] > (1.69 if not own('BY_FORM') else 9)), (.21, .157, .118), Cs[m2]) if painted is not None else Cs[m2]; hn = np.zeros((S2, S2, 3), np.float32); hn[m2] = mixu(sN[sf[t]]); del v0, v1, v2, a, b, c, d00, d01, d11, d20, d21, den; gc.collect()
Cs = fill(Cs, m2); hn = fill(hn, m2); hn /= np.linalg.norm(hn, axis=2, keepdims=True) + 1e-9
ls = cv2.cvtColor(np.clip(Cs, 0, 1), cv2.COLOR_RGB2LAB); lpc = cv2.cvtColor(cv2.resize(Cp, (S2, S2), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2LAB); isskin = (ls[..., 1] > own('SCAN_A', own('SKIN_A', 13) - 2)) & (ls[..., 0] > own('SKIN_L', 42)); 
if own('BY_FORM'):
    isskin = form & m2; dark = (ls[..., 0] < 24) | (ls[..., 2] < 2); g_ = (isskin & ~dark).astype(np.float32); lo_ = [blur(ls[..., i] * g_, 40) / (blur(g_, 40) + 1e-3) for i in range(3)]; base_ = ls[(wp > .25) & (wp < .8) & isskin].mean(0); k_ = (blur(g_, 40) > .02)[..., None] * isskin[..., None]
    e_ = blur(earm, 6); ls = (ls + np.stack([(base_[0] - lo_[0]) * .82, (base_[1] - lo_[1]) * (.8 - .5 * e_), (base_[2] - lo_[2]) * .8], 2) * k_).astype(np.float32)
    bad_ = np.clip(blur(cv2.dilate((isskin & dark & (earm < .5)).astype(np.uint8), np.ones((9, 9))).astype(np.float32), 3) * 1.6, 0, 1)[..., None]; g2 = g_ * (bad_[..., 0] < .02); f2 = (np.stack([blur(ls[..., i] * g2, 26) for i in range(3)], 2) + base_ * .003) / (blur(g2, 26) + .003)[..., None]; ls = (ls * (1 - bad_) + f2 * bad_).astype(np.float32)
ov = m2 & (wp > .25) & (wp < .8) & isskin
mu1, mu2 = ls[ov].mean(0), lpc[ov].mean(0); print('match', mu1, mu2); shift = np.broadcast_to(mu2 - mu1, ls.shape).astype(np.float32)
if own('FRINGE_OFF'): # the photograph is the better judge of tone wherever it is near, not only on the average
    near_ = m2 & (wp > .15) & isskin; k_ = blur(near_.astype(np.float32), 70)[..., None]; shift = (np.stack([blur((lpc[..., i] - ls[..., i]) * near_, 70) for i in range(3)], 2) + shift * .02) / (k_ + .02); w3 = (np.clip((-.012 - P2[..., 1]) / .05, 0, 1) * np.clip((P2[..., 2] - 1.548) / .03, 0, 1))[..., None]; shift = shift * w3 + (mu2 - mu1).astype(np.float32) * (1 - w3) # the same on both sides of a seam in the picture
    if not own('BY_FORM'): # dark scraps that the locks left on the scan's forehead
        top_ = m2 & (P2[..., 1] < -.062) & (P2[..., 2] > 1.672); good = (top_ & isskin & (ls[..., 0] > np.percentile(ls[..., 0][top_ & isskin], 30))).astype(np.float32); gk = blur(good, 26)[..., None] + 1e-4; mean_ = np.stack([blur(ls[..., i] * good, 26) for i in range(3)], 2) / gk; scrap = top_ & (P2[..., 2] < 1.722) & (ls[..., 0] < mean_[..., 0] - 3); sc = np.clip(blur(cv2.dilate(scrap.astype(np.uint8), np.ones((9, 9))).astype(np.float32), 4) * 1.3, 0, 1)[..., None] * (gk > .01); ls = ls * (1 - sc) + mean_ * sc; isskin = isskin | (sc[..., 0] > .5)
if own('FRINGE_OFF') and not own('BY_FORM'): # at the temples the scan's hair ends in torn scraps: one soft outline instead, and skin where a scrap was
    ns = ~isskin & m2 & (P2[..., 2] > 1.53) & (P2[..., 1] < .02); K_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)); body_ = cv2.morphologyEx(ns.astype(np.uint8), cv2.MORPH_OPEN, K_); ear_ = (np.abs(P2[..., 0]) > .072) & (P2[..., 2] < 1.655) & (P2[..., 1] > -.035); keep_ = (blur(body_.astype(np.float32), 14) > .55) | ear_; gone = blur(cv2.dilate((ns & ~keep_).astype(np.uint8), np.ones((9, 9))).astype(np.float32), 3)[..., None]
    sk_ = (m2 & isskin & (ls[..., 0] > 50)).astype(np.float32); kk = blur(sk_, 34)[..., None] + 1e-4; near3 = np.stack([blur(ls[..., i] * sk_, 34) for i in range(3)], 2) / kk; g3 = np.minimum(1, gone * 1.8) * (kk > .004); ls = ls * (1 - g3) + near3 * g3; isskin = isskin | ((ns & ~keep_) & (g3[..., 0] > .5))
if own('FRINGE_OFF') and not own('BY_FORM'): # no T-shirt painted on the neck: the knitted band makes that edge
    tee = m2 & (P2[..., 2] < 1.56) & (P2[..., 2] > 1.482) & ((ls[..., 2] < 8) | (ls[..., 0] < 40)); nk = (m2 & (P2[..., 2] < 1.53) & isskin & ~tee).astype(np.float32); kk = blur(nk, 60)[..., None] + 1e-4; tt = blur(cv2.dilate(tee.astype(np.uint8), np.ones((11, 11))).astype(np.float32), 3)[..., None]; base_ = ls[nk > 0].mean(0); near2 = (np.stack([blur(ls[..., i] * nk, 60) for i in range(3)], 2) + base_ * .01) / (kk + .01); ls = np.where(tt > .02, ls * (1 - np.minimum(1, tt * 1.6)) + near2 * np.minimum(1, tt * 1.6), ls); isskin = isskin | (tt[..., 0] > .3)
if own('SIDEBURN'): # a sideburn runs out to a soft point before the ear; the scan's ends in a block
    yf = np.interp(P2[..., 2], *own('SIDEBURN')) + blur(np.random.default_rng(12).normal(size=(S2, S2)).astype(np.float32), 2.5) * .012; off = m2 & (np.abs(P2[..., 0]) > .050) & (P2[..., 2] < 1.662) & (P2[..., 2] > 1.58) & (P2[..., 1] > -.060) & (P2[..., 1] < yf) & (P2[..., 1] < .012); gd = (m2 & isskin & ~off & (ls[..., 0] > 52) & (P2[..., 1] < .0) & (P2[..., 2] < 1.66)).astype(np.float32); kk = sum(k_ * blur(gd, g_) for g_, k_ in ((14, 1.), (50, .05)))[..., None] + 1e-5; near4 = sum(k_ * np.stack([blur(ls[..., i] * gd, g_) for i in range(3)], 2) for g_, k_ in ((14, 1.), (50, .05))) / kk; sw = blur((off & (cv2.dilate((~isskin & m2).astype(np.uint8), np.ones((19, 19))) > 0)).astype(np.float32), 3)[..., None]; sw = np.minimum(1, sw * 1.7); ls = ls * (1 - sw) + near4 * sw; isskin = isskin | off
ls = ls + shift * blur(isskin.astype(np.float32), 10)[..., None]
hz = blur((~isskin & m2).astype(np.float32), own('HAIR_EDGE', 5)) * (P2[..., 2] > 1.52); hz = np.clip((hz + (blur(np.random.default_rng(6).normal(size=(S2, S2)).astype(np.float32), 3) * 5 * hz * (1 - hz) if own('HAIR_EDGE') else 0)) * 1.6 - .3, 0, 1)[..., None]
if own('BY_FORM'): hz = np.maximum(hz, .62 * blur(rim_, 4)[..., None] * (1 + .35 * np.clip(blur(np.random.default_rng(7).normal(size=(S2, S2)).astype(np.float32), 2) * 4, -1, 1))[..., None] * (P2[..., 2:] > 1.60)).astype(np.float32) # hair thins out over a few millimetres, it does not stop
if WHO == 'vera': hz = hz * (1 - blur(((np.abs(P2[..., 0]) < .068) & (P2[..., 1] < -.058) & (P2[..., 2] < 1.69) | (P2[..., 2] < 1.60)).astype(np.float32), 6))[..., None] # brows and lids are no scalp, nor is the neck
np.save(D + 'hz.npy', hz[..., 0].astype(np.float16)) # where the scan had hair painted on: combed.py
hb = np.stack([blur(ls[..., i] * (~isskin & m2), 22) / (blur((~isskin & m2).astype(np.float32), 22) + 1e-3) for i in range(3)], 2); hb[..., 0] += (-9 if WHO == 'vera' else own('SCALP_L', 5)) + blur(np.random.default_rng(1).normal(size=(S2, S2)).astype(np.float32), 1.6) * 22; hb[..., 1:] = hb[..., 1:] * .6 + np.array([1., 3] if WHO == 'vera' else [9., 17]) * .4; hb = own('SCALP')(hb, P2) if own('SCALP') else hb; ls = ls * (1 - hz) + hb * hz  # scalp under the strands: plain hair tone, not a mosaic of strand sides
if own('SKULL'): # sides of the face: tone carried on from the photograph, of the scan only what is fine; its own hairline and earrings lie elsewhere
    import twists as tw; true_ = lambda P: tw.H0 + (P - tw.H0) * own('SIZE')[0]; so_ = tw.inside(P2.reshape(-1, 3), work=True).reshape(S2, S2); gd = (m2 & (wp > .75) & (so_ < -.004) & (lpc[..., 0] > 24)).astype(np.float32); ear_ = np.clip((np.abs(P2[..., 0]) - .083) / .006, 0, 1) * (P2[..., 1] > -.03) * (P2[..., 1] < .035) * (P2[..., 2] < 1.665); base_ = lpc[gd > 0].mean(0)
    far_ = sum(k_ * np.stack([blur(lpc[..., i] * gd, g_) for i in range(3)], 2) for g_, k_ in ((40, 1.), (110, .08))) + base_ * 1e-3; far_ = far_ / (sum(k_ * blur(gd, g_) for g_, k_ in ((40, 1.), (110, .08)))[..., None] + 1e-3); fine_ = np.clip(ls - np.stack([blur(ls[..., i], 14) for i in range(3)], 2), -3, 3) * .5
    side_ = blur((m2 & ((P2[..., 2] > 1.535) & (P2[..., 1] < .03) | (P2[..., 2] <= 1.56))).astype(np.float32), 8) * (1 - blur(ear_.astype(np.float32), 5)); ls = ls * (1 - side_[..., None]) + (far_ + fine_) * side_[..., None]; ls[..., 0] -= 3 * ear_ * 0
Csm = up(np.clip(cv2.cvtColor(ls.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1)); W4 = np.clip(up(wp), 0, 1)[..., None]; C = np.clip(Csm * (1 - W4) + Cp * W4, 0, 1); del Csm, Cp, W4, ls, lpc, Cs; gc.collect(); C = fill(C, m)
if WHO == 'vera': # hair, collar and T-shirt of the scan had left grey patches and dark specks on neck and shoulders: skin there
    c2 = cv2.cvtColor(cv2.resize(C, (S2, S2), interpolation=cv2.INTER_AREA).astype(np.float32), cv2.COLOR_RGB2LAB); zone = m2 & (P2[..., 2] < 1.555) & (wp < .97) | m2 & (P2[..., 2] < 1.50); l_ = c2[..., 0]; ok_ = zone & (c2[..., 1] > 10.5) & (c2[..., 2] > 12) & (l_ > own('SKIN_L', 42) + 4); lm_ = blur(l_ * ok_, 20) / (blur(ok_.astype(np.float32), 20) + 1e-3); ok_ &= l_ > lm_ - 4.5; ok_ &= l_ < blur(l_ * ok_, 45) / (blur(ok_.astype(np.float32), 45) + 1e-3) + (3.0 if own('TWISTS') else 99); bad = zone & ~ok_; bad = cv2.dilate(bad.astype(np.uint8), np.ones((13, 13))) > 0
    gd = (zone & ~bad).astype(np.float32); base_ = c2[gd > 0].mean(0); fl_ = (sum(k_ * np.stack([blur(c2[..., i] * gd, g_) for i in range(3)], 2) for g_, k_ in ((16, 1.), (60, .1))) + base_ * 1e-3) / (sum(k_ * blur(gd, g_) for g_, k_ in ((16, 1.), (60, .1)))[..., None] + 1e-3); bm = blur((bad & zone).astype(np.float32), 5)[..., None]; bm = up(np.minimum(1, bm * 1.6))[..., None] if bm.ndim == 2 else np.clip(up(np.minimum(1, bm[..., 0] * 1.6)), 0, 1)[..., None]
    C = C * (1 - bm) + np.clip(cv2.cvtColor(up(fl_.astype(np.float32)), cv2.COLOR_LAB2RGB), 0, 1) * bm; C = C.astype(np.float32); print('neck cleaned', (bad & zone).sum() / zone.sum())
if own('SKULL'): del far_, fine_, so_; gc.collect(); C = tw.paint(C, cv2.resize(P2.astype(np.float32), (S, S), interpolation=cv2.INTER_NEAREST), up(wp), m, true_, V, F[ff], D); gc.collect()
elif own('TWISTS'): # the scalp begins where the first row of twists does
    fz = up(blur((m2 & (P2[..., 1] < -.02) & (P2[..., 2] > np.interp(P2[..., 1], [-.10, -.060, -.035, -.02], [1.679, 1.679, 1.668, 1.654]))).astype(np.float32), 5))[..., None]; C = (C * (1 - fz) + blur(C.astype(np.float32), 13) * fz).astype(np.float32) # torn hair of the scan along the hairline
    k_ = up(blur((m2 & (P2[..., 2] > np.interp(P2[..., 1], [-.10, -.060, -.035, -.012, .012], [1.688, 1.686, 1.671, 1.658, 1.660]) + .010 * np.clip(1 - np.abs(P2[..., 0] - .034) / .03, 0, 1))).astype(np.float32), 9))[..., None]; k_ = np.clip(k_, 0, 1) * .93; C = (C * (1 - k_) + np.array([.150, .098, .080]) * k_).astype(np.float32)
cv2.imwrite(D + 'head_color.png', cv2.convertScaleAbs(C[..., ::-1], alpha=255))
# --- normals: scan form beyond the mesh, wrinkles and pores from the photo's fine luminance
e1, e2 = V[F[ff][:, 1]] - V[F[ff][:, 0]], V[F[ff][:, 2]] - V[F[ff][:, 0]]; u1, u2 = U[ff][:, 1] - U[ff][:, 0], U[ff][:, 2] - U[ff][:, 0]; r = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1] + 1e-15
tg = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / r[:, None]; bt = (e2 * u1[:, 0:1] - e1 * u2[:, 0:1]) / r[:, None]
acc = lambda x: (lambda A: [np.add.at(A, F[ff][:, i], x) for i in range(3)] and A)(np.zeros_like(V)); tlen = np.linalg.norm(tg, axis=1); blen = np.linalg.norm(bt, axis=1)
Tt = T2(acc(tg)); Tt -= N2 * (Tt * N2).sum(2, keepdims=True); Tt /= np.linalg.norm(Tt, axis=2, keepdims=True) + 1e-9; Bt = np.cross(N2, Tt); Bt *= np.sign((Bt * T2(acc(bt))).sum(2, keepdims=True))
lt3 = np.stack([(hn * Tt).sum(2), (hn * Bt).sum(2), (hn * N2).sum(2)], 2); lt3[..., 2] = np.maximum(lt3[..., 2], .35); lt3 /= np.linalg.norm(lt3, axis=2, keepdims=True); ks = .75 * np.clip((lt3[..., 2] - .6) / .3, 0, 1) * m2 * ((1 - lid_) if WHO == 'vera' or own('LID_LINE') else 1); ks = ks * np.clip((1.690 - P2[..., 2]) / .02, 0, 1) if own('SKULL') else ks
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
def lids(d, i): # what the photographs have in the opening of the eye and on the narrow lid above it does not fit a lid that comes down: there the change is carried in smoothly from the skin around
    if WHO != 'vera' and not own('LID_LINE'): return d
    P_ = np.load(D + 'exlm0.npy')[:, :2]; mk = np.zeros((1168, 1168), np.uint8)
    for up, lo in (([33, 246, 161, 160, 159, 158, 157, 173, 133], [155, 154, 153, 145, 144, 163, 7]), ([263, 466, 388, 387, 386, 385, 384, 398, 362], [382, 381, 380, 374, 373, 390, 249])): cv2.fillPoly(mk, [P_[up + lo].astype(np.int32)], 255); cv2.polylines(mk, [(P_[up] - [0, 8]).astype(np.int32)], False, 255, 24); cv2.polylines(mk, [P_[[up[0]] + lo[::-1] + [up[-1]]].astype(np.int32)], False, 255, 8)
    wide = blur(cv2.dilate(mk, np.ones((33, 33))).astype(np.float32) / 255, 6)[..., None]; k = (mk == 0).astype(np.float32); f = blur(d * k[..., None], 11) / (blur(k, 11) + 1e-3)[..., None]; s = blur(1 - k, 3)[..., None]; e = d * (1 - s) + f * s; e = e * (1 - wide) + blur(e, 5) * wide
    if i == 8: # the fold over the open eye smooths out as the lid comes down
        im0 = cv2.imread(D + 'ex0.png').astype(np.float32) / 255; bd = np.zeros((1168, 1168), np.float32); [cv2.polylines(bd, [(P_[up] - [0, 21]).astype(np.int32)], False, 1., 34) for up in ([33, 246, 161, 160, 159, 158, 157, 173, 133], [263, 466, 388, 387, 386, 385, 384, 398, 362])]; e = e - np.minimum(im0 - cv2.morphologyEx(blur(im0, 1), cv2.MORPH_CLOSE, np.ones((15, 15))), 0) * .55 * blur(bd, 4)[..., None] * (1 - s)
    return e
def soften(d, i): # in a child the folds beside nose and mouth are soft and shallow: what darkens the cheeks is blurred and mostly taken away; brows, lids and lips keep theirs
    if not own('CREASE') or i not in (3, 4, 5, 7, 10): return d
    y, x = np.mgrid[0:1168, 0:1168].astype(np.float32); a_ = np.clip((y - 545) / 50, 0, 1) * (1 - np.clip(1.6 - np.hypot((x - 582) / 105, (y - 722) / 34), 0, 1)) ; l_ = d.mean(2); s_ = blur(l_, 9); t_ = np.where(s_ < 0, s_ * own('CREASE'), s_ * .6); return d + ((t_ - l_ * np.where(l_ < 0, 1, .7)) * a_)[..., None]
for i in range(1, 12): d = np.load(D + f'delta_{i}.npy').astype(np.float32); d = lids(d, i); d = soften((d - .62 * blur(d, 20)), i)[y0:y1, x0:x1]; tiles.append(np.clip(cv2.resize(d, (512, 512), interpolation=cv2.INTER_AREA) * 1.25 + .5, 0, 1))
tiles.append(np.full_like(tiles[0], .5)); sheet = np.vstack([np.hstack(tiles[a:a + 4]) for a in (0, 4, 8)]); cv2.imwrite(D + 'expr_delta.png', (sheet * 255).round().astype(np.uint8)); print('delta crop', meta)
# look
tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); tg0 = [0, -.05, 1.63]; Cd = cv2.resize(C, (2048, 2048), interpolation=cv2.INTER_AREA)
cv2.imwrite(D + 'a.jpg', np.hstack([view([(V, F[ff], U[ff], Cd)], tg0, az, 0, 1.3, 13, 700) for az in (0, 40, 90)])[..., ::-1])
