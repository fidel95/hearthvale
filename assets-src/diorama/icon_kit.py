"""Shared shapes for the game's 3D icons (see icons.py). Coordinates: x is right,
z is up, -y is toward the camera. An icon only needs to be roughly sensible:
icons.py measures each one and frames it to fill its picture."""
import math

import bmesh
import bpy
from mathutils import Vector

from lib import ball, box, cyl, group, link, mat, smooth_path, tube

TAU = math.tau
FACE = (math.pi / 2, 0, 0)  # turns a cylinder so a flat end faces the camera
SIDE = (0, math.pi / 2, 0)  # lays a cylinder along x

# The paints used all over.
INK = '#3a3f3a'
WHITE = '#fbf7ee'
CREAM = '#fbf0d6'
PAPER = '#ecdcb6'
RED = '#d9503a'
CORAL = '#e9825a'
ORANGE = '#f29132'
GOLD = '#f2bd3a'
YELLOW = '#f8cd3a'
LEAF = '#7fbb55'
LEAF_DEEP = '#569a3f'
TEAL = '#3f8f86'
BLUE = '#4f8fd0'
SKY = '#8fc6e8'
NAVY = '#34506e'
PURPLE = '#8a5fb0'
PINK = '#f29ab4'
WOOD = '#b87636'
WOOD_DEEP = '#8a5428'
BROWN = '#6b4630'
STONE = '#b9b2a4'
GREY = '#8e949b'
SILVER = '#c9ced4'


def _m(color):
    return mat(color) if isinstance(color, str) else color


def shiny(color, rough=0.32):
    return mat(color, rough, 0.0, 0.5)


def metal(color):
    return mat(color, 0.34, 0.35, 0.5)


def glow(color, strength=0.6):
    return mat(color, 0.5, 0.0, 0.3, color, strength)


def _object(name, bm, color, loc, rot, parent, scale=(1, 1, 1), smooth=True):
    for f in bm.faces:
        f.smooth = smooth
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.set_sharp_from_angle(angle=math.radians(38))  # crisp corners, soft curves
    me.materials.append(_m(color))
    o = link(bpy.data.objects.new(name, me), parent)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    return o


def _spaced(points, gap=0.012):
    """The outline without points that sit on top of each other (they break rims)."""
    out = [points[0]]
    for p in points[1:]:
        if math.dist(p, out[-1]) > gap:
            out.append(p)
    if math.dist(out[0], out[-1]) <= gap:
        out.pop()
    return out


def puff(points, depth, color, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, steps=6):
    """A pillowy version of shape(): hearts and the like, round right across."""
    points = _spaced(points)
    n = len(points)
    cx, cz = sum(p[0] for p in points) / n, sum(p[1] for p in points) / n
    bm = bmesh.new()
    rings = []
    for k in range(-steps, steps + 1):
        a = math.radians(82) * k / steps
        s = math.cos(a) ** 0.55
        rings.append([bm.verts.new((cx + (x - cx) * s, math.sin(a) * depth / 2, cz + (z - cz) * s)) for x, z in points])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _object('puff', bm, color, loc, rot, parent)


