"""Ray's own numbers. His head comes from one set of pictures taken with one camera (concepts/look): front, side, back and eleven looks, and a scan made from them."""
L = '/home/claude/concepts/look/ray-'
OWN = dict(
    LOOKS=L, HEAD='/home/claude/concepts/look/ray_head.glb', CUBIC=True, WEAVE='/home/claude/concepts/look/denim.png',
)
def _dye(a):
    """The scan's shirt is a pale even blue: here it gets the mid blue of the portrait, and what the scan has of folds, wear and seams comes out more strongly. T-shirt, jeans and boots stay as they are."""
    import cv2, numpy as np
    b = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); blue = np.clip((-b[..., 2] - 6) / 5, 0, 1) * np.clip((b[..., 0] - 34) / 10, 0, 1); k = cv2.GaussianBlur(blue, (0, 0), 1.5)[..., None]; w = blue + 1e-3; bl = lambda x, s: cv2.GaussianBlur(x * w, (0, 0), s) / cv2.GaussianBlur(w, (0, 0), s)
    L = b[..., 0]; far = bl(L, 24); near = bl(L, 2.2); mid = L[blue > .9].mean(); c = b.copy(); c[..., 0] = 50 + (far - mid) * .9 + (near - far) * 1.9 + (L - near) * 1.5; d = c[..., 0] - 48; c[..., 1] = -3.2 - d * .02; c[..., 2] = np.clip(-15.5 + d * .36, -20, -5) # worn edges are paler and greyer
    return np.clip(cv2.cvtColor((b * (1 - k) + c * k).astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255
OWN['DYE'] = _dye
