#!/usr/bin/env python3
"""Lays one packed clip exactly over another: finds shift, size and turn from their first pictures and warps every frame (colour and matte).
  python3 tools/films/align.py clip.mp4 like.mp4 out.mp4 [x0,y0,x1,y1 = part of the picture to go by]"""
import subprocess, sys, cv2, numpy as np
a, b, out = sys.argv[1:4]; ca, cb = cv2.VideoCapture(a), cv2.VideoCapture(b); W, H = int(ca.get(3)), int(ca.get(4)); h = H // 2; fps = ca.get(cv2.CAP_PROP_FPS)
x0, y0, x1, y1 = [int(v) for v in sys.argv[4].split(',')] if len(sys.argv) > 4 else (0, 0, W, h)
def g(f): m = f[h:, :, 1].astype(np.float32) / 255; return ((cv2.cvtColor(f[:h], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255) ** .5 * .8 + .2) * m
ok, fa = ca.read(); ok, fb = cb.read(); A, B = g(fa), g(fb); mask = np.zeros((h, W), np.uint8); mask[y0:y1, x0:x1] = 255; M = np.eye(2, 3, dtype=np.float32)
for s in (15, 7, 3):  # affine, then only what a camera could do is kept
    _, M = cv2.findTransformECC(B, A, M, cv2.MOTION_AFFINE, (3, 300, 1e-7), mask, s)
print('error before', round(float(np.abs(A - B)[y0:y1, x0:x1].mean()), 4), M.round(4).tolist())
w = lambda q: cv2.warpAffine(q, M, (W, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-g', '24', '-bf', '0', '-movflags', '+faststart', out], stdin=subprocess.PIPE); f = fa; first = True
while ok:
    q = np.vstack([w(f[:h]), w(f[h:])])
    if first: print('after', round(float(np.abs(g(q) - B)[y0:y1, x0:x1].mean()), 4)); first = False
    p.stdin.write(q.tobytes()); ok, f = ca.read()
p.stdin.close(); p.wait()
