#!/usr/bin/env python3
"""Packs a clip of a person for the game (packages/client/src/rooms/film.ts): picture in the top half of the frame, matte in the bottom half.

  python3 tools/films/pack.py raw/idle.mp4 packages/client/public/films/bar/couple-idle.mp4 --key green --poster --also raw/slap.mp4
  python3 tools/films/pack.py raw/slap.mp4 packages/client/public/films/bar/couple-slap.mp4 --like packages/client/public/films/bar/couple-idle.json
  python3 tools/films/pack.py still.png /tmp/try.mp4 --key green --poster      # one picture: to try the settings
  python3 tools/films/pack.py frames_dir/ out.mp4 --key alpha          # a folder of PNG with alpha (from another matting tool)

All clips of one actor must be cut the same way, or he jumps when they change: pack the idle clip first; it writes <out>.json with the crop,
and --like uses that crop again for the gags; name the gags' raw clips after --also so that raised arms fit in. --loop fades the end of an idle clip into its beginning.
Prints the numbers the manifest needs. Needs numpy, OpenCV and ffmpeg.
"""
import argparse, json, os, subprocess, sys, tempfile
from pathlib import Path
import cv2
import numpy as np


def frames(src, fps):
    """All frames as uint8 BGR or BGRA, at the wanted rate."""
    p = Path(src)
    if p.is_dir():
        files = sorted(f for f in p.iterdir() if f.suffix.lower() in ('.png', '.webp', '.jpg', '.jpeg'))
        out = [cv2.imread(str(f), cv2.IMREAD_UNCHANGED) for f in files]
        return [f for f in out if f is not None]
    if p.suffix.lower() in ('.png', '.webp', '.jpg', '.jpeg'): return [cv2.imread(str(p), cv2.IMREAD_UNCHANGED)] # one still: to try the settings before there is a clip
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', str(p)]))['streams'][0]
    w, h = info['width'], info['height']
    if any(abs(int(s.get('rotation', 0))) % 180 == 90 for s in info.get('side_data_list', [])): w, h = h, w
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-vf', f'fps={fps}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
    return [cv2.cvtColor(f, cv2.COLOR_RGB2BGR) for f in a]


