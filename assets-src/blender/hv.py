# Hearthvale's modelling kit for Blender: the shapes our buildings are made
# of, in the same style as the Kenney kits the rest of the town uses.
#
# The style, so everything sits together:
# - One shared palette texture (palette.png, a grid of color swatches). Every
#   surface samples one swatch, so a whole building is one material and draws
#   in one go, like Kenney's colormap.png. The palette starts with Kenney's
#   City Kit colors, softened to match the town's toy look (the rule in
#   src/game/toyColor.ts). It's saved next to
#   the models (public/models/hearthvale/Textures/palette.png), and every
#   model links to that one file.
# - Chunky shapes with softly bevelled edges, dark trim bands, roofs that
#   overhang, windows in dark frames with blue glass.
# - Sizes in tiles: a 3×3 building is about 2.7 wide. Blender's Z is up, and
#   the front faces −Y (which becomes the game's +Z, toward the camera).
#
# Every helper takes positions as the center of the part's base (x, y, z).

import math
import os

import bmesh
import bpy

# ---- The palette: name → color. Each gets a swatch (16 across, 8 down) with
# a gentle light-to-dark gradient from top to bottom, like Kenney's.
# Add new colors at the end, and change one only to retint it everywhere:
# every model links to the one palette.png and picks its colors by where the
# swatches sit, so moving a color would repaint models built before (if you
# must, rebuild them all: npm run models).
COLORS = {
    # Kenney City Kit (Commercial) colors, softened
    'green': '#6cc08d', 'yellow': '#f2bc51', 'orange': '#e08a63', 'red': '#c75b57',
    'blue': '#7c98c4', 'skyblue': '#dce8f3', 'purple': '#ab8fd1', 'pink': '#e289e0',
    'steel': '#898d9e', 'charcoal': '#6c665e', 'lavender': '#a5abc4', 'white': '#ffffff',
    'salmon': '#df9d7e', 'brown': '#af6042', 'peach': '#e7c1a4', 'cream': '#f5e3cf',
    'terracotta': '#c97761', 'apricot': '#e9b49b', 'black': '#59544e', 'slate': '#545763',
    'slate2': '#696d7d', 'bluegray': '#9398ae', 'ink': '#58534d', 'leaf': '#469d78',
    # Extras for our buildings
    'glass': '#7192c0', 'glassdark': '#49628b', 'brick': '#b55342', 'brickdark': '#8c3d33',
    'wood': '#9a6a43', 'wooddark': '#6e4a2f', 'stone': '#c9c3b6', 'stonedark': '#a39d91',
    'concrete': '#c7c4bf', 'asphalt': '#746e65', 'roofred': '#bf4d43', 'roofblue': '#5475af',
    'roofgreen': '#46936a', 'roofgray': '#68758f', 'gold': '#e8bd58', 'firered': '#c74944',
    'navy': '#3c537d', 'mint': '#d0ebe0', 'butter': '#fae7b5', 'snow': '#f9f9f9',
    'lilac': '#e7e2f5', 'lightwood': '#d0a772', 'grass': '#81be69', 'hedge': '#5fa14a',
    'sand': '#e9d8ab', 'rust': '#ae6638', 'light': '#fbf3cc', 'teal': '#409d87',
    # Theme-park and offshore colors
    'water': '#43a3b7', 'turf': '#7ebe5d', 'sail': '#f8f4e8', 'hull': '#774a2b',
    'rose': '#e47796', 'sunny': '#f2cb4c', 'kartblue': '#5583ba', 'coral': '#e17e68',
    'castle': '#f8f4ea', 'deck': '#777168', 'hazard': '#e6b23e', 'skin': '#e8c9ae',
    'darkwood': '#654024', 'lime': '#98cf7c', 'violet': '#b18ad2', 'aqua': '#3ea09e',
    'tyre': '#534e48', 'pipe': '#d7d4d1', 'lamp': '#62c687', 'paleblue': '#9fd3f0',
}
NAMES = list(COLORS)
COLS, ROWS = 16, 8
SIZE = 512


def _rgb(hex_color):
    h = hex_color.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


# The palette's file, next to the models it colors (as each Kenney kit keeps
# its Textures/colormap.png). Drawn and saved once per build.
PALETTE_FILE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'hearthvale', 'Textures', 'palette.png'))
_palette_saved = False


