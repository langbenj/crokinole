"""The cat and its box were too big for the shelf. Shown smaller, the way down to the floor is longer than it was filmed: whatever has left the shelf is moved further
down, the more the lower it is. Works on packed clips (colour above, matte below) and on the poster.  python3 longer_fall.py in.mp4 out.mp4 shelfRow floorRow extra scale"""
import sys, subprocess, numpy as np, cv2
src, dst, shelf, floor, extra, scale = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7]); shelf, floor, extra = int(shelf), int(floor), int(extra)
def frames(p):
    if p.endswith('.webp'): a = cv2.imread(p, cv2.IMREAD_UNCHANGED); yield a[..., :3], a[..., 3]; return
    c = cv2.VideoCapture(p)
    while True:
        ok, f = c.read()
        if not ok: return
        h = f.shape[0] // 2; yield f[:h], f[h:, :, 1]
out, last = [], 0
for col, m in frames(src):
    h, w = m.shape; k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)); solid = cv2.morphologyEx((m > 40).astype(np.uint8), cv2.MORPH_CLOSE, k); cn, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    full = np.zeros_like(m); cv2.drawContours(full, [q for q in cn if cv2.contourArea(q) > 1500], -1, 255, -1); full = cv2.GaussianBlur(cv2.erode(full, np.ones((5, 5))), (0, 0), 1.2); m = np.maximum(m, full)  # the box is painted in the colour of the screen here and there: no holes
    cut = shelf + 14; low = m[cut:] > 100; ys = np.where(low.any(1))[0]; d = 0
    if len(ys) and not (m[cut - 6:cut + 6] > 100).any(1).all():
        c = cut + (low.sum(1) * np.arange(h - cut)).sum() / low.sum(); d = extra * np.clip((c - shelf - 90) / (floor - shelf - 150), 0, 1)
    d = max(last, d) if len(ys) else 0; last = d; d = int(round(d))
    C = np.zeros((h + extra, w, 3), np.uint8); M = np.zeros((h + extra, w), np.uint8); C[:h], M[:h] = col, m
    if d: C[cut:], M[cut:] = 0, 0; C[cut + d:cut + d + h - cut], M[cut + d:cut + d + h - cut] = col[cut:], m[cut:]
    if d: C[cut:cut + d] = col[cut]  # colour under the clear part must not bleed dark
    W, H = int(w * scale) // 8 * 8, int((h + extra) * scale) // 8 * 8; out.append((cv2.resize(C, (W, H), interpolation=cv2.INTER_AREA), cv2.resize(M, (W, H), interpolation=cv2.INTER_AREA)))
W, H = out[0][1].shape[::-1]; print('px', [W, H], 'shelf', round(shelf * H / (h + extra)), 'floor', round((floor + extra) * H / (h + extra)))
if dst.endswith('.webp'): cv2.imwrite(dst, np.dstack([out[0][0], out[0][1]]), [cv2.IMWRITE_WEBP_QUALITY, 90]); sys.exit()
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{2 * H}', '-r', '24', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', dst], stdin=subprocess.PIPE)
for c, m in out: p.stdin.write(np.vstack([c, cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)]).tobytes())
p.stdin.close(); p.wait()