def backdrop(fr):
    """Colour of the background: the median of the picture's upper border over the clip (the feet and the shadow are lower down)."""
    s = []
    for f in fr[:: max(1, len(fr) // 12)]:
        h, w = f.shape[:2]; m = max(2, w // 60)
        s += [f[:m, :, :3].reshape(-1, 3), f[: h // 2, :m, :3].reshape(-1, 3), f[: h // 2, -m:, :3].reshape(-1, 3)]
    return np.median(np.concatenate(s), axis=0)


def plate(fr):
    """A grey wall is never even: the background's own brightness, column by column and row by row, from a smooth surface through the border."""
    m = np.median(np.stack([cv2.resize(f[..., :3], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA) for f in fr[:: max(1, len(fr) // 9)]]), axis=0).astype(np.float32)
    h, w = m.shape[:2]; y, x = np.mgrid[0:h, 0:w]; x = x / w * 2 - 1; y = y / h * 2 - 1
    edge = np.zeros((h, w), bool); b = max(2, w // 25); edge[:b] = True; edge[: int(h * .8), :b] = True; edge[: int(h * .8), -b:] = True
    A = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1); out = np.zeros_like(m)
    for c in range(3): k, *_ = np.linalg.lstsq(A[edge], m[..., c][edge], rcond=None); out[..., c] = A @ k
    return np.clip(out, 0, 255)


def screen(f, i, bg, pure_=.72):
    """The coloured cloth as it is behind and beside him, pixel by pixel: it is never evenly lit, and it is much darker near shoes and chair legs. Quarter size, BGR floats."""
    c = cv2.resize(f[..., :3], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA).astype(np.float32); o = [q for q in range(3) if q != i]
    d = c[..., i] - np.maximum(c[..., o[0]], c[..., o[1]]); pure = d / np.maximum(c[..., i], 1); full = 1 - max(bg[o[0]], bg[o[1]]) / bg[i]
    sure = ((pure > pure_ * full) & (d > 14)).astype(np.uint8) # shadow makes the cloth darker, not less green
    sure = cv2.erode(sure, np.ones((3, 3), np.uint8), borderValue=1).astype(np.float32); out, got = np.zeros_like(c), np.zeros_like(sure)
    for sig in (1.2, 4, 12, 40): # the nearest cloth counts most
        w = cv2.GaussianBlur(sure, (0, 0), sig); m = cv2.GaussianBlur(c * sure[..., None], (0, 0), sig) / np.maximum(w, 1e-5)[..., None]; take = (1 - got) * np.clip(w * 12, 0, 1); out += m * take[..., None]; got += take
    return out + (1 - got)[..., None] * bg


def matte(f, key, bg, a):
    """Alpha 0..1 (float32) of one frame."""
    if key == 'alpha':
        if f.shape[2] < 4: sys.exit('--key alpha needs frames with an alpha channel')
        return f[..., 3].astype(np.float32) / 255
    c = f[..., :3].astype(np.float32)
    if key in ('green', 'blue'):
        i = 1 if key == 'green' else 0; o = [q for q in range(3) if q != i]
        if bg[i] - max(bg[o[0]], bg[o[1]]) < 25: sys.exit(f'the background ({bg.round()}) is not {key}')
        g = cv2.resize(screen(f, i, bg, a.pure), (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR); full = np.maximum(g[..., i] - np.maximum(g[..., o[0]], g[..., o[1]]), 12)
        d = c[..., i] - np.maximum(c[..., o[0]], c[..., o[1]]); al = 1 - (d / full - a.low) / max(.01, a.high - a.low) # 0 = nothing of the screen's colour in it, 1 = the screen itself
    else: # any plain colour: distance in Lab, brightness counted less because of the person's shadow on the wall
        lab = lambda q: cv2.cvtColor((q / 255).astype(np.float32), cv2.COLOR_BGR2LAB)
        d = lab(c) - lab(bg if bg.ndim == 3 else np.full_like(c, bg)); dist = np.sqrt((d[..., 0] * .55) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2)
        al = (dist - 100 * a.low) / max(.5, 100 * (a.high - a.low))
    return np.clip(al, 0, 1)


def inside(al, far=1 / 90):
    """0 at the edge of the figure .. 1 well inside it."""
    d = cv2.distanceTransform((al > .7).astype(np.uint8), cv2.DIST_L2, 5); r = max(3, al.shape[0] * far); return np.clip(d / r - .5, 0, 1)


def tidy(al, a):
    """No specks in the background, no holes in the body, the edge pulled in a little."""
    al = np.maximum(al, inside(al)) # a greenish coat on green is not half clear, only its edge can be; an empty glass (below .7) stays clear
    for x, y, w, h in a.solid: q = al[y:y + h, x:x + w]; q[q > .3] = 1
    n, lab, st, _ = cv2.connectedComponentsWithStats((al > .08).astype(np.uint8), connectivity=8) # everything that hangs together with a solid body: loose hair, glass, the shadow at his feet
    if n > 1:
        solid = np.bincount(lab.ravel(), (al > .5).ravel(), minlength=n); solid[0] = 0; al = al * (solid >= max(30, solid.max() * a.speck))[lab]
    if a.holes:
        inv = (al < .5).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(inv, connectivity=4); h, w = al.shape
        for i in range(1, n):
            x, y, ww, hh, area = st[i]
            if area < h * w * a.holes and x > 0 and y > 0 and x + ww < w and y + hh < h: al[lab == i] = 1
    if a.shrink > 0: r = int(np.ceil(a.shrink)); e = cv2.erode(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))); al = al + (e - al) * (a.shrink / r)
    if a.soft > 0: al = cv2.GaussianBlur(al, (0, 0), a.soft)
    return al


def clean(f, al, key, bg, a):
    """Takes the screen's colour out, then carries the person's own colours outward under the edge, so that no rim of the background is left."""
    c = f[..., :3].astype(np.float32)
    if key in ('green', 'blue'):
        i = 1 if key == 'green' else 0; o = [q for q in range(3) if q != i]
        k = np.clip(al, .12, 1)[..., None]; g = cv2.resize(screen(f, i, bg, a.pure), (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR); c = np.clip((c - g * (1 - k)) / k, 0, 255) # what is seen through hair and glass belongs to the room, not to him
        lim = np.maximum(c[..., o[0]], c[..., o[1]]) + (1 - a.despill) * 40
        extra = np.maximum(0, c[..., i] - lim) * (1 - inside(al) if a.keep_green else 1); c[..., i] -= extra; c += (extra * .2 * al)[..., None] # give back some of the light that went with it
        if i == 1: c[..., 1] += np.maximum(0, np.minimum(c[..., 0], c[..., 2]) - c[..., 1]) * (1 - inside(al)) # and no pink rim where too much green was taken
        if a.beer: r = c[..., 2]; k = np.clip((r - 1.6 * c[..., 0]) / (.5 * r + 12), 0, 1) * np.clip((c[..., 1] / np.maximum(r, 1) - .72) * 5, 0, 1); c[..., 1] += (r * .70 - c[..., 1]) * k * (r > c[..., 1] * .8) # beer lets the screen shine through: yellow-green back to amber
        y0 = int(al.shape[0] * (1 - a.ground)); q = c[y0:]; q[(al[y0:] < .6)] *= .15 # clear parts down there are the shadow on the floor
    elif key == 'plain':
        k = np.clip(al, .2, 1)[..., None]; c = c + a.despill * (np.clip((c - bg * (1 - k)) / k, 0, 255) - c)
    solid = (al > .92).astype(np.float32); s = cv2.resize(c * solid[..., None], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); w = cv2.resize(solid, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    fill, got = np.zeros_like(s), np.zeros_like(w)
    for sig in (.8, 2, 6, 20): # near colours first; the rest of the background becomes one soft tone, which also packs small
        ww = cv2.GaussianBlur(w, (0, 0), sig); ss = cv2.GaussianBlur(s, (0, 0), sig) / np.maximum(ww, 1e-5)[..., None]; take = (1 - got) * np.clip(ww * 40, 0, 1); fill += ss * take[..., None]; got += take
    mean = (s.sum((0, 1)) / max(1, w.sum())); fill += mean * (1 - got)[..., None]; fill = cv2.resize(fill, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
    if key in ('green', 'blue'): mid = lambda q: (q[..., o[0]] + q[..., o[1]]) / 2; c[..., i] = np.maximum(c[..., i], np.minimum(255, .92 * fill[..., i] * mid(c) / np.maximum(mid(fill), 8)) * (1 - inside(al))) # at the edge never less of that colour than just inside it: too much was taken out (a yellow rim on white sleeves)
    k = np.clip((al - .06) / .24, 0, 1)[..., None]; return np.clip(fill * (1 - k) + c * k, 0, 255).astype(np.uint8)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('src'); p.add_argument('out')
    p.add_argument('--key', choices=['auto', 'green', 'blue', 'plain', 'alpha'], default='auto', help='plain = any even colour, such as grey')
    p.add_argument('--bg', help='background colour r,g,b if the guess from the border is wrong'); p.add_argument('--low', type=float); p.add_argument('--high', type=float)
    p.add_argument('--despill', type=float, default=1); p.add_argument('--shrink', type=float, default=.7, help='pixels the edge is pulled in'); p.add_argument('--soft', type=float, default=.6)
    p.add_argument('--keep-green', action='store_true', help='he wears green (or blue, on blue): take the spill out at his edges only')
    p.add_argument('--pure', type=float, default=.72, help='how clean the colour must be to count as screen; blue jeans on blue: 0.9'); p.add_argument('--holes', type=float, default=0, help='fill holes smaller than this part of the picture, e.g. 0.002'); p.add_argument('--solid', action='append', default=[], metavar='x,y,w,h', help='a shiny thing mirrors the screen here (source pixels): not clear. May be given more than once'); p.add_argument('--beer', action='store_true', help='beer or oil in the picture: turns its green shine back to amber'); p.add_argument('--ground', type=float, default=0, help='part of the picture, from below, in which half-clear things are shadow on the floor, e.g. 0.15'); p.add_argument('--speck', type=float, default=.02)
    p.add_argument('--start', type=float, default=0, help='seconds'); p.add_argument('--end', type=float); p.add_argument('--fps', type=float, default=24)
    p.add_argument('--height', type=int, default=0, help='of the picture half, if it must be smaller than it was filmed'); p.add_argument('--crop', help='x,y,w,h in source pixels; default: round the person'); p.add_argument('--like', help='<idle>.json: the same crop, size and matte settings')
    p.add_argument('--also', nargs='*', default=[], help='with the idle clip: his gag clips (same shot), so that the crop leaves room for what he does there')
    p.add_argument('--loop', nargs='?', type=int, const=8, default=0, help='fade the last N frames into the first ones'); p.add_argument('--crf', type=int, default=18)
    p.add_argument('--poster', action='store_true', help='also <out>.webp, a still of the first frame with alpha'); p.add_argument('--tall', type=float, help='real height of the person in metres, crown to floor (or seat row): prints size')
    a = p.parse_args(); a.solid = [tuple(map(int, q.split(','))) for q in a.solid]; fr = frames(a.src, a.fps); assert fr, 'no frames'
    fr = fr[int(a.start * a.fps): int(a.end * a.fps) if a.end else None]; like = json.loads(Path(a.like).read_text()) if a.like else None
    if like:
        if a.key == 'auto': a.key = like['key']
        for k, v in like.get('set', {}).items(): # what was said for the idle clip holds for the gags, unless said otherwise
            if getattr(a, k) == p.get_default(k): setattr(a, k, v)
    bg = np.array([float(x) for x in a.bg.split(',')][::-1], np.float32) if a.bg else None
    if a.key == 'auto': a.key = 'alpha' if fr[0].shape[2] == 4 else None
    if a.key != 'alpha':
        if bg is None: bg = backdrop(fr)
        if a.key is None: a.key = 'green' if bg[1] - max(bg[0], bg[2]) > 40 else 'blue' if bg[0] - max(bg[1], bg[2]) > 40 else 'plain'
        if a.key == 'plain' and not a.bg: small = plate(fr); bg = cv2.resize(small, (fr[0].shape[1], fr[0].shape[0]), interpolation=cv2.INTER_CUBIC)
    lows = {'green': (.10, .86), 'blue': (.10, .86), 'plain': (.045, .17), 'alpha': (0, 1)}[a.key]; a.low = lows[0] if a.low is None else a.low; a.high = lows[1] if a.high is None else a.high
    al = [(tidy(matte(f, a.key, bg, a), a) * 255 + .5).astype(np.uint8) for f in fr]
    H, W = al[0].shape
    if a.crop: x, y, w, h = map(int, a.crop.split(','))
    elif like: s = W / like['source'][0]; x, y, w, h = [int(round(v * s)) for v in like['crop']]
    else: # everything he ever covers, with air round it
        ever = np.max(np.stack(al), axis=0) > 60
        for other in a.also:
            for f in frames(other, 6): assert f.shape[:2] == (H, W), f'{other} has another size'; ever |= tidy(matte(f, a.key, bg, a), a) > .24
        ys, xs = np.where(ever.any(1))[0], np.where(ever.any(0))[0]; assert len(ys), 'the matte is empty: try --bg, --low, --high'
        m = int(H * .03); x, y = max(0, xs[0] - m), max(0, ys[0] - m); w, h = min(W, xs[-1] + m) - x, min(H, ys[-1] + m) - y
    x, y, w, h = int(x), int(y), int(w), int(h)
    if like: ow, oh = like['px']
    elif not a.height: # as filmed, pixel for pixel: only the crop grows to a size an encoder likes
        grow = lambda at, n, most: (max(0, min(at, most // 8 * 8 - (n + 7) // 8 * 8)), min(most // 8 * 8, (n + 7) // 8 * 8))
        x, w = grow(x, w, W); y, h = grow(y, h, H) if y + h < H else (H - min(H // 8 * 8, (h + 7) // 8 * 8), min(H // 8 * 8, (h + 7) // 8 * 8)); ow, oh = w, h
    else: oh = min(a.height, h) // 8 * 8; ow = max(16, int(round(w * oh / h / 8)) * 8)
    cut = lambda q: q[y:y + h, x:x + w] if (ow, oh) == (w, h) else cv2.resize(q[y:y + h, x:x + w], (ow, oh), interpolation=cv2.INTER_AREA if h >= oh else cv2.INTER_CUBIC)
    col, mat = [], []
    for f, m in zip(fr, al): col.append(cut(clean(f, m.astype(np.float32) / 255, a.key, bg, a))); mat.append(cut(m))
    if a.loop and len(col) > a.loop * 3: # the end melts into what comes before the beginning
        n = a.loop
        for i in range(n):
            k = (i + 1) / (n + 1); j = len(col) - n + i
            for q in (col, mat): q[j] = cv2.addWeighted(q[j], 1 - k, q[i], k, 0)
        col, mat = col[n:], mat[n:]
    out = Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
    enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{ow}x{oh * 2}', '-r', str(a.fps), '-i', '-', '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                            '-crf', str(a.crf), '-preset', 'slow', '-g', '48', '-bf', '2', '-movflags', '+faststart', str(out)], stdin=subprocess.PIPE)
    for c, m in zip(col, mat): enc.stdin.write(np.vstack([cv2.cvtColor(c, cv2.COLOR_BGR2RGB), cv2.cvtColor(m, cv2.COLOR_GRAY2RGB)]).tobytes())
    enc.stdin.close(); assert enc.wait() == 0
    first = mat[0]; rows = np.where((first > 128).any(1))[0]; cols = np.where((first[max(0, rows[-1] - oh // 12): rows[-1] + 1] > 128).any(0))[0]; floor, crown, column = int(rows[-1]) + 1, int(rows[0]), round(float(cols[0] + cols[-1]) / 2 / ow, 3)
    if a.poster: cv2.imwrite(str(out.with_suffix('.webp')), np.dstack([col[0], mat[0]]), [cv2.IMWRITE_WEBP_QUALITY, 88])
    info = {'key': a.key, 'source': [W, H], 'crop': [int(x), int(y), int(w), int(h)], 'px': [ow, oh], 'floorRow': floor, 'column': column, 'seconds': round(len(col) / a.fps, 2), 'set': {k: getattr(a, k) for k in ('low', 'high', 'despill', 'shrink', 'soft', 'keep_green', 'pure', 'holes', 'beer', 'ground', 'solid')}}
    if a.tall: k = a.tall / (floor - crown); info['size'] = [round(ow * k, 3), round(oh * k, 3)]
    out.with_suffix('.json').write_text(json.dumps(info) + '\n'); print(json.dumps({k: v for k, v in info.items() if k != 'set'})); print(f'{out}  {out.stat().st_size // 1024} kB  {len(col)} frames  {ow}x{oh * 2}')


if __name__ == '__main__': main()
