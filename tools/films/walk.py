"""Cuts one walking person out of a packed clip (pack.py) into an atlas that repeats: one full stride, walking on the spot.
  python3 walk.py clip.mp4 out.webp --from 0 --to 4 --tall 1.95 [--cell 480] [--every 1]
--tall: metres from the ground to the top of what is seen (umbrella included). Prints cols, rows, frames, stride (metres), size (metres).
The place in the world comes from the distance walked, so the feet do not slide."""
import argparse, json, subprocess
import numpy as np
from PIL import Image
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('--from', dest='t0', type=float); a.add_argument('--to', dest='t1', type=float); a.add_argument('--tall', type=float); a.add_argument('--cell', type=int, default=440); a.add_argument('--look'); a.add_argument('--beats', type=int, nargs=2, default=[20, 44]); o = a.parse_args()
w, h2 = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', o.src]).decode().strip().split(',')[:2]); h = h2 // 2
raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(o.t0), '-to', str(o.t1), '-i', o.src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
f = np.frombuffer(raw, np.uint8).reshape(-1, h2, w, 3); rgb = f[:, :h].astype(np.float32); m = f[:, h:, :, 1].astype(np.float32) / 255
m[m < .08] = 0
full = [i for i in range(len(m)) if m[i].sum() > 500 and m[i][:, :4].max() < .3 and m[i][:, -4:].max() < .3]
runs = np.split(full, np.where(np.diff(full) != 1)[0] + 1); run = max(runs, key=len); m, rgb = m[run], rgb[run]
ys = np.where((m > .5).any(2).any(0))[0]; top, bot = ys[0], ys[-1]; H = bot - top + 1
trunk = slice(top + int(H * .25), top + int(H * .5)); xs = np.arange(w)
cx = np.array([(q[trunk].sum(0) * xs).sum() / q[trunk].sum() for q in m]); k, b = np.polyfit(np.arange(len(cx)), cx, 1); line = k * np.arange(len(cx)) + b
smooth = np.convolve(np.pad(cx, 8, mode='reflect', reflect_type='odd'), np.ones(17) / 17, 'valid')  # his own pace, without the sway
half = int(max(max(smooth[i] - np.where((m[i] > .3).any(0))[0][0], np.where((m[i] > .3).any(0))[0][-1] - smooth[i]) for i in range(len(m)))) + 4
def cell(i):
    c = smooth[i]; x0 = int(np.floor(c)) - half; t = c - np.floor(c); src = np.concatenate([rgb[i] * m[i][..., None], m[i][..., None] * 255], 2); pad = half + 4; src = np.pad(src, ((0, 0), (pad, pad), (0, 0)))
    p = src[max(0, top - 4):bot + 3, x0 + pad:x0 + pad + 2 * half + 1]; q = p[:, :-1] * (1 - t) + p[:, 1:] * t; return q
C = np.stack([cell(i) for i in range(len(m))]); n = len(C); best = None; legs = slice(int(C.shape[1] * .5), None)
for T in range(o.beats[0], min(o.beats[1], n - 5)):
    for i in range(2, n - T - 2):
        d = sum(np.abs(C[i + j][legs] - C[i + T + j][legs]).mean() for j in (-1, 0, 1)) / 3; d *= 1 + .002 * abs(T - sum(o.beats) / 2)
        if best is None or d < best[0]: best = (d, i, T)
d, i, T = best; L = [C[i + j].copy() for j in range(T)]; B = 5
for j in range(B):  # the last pictures lead over into the ones before the first
    u = (j + 1) / (B + 1)
    if i - B + j >= 0: L[T - B + j] = L[T - B + j] * (1 - u) + C[i - B + j] * u
mpp = o.tall / H; stride = abs(smooth[i + T] - smooth[i]) * mpp; ch = o.cell; cw = round(L[0].shape[1] * ch / L[0].shape[0]); cols = int(np.ceil(np.sqrt(T * ch / cw))); rows = int(np.ceil(T / cols))
sheet = Image.new('RGBA', (cols * cw, rows * ch))
for j, q in enumerate(L):
    al = q[..., 3:4]; c = np.where(al > 2, q[..., :3] / np.maximum(al, 2) * 255, 0); im = Image.fromarray(np.clip(np.concatenate([c, al], 2), 0, 255).astype(np.uint8), 'RGBA')
    sheet.paste(im.convert('RGBa').resize((cw, ch), Image.LANCZOS).convert('RGBA'), ((j % cols) * cw, (j // cols) * ch))
sheet.save(o.out, quality=86, alpha_quality=88, method=5)
if o.look: g = Image.new('RGB', sheet.size, (70, 74, 90)); g.paste(sheet, (0, 0), sheet); g.save(o.look, quality=88)
px = L[0].shape; print(json.dumps({'cols': cols, 'rows': rows, 'frames': T, 'stride': round(stride, 3), 'size': [round(px[1] * mpp, 3), round(px[0] * mpp, 3)], 'foot': round(3 * mpp, 3), 'way': 1 if k > 0 else -1, 'fault': round(float(d), 2), 'speed': round(stride / T * 24, 2), 'sheet': sheet.size, 'kB': round(__import__('os').path.getsize(o.out) / 1024)}))
