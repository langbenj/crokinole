"""Ray's own numbers. His face comes from one set of pictures taken with one camera (concepts/look): front and eleven looks. The scan is still the first one, fitted to that front (fit_photo.py): the one made from the new pictures (ray_head.glb) has the folds and hair of a cartoon."""
L = '/home/claude/concepts/look/ray-'
OWN = dict(
    LOOKS=L, CUBIC=True, SKIN_A=9, SCAN_A=11, WEAVE='/home/claude/concepts/look/denim.png',
    HAIR_TONE=[39.5, 6., 13.2], RELIEF=2.2e-5, OWN_SMILE=True, LID_LINE=True, EVEN_EYES=.0022, LID_OUT=.0011, FLAT=.92, LASH_LINE=0, CORNERS=60, FOLD_SHADE=.75, BITE_MOVE=(.0011, 0), LIDS=1.4, HAIR_CONTRAST=.8, CROWN=(.012, .075, 1.755), COMBED=(1500, 460, 45), EDGE_HAIRS=700, TIGHT=True, EDGES=True, SCALP_L=-6, SIDEBURN=([1.604, 1.656], [-.010, -.046]), LAUGH=.88, HAIR_SOFT=.72, HAIR_IN=.0025, # ash brown like the portrait; his smiles are the photographs', smile.ts adds nothing
)
def _dye(a):
    """The scan's shirt is a pale even blue: here it gets the mid blue of the portrait, and what the scan has of folds, wear and seams comes out more strongly. T-shirt, jeans and boots stay as they are."""
    import cv2, numpy as np
    b = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); blue = np.clip((-b[..., 2] - 6) / 5, 0, 1) * np.clip((b[..., 0] - 34) / 10, 0, 1); k = cv2.GaussianBlur(blue, (0, 0), 1.5)[..., None]; w = blue + 1e-3; bl = lambda x, s: cv2.GaussianBlur(x * w, (0, 0), s) / cv2.GaussianBlur(w, (0, 0), s)
    L = b[..., 0]; far = bl(L, 24); near = bl(L, 2.2); mid = L[blue > .9].mean(); c = b.copy(); c[..., 0] = 50 + (far - mid) * .9 + (near - far) * 1.9 + (L - near) * 1.5; d = c[..., 0] - 48; c[..., 1] = -3.2 - d * .02; c[..., 2] = np.clip(-15.5 + d * .36, -20, -5) # worn edges are paler and greyer
    return np.clip(cv2.cvtColor((b * (1 - k) + c * k).astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255
def _tone(a):
    """The photograph's own light had darkened him: fair, a little pinker than the lamps make him."""
    import cv2, numpy as np
    b = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); s = np.clip((b[..., 0] - 34) / 12, 0, 1); b[..., 0] += 7 * s; b[..., 2] *= 1 - .14 * s; return np.clip(cv2.cvtColor(b, cv2.COLOR_LAB2RGB), 0, 1) * 255
OWN['DYE'] = _dye; OWN['TONE'] = _tone
