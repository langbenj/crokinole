"""look.py out.jpg [az] [who's looks...]: the finished head with looks applied, drawn here in seconds, next to the photograph of the look. Needs CROK_DUMP=1 assemble.py high."""
import os, sys, pickle, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from who import D, own, TEX
from expr_names import NAMES
from ras import raster, interp, normals, tex
from PIL import Image
parts = pickle.load(open(D + 'parts.pkl', 'rb')); rd = lambda n: np.asarray(Image.open(f'{TEX}{n}_high.webp').convert('RGB')).astype(np.float32) / 255
T = {n: rd(n) for n in ('head_color', 'expr', 'hair_color', 'cloth_color', 'eye')}; S = 640
COL = dict(mouth=(.22, .07, .06), gum=(.50, .26, .23), teeth=(.86, .81, .74), tongue=(.5, .2, .18), lash=(.2, .13, .09), neckband=(.55, .55, .55), wet=None, cornea=None, lidshade=None, haircard=None, hands=None)
ZOOM = {'eyes': (1.64, .14), 'mouth': (1.565, .12), 'collar': (1.46, .24)}.get(next((a for a in sys.argv if a in ('eyes', 'mouth', 'collar')), ''))
CARDS = 'cards' in sys.argv; looks = [a for a in sys.argv[3:] if a.split('*')[0] in NAMES]; az = float(sys.argv[2])
def draw(look):
    look, w = (look.split('*') + ['1'])[:2]; w = float(w)
    P_, Z_, A_, I_ = [], [], [], []; a = np.radians(az); back = np.array([np.sin(a), -np.cos(a), 0]); right = np.array([np.cos(a), np.sin(a), 0]); up = np.array([0, 0, 1.]); tgt = np.array([.002, -.02, 1.612]) if not ZOOM else np.array([.002, -.09, ZOOM[0]]); f = S / (.30 if not ZOOM else ZOOM[1])
    use = []
    for p in parts:
        if COL.get(p['name'], 1) is None and not (p['name'] == 'haircard' and CARDS): continue
        P = p['P'] + sum((p['M'][k] * w for k in p['M'] if k in ((f'{look}_U', f'{look}_L') if look != 'shut' else ('blink_l', 'blink_r', 'shut_U', 'shut_L'))), np.zeros(3))
        F = p['F']; F = F[P[F][..., 2].min(1) > 1.38]; N = normals(P, p['F']) if len(p['M']) else p['N']; d = P - tgt; z = 1.2 - d @ back; q = np.stack([S / 2 + f * (d @ right) / z * 1.2, S / 2 - f * (d @ up) / z * 1.2], 1)
        if p['name'] in ('skin', 'mouth', 'teeth', 'eye'): F = F[np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]) < 0]
        if not len(F): continue
        if p['name'] == 'hair' and own('COMBED'): al = np.asarray(Image.open(f'{TEX}hair_color_high.webp'))[..., 3]; q_ = p['U'][F].mean(1); F = F[al[np.clip(((1 - q_[:, 1]) * 2048).astype(int), 0, 2047), np.clip((q_[:, 0] * 2048).astype(int), 0, 2047)] > 128]
        U = p['U'][F]; u1 = p['uv1'][F] if p['uv1'] is not None else U * 0; lip = np.zeros((len(P), 2))
        if 'lip' in p: L = p['lip'] * 16; ks = ['breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'smirk']; v = np.zeros(8); v[0] = 1; v[1 + ks.index(look) if look in ks else 0] = w if look in ks else 1; lip = np.stack([L[:, :8] @ v, L[:, 8:] @ v], 1)
        tone = p['col'] if p['col'] is not None else np.ones((len(P), 1)); P_.append(q[F]); Z_.append(z[F]); A_.append(np.concatenate([N[F], U, u1, lip[F], np.abs(tone[F]) * 1.], 2)); I_.append(np.full(len(F), len(use))); use.append(p['name'])
    ids, _, bc = raster(np.concatenate(P_), np.concatenate(Z_), S, S); at = interp(ids, bc, np.concatenate(A_)); I_ = np.concatenate(I_); m = ids >= 0; im = np.full((S, S, 3), .45, np.float32); mi = I_[ids[m]]; at = at[m]; n = at[:, :3] / np.maximum(np.linalg.norm(at[:, :3], axis=1, keepdims=True), 1e-9); c = np.zeros((len(mi), 3))
    for k, nm in enumerate(use):
        s = mi == k
        if not s.any(): continue
        uv = at[s][:, 3:5]
        if nm == 'skin':
            c[s] = tex(T['head_color'], uv)
            if look != 'neutral':
                v = at[s][:, 5:7]; i = NAMES.index(look) - 1; x0, y0, sz = .2294521, .2568493, .5410959; q = (v - [x0, y0]) / sz; ok = ((q > .008) & (q < .992)).all(1); e = tex(T['expr'], np.stack([(q[:, 0] + i % 4) / 4, 1 - (q[:, 1] + i // 4) / 3], 1)); u = 1 - np.clip((v[:, 1] * 1168 - 540) / 90, 0, 1); c[s] += (e - .50196) / 1.25 * (ok * (.68 + .32 * u))[:, None] * w
        elif nm in ('hair', 'cloth', 'eye'): c[s] = tex(T[nm + '_color' if nm != 'eye' else nm], uv)
        else: c[s] = COL.get(nm) or (.5, .5, .5)
        if nm in ('teeth', 'gum', 'tongue'): q = np.maximum(at[s][:, 7:9], 0); q = q / np.sqrt(q * q + 25); c[s] *= np.minimum(1, 1.6 * (.7 * q[:, 0] + .3 * q[:, 1]))[:, None] ** .45 * at[s][:, 9:10] ** .45
    L_ = right * -.35 + up * .45 + back * .85; L_ /= np.linalg.norm(L_); im[m] = np.clip(c, 0, 1) * (.55 + .52 * np.clip(n @ L_, 0, 1))[:, None]; return np.clip(im, 0, 1)
out = []
for l in looks:
    a = draw(l); f = own('LOOKS') and own('LOOKS') + ('front' if l == 'neutral' else l.split('*')[0]) + '.png'; b = cv2.resize(cv2.imread(f)[330:2370, 420:2460], (S, S), interpolation=cv2.INTER_AREA)[..., ::-1] / 255. if f and os.path.exists(f) and not ZOOM else a * 0; out.append(np.vstack([a, b]))
cv2.imwrite(sys.argv[1], (np.hstack(out)[..., ::-1] * 255).astype(np.uint8))
