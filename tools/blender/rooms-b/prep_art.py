"""Backdrop pictures for the web: softened as if out of focus, with a little warm haze. python prep_art.py"""
import os
from PIL import Image, ImageFilter
import numpy as np
SRC = ['/home/claude/concepts/rooms-b', '/home/claude/concepts/tex']; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/textures/rooms')
JOBS = [('lake', 'cottage/lake', 1.6, (255, 226, 184), .13), ('yard', 'cottage/yard', 2.6, (255, 214, 150), .24), ('street_day', 'cafe/street', 2.4, (236, 240, 245), .10)]
for src, dst, blur, haze, k in JOBS:
    p = next(f'{d}/{src}.png' for d in SRC if os.path.exists(f'{d}/{src}.png')); im = Image.open(p).convert('RGB'); im = im.resize((3072, round(3072 * im.height / im.width)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(im, np.float32); a = a * (1 - k) + np.array(haze) * k; im = Image.fromarray(a.astype(np.uint8))
    os.makedirs(os.path.dirname(f'{OUT}/{dst}'), exist_ok=True); im.save(f'{OUT}/{dst}.webp', quality=84, method=6); im.resize((1280, round(1280 * im.height / im.width)), Image.LANCZOS).save(f'{OUT}/{dst}-low.webp', quality=74, method=6)
    im.save(f'/tmp/crok-rooms-b/work/bd_{src}.png')
