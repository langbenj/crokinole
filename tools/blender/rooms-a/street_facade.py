"""Straightens the shop fronts of the project's own night street picture into a flat wall for the bar window.
  python3 street_facade.py [street_night.png] -> public/models/rooms/bar/street-facade(-low).webp   21.7 x 7.6 m of wall"""
import sys, os, numpy as np, cv2
from PIL import Image
SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/concepts/tex/street_night.png'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/models/rooms/bar')
im = np.asarray(Image.open(SRC).convert('RGB')); xv, yv = 3633, 704; x0, x1 = 200, 1695; W, H = 1536, 540
line = lambda x, y, at: y + (yv - y) * (at - x) / (xv - x)
quad = np.float32([[x0, -20], [x1, line(x0, -20, x1)], [x1, line(x0, 858, x1)], [x0, 858]])
S = 2; M = cv2.getPerspectiveTransform(quad, np.float32([[0, 0], [W * S, 0], [W * S, H * S], [0, H * S]]))
a = cv2.warpPerspective(im, M, (W * S, H * S), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
if os.environ.get('PATCH', '1') == '1':
    # a parked car hides the foot of the third shop: repeat the clean part of the same front
    p = a.copy(); sx0, sx1, y = 1046, 1168, 372; w = sx1 - sx0
    for i, x in enumerate(range(sx1, W, w)):
        n = min(w, W - x); s = p[y:, sx0:sx1]; s = s[:, ::-1] if i % 2 == 0 else s; k = np.clip((np.arange(H - y) / 14), 0, 1)[:, None, None]; a[y:, x:x + n] = (a[y:, x:x + n] * (1 - k) + s[:, :n] * k).astype(np.uint8)
Image.fromarray(a).save(OUT + '/street-facade.webp', quality=80); Image.fromarray(a).resize((768, 270), Image.LANCZOS).save(OUT + '/street-facade-low.webp', quality=74); Image.fromarray(a).save('/tmp/rb/facade.jpg')