def shape(points, depth, color, bevel=0.06, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """A flat outline [(x, z), ...] pushed back to a thickness, rims rounded."""
    points = _spaced(points)
    bm = bmesh.new()
    front = [bm.verts.new((x, -depth / 2, z)) for x, z in points]
    face = bm.faces.new(front)
    out = bmesh.ops.extrude_face_region(bm, geom=[face])
    for v in [e for e in out['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.y += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
        bmesh.ops.bevel(bm, geom=sharp, offset=min(bevel, depth * 0.45), segments=3, profile=0.6, affect='EDGES', clamp_overlap=True)
    return _object('shape', bm, color, loc, rot, parent)


def lathe(profile, color, loc=(0, 0, 0), parent=None, rot=(0, 0, 0), scale=(1, 1, 1), seg=40):
    """An outline [(radius, height), ...] turned round the up axis: bottles, hats."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 0.001:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(TAU * i / seg), r * math.sin(TAU * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0])))
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _object('lathe', bm, color, loc, rot, parent, scale)


def lump(r, color, loc=(0, 0, 0), scale=(1, 1, 1), rough=0.16, seed=3, parent=None):
    """A faceted boulder: a ball with its corners pushed about."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    for i, v in enumerate(bm.verts):
        v.co *= 1 + rough * math.sin(i * 12.9898 + seed * 78.233)
    return _object('lump', bm, color, loc, (0, 0, 0), parent, scale, smooth=False)


def disc(r, depth, color, loc=(0, 0, 0), bevel=0.07, parent=None, seg=48, rot=FACE):
    return cyl(r, depth, loc, color, rot=rot, bevel=min(bevel, depth * 0.45), seg=seg, parent=parent)


def cone(r, h, color, loc=(0, 0, 0), top=0.0, rot=(0, 0, 0), parent=None, bevel=0.0):
    return cyl(r, h, loc, color, r_top=max(top, 0.004), rot=rot, parent=parent, bevel=bevel)


def capsule(points, r, color, parent=None, end=None, steps=8):
    """A rounded rod through the points; end: its radius at the far end."""
    end = r if end is None else end
    tube(points, r, color, taper=end / r, steps=steps, parent=parent)
    ball(r, points[0], color, parent=parent)
    ball(end, points[-1], color, parent=parent)


def ring(r, thick, color, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, arc=TAU, start=0.0):
    """A ring facing the front, or the part of one from angle start (0: its right side)."""
    n = 48
    pts = [(math.cos(start + arc * i / n) * r, 0, math.sin(start + arc * i / n) * r) for i in range(n + 1)]
    o = tube(pts, thick, color, steps=1, parent=parent)
    o.location, o.rotation_euler = loc, rot
    return o


def flat_ring(r, thick, color, loc=(0, 0, 0), parent=None):
    """A ring lying flat, round the up axis."""
    return ring(r, thick, color, loc, (math.pi / 2, 0, 0), parent)


def turned(loc=(0, 0, 0), rz=0.0, ry=0.0, rx=0.0, scale=1.0, parent=None):
    g = group(loc, 0, scale, parent)
    g.rotation_euler = (rx, ry, rz)
    return g


# ---- outlines for shape() --------------------------------------------------
def circle(r, cx=0.0, cz=0.0, n=40, sx=1.0, sz=1.0):
    return [(cx + math.cos(TAU * i / n) * r * sx, cz + math.sin(TAU * i / n) * r * sz) for i in range(n)]


def arc(r, a0, a1, cx=0.0, cz=0.0, n=14):
    """Points along part of a circle, from a0 to a1 degrees."""
    return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cz + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]


def rrect(w, h, r, cx=0.0, cz=0.0, n=6):
    """A rectangle with round corners."""
    pts = []
    for px, pz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += arc(r, a0, a0 + 90, cx + px, cz + pz, n)
    return pts


def star_points(outer, inner, n=5, cx=0.0, cz=0.0):
    return [(cx + math.sin(i * math.pi / n) * (outer if i % 2 == 0 else inner), cz + math.cos(i * math.pi / n) * (outer if i % 2 == 0 else inner)) for i in range(2 * n)]


def heart_points(s, cx=0.0, cz=0.0, n=44):
    pts = []
    for i in range(n):
        t = TAU * i / n
        pts.append((cx + s * 16 * math.sin(t) ** 3 / 17, cz + s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17))
    return pts


def drop_points(r, h, cx=0.0, cz=0.0):
    """Round below, a point h above the circle's middle."""
    return arc(r, 150, 390, cx, cz, 30) + [(cx, cz + h)]


def leaf_points(w, h, cx=0.0, cz=0.0, n=14):
    right = [(cx + w / 2 * math.sin(math.pi * i / n) ** 0.8, cz - h / 2 + h * i / n) for i in range(n + 1)]
    left = [(cx - w / 2 * math.sin(math.pi * i / n) ** 0.8, cz + h / 2 - h * i / n) for i in range(1, n)]
    return right + left


def smooth(points, steps=6):
    """A flowing closed outline through the points."""
    n = len(points)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = (Vector((*points[(i + k - 1) % n], 0)) for k in range(4))
        for s in range(steps):
            t = s / steps
            v = 0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            out.append((v.x, v.y))
    return out


def gear_points(n, r_out, r_in, cx=0.0, cz=0.0):
    pts = []
    for i in range(n):
        for frac, r in ((0.0, r_in), (0.18, r_out), (0.44, r_out), (0.62, r_in)):
            a = TAU * (i + frac) / n
            pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return pts


def leaf(w, h, color, loc, lean=0.0, depth=0.1, parent=None, vein=None):
    """A leaf standing at loc, leaning by lean degrees (positive: to the right)."""
    g = turned(loc, ry=math.radians(lean), parent=parent)
    shape(leaf_points(w, h, 0, h / 2), depth, color, 0.04, parent=g)
    if vein:
        capsule([(0, -depth / 2 - 0.01, h * 0.12), (0, -depth / 2 - 0.01, h * 0.8)], 0.018, vein, g)
    return g


def wheel(x, y, z, r, parent=None, depth=0.22):
    disc(r, depth, '#3b3d40', (x, y, z), 0.08, parent)
    disc(r * 0.46, 0.08, SILVER, (x, y - depth / 2, z), 0.02, parent)


def window(x, z, w=0.22, h=0.26, y=-0.5, parent=None, color=SKY, frame=WHITE):
    box((w + 0.07, 0.07, h + 0.07), (x, y, z), frame, bevel=0.02, parent=parent)
    box((w, 0.07, h), (x, y - 0.025, z), shiny(color), bevel=0.02, parent=parent)


def roof_x(w, d, h, color, z, parent=None, over=0.12, y=0.0):
    """A pointed roof whose ridge runs left to right, so a slope faces the front."""
    shape([(-d / 2 - over, z), (d / 2 + over, z), (0, z + h)], w + over * 2, color, 0.05, loc=(0, y, 0), rot=(0, 0, math.pi / 2), parent=parent)
