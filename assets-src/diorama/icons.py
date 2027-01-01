"""The game's icons as soft 3D toys, like the Diorama design system's pictures.

Each icon is built from simple shapes (the icons_*.py files), photographed from
the front and a little above with a see-through background, and all of them are
then laid side by side in ONE picture, src/art/icons.webp. The game loads that
one file and shows the right square of it for each icon (see src/ui/icons.ts);
src/art/atlas.ts, written here too, says which square is which.

Run (from this folder):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \\
      -P icons.py -- [--draft] <folder for single pictures> [names…]
Naming some icons renders only those again (into the same folder); the atlas is
rebuilt whenever every icon has its picture there.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import camera, lights, render, reset  # noqa: E402
import icons_nature  # noqa: E402
import icons_people  # noqa: E402
import icons_places  # noqa: E402
import icons_things  # noqa: E402

args = [a for a in sys.argv[sys.argv.index('--') + 1:] if a != '--draft']
OUT, WANT = os.path.abspath(args[0]), args[1:]
ART = os.path.join(HERE, '..', '..', 'src', 'art')

CELL = 128  # each icon's picture, in pixels
GAP = 4  # see-through space round each, so a neighbour never bleeds in
COLUMNS = 15
FILL = 0.95  # how much of its square an icon covers
ELEVATION = 24

ICONS = {}
for module in (icons_things, icons_people, icons_places, icons_nature):
    for name, build in module.ICONS.items():
        assert name not in ICONS, f'two icons are called {name}'
        ICONS[name] = build


def frame(cam):
    """Points an orthographic camera so that whatever was built fills the picture."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    rotation = cam.rotation_euler.to_matrix()
    right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
    xs, ys = [], []
    for o in bpy.context.scene.objects:
        if o.type not in ('MESH', 'CURVE'):
            continue
        shown = o.evaluated_get(deps)
        mesh = shown.to_mesh()
        for v in mesh.vertices:
            p = shown.matrix_world @ v.co
            xs.append(p.dot(right))
            ys.append(p.dot(up))
        shown.to_mesh_clear()
    cam.location += right * ((min(xs) + max(xs)) / 2) + up * ((min(ys) + max(ys)) / 2)
    cam.data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) / FILL


def shoot(name, build):
    reset()
    build()
    cam = camera((0, 0, 0), elevation=ELEVATION, distance=20, lens=300)
    cam.data.type = 'ORTHO'
    cam.data.sensor_fit = 'AUTO'
    frame(cam)
    lights(sun_from=(-0.5, -0.7, 0.65), sun=2.7, angle=30, sky='#f4f6fa', ambient=0.85, warm='#fff6e8')
    render(os.path.join(OUT, name + '.png'), width=CELL, height=CELL, samples=40, look='Standard')


def pixels(path):
    """A picture's pixels as rows of red, green, blue, see-through (bottom row first)."""
    image = bpy.data.images.load(path)
    w, h = image.size
    data = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(h, w, 4)


def atlas(names):
    """Every icon side by side in one picture, and the list of which is where."""
    step = CELL + GAP
    rows = math.ceil(len(names) / COLUMNS)
    width, height = COLUMNS * step, rows * step
    sheet = np.zeros((height, width, 4), dtype=np.float32)
    cells = []
    for i, name in enumerate(names):
        col, row = i % COLUMNS, i // COLUMNS
        x, top = col * step, row * step
        bottom = height - top - CELL  # Blender counts rows from the bottom
        sheet[bottom:bottom + CELL, x:x + CELL] = pixels(os.path.join(OUT, name + '.png'))
        cells.append(f"  {name if name.isalpha() else repr(name)}: [{col}, {row}],")
    os.makedirs(ART, exist_ok=True)
    image = bpy.data.images.new('atlas', width, height, alpha=True)
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw = os.path.join(ART, 'icons.webp')
    image.file_format = 'WEBP'
    image.save(quality=88)
    with open(os.path.join(ART, 'atlas.ts'), 'w') as f:
        f.write('\n'.join([
            '// Written by assets-src/diorama/icons.py: don’t edit by hand.',
            '// icons.webp holds every icon’s picture in a grid; this says where each is.',
            "import url from './icons.webp'",
            '',
            f'export const ATLAS = {{ url, width: {width}, height: {height}, cell: {CELL}, step: {step} }}',
            '',
            '// Each icon’s place in the grid: [column, row], counted from the top left.',
            'export const ATLAS_CELLS = {',
            *cells,
            '} satisfies Record<string, [number, number]>',
            '',
        ]))
    print('ATLAS', width, height, len(names), os.path.getsize(os.path.join(ART, 'icons.webp')))


os.makedirs(OUT, exist_ok=True)
unknown = [n for n in WANT if n not in ICONS]
assert not unknown, f'no such icons: {unknown}'
for name, build in ICONS.items():
    if not WANT or name in WANT:
        shoot(name, build)
if all(os.path.exists(os.path.join(OUT, n + '.png')) for n in ICONS) and '--draft' not in sys.argv:
    atlas(list(ICONS))
