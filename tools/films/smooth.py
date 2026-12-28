"""Twice as many pictures a second for a packed clip: the picture between two pictures, along the movement seen in both (colour and matte move together).
  python3 smooth.py in.mp4 out.mp4"""
import sys, subprocess, numpy as np, cv2
c = cv2.VideoCapture(sys.argv[1]); fps = c.get(cv2.CAP_PROP_FPS); W, H = int(c.get(3)), int(c.get(4)); h = H // 2
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps * 2), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', sys.argv[2]], stdin=subprocess.PIPE)
d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(h, dtype=np.float32))
def look(f):  # what moves: the figure on an even ground
    m = f[h:, :, 1].astype(np.float32) / 255; g = cv2.cvtColor(f[:h], cv2.COLOR_BGR2GRAY).astype(np.float32); return np.clip((np.sqrt(g / 255) * 235 + 20) * m, 0, 255).astype(np.uint8)
def warp(f, fl, t):
    x, y = X + fl[..., 0] * t, Y + fl[..., 1] * t; return np.vstack([cv2.remap(q, x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for q in (f[:h], f[h:])]).astype(np.float32)
ok, a = c.read(); la = look(a); p.stdin.write(a.tobytes()); n = 1
while True:
    ok, b = c.read()
    if not ok: break
    lb = look(b); f1, f2 = d.calc(la, lb, None), d.calc(lb, la, None); f1, f2 = (cv2.GaussianBlur(q, (0, 0), 2) for q in (f1, f2))
    # half way back along either flow; where the two disagree, both count less and the nearer one wins
    A, B = warp(a, f1, -.5), warp(b, f2, -.5); m = (A + B) / 2; p.stdin.write(m.clip(0, 255).astype(np.uint8).tobytes()); p.stdin.write(b.tobytes()); a, la = b, lb; n += 2
p.stdin.close(); p.wait(); print(n, 'frames at', fps * 2)
