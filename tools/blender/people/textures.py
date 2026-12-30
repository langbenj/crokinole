"""Final texture set for the web: head (4K), expression sheet, eyes, hair, clothes, hands; plus half-size versions for low quality."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, C, own
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from wrap import D
from mh import MD
OUT = TEX
rd = lambda p: cv2.imread(p)[..., ::-1]
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
def save(name, a, hi, lo, q=86):
    a = np.clip(a, 0, 255).astype(np.uint8)
    for sz, tag in ((hi, 'high'), (lo, 'low')):
        h, w = a.shape[:2]; k = sz / max(h, w); im = a if k >= 1 else cv2.resize(a, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA); Image.fromarray(im).save(f'{OUT}{name}_{tag}.webp', quality=q, method=4)
    print(name, [os.path.getsize(f'{OUT}{name}_{t}.webp') // 1024 for t in ('high', 'low')], 'KB')
L = lambda a: cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); UL = lambda a: np.clip(cv2.cvtColor(a.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255
def pad(img, npz, key='uv'):
    """Spreads each island's colour outward: thinning a mesh nudges its seams, and the source background is black."""
    from ras import raster; from bake_util import fill
    uv = np.load(D + npz)[key]; S = img.shape[0]; ids = raster(np.stack([uv[..., 0] * S, (1 - uv[..., 1]) * S], 2), np.zeros((len(uv), 3)), S, S)[0] >= 0; m = cv2.erode(ids.astype(np.uint8), np.ones((3, 3))) > 0; return fill(img[..., :3].astype(np.float32), m)
def head():
    c_ = own('TONE', lambda a: a)(rd(D + 'head_color.png'))
    if own('COMBED'): import combed; c_ = combed.scalp(np.asarray(c_, np.float32), np.load(D + 'hz.npy'))
    save('head_color', c_, 4096, 2048, 88); save('head_normal', rd(D + 'head_normal.png'), 4096, 1024, 90); save('head_orm', rd(D + 'head_orm.png'), 2048, 1024, 86); save('expr', rd(D + 'expr_delta.png'), 2048, 1024, 92)
def hair():
    if own('COMBED'): from combed import D as _; t_ = np.load(D + 'comb_tex.npz'); save('hair_color', t_['rgba'], 2048, 1024, 84); save('hair_normal', t_['n'], 2048, 512, 84); return
    if own('TWISTS'): from twists import texture; texture(TEX); return
    if own('HAIRS'): save('hair_color', rd(D + 'hair_strands.png'), 4096, 1024, 78); save('hair_normal', rd(D + 'hhead_normal.png'), 2048, 512, 84); return
    a = L(rd(D + 'hhead_Image_0.png')); tgt = np.array(own('HAIR_TONE', [42.5, 8.5, 17.])) # sandy ginger-brown read off the photos
    c = (a[..., 0] < 45) & (a[..., 1] < 16); mu = a[c].mean(0); print('hair', mu, '->', tgt);  b = a.copy(); b[..., 0] = (a[..., 0] - mu[0]) * own('HAIR_CONTRAST', 1.15) + mu[0] + (tgt[0] - mu[0]) * .85 + 2; b[..., 1:] += (tgt - mu)[1:] * .9; lim = own('HAIR_MAX', 99); over = np.maximum(0, b[..., 0] - lim); b[..., 0] -= over * .85; b[..., 1:] -= (b[..., 1:] - tgt[1:]) * np.clip(over / 8, 0, 1)[..., None]; save('hair_color', pad(UL(b), 'hhead.npz'), 2048, 1024, 84); save('hair_normal', pad(rd(D + 'hhead_normal.png'), 'hhead.npz'), 2048, 512, 84)
