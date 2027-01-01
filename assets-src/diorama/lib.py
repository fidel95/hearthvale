"""Building blocks for the redesign renders: soft materials, rounded shapes,
camera, light and render settings. Run inside Blender."""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

rng = random.Random(7)
DRAFT = '--draft' in sys.argv


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _meshes.clear()


# ---------------------------------------------------------------- materials
def lin(color):
    """sRGB hex to the linear numbers Blender works in."""
    c = color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        x = int(c[i:i + 2], 16) / 255
        out.append(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


_mats = {}


def _principled(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def mat(color, rough=0.75, metal=0.0, spec=0.3, emit=None, glow=0.0):
    key = (color, rough, metal, spec, emit, glow)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'm{len(_mats)}')
    m.use_nodes = True
    b = _principled(m)
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Specular IOR Level'].default_value = spec
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit)
        b.inputs['Emission Strength'].default_value = glow
    _mats[key] = m
    return m


def mottled(name, stops, scale=1.0, rough=0.9, detail=3.0, bump=0.0, bump_scale=12.0, stretch=(1, 1, 1), spec=0.2):
    """A surface that drifts between colours, like felt, soil or wood grain.
    stops: [(position 0..1, '#hex'), ...]"""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = _principled(m)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = spec
    coords = nt.nodes.new('ShaderNodeNewGeometry')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (scale * stretch[0], scale * stretch[1], scale * stretch[2])
    nt.links.new(coords.outputs['Position'], mapping.inputs['Vector'])
    tex = nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 1.0
    tex.inputs['Detail'].default_value = detail
    tex.inputs['Roughness'].default_value = 0.55
    nt.links.new(mapping.outputs['Vector'], tex.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    while len(els) < len(stops):
        els.new(0.5)
    for el, (pos, col) in zip(els, stops):
        el.position = pos
        el.color = lin(col)
    nt.links.new(tex.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    if bump:
        t2 = nt.nodes.new('ShaderNodeTexNoise')
        t2.inputs['Scale'].default_value = bump_scale
        t2.inputs['Detail'].default_value = 4
        nt.links.new(coords.outputs['Position'], t2.inputs['Vector'])
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = 0.08
        nt.links.new(t2.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    _mats[name] = m
    return m


# ---------------------------------------------------------------- meshes
_meshes = {}


def _finish(name, bm, smooth_axis_flat=True):
    bm.normal_update()
    for f in bm.faces:
        n = f.normal
        flat = smooth_axis_flat and max(abs(n.x), abs(n.y), abs(n.z)) > 0.999
        f.smooth = not flat
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(None)
    return me


def box_mesh(sx, sy, sz, bevel=0.03, seg=2):
    key = ('box', round(sx, 3), round(sy, 3), round(sz, 3), round(bevel, 3), seg)
    if key in _meshes:
        return _meshes[key]
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    b = min(bevel, min(sx, sy, sz) * 0.45)
    if b > 0.001:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    _meshes[key] = _finish('box', bm)
    return _meshes[key]


def cyl_mesh(r_bottom, r_top, h, seg=28, bevel=0.0):
    key = ('cyl', round(r_bottom, 3), round(r_top, 3), round(h, 3), seg, round(bevel, 3))
    if key in _meshes:
        return _meshes[key]
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r_bottom, radius2=r_top, depth=h)
    if bevel > 0:
        rims = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.8]
        bmesh.ops.bevel(bm, geom=rims, offset=bevel, segments=3, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = abs(f.normal.z) < 0.999
    me = bpy.data.meshes.new('cyl')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(None)
    _meshes[key] = me
    return me


def ico_mesh(sub=3):
    key = ('ico', sub)
    if key not in _meshes:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        for f in bm.faces:
            f.smooth = True
        me = bpy.data.meshes.new('ico')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(None)
        _meshes[key] = me
    return _meshes[key]


def raw_mesh(name, verts, faces, smooth=True, mats=None, mat_index=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if mats:
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', mat_index)
    else:
        me.materials.append(None)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.update()
    return me


# ---------------------------------------------------------------- objects
def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent is not None:
        o.parent = parent
    return o


def group(loc=(0, 0, 0), rot=0.0, scale=1.0, parent=None):
    o = bpy.data.objects.new('g', None)
    o.location = loc
    o.rotation_euler = (0, 0, rot)
    o.scale = (scale, scale, scale)
    return link(o, parent)


def put(mesh, material=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    o = bpy.data.objects.new('o', mesh)
    link(o, parent)
    o.location = loc
    o.rotation_euler = rot
    o.scale = scale
    if material is not None:
        slot = o.material_slots[0]
        slot.link = 'OBJECT'
        slot.material = material
    return o


def _m(c):
    return mat(c) if isinstance(c, str) else c


def box(size, loc, color, bevel=0.03, rot=(0, 0, 0), parent=None):
    return put(box_mesh(*size, bevel=bevel), _m(color), loc, rot, parent=parent)


def cyl(r, h, loc, color, r_top=None, seg=28, bevel=0.0, rot=(0, 0, 0), parent=None):
    return put(cyl_mesh(r, r if r_top is None else r_top, h, seg, bevel), _m(color), loc, rot, parent=parent)


def ball(r, loc, color, scale=(1, 1, 1), sub=3, rot=(0, 0, 0), parent=None):
    return put(ico_mesh(sub), _m(color), loc, rot, (r * scale[0], r * scale[1], r * scale[2]), parent)


def smooth_path(points, steps=12):
    """Catmull-Rom through the points."""
    pts = [Vector(p) for p in points]
    pts = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        a, b, c, d = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(pts[-2])
    return out


def tube(points, radius, color, taper=1.0, steps=10, parent=None, res=4):
    path = smooth_path(points, steps)
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(path) - 1)
    for i, p in enumerate(path):
        sp.points[i].co = (p.x, p.y, p.z, 1)
        sp.points[i].radius = 1 + (taper - 1) * i / max(1, len(path) - 1)
    cu.materials.append(_m(color))
    o = bpy.data.objects.new('t', cu)
    return link(o, parent)


# ---------------------------------------------------------------- scene
def lights(sun_from=(-0.55, -0.45, 0.72), sun=3.4, angle=12, sky='#cfe2ff', ambient=0.75, warm='#fff0d2'):
    s = bpy.data.lights.new('sun', 'SUN')
    s.energy = sun
    s.angle = math.radians(angle)
    s.color = lin(warm)[:3]
    o = link(bpy.data.objects.new('sun', s))
    o.rotation_euler = (-Vector(sun_from).normalized()).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = lin(sky)
    bg.inputs['Strength'].default_value = ambient


def camera(target, elevation, distance, lens=110, shift_y=0.0, azimuth=0.0):
    cam = bpy.data.cameras.new('cam')
    cam.sensor_fit = 'VERTICAL'
    cam.sensor_height = 36
    cam.lens = lens
    cam.shift_y = shift_y
    cam.clip_end = 1000
    o = link(bpy.data.objects.new('cam', cam))
    e, a = math.radians(elevation), math.radians(azimuth)
    t = Vector(target)
    o.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * distance
    o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o


def render(path, width=780, height=1688, samples=72, exposure=0.0, look='Khronos PBR Neutral'):
    # 'Standard' keeps painted colours exactly; 'Khronos PBR Neutral' deepens shadows a little.
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 14 if DRAFT else samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.03 if DRAFT else 0.012
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 50 if DRAFT and width > 300 else 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    try:
        sc.view_settings.view_transform = look
    except TypeError:
        sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = exposure
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDERED', path, sc.view_settings.view_transform)
