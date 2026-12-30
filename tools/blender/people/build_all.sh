#!/bin/bash
# Rebuilds every people asset from the sources listed in docs/CREDITS.md.
# P: a python 3.12 venv with numpy scipy opencv-python-headless mediapipe==0.10.21 trimesh embreex numba pillow. B: Blender's own python.
# Sources and scratch files live in $CROK_PEOPLE_SRC (default /tmp/crok-people); see README there for how the raw dumps are made.
# Somebody other than Ray: export CROK_WHO=vera; then raw/frame.py (P), raw/dump.py, raw/dumphead.py, raw/dumphand.py, raw/dumpmh.py (B), raw/lm.py mhfront.png mh0.npy (P), align_head, wrap, expr, split, prep, body,
# then this script. Numbers of their own: who_vera.py, who_milo.py.
set -e; cd "$(dirname "$0")"; P=${P:-/tmp/crok-people/mpv/bin/python}; B=${B:-/home/claude/tools/bl/bin/python}
if [ "$1" = all ]; then $P align_head.py; [ -n "$CROK_WHO" ] || $P fit_photo.py again; $P wrap.py; $P expr.py; $P body.py; fi
$B split.py; if [ "$CROK_WHO" = milo ]; then $P curls.py see; $B curls.py thin; $P curls.py paint; HAIR="curls.py cards"; fi; if [ "$CROK_WHO" = vera ]; then $P longhair.py bake; fi; $P prep.py; $B headmesh.py 1; $B headmesh.py 0; $P ${HAIR:-hair.py}; $P bake_head.py
$P hand_fit.py; $P hand_bake.py; $B thin_hand.py; $P textures.py; $P assemble.py high; $P assemble.py low; [ -n "$CROK_WHO" ] || $P build_hand.py; $P cuff_uv.py
