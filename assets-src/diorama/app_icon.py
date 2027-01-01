"""The app's own icon, drawn like the game's 3D pictures: a toy cottage with
lit windows on a round grass base, with a leafy tree.

This draws only the things, on a see-through background: app_icon.cjs (next to
this file) puts a sky behind them and saves every size the game needs.

Run (from this folder):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \\
      -P app_icon.py -- <folder for the pictures>
It writes scene.png (the whole little diorama) and house.png (just the house,
for the tiny browser-tab sizes, where a tree would be a speck).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from icon_kit import *  # noqa: E402,F401,F403 (shapes and paints)
from lib import ball, box, camera, cyl, group, lights, render, reset  # noqa: E402

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
GOLDEN = '#ffcf5a'  # a lamp on inside


def cottage(g):
    """A cream cottage with a red roof, its front toward -y, standing on z = 0."""
    box((1.34, 0.94, 0.9), (0, 0, 0.45), '#f8e6c0', bevel=0.1, parent=g)
    roof = turned((0, 0, 0.9), parent=g)
    roof_x(1.34, 0.94, 0.74, '#cf5a42', 0.0, roof, over=0.16)
    # The chimney, and two puffs of smoke.
    box((0.24, 0.24, 0.56), (0.38, 0.16, 1.48), '#a8533f', bevel=0.05, parent=g)
    box((0.32, 0.32, 0.09), (0.38, 0.16, 1.79), '#8a3f30', bevel=0.035, parent=g)
    ball(0.13, (0.43, 0.16, 2.05), WHITE, parent=g)
    ball(0.18, (0.62, 0.16, 2.3), WHITE, parent=g)
    # A round-topped door, a step and a brass knob.
    arch = [(-0.18, 0.02), (0.18, 0.02)] + arc(0.18, 0, 180, 0.0, 0.46)
    shape(arch, 0.1, WOOD_DEEP, 0.035, (0, -0.47, 0), parent=g)
    box((0.48, 0.2, 0.08), (0, -0.56, 0.04), STONE, bevel=0.03, parent=g)
    ball(0.035, (0.09, -0.54, 0.34), shiny(GOLD), parent=g)
    # Lit windows at the front, and one round the side.
    for s in (-1, 1):
        window(s * 0.43, 0.52, 0.24, 0.27, -0.48, g, GOLDEN)
    side = turned((0, 0, 0), rz=math.pi / 2, parent=g)
    window(0.0, 0.5, 0.26, 0.27, -0.68, side, GOLDEN)


def scene():
    root = group((0, 0, 0), 0.0)
    # The base, in layers like a piece cut out of the ground: earth, a stone
    # rim, and grass.
    cyl(1.62, 0.3, (0, 0, -0.29), '#b47d4c', seg=64, bevel=0.07, parent=root)
    cyl(1.74, 0.14, (0, 0, -0.1), '#cdc4b0', seg=64, bevel=0.06, parent=root)
    cyl(1.64, 0.12, (0, 0, -0.03), '#8cc463', seg=64, bevel=0.05, parent=root)
    top = group((0, 0, 0.03), 0.0, parent=root)
    home = turned((-0.2, 0.12, 0), parent=top)
    cottage(home)
    # Stepping stones from the door.
    for i, (x, y) in enumerate(((-0.2, -0.78), (-0.12, -1.06), (-0.2, -1.34))):
        cyl(0.14 - i * 0.008, 0.05, (x, y, 0.025), '#e8dcc0', bevel=0.02, parent=top)
    # A leafy tree behind, bushes and flowers.
    cyl(0.11, 0.7, (1.02, 0.48, 0.35), WOOD_DEEP, bevel=0.03, parent=top)
    for r, x, y, z, color in ((0.52, 1.02, 0.48, 1.02, LEAF_DEEP), (0.36, 0.76, 0.28, 0.92, LEAF),
                              (0.34, 1.3, 0.3, 0.98, LEAF), (0.34, 1.04, 0.4, 1.42, '#93c96a')):
        ball(r, (x, y, z), color, parent=top)
    for r, x, y, color in ((0.24, -1.24, -0.1, LEAF), (0.17, -1.05, -0.4, '#93c96a'), (0.2, 0.92, -0.62, LEAF), (0.14, 1.18, -0.44, LEAF_DEEP)):
        ball(r, (x, y, r * 0.62), color, parent=top)
    for x, y, color in ((-0.78, -0.92, PINK), (-0.56, -1.08, YELLOW), (-0.98, -0.72, WHITE), (0.42, -1.02, YELLOW), (0.66, -1.14, PINK), (0.28, -1.3, WHITE)):
        cyl(0.012, 0.11, (x, y, 0.055), LEAF_DEEP, parent=top)
        ball(0.065, (x, y, 0.13), color, (1, 1, 0.7), parent=top)


def house():
    root = group((0, 0, 0), 0.0)
    cyl(1.05, 0.2, (0, 0, -0.1), '#8cc463', seg=64, bevel=0.07, parent=root)
    cottage(root)


def frame(cam, fill=0.97):
    """Points an orthographic camera so that whatever was built fills the picture."""
    bpy.context.view_layer.update()
    rotation = cam.rotation_euler.to_matrix()
    right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
    xs, ys = [], []
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            for v in o.data.vertices:
                p = o.matrix_world @ v.co
                xs.append(p.dot(right))
                ys.append(p.dot(up))
    cam.location += right * ((min(xs) + max(xs)) / 2) + up * ((min(ys) + max(ys)) / 2)
    cam.data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) / fill


os.makedirs(OUT, exist_ok=True)
for name, build in (('scene', scene), ('house', house)):
    reset()
    build()
    cam = camera((0, 0, 0), elevation=27, distance=30, lens=300, azimuth=26)
    cam.data.type = 'ORTHO'
    cam.data.sensor_fit = 'AUTO'
    frame(cam)
    lights(sun_from=(-0.45, -0.7, 0.65), sun=2.8, angle=28, sky='#f4f6fa', ambient=0.85, warm='#fff4e2')
    render(os.path.join(OUT, name + '.png'), width=1024, height=1024, samples=72, look='Standard')