def _save_palette():
    """Draw the palette's swatches into a new picture and save it as PALETTE_FILE."""
    drawing = bpy.data.images.new('hearthvale-palette-drawing', SIZE, SIZE, alpha=False)
    sw, sh = SIZE // COLS, SIZE // ROWS
    pixels = [0.0] * (SIZE * SIZE * 4)
    for i, name in enumerate(NAMES):
        col, row = i % COLS, i // COLS
        r, g, b = _rgb(COLORS[name])
        for y in range(sh):
            t = y / (sh - 1)  # 0 at the swatch's bottom, 1 at its top
            k = 0.9 + 0.14 * t  # a little darker at the bottom, lighter at the top
            px = [min(1, r * k), min(1, g * k), min(1, b * k), 1]
            # Blender's image rows count from the bottom; row 0 is the top of the picture.
            yy = SIZE - (row + 1) * sh + y
            for x in range(col * sw, (col + 1) * sw):
                j = (yy * SIZE + x) * 4
                pixels[j:j + 4] = px
    drawing.pixels = pixels
    os.makedirs(os.path.dirname(PALETTE_FILE), exist_ok=True)
    drawing.filepath_raw = PALETTE_FILE
    drawing.file_format = 'PNG'
    drawing.save()
    bpy.data.images.remove(drawing)


def palette_image():
    """The palette as a Blender image, read from its file (palette.png).

    Blender's .glb export still puts a copy of the picture inside each model:
    it can only link to a picture file when it writes a .gltf. But a picture
    read from a file goes in byte for byte, so the packing step after the
    build (scripts/compress-models.mjs, which `npm run models` runs) finds
    each copy is the same as Textures/palette.png and swaps it for a link.
    """
    global _palette_saved
    image = bpy.data.images.get('hearthvale-palette')
    if image:
        return image
    # Each model starts from an empty scene (reset), so the picture is read
    # again for each one; the file itself is only drawn once.
    if not _palette_saved:
        _save_palette()
        _palette_saved = True
    image = bpy.data.images.load(PALETTE_FILE)
    image.name = 'hearthvale-palette'
    return image


def material():
    m = bpy.data.materials.get('hearthvale')
    if m:
        return m
    m = bpy.data.materials.new('hearthvale')
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Metallic'].default_value = 0
    bsdf.inputs['Roughness'].default_value = 0.85
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = palette_image()
    tex.interpolation = 'Closest'
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def _swatch_uv(color, t=0.5):
    """Where a color sits in the palette: u across, v up (t: 0 bottom of the swatch, 1 top)."""
    i = NAMES.index(color)
    col, row = i % COLS, i // COLS
    u = (col + 0.5) / COLS
    top = 1 - row / ROWS - 0.01
    bottom = 1 - (row + 1) / ROWS + 0.01
    return u, bottom + (top - bottom) * t


# ---- Building up a model

_parts = []


def reset():
    """Start a new model: an empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _parts.clear()


VERBOSE = False

# Toy models are chunky: beams, rails, rims and thin posts are drawn this many
# times fatter than the sizes the model scripts ask for.
CHUNK = 1.4


def _fat_post(r, h):
    """The radius for an upright or lying cylinder: thin, long ones are posts
    and rails, so they get fatter; discs and tanks keep their size."""
    return r * CHUNK if r < 0.05 and h > r * 4 else r


def _finish_part(obj, color, bevel, gradient):
    obj['color'] = color
    obj.data.materials.append(material())
    # Small parts stay sharp: a bevel there costs vertices nobody can see.
    dims = obj.dimensions
    if bevel > 0 and min(dims) >= 0.06:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        # Fat rounded edges, like the cartoon models.
        mod.width = min(bevel * 3, min(dims) / 3)
        mod.segments = 2
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(40)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier='bevel')
    # Every face samples its color's swatch; with a gradient, by height.
    me = obj.data
    uv = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
    zs = [v.co.z for v in me.vertices]
    zmin, zmax = min(zs), max(zs)
    for loop in me.loops:
        z = me.vertices[loop.vertex_index].co.z
        t = (z - zmin) / (zmax - zmin) if gradient and zmax > zmin else 0.55
        uv.data[loop.index].uv = _swatch_uv(color, t)
    _parts.append(obj)
    return obj


def _object_from_bmesh(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def box(w, d, h, x=0, y=0, z=0, color='white', bevel=0.015, rz=0, gradient=False):
    """A box w (x) × d (y) × h (z), its base centered at (x, y, z)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    obj = _object_from_bmesh(bm, 'box')
    obj.rotation_euler.z = rz
    obj.location = (x, y, z)
    _apply(obj)
    return _finish_part(obj, color, min(bevel, w / 3, d / 3, h / 3), gradient)


