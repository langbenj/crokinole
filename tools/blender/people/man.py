"""The man himself: every shape decision in one place. Built from hm08 with CC0 MakeHuman targets.
Mid-forties, round broad face, soft middle-aged build, slightly crooked nose, tired friendly eyes."""
from mh import load_base, apply

_m = 'macrodetails/universal-male-'
BODY = {
  'macrodetails/caucasian-male-young': .68, 'macrodetails/caucasian-male-old': .32,
  _m + 'young-averagemuscle-averageweight': .46, _m + 'young-averagemuscle-maxweight': .22,
  _m + 'old-averagemuscle-averageweight': .22, _m + 'old-averagemuscle-maxweight': .10,
  'stomach/stomach-pregnant-incr': .15,
}
FACE = {
  'head/head-round': .45, 'head/head-scale-horiz-incr': .18, 'head/head-fat-incr': .22, 'head/head-age-incr': .30,
  'forehead/forehead-scale-vert-incr': .15, 'forehead/forehead-temple-decr': .1,
  'chin/chin-width-incr': .35, 'chin/chin-height-decr': .12, 'chin/chin-prominent-decr': .1, 'neck/neck-double-incr': .22,
  'nose/nose-width2-incr': .30, 'nose/nose-width3-incr': .25, 'nose/nose-volume-incr': .25, 'nose/nose-hump-incr': .18, 'nose/nose-point-width-incr': .3, 'nose/nose-scale-depth-decr': .1,
  'mouth/mouth-scale-horiz-incr': .22, 'mouth/mouth-upperlip-height-decr': .35, 'mouth/mouth-lowerlip-height-decr': .15, 'mouth/mouth-cupidsbow-decr': .3, 'mouth/mouth-angles-up': .22, 'mouth/mouth-laugh-lines-in': .25,
  'eyebrows/eyebrows-trans-down': .15, 'eyebrows/eyebrows-trans-forward': .15, 'eyebrows/eyebrows-angle-down': .15,
  'cheek/l-cheek-volume-incr': .30, 'cheek/r-cheek-volume-incr': .24, 'cheek/l-cheek-bones-decr': .1,
  'eyes/l-eye-bag-incr': .35, 'eyes/r-eye-bag-incr': .42, 'eyes/l-eye-eyefold-down': .30, 'eyes/r-eye-eyefold-down': .42,
  'eyes/l-eye-scale-decr': .25, 'eyes/r-eye-scale-decr': .25, 'eyes/l-eye-height2-decr': .16, 'eyes/r-eye-height2-decr': .24,
  'eyes/l-eye-corner2-down': .25, 'eyes/r-eye-corner2-down': .32,
  # asymmetry: nose bent a little to his left, one brow and mouth corner higher
  'asym/asym-nose-1-l': .35, 'asym/asym-nose-3-l': .3, 'asym/asym-mouth-1-r': .22, 'asym/asym-jaw-1-l': .2, 'asym/asym-brown-1-r': .25, 'asym/asym-ear-1-l': .3, 'asym/asym-cheek-1-r': .2,
  'ears/l-ear-wing-incr': .2, 'ears/r-ear-wing-incr': .3, 'ears/l-ear-scale-incr': .15, 'ears/r-ear-scale-incr': .15,
}

from who import WHO
if WHO == 'vera': # late fifties, a little overweight
    _w = 'macrodetails/universal-female-'
    BODY = {'macrodetails/caucasian-female-young': .45, 'macrodetails/caucasian-female-old': .55, _w + 'young-averagemuscle-averageweight': .32, _w + 'young-averagemuscle-maxweight': .13, _w + 'old-averagemuscle-averageweight': .38, _w + 'old-averagemuscle-maxweight': .17}
    FACE = {'head/head-age-incr': .25, 'head/head-fat-incr': .15, 'eyes/l-eye-eyefold-down': .2, 'eyes/r-eye-eyefold-down': .2}
def shape(extra=None):
    V, T, F, FT, G = load_base()
    return apply(V, {**BODY, **FACE, **(extra or {})}), T, F, FT, G

_u = 'expression/units/caucasian/'
EXPR = {
  'blinkL': {_u + 'eye-left-closure': 1}, 'blinkR': {_u + 'eye-right-closure': 1},
  'squint': {_u + 'eye-left-slit': 1, _u + 'eye-right-slit': 1},
  'wide': {_u + 'eye-left-opened-up': 1, _u + 'eye-right-opened-up': 1},
  'browDown': {_u + 'eyebrows-left-down': 1, _u + 'eyebrows-right-down': 1},
  'browUp': {_u + 'eyebrows-left-up': 1, _u + 'eyebrows-right-up': 1},
  'browInner': {_u + 'eyebrows-left-inner-up': 1, _u + 'eyebrows-right-inner-up': 1},
  'smile': {_u + 'mouth-corner-puller': 1}, 'open': {_u + 'mouth-open': 1},
  'upper': {_u + 'mouth-upward-retraction': 1}, 'stretch': {_u + 'mouth-retraction': 1},
  'press': {_u + 'mouth-compression': 1}, 'frown': {_u + 'mouth-depression': 1},
  'sneer': {_u + 'nose-left-elevation': 1, _u + 'nose-right-elevation': 1},
}
