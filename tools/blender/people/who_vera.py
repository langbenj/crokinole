"""Vera's own numbers for the build (who.py hands them out as OWN). She is built at the size at which her eyes lie at the man's height (SCALE) and brought to life size at the end (SIZE, ALL).
What needs more than a number (skin and plum told apart, the long hair, lids, a rounder figure) stands in the scripts under WHO == 'vera'."""
_w = 'macrodetails/universal-female-'
OWN = dict(TIGHT=True,
  SCALE=1.0798, SIZE=(.94, .97), ALL=.9447, # body scan -> work size; head, breadth between the shoulders, the whole person -> life size
  BODY={'macrodetails/caucasian-female-young': .45, 'macrodetails/caucasian-female-old': .55, _w + 'young-averagemuscle-averageweight': .32, _w + 'young-averagemuscle-maxweight': .13, _w + 'old-averagemuscle-averageweight': .38, _w + 'old-averagemuscle-maxweight': .17},
  FACE={'head/head-age-incr': .25, 'head/head-fat-incr': .15, 'eyes/l-eye-eyefold-down': .2, 'eyes/r-eye-eyefold-down': .2},
  PUPILS=(((795, 922), (1241, 922)), ((465.6, 494), (698.5, 494))), CUBIC=True,
  JOINT_Y={'neck_01': .046}, # the wrapped neck runs out behind: over the shoulders, as in the man
  LASH=1.8, LID_LIFT=.0015, LIDS=1.4, # both eyes alike, lids that meet and run round the ball: prep.py
  SKIN_A=8.5, SCAN_A=11, HAND_TONE=[65., 15.5, 21.], HAND_FULL=1.05,
  IRIS_COLORS=[[8, 8, 8], [8, 8, 8], [44, 29, 16], [98, 68, 34], [92, 74, 42], [76, 68, 42], [48, 45, 30], [30, 28, 22]], # hazel: amber round the pupil, olive outside
)
