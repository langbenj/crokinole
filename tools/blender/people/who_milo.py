"""Milo's own numbers for the build (who.py hands them out as OWN). The scripts were written round a grown man whose eyes are 1.644 m up and 10 cm in front of his ankles, so the
boy is built with his head where the man's is: MOVE is added to his body scan at the start and taken away again by assemble.py. His scan is as wide between the eyes as the man's, so nothing is enlarged."""
import numpy as np
_m = 'macrodetails/'
def bare(c, cen):
    """His shirt is as warm as his skin, but far yellower: what tells them apart is how much blue is left beside the red."""
    x, z = np.abs(cen[:, 0]), cen[:, 2]; r, g, b = c.T; blue = b / (r + 1e-3); flesh = (blue > .50) & (blue < .86) & (r > .32); arm = (x > .23) & (z < 1.36); head = (z > 1.45) & ((z > 1.475) | (cen[:, 1] > -.09)) & (np.hypot(cen[:, 0], cen[:, 1] + .02) < .10)
    return arm, head, (arm & flesh) | (x > .335) | (head & flesh) | ((z > 1.56) & (blue < 1.0) & ~((blue < .48) & (r > .4)))
def paint(a): return __import__("overshirt").paint(a) # mustard as it came (a boy in mustard stands in the kitchen already), olive over a navy T-shirt as in his portrait
def scalp(lab, P):
    """What shows between the locks: warm brown, and toward the forehead more and more like skin in the shade of the hair."""
    f = np.clip((-.045 - P[..., 1]) / .04, 0, 1)[..., None]; n = (lab[..., :1] - lab[..., :1].mean()) * .35; return np.concatenate([27 + 13 * f + n, 11 + 3 * f, 17 + 4 * f], 2).astype(np.float32)
def bust(v, f, uv, img):
    """The faces of the T-shirt his head was scanned in: navy, in the lower part, and whatever hangs together with it."""
    from ras import tex; c = np.mean([tex(img, (uv * np.array(k)[:, None]).sum(1)) for k in ((.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7))], 0); z = v[f].mean(1)[:, 2]; t = (z - v[:, 2].min()) / np.ptp(v[:, 2]); navy = (c[:, 2] > c[:, 0]) & (t < .42); r = np.zeros(len(v)); n = np.zeros(len(v))
    for _ in range(8):
        r[:] = n[:] = 0; [np.add.at(r, f[:, i], navy) for i in range(3)]; [np.add.at(n, f[:, i], 1) for i in range(3)]; navy = ((r / np.maximum(n, 1))[f].mean(1) > .4) & (t < .42)
    return navy
OWN = dict(BUST=bust, THIN=True, BY_FORM=True, LID_EDGE=True, TIGHT=True, LOOK=True, LIFT=0,
  MOVE=(0, -.037, .433), HEIGHT=1.36,
  BODY={_m + 'caucasian-male-child': 1, _m + 'universal-male-child-averagemuscle-averageweight': 1},
  FACE={'head/head-round': .3, 'cheek/l-cheek-volume-incr': .3, 'cheek/r-cheek-volume-incr': .3}, LIKE_MAN=True,
  BARE=bare, WAIST=.98, FRINGE=1.682, HAIR_LUM=.40, HAIRLINE=0, CURLS=(30000, 16000), NECK_CUT=1.462, NECK_RAD=(.073, -.006), CARD_TRIS=10, TIPS=24, NECK_EDGE=lambda p: (np.hypot(p[:, 0], p[:, 1]) < .078) & (np.abs(p[:, 2] - 1.494 - .63 * (p[:, 1] + .061)) < .012), 
  DEPTH=(.55, .0065), EYE=.0140, LIDS=1.4, FOLDS=.75, CREASE=.28, UNEVEN=.05, SCALP=scalp, IRIS=.0068, TUCK=1.53, CLOTH=lambda c: ~((c[:, 2] / (c[:, 0] + 1e-3) > .50) & (c[:, 2] / (c[:, 0] + 1e-3) < .86) & (c[:, 0] > .3)),
  SKIN_A=7, OLIVE=(41, -5.5, 16), NAVY=(17, 3, -15), FRINGE_OFF=True, WRINKLES=.45, PORES=.4,
  HAND=.152, HAND_TONE=[63, 14.5, 21.5], HAND_AT=(.30, 1.235), COLLARBONE=(.022, -.035, 1.478), PELVIS_Y=-.028, SLEEVE_X=.22, SIZE=(.94, 1.), ARM=1.2, NECKLINE=(1.455, .0),
  CHIN=[.003, -.112, 1.557], BITE=(-.1212, 1.5836), GAP=.0002, TEETH=(1.0, .24, .92), LOWER_AT=(-.0038, .0062), HAIR_TONE=[32, 7, 12], HAIR_CONTRAST=1.6, HAIR_MAX=45, HAIR_EDGE=13, DYE=paint,
  IRIS_COLORS=[[7, 6, 6], [7, 6, 6], [30, 18, 12], [74, 45, 27], [100, 62, 38], [84, 51, 31], [50, 31, 20], [28, 18, 14]], IRIS_FIBRE=(.5, .3, .18), EYE_WHITE=[214, 208, 202.], VEINS=.25,
  EARS=((90, ((360, 253), (434, 350), (303, 551), (303, 303), (262, 440)), ((368, 218), (440, 310), (335, 471), (313, 281), (306, 414))),
        (-90, ((440, 254), (361, 350), (493, 552), (492, 303), (540, 440)), ((423, 219), (358, 310), (460, 471), (490, 281), (507, 414)))),
)