def cloth():
    if WHO == 'vera': # a rim of skin came along inside the cuffs and at the collar: terracotta
        a = rd(D + 'scan_Image_0.png').astype(np.float32) / 255; rg = np.log((a[..., 0] + .02) / (a[..., 1] + .02)); m = blur(((rg > .24) & (rg < .56) & (a[..., 0] > .12)).astype(np.float32), 3)[..., None]; m = np.clip(m * 2.2, 0, 1); a = a * (1 - m) + np.array([.62, .28, .24]) * m; r_ = np.clip((rg - .50) / .12, 0, 1)[..., None]; w_ = np.clip((.16 - rg) / .06, 0, 1)[..., None] * np.clip((a.min(2, keepdims=True) - .45) / .15, 0, 1); a = a * (1 - r_) + r_ * a * [.90, 1.08, .92]; a = a * (1 - w_) + w_ * a * [.84, .795, .71]; 
        if own('WEAVE'): # one dye for the whole shirt (the scan has brick and orange side by side), and the threads as a picture that joins at its edges
            b = L(np.clip(a * 255, 0, 255)); s_ = np.clip((np.log((a[..., 0] + .02) / (a[..., 1] + .02)) - .40) / .2, 0, 1) * np.clip((a[..., 0] - .2) / .1, 0, 1); s_ = blur(s_.astype(np.float32), 1.5)[..., None]; w0 = L(rd(C + own('WEAVE')).astype(np.float32)); dye_ = w0.reshape(-1, 3).mean(0) + own('DYE_LAB', (0, 0, 0)); on = s_[..., 0] > .9; low_ = blur(b[..., 0] * s_[..., 0], 40) / (blur(s_[..., 0], 40) + 1e-3); t_ = np.stack([dye_[0] + (b[..., 0] - low_) * 1.15 + (low_ - b[..., 0][on].mean()) * .35, dye_[1] + 0 * low_, dye_[2] + 0 * low_], 2); a = UL(b * (1 - s_) + t_ * s_).astype(np.float32) / 255
            g = w0[..., 0]; g = cv2.resize(g, (2048, 2048), interpolation=cv2.INTER_AREA); n_ = 160; f_ = np.linspace(0, 1, n_)[None]
            for _ in range(2): e_ = g[:, -n_:] * (1 - f_) + g[:, :n_] * f_; g = np.concatenate([e_, g[:, n_:-n_]], 1).T # what hangs over on one side is blended into the other
            tone = blur(g, 9) - np.mean(g); fine_ = g - blur(g, 9); im = np.stack([127.5 * (1 + tone * .030 + fine_ * .022), 127.5 + fine_ * 9, 0 * g + 128], 2); save('weave', cv2.resize(np.clip(im, 0, 255).astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA), 1024, 512, 66)
        save('cloth_color', pad(a.astype(np.float32) * 255, 'scan.npz'), 2048, 1024, 88); save('cloth_normal', pad(rd(D + 'scan_normal.png'), 'scan.npz'), 2048, 1024, 88); save('cloth_orm', rd(D + 'scan_Image_1.png'), 1024, 512, 84); return
    if False:
        a = rd(D + 'scan_Image_0.png').astype(np.float32); m = blur(((a[..., 0] - a[..., 1] > 24) & (a[..., 0] > 128)).astype(np.float32), 3)[..., None]; m = np.clip(m * 2.5, 0, 1); a = a * (1 - m) + np.array([88, 45, 74.]) * m; b = L(a); b[..., 0] = b[..., 0] * 1.10 + 3 * np.clip(b[..., 1] / 10, 0, 1); b[..., 2] -= 4 * np.clip(b[..., 1] / 10, 0, 1); save('cloth_color', pad(UL(b), 'scan.npz'), 2048, 1024, 88); save('cloth_normal', pad(rd(D + 'scan_normal.png'), 'scan.npz'), 2048, 1024, 88); save('cloth_orm', rd(D + 'scan_Image_1.png'), 1024, 512, 84); return
    if own('EDGES'):
        import edges; c_, n_, hem = edges.clean(rd(D + 'scan_Image_0.png')[..., :3], rd(D + 'scan_normal.png').astype(np.float32)); save('cloth_color', pad(edges.sew(own('DYE')(c_), hem), 'scan.npz'), 2048, 1024, 86); save('cloth_normal', pad(n_, 'scan.npz'), 2048, 1024, 88); save('cloth_orm', rd(D + 'scan_Image_1.png'), 1024, 512, 84); return
    dye = own('DYE', lambda a: a); save('cloth_color', pad(dye(rd(D + 'scan_Image_0.png')), 'scan.npz'), 2048, 1024, 88); save('cloth_normal', pad(rd(D + 'scan_normal.png'), 'scan.npz'), 2048, 1024, 88); save('cloth_orm', rd(D + 'scan_Image_1.png'), 1024, 512, 84)
def weave():
    """Threads of the shirt, tiling, 5 cm of cloth: brightness only (grey is no change), laid over the cloth's own picture by materials.ts."""
    a = cv2.imread(own('WEAVE'), 0).astype(np.float32)[600:2904, 600:2904]; n, m = 2048, 256; a = a - blur(a, 150); k = np.linspace(0, 1, m, dtype=np.float32); k = np.sqrt(k * k * (3 - 2 * k)); q = np.sqrt(np.maximum(0, 1 - k * k)) # both ends lie over each other: what differs is blended, and its contrast kept
    b = a[:n].copy(); b[:m] = a[:m] * k[:, None] + a[n:n + m] * q[:, None]; c = b[:, :n].copy(); c[:, :m] = b[:, :m] * k[None] + b[:, n:n + m] * q[None]
    save('weave', np.clip(128 + c / c.std() * 40, 0, 255)[..., None].repeat(3, 2), 512, 256, 80)