def cyl(r, h, x=0, y=0, z=0, color='white', seg=12, r_top=None, bevel=0.01, axis='Z', gradient=False):
    """A cylinder (or cone, with r_top) of radius r and height h standing on (x, y, z).
    axis 'X' or 'Y' lays it down along that axis, centered at (x, y, z)."""
    bm = bmesh.new()
    wide = _fat_post(r, h)
    top = r if r_top is None else r_top
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=wide, radius2=top * wide / r if r > 0 else top, depth=h)
    if axis == 'Z':
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    obj = _object_from_bmesh(bm, 'cyl')
    if axis == 'X':
        obj.rotation_euler.y = math.pi / 2
    elif axis == 'Y':
        obj.rotation_euler.x = math.pi / 2
    obj.location = (x, y, z)
    _apply(obj)
    return _finish_part(obj, color, bevel if (r_top is None or r_top > 0) else 0, gradient)


def _torus(R, r, seg=24, ring=8):
    bm = bmesh.new()
    rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm.verts.new(((R + r * math.cos(b)) * ca, (R + r * math.cos(b)) * sa, r * math.sin(b)))
                      for b in (2 * math.pi * j / ring for j in range(ring))])
    for i in range(seg):
        for j in range(ring):
            bm.faces.new([rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][(j + 1) % ring], rings[i][(j + 1) % ring]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def prism(points, depth, x=0, y=0, z=0, color='white', axis='X', bevel=0.01):
    """A shape extruded from a 2D outline: points (across, up) in the plane
    facing `axis`, extruded `depth` along it, centered on (x, y, z)."""
    bm = bmesh.new()
    n = len(points)
    front = [bm.verts.new((-depth / 2, a, b)) for a, b in points]
    back = [bm.verts.new((depth / 2, a, b)) for a, b in points]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        bm.faces.new([front[i], front[(i + 1) % n], back[(i + 1) % n], back[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = _object_from_bmesh(bm, 'prism')
    if axis == 'Y':
        obj.rotation_euler.z = math.pi / 2
    obj.location = (x, y, z)
    _apply(obj)
    return _finish_part(obj, color, bevel, False)


def gable_roof(w, d, h, x=0, y=0, z=0, color='roofred', gable='cream', overhang=0.08, thick=0.05, ridge='X'):
    """A pitched roof over a w × d wall top at height z: the triangular gable
    ends in `gable` color, and two roof slabs that overhang all round.
    ridge: which way the ridge runs."""
    across, along = (d, w) if ridge == 'X' else (w, d)
    half = across / 2
    # The attic: a triangular prism in the wall color.
    prism([(-half, 0), (half, 0), (0, h)], along, x, y, z, gable, axis='X' if ridge == 'X' else 'Y', bevel=0)
    # Two slabs lying on the slopes, from the ridge down past the eaves.
    pitch = math.atan2(h, half)
    for side in (-1, 1):
        dy, dz = side * math.cos(pitch), -math.sin(pitch)  # down the slope
        ny, nz = side * math.sin(pitch), math.cos(pitch)  # out of the roof
        top = (0.0, h)
        eave = (side * half + dy * overhang / math.cos(pitch), dz * overhang / math.cos(pitch))
        pts = [top, eave, (eave[0] + ny * thick, eave[1] + nz * thick), (top[0] + ny * thick, top[1] + nz * thick)]
        prism(pts, along + overhang * 2, x, y, z, color, axis='X' if ridge == 'X' else 'Y', bevel=0.008)
    # A ridge cap along the top.
    if ridge == 'X':
        cyl(thick * 0.9, along + overhang * 2, x, y, z + h + thick * 0.2, color, seg=8, axis='X', bevel=0)
    else:
        cyl(thick * 0.9, along + overhang * 2, x, y, z + h + thick * 0.2, color, seg=8, axis='Y', bevel=0)


def hip_roof(w, d, h, x=0, y=0, z=0, color='roofred', overhang=0.08):
    """A roof sloping on all four sides, over a w × d top at height z."""
    W, D = w / 2 + overhang, d / 2 + overhang
    ridge = max(0.0, (W - D)) if W > D else 0.0
    ridge_y = max(0.0, (D - W)) if D > W else 0.0
    bm = bmesh.new()
    base = [bm.verts.new(p) for p in ((-W, -D, 0), (W, -D, 0), (W, D, 0), (-W, D, 0))]
    if ridge > 0:
        top = [bm.verts.new((-ridge, 0, h)), bm.verts.new((ridge, 0, h))]
        bm.faces.new([base[0], base[1], top[1], top[0]])
        bm.faces.new([base[1], base[2], top[1]])
        bm.faces.new([base[2], base[3], top[0], top[1]])
        bm.faces.new([base[3], base[0], top[0]])
    elif ridge_y > 0:
        top = [bm.verts.new((0, -ridge_y, h)), bm.verts.new((0, ridge_y, h))]
        bm.faces.new([base[0], base[1], top[0]])
        bm.faces.new([base[1], base[2], top[1], top[0]])
        bm.faces.new([base[2], base[3], top[1]])
        bm.faces.new([base[3], base[0], top[0], top[1]])
    else:
        apex = bm.verts.new((0, 0, h))
        for i in range(4):
            bm.faces.new([base[i], base[(i + 1) % 4], apex])
    bm.faces.new(list(reversed(base)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = _object_from_bmesh(bm, 'hip')
    obj.location = (x, y, z)
    _apply(obj)
    _finish_part(obj, color, 0.01, False)
    # A thin eave board under the edge.
    box(w + overhang * 2, d + overhang * 2, 0.035, x, y, z - 0.03, color, bevel=0.01)


# ---- Facades: windows, doors, trim. `face` is the side they're on: '-y'
# (front), '+y' (back), '-x' (left), '+x' (right); `at` is that wall's
# position along its normal (e.g. −d/2 for the front of a box of depth d).

def _on_face(face, at, u, z, w, h, depth, color, bevel=0.012):
    if face in ('-y', '+y'):
        s = -1 if face == '-y' else 1
        return box(w, depth, h, u, at + s * depth / 2 - s * 0.01, z, color, bevel)
    s = -1 if face == '-x' else 1
    return box(depth, w, h, at + s * depth / 2 - s * 0.01, u, z, color, bevel)


def window(face, at, u, z, w=0.22, h=0.26, frame='charcoal', glass='glass', sill=True):
    """A window centered at u along the wall, its bottom at height z."""
    _on_face(face, at, u, z, w, h, 0.035, frame, 0.012)
    _on_face(face, at + (0.022 if face[0] == '+' else -0.022), u, z + 0.03, w - 0.06, h - 0.06, 0.02, glass, 0.004)
    if sill:
        _on_face(face, at, u, z - 0.025, w + 0.04, 0.03, 0.06, 'white', 0.008)


def windows(face, at, start, end, z, count, **kw):
    """A row of evenly spaced windows between start and end along the wall."""
    step = (end - start) / count
    for i in range(count):
        window(face, at, start + step * (i + 0.5), z, **kw)


def door(face, at, u, w=0.24, h=0.36, color='wooddark', frame='white', z=0):
    _on_face(face, at, u, z, w + 0.06, h + 0.04, 0.035, frame, 0.01)
    _on_face(face, at + (0.022 if face[0] == '+' else -0.022), u, z, w, h, 0.03, color, 0.006)
    # A little step out front (its back tucked a little further into the wall).
    _on_face(face, at + (0.005 if face[0] == '+' else -0.005), u, z - 0.0, w + 0.12, 0.03, 0.12, 'stonedark', 0.008)


def trim(w, d, z, color='charcoal', h=0.05, out=0.025):
    """A band round a w × d block at height z, standing slightly proud of the walls."""
    box(w + out * 2, d + out * 2, h, 0, 0, z, color, bevel=0.01)


def block(w, d, h, x=0, y=0, z=0, wall='cream', base='charcoal', top='charcoal', parapet=True):
    """A building block: a dark plinth, walls, and a flat roof with a rim
    (Kenney's look). Returns the height of its roof."""
    box(w + 0.04, d + 0.04, 0.07, x, y, z, base, bevel=0.012)
    box(w, d, h, x, y, z, wall, bevel=0.02)
    if parapet:
        # A rim round the edge (four sides) and the roof inside it, 3 cm
        # lower than the rim's top. Never level with it: two surfaces at one
        # height flicker (z-fighting), worst on phones.
        W, D, t, rh = w + 0.06, d + 0.06, 0.07, 0.08
        for side in (-1, 1):
            box(W, t, rh, x, y + side * (D - t) / 2, z + h, top, bevel=0.012)
            box(t, D - 2 * t, rh, x + side * (W - t) / 2, y, z + h, top, bevel=0.012)
        box(W - 2 * t + 0.01, D - 2 * t + 0.01, 0.05, x, y, z + h, 'slate2', bevel=0.0)
    return z + h


def ground(w, d, color='concrete', h=0.04):
    """A paved lot under the building."""
    box(w, d, h, 0, 0, 0, color, bevel=0.01)


# ---- Finishing

def _apply(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)


def flicker_check(name):
    """Warn about surfaces of two parts facing the same way in the same plane
    and overlapping: the GPU can't tell which is in front, so they flicker
    ("z-fighting"), worst on phones. Keep layers at least a centimetre apart."""
    planes = {}  # (axis, sign, offset in mm) -> [(part index, 2D bounds)]
    for i, obj in enumerate(_parts):
        me = obj.data
        for poly in me.polygons:
            n = poly.normal
            axis = max(range(3), key=lambda k: abs(n[k]))
            if abs(n[axis]) < 0.999 or poly.area < 1e-4:
                continue
            if axis == 2 and n[2] < 0:
                continue  # undersides: the camera is always above
            others = [k for k in range(3) if k != axis]
            pts = [me.vertices[v].co for v in poly.vertices]
            key = (axis, n[axis] > 0, round(pts[0][axis] * 200))  # 5 mm bins
            bounds = (min(p[others[0]] for p in pts), max(p[others[0]] for p in pts),
                      min(p[others[1]] for p in pts), max(p[others[1]] for p in pts))
            planes.setdefault(key, []).append((i, bounds))
    found = 0
    for key, faces in planes.items():
        for a in range(len(faces)):
            for b in range(a + 1, len(faces)):
                (i, p), (j, q) = faces[a], faces[b]
                if i == j or _parts[i]['color'] == _parts[j]['color']:
                    continue  # one color looks the same whichever wins
                overlap = min(p[1], q[1]) - max(p[0], q[0]), min(p[3], q[3]) - max(p[2], q[2])
                if overlap[0] > 0.01 and overlap[1] > 0.01:
                    found += 1
                    if VERBOSE:
                        print('  flicker %s: %s%s at %.3f: %s %s / %s %s' % (name, 'xyz'[key[0]], '+' if key[1] else '-', key[2] / 200, _parts[i]['color'], [round(v, 2) for v in p], _parts[j]['color'], [round(v, 2) for v in q]))
    if found:
        print(f'flicker risk in {name}: {found} overlapping same-plane faces')
    return found


def export(path):
    """Join everything into one mesh with one material and write a .glb."""
    import os
    flicker_check(os.path.basename(path))
    bpy.ops.object.select_all(action='DESELECT')
    for o in _parts:
        if o.name in bpy.data.objects:
            o.select_set(True)
    bpy.context.view_layer.objects.active = _parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = 'model'
    # Merge the materials every part brought along into the one.
    obj.data.materials.clear()
    obj.data.materials.append(material())
    for poly in obj.data.polygons:
        poly.material_index = 0
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='AUTO',
    )


# ---- The game's own coordinates: (x, y up, z toward the front), the way the
# builders in src/game/*Models.ts place things, so a model can mirror them
# part for part. Blender's are (x, −z, y). Sizes: w across x, h up, d along z.
# Like the game's add(), y is where the part's bottom sits.

def cbox(w, h, d, x=0, y=0, z=0, color='white', bevel=0.012, ry=0):
    """A box; ry turns it about the vertical, like the game's rotation.y."""
    return box(w, d, h, x, -z, y, color, bevel, rz=ry)


def ccyl(r, h, x=0, y=0, z=0, color='white', seg=12, r_top=None, bevel=0.008, sx=1, sz=1, gradient=False):
    """An upright cylinder (or cone, with r_top), squashed by sx/sz into an oval;
    gradient shades it lighter toward the top, like Kenney's swatches."""
    o = cyl(r, h, x, -z, y, color, seg, r_top, bevel=0, gradient=gradient)
    if sx != 1 or sz != 1:
        for v in o.data.vertices:
            v.co.x = x + (v.co.x - x) * sx
            v.co.y = -z + (v.co.y + z) * sz
        # Recolor after reshaping (UVs don't depend on x/y), nothing else to do.
    return o


def cstrut(a, b, r, color='steel', r_end=None, seg=8):
    """A rod from point a to point b (game coordinates)."""
    from mathutils import Vector
    pa, pb = Vector((a[0], -a[2], a[1])), Vector((b[0], -b[2], b[1]))
    d = pb - pa
    bm = bmesh.new()
    end = r if r_end is None else r_end
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r * CHUNK, radius2=end * CHUNK, depth=d.length)
    obj = _object_from_bmesh(bm, 'strut')
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    obj.location = (pa + pb) / 2
    _apply(obj)
    return _finish_part(obj, color, 0, False)


def csphere(r, x=0, y=0, z=0, color='white', seg=12, rings=8, sy=1):
    """A ball centered at (x, y, z); sy squashes it upright."""
    seg, rings = max(seg, 18), max(rings, 12)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    if sy != 1:
        bmesh.ops.scale(bm, vec=(1, 1, sy), verts=bm.verts)
    obj = _object_from_bmesh(bm, 'sphere')
    obj.location = (x, -z, y)
    _apply(obj)
    return _finish_part(obj, color, 0, False)


def ctorus(R, r, x=0, y=0, z=0, color='white', axis='z', seg=24, ring=8):
    """A ring centered at (x, y, z), around the given game axis ('y' lies flat)."""
    obj = _object_from_bmesh(_torus(R, r * CHUNK, seg, ring), 'torus')
    if axis == 'z':
        obj.rotation_euler.x = math.pi / 2  # its plane faces the front
    elif axis == 'x':
        obj.rotation_euler.y = math.pi / 2
    obj.location = (x, -z, y)
    _apply(obj)
    return _finish_part(obj, color, 0, False)


def chull(profile, depth, z=0, color='hull', bevel=0.01):
    """A shape drawn side-on in the game's x–y plane (profile: [(x, y), ...]),
    `depth` thick along z, centered on z."""
    pts = [(-x, y) for x, y in profile]  # prism's 'across' runs along −x once turned
    return prism(pts, depth, 0, -z, 0, color, axis='Y', bevel=bevel)



def cslab(outline, y, h, color='white', bevel=0.01):
    """A flat shape drawn from above in the game's x–z plane (outline:
    [(x, z), ...]), standing h tall from height y."""
    bm = bmesh.new()
    bottom = [bm.verts.new((x, -z, y)) for x, z in outline]
    top = [bm.verts.new((x, -z, y + h)) for x, z in outline]
    n = len(outline)
    bm.faces.new(bottom)
    bm.faces.new(list(reversed(top)))
    for i in range(n):
        bm.faces.new([bottom[i], bottom[(i + 1) % n], top[(i + 1) % n], top[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = _object_from_bmesh(bm, 'slab')
    return _finish_part(obj, color, bevel, False)


# ---- Bases

def rounded_outline(w, d, r, steps=6):
    """The edge of a rectangle w (x) x d (z) with its corners rounded to radius
    r, as points going round it (for cslab)."""
    points = []
    # The four corners in turn: each is a quarter circle round its own middle.
    for cx, cz, start in ((w / 2 - r, d / 2 - r, 0.0), (r - w / 2, d / 2 - r, 0.5), (r - w / 2, r - d / 2, 1.0), (w / 2 - r, r - d / 2, 1.5)):
        for i in range(steps + 1):
            a = (start + 0.5 * i / steps) * math.pi
            points.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return points


def plate(w, h, d, color, rim='stone'):
    """A ride's base (game coordinates, like cbox): a rounded slab in `color`,
    h tall, inside a rim a step lower. The same toy base as the sites drawn in
    the game have (Kit.plate in src/game/kit.ts)."""
    cslab(rounded_outline(w, d, 0.14), 0, h - 0.009, rim, bevel=0)
    cslab(rounded_outline(w - 0.09, d - 0.09, 0.11), 0, h, color, bevel=0)
