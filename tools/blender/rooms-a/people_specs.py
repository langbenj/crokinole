"""Who is in the background. Bodies, clothes and dyes for humans.py."""
import io, os
import numpy as np
from PIL import Image
TEX = os.environ.get('CROK_TEX', '/home/claude/concepts/tex')
SHUT = {f'expression/units/caucasian/eye-{s}-closure': 1 for s in ('left', 'right')}
MAN = {'head/head-square': .3, 'neck/neck-scale-horiz-incr': .3}

def brow(i, **k): return ('eyebrows', dict(id=f'eyebrow{i:03d}', **k))
def png(a):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'PNG'); return b.getvalue()
def cloth(rgb):
    """plain woven cotton"""
    def f():
        r = np.random.default_rng(3); n = 256; y, x = np.mgrid[0:n, 0:n]
        w = .06 * np.sin(x * np.pi / 2) + .06 * np.sin(y * np.pi / 2) + r.normal(0, .035, (n, n))
        return png(np.array(rgb)[None, None] * (1 + w[..., None]))
    return f
def floral(times, tint=(1, 1, 1)):
    """keeps the garment's painted folds, swaps its pattern for the rose print"""
    def f(x):
        n = x.shape[0]; t = Image.open(f'{TEX}/curtain.png').convert('RGB').resize((n // times,) * 2, Image.LANCZOS)
        t = np.tile(np.asarray(t).astype(np.float32) / 255, (times + 1, times + 1, 1))[:n, :x.shape[1]]
        l = np.asarray(Image.fromarray((x[..., :3].mean(-1) * 255).astype(np.uint8)).resize((64, 64)).resize((x.shape[1], n), Image.BICUBIC)) / 255.
        return (t * np.array(tint) * np.clip(l / max(l.mean(), .01), .7, 1.15)[..., None]).astype(np.float32)
    return f

PEOPLE = {
    'bartender': dict(gender='male', age=.66, muscle=.6, weight=.6, height=.56, skin='middleage_caucasian_male', eyes='brown', extra=MAN,
        apron=dict(low=.3, high=.74, half=2.0, png=cloth((.24, .15, .09))),
        wear=[('outfits', dict(id='male_casualsuit01', tone=(.15, .95, 1.0))), ('shoes', dict(id='shoes01', tone=(.6, .5, 1))), ('hair', dict(id='short02', tint=(.62, .5, .42))), brow(1)]),
    'customer': dict(gender='male', age=.68, muscle=.5, weight=.66, height=.52, skin='middleage_african_male', race={'african': 1}, eyes='darkbrown', extra=MAN,
        wear=[('outfits', dict(id='male_casualsuit05', tone=(1, 1.7, 1))), ('shoes', dict(id='shoes03')), ('hair', dict(id='short04', tint=(.5, .47, .45))), brow(1)]),
    'darter': dict(gender='male', age=.58, muscle=.5, weight=.5, height=.6, skin='young_caucasian_male', eyes='blue',
        extra={'nose/nose-scale-vert-incr': .3, 'ears/l-ear-scale-incr': .4, 'ears/r-ear-scale-incr': .4} , 
        wear=[('outfits', dict(id='male_casualsuit03')), ('shoes', dict(id='shoes04')), ('hair', dict(id='short02', tint=(1.1, .8, .55))), brow(2)]),
    'sleeper': dict(gender='male', age=.95, muscle=.4, weight=.72, height=.46, skin='old_caucasian_male', eyes='grey',
        extra={**MAN, **SHUT, 'neck/neck-double-incr': .5, 'expression/units/caucasian/mouth-parling': .5},
        wear=[('outfits', dict(id='male_casualsuit01', tint=(3.0, 1.9, 1.0), tone=(.6, 1.0, 1.0))), ('shoes', dict(id='shoes05')), ('hair', dict(id='short04', tone=(0, 2.6, .8))), brow(1, tone=(0, 2, .7))]),
    'grandma': dict(gender='female', age=1, muscle=.35, weight=.72, height=.42, skin='old_caucasian_female', eyes='blue',
        extra={'head/head-round': .4, 'neck/neck-double-incr': .4, 'expression/units/caucasian/mouth-corner-puller': .25},
        apron=dict(low=.27, high=.76, half=1.9, uv=.25, png=cloth((.80, .83, .80))),
        wear=[('outfits', dict(id='aethelraed_flapper_dress', fn=floral(3, (.72, .80, .92)))), ('shoes', dict(id='shoes03', tone=(.5, 1.6, .9))), ('hair', dict(id='rehmanpolanski_hair_bun_brown', tone=(0, 2.6, .7))), brow(5, tone=(0, 2, .6))]),
}