def eye():
    """Iris fibres from the CC0 eye, graded to the slate blue-grey of the photo; whites with faint veins, warmer toward the corners. uv covers the ball's front, +-13 mm."""
    S = 1024; a = rd(MD + 'eyes/materials/grey_eye.png').astype(np.float32); cx, cy, ri = 302, 718, 117; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); u, v = (xx + .5) / S * 2 - 1, (yy + .5) / S * 2 - 1; r = np.hypot(u, v); RI = own('IRIS', .0064) / own('EYE', .0130); t = r / RI
    k = ri / RI; src = cv2.remap(a, cx + u * k * .98, cy + v * k * .98, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); lum = src.mean(2); f = lum - blur(lum, 26)
    stops = np.array([0, .27, .30, .36, .55, .80, .93, 1.0]); cols = np.array([[8, 8, 9], [8, 8, 9], [40, 40, 40], [118, 118, 106], [122, 138, 146], [104, 122, 136], [62, 74, 86], [44, 52, 62]], float); cols = np.array(own('IRIS_COLORS', cols), float); ir = np.stack([np.interp(t, stops, cols[:, i]) for i in range(3)], 2) + (f * np.clip((t - .30) / .06, 0, 1) * np.clip((1.0 - t) / .1, 0, 1) * 1.0)[..., None] * np.array(own('IRIS_FIBRE', (1, 1, 1)))
    rg = np.random.default_rng(4); sc = np.array(own('EYE_WHITE', [208, 197, 188.])) - (np.clip((r - .50) / .42, 0, 1) ** 1.2)[..., None] * np.array([58, 80, 80]); n = blur(rg.normal(size=(S, S)).astype(np.float32), 18); sc = sc + (n / n.std() * 2.5)[..., None]; vein = np.zeros((S, S), np.float32)
    for _ in range(46):
        an = rg.normal(0, .55) + (0 if rg.random() < .5 else np.pi); p = np.array([np.cos(an), np.sin(an)]) * .98; d = -p + rg.normal(size=2) * .3
        for st in range(rg.integers(25, 60)): q = p + d / np.linalg.norm(d) * .011; cv2.line(vein, tuple(((p + 1) / 2 * S).astype(int)), tuple(((q + 1) / 2 * S).astype(int)), float(rg.uniform(.25, .8)), 1, cv2.LINE_AA); p = q; d += rg.normal(size=2) * .35
    sc -= (blur(vein, 1.1) * np.clip((r - .54) / .2, 0, 1))[..., None] * np.array([20, 95, 90]) * own('VEINS', 1); m = np.clip((1.03 - t) / .07, 0, 1)[..., None]; out = sc * (1 - m) + ir * m; out[r > 1] = sc[r > 1]; save('eye', out, 1024, 512, 92)
def hands():
    a = rd(MD + 'skins/textures/middleage_lightskinned_male_diffuse.png'); h = a.shape[0]; crop = a[int(h * .74):, :]; print('hand source', crop.shape)
    b = L(a); sk = b[(int(h * .88)), int(h * .47):int(h * .52)].mean(0); face = np.array([63.5, 16.0, 18.5]); b += (face - sk) * np.array([.9, .7, .7]); save('hands_color', UL(b), 2048, 1024, 90)
def myhand():
    save('myhand_color', pad(UL(L(rd(D + 'hhand_Image_0.png')) + np.array([-3.5, -1.2, 1.5])), 'hhand.npz'), 2048, 1024, 90); save('myhand_normal', pad(rd(D + 'hhand_normal.png'), 'hhand.npz'), 2048, 1024, 90); save('myhand_orm', rd(D + 'hhand_Image_1.png'), 1024, 512, 86)
def knit():
    """Sweatshirt jersey, tiling: columns of small v stitches. rgb = normal, alpha = brightness."""
    S, n = 512, 16; y, x = np.mgrid[0:S, 0:S] / S * n; u = x % 1; vv = (y + np.abs(u - .5) * 1.1) % 1; h = np.sin(np.pi * u * 2 % np.pi) ** .6 * .7 + np.sin(np.pi * vv) ** .8 * .6; rg = np.random.default_rng(1); f = np.fft.ifft2(np.fft.fft2(rg.normal(size=(S, S))) * np.exp(-((np.fft.fftfreq(S)[:, None] * 40) ** 2 + (np.fft.fftfreq(S)[None] * 40) ** 2))).real; h += f / f.std() * .10
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2; nn = np.stack([-gx, gy, np.ones_like(gx)], 2); nn /= np.linalg.norm(nn, axis=2, keepdims=True); hh = (h - h.min()) / np.ptp(h); im = np.concatenate([(nn * .5 + .5) * 255, 110 + 145 * hh[..., None]], 2).clip(0, 255).astype(np.uint8)
    for tag, sz in (('high', 512), ('low', 256)): Image.fromarray(im).resize((sz, sz), Image.LANCZOS).save(f'{OUT}knit_{tag}.webp', quality=88)
if __name__ == '__main__':
    for f in (sys.argv[1:] or ['head', 'hair', 'cloth', 'eye'] + (['weave'] if own('WEAVE') else []) + ([] if WHO else ['myhand', 'knit'])): globals()[f]()
