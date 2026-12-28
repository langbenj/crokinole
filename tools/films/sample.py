#!/usr/bin/env python3
"""A drawn couple on green, to try the player without real clips: idle, a gag and the manifest for the bar.

  python3 tools/films/sample.py            # writes packages/client/public/films/bar.json and bar/sample-*; delete them afterwards, they are for testing only
"""
import json, math, subprocess, sys, tempfile
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent; OUT = HERE.parents[1] / 'packages/client/public/films'; W, H, FPS, S = 960, 720, 24, 2
rng = np.random.default_rng(4); GRAIN = rng.normal(0, 3, (6, H, W, 3))


def frame(t, wave, i):
    """t = 0..1 round the breath, wave = 0..1 how far the arm is up."""
    im = np.zeros((H * S, W * S, 3), np.uint8); im[:] = (62, 178, 52); q = lambda x, y: (int(x * S), int(y * S)); b = math.sin(t * 2 * math.pi)
    for cx, coat, hair, skin, me in ((300, (58, 82, 44), (40, 62, 92), (150, 180, 226), 0), (650, (40, 36, 156), (96, 176, 214), (168, 196, 238), 1)):
        y = -5 * b * (1 if me else .7); tilt = 4 * b * (1 if me else -1)
        for s in (-1, 1): cv2.line(im, q(cx + s * 34, 520), q(cx + s * 60, 560), (60, 48, 42), 62 * S, cv2.LINE_AA); cv2.line(im, q(cx + s * 60, 570), q(cx + s * 56, 680), (60, 48, 42), 40 * S, cv2.LINE_AA); cv2.ellipse(im, q(cx + s * 60, 690), (30 * S, 14 * S), 0, 0, 360, (24, 24, 30), -1, cv2.LINE_AA)
        cv2.ellipse(im, q(cx, 430 + y), (84 * S, 128 * S), 0, 0, 360, coat, -1, cv2.LINE_AA)
        up = wave if me else wave * .35
        for s in (-1, 1):
            k = up if s > 0 else 0; el = (cx + s * (104 + 26 * k), 430 - 90 * k + y); ha = (cx + s * (52 + 70 * k + 26 * k * math.sin(i * .9)), 480 - 280 * k + y)
            cv2.line(im, q(cx + s * 70, 350 + y), q(*el), coat, 42 * S, cv2.LINE_AA); cv2.line(im, q(*el), q(*ha), coat, 34 * S, cv2.LINE_AA); cv2.circle(im, q(*ha), 23 * S, skin, -1, cv2.LINE_AA)
        cv2.line(im, q(cx, 320 + y), q(cx + tilt, 270 + y), skin, 40 * S, cv2.LINE_AA); h = (cx + tilt, 222 + y)
        cv2.ellipse(im, q(h[0], h[1] - 14), (62 * S, 70 * S), 0, 0, 360, hair, -1, cv2.LINE_AA); cv2.ellipse(im, q(h[0], h[1] + 8), (48 * S, 60 * S), 0, 0, 360, skin, -1, cv2.LINE_AA)
        for a in np.linspace(-1.2, 1.2, 26): cv2.line(im, q(h[0] + 58 * math.sin(a), h[1] - 10 - 62 * math.cos(a)), q(h[0] + 78 * math.sin(a + .1), h[1] - 14 - 82 * math.cos(a)), hair, 3, cv2.LINE_AA) # loose hair: what a matte finds hardest
        for s in (-1, 1): cv2.circle(im, q(h[0] + s * 18, h[1] + 2), 6 * S, (30, 26, 24), -1, cv2.LINE_AA)
        cv2.ellipse(im, q(h[0], h[1] + 28), (18 * S, int((5 + 9 * up) * S)), 0, 0, 180, (60, 50, 130), -1, cv2.LINE_AA)
    im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32); im *= np.linspace(1.04, .94, W)[None, :, None]; return np.clip(im + GRAIN[i % 6], 0, 255).astype(np.uint8)


def film(path, n, wave):
    e = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', str(path)], stdin=subprocess.PIPE)
    for i in range(n): e.stdin.write(cv2.cvtColor(frame(i / 72, wave(i / n), i), cv2.COLOR_BGR2RGB).tobytes())
    e.stdin.close(); assert e.wait() == 0


if __name__ == '__main__':
    tmp = Path(tempfile.mkdtemp()); soft = lambda x: max(0, min(1, x)) ** 2 * (3 - 2 * max(0, min(1, x)))
    film(tmp / 'idle.mp4', 72, lambda u: 0); film(tmp / 'wave.mp4', 72, lambda u: soft(u * 5) * soft((1 - u) * 5))
    pack = lambda *a: subprocess.run([sys.executable, str(HERE / 'pack.py'), *map(str, a)], check=True)
    pack(tmp / 'idle.mp4', OUT / 'bar/sample-idle.mp4', '--key', 'green', '--keep-green', '--poster', '--tall', 1.27, '--also', tmp / 'wave.mp4'); pack(tmp / 'wave.mp4', OUT / 'bar/sample-wave.mp4', '--keep-green', '--like', OUT / 'bar/sample-idle.json')
    i = json.loads((OUT / 'bar/sample-idle.json').read_text())
    (OUT / 'bar.json').write_text(json.dumps({'actors': [{'id': 'couple', 'pos': [1.07, -3.40], 'size': i['size'], 'px': i['px'], 'floorRow': i['floorRow'], 'column': i['column'], 'idle': 'bar/sample-idle.mp4', 'poster': 'bar/sample-idle.webp', 'gags': [{'id': 'wave', 'src': 'bar/sample-wave.mp4', 'weight': 1, 'cues': ['twenty']}], 'light': {'exposure': .5, 'tint': [1, .82, .62], 'shadow': .5}, 'replaces': ['actor-rolf', 'actor-paula']}]}, indent=1) + '\n'); print(OUT / 'bar.json')
