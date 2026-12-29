#!/usr/bin/env python3
"""Steadies the matte of packed clips: spots that come and go from one frame to the next (a grey sleeve against a grey reflection, a broom) stop flickering.

  python3 tools/films/steady.py in.mp4 out.mp4 [--look frame.png] [--still x0,y0,x1,y1 ...]

Every matte pixel becomes the median of nine frames, but only where picture and matte stand still; where something moves, the frame's own value stays.
Small holes inside the figure are closed. The clip loops, so the ends lean on each other. One frame at a time: needs little memory.
"""
import subprocess, sys
from collections import deque
import cv2, numpy as np

def main(src, dst, look=None, still=()):
    w, h = [int(x) for x in subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src]).decode().strip().strip(',').split(',')[:2]]
    rate = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', src]).decode().strip().strip(',')
    H = h // 2; size = w * h * 3
    rd = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE, bufsize=size)
    wr = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', rate, '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-g', '24', '-bf', '0', '-movflags', '+faststart', '-an', dst], stdin=subprocess.PIPE)
    R = 4; buf = deque(); k = np.ones((5, 5), np.uint8); worst = (0, None)
    def out(i):
        nonlocal worst
        ms = np.stack([buf[min(len(buf) - 1, max(0, i + d))][H:, :, 1] for d in range(-R, R + 1)]); own = buf[i][H:, :, 1].astype(np.float32); med = np.median(ms, 0).astype(np.float32)
        # before and after agree about this spot, so a different value in between is a flicker, not a movement
        a, b = np.median(ms[:R + 1], 0), np.median(ms[R:], 0); calm = np.clip(1.6 - np.abs(a - b) / 60, 0, 1).astype(np.float32)
        # and the picture itself stands still there: a broom handle on its way is no flicker
        g = np.stack([cv2.blur(cv2.cvtColor(buf[min(len(buf) - 1, max(0, i + d))][:H], cv2.COLOR_BGR2GRAY), (3, 3)) for d in range(-R, R + 1)]); go = cv2.dilate((g.max(0).astype(np.int16) - g.min(0)).astype(np.uint8), k)
        calm = cv2.erode(calm, k) * np.clip(1.8 - go.astype(np.float32) / 16, 0, 1)
        for x0, y0, x1, y1 in still: calm[y0:y1, x0:x1] = 1 # places known to stand still, whatever shimmers behind them
        calm = cv2.blur(calm, (5, 5))
        m = own + (med - own) * calm; solid = cv2.morphologyEx(m, cv2.MORPH_CLOSE, k); inside = cv2.erode((cv2.boxFilter(m, -1, (15, 15)) > 200).astype(np.uint8), k); m = np.where(inside > 0, solid, m)
        f = buf[i].copy(); f[H:] = np.clip(m, 0, 255).astype(np.uint8)[:, :, None]; s = float(np.abs(m - own).mean())
        if look and s > worst[0]: worst = (s, (buf[i].copy(), f.copy()))
        wr.stdin.write(f.tobytes())
    n = 0
    while True:
        b = rd.stdout.read(size)
        if len(b) < size: break
        buf.append(np.frombuffer(b, np.uint8).reshape(h, w, 3)); n += 1
        if n > R: out(len(buf) - 1 - R)
        if len(buf) > 2 * R + 1: buf.popleft()
    for i in range(len(buf) - R, len(buf)): out(i)
    wr.stdin.close(); wr.wait(); rd.wait()
    if look and worst[1]:
        c = lambda f: (f[:H] * (f[H:] / 255.) + np.array([220, 150, 40]) * (1 - f[H:] / 255.)).astype(np.uint8)
        cv2.imwrite(look, np.hstack([c(worst[1][0]), c(worst[1][1])]))
    print(src.split('/films/')[-1], n, 'frames, most changed', round(worst[0], 2))

if __name__ == '__main__':
    a = sys.argv[1:]; look = a[a.index('--look') + 1] if '--look' in a else None; main(a[0], a[1], look, [[int(v) for v in x.split(',')] for i, x in enumerate(a) if i and a[i - 1] == '--still'])
