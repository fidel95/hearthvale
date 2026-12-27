# Builds Hearthvale's own models: each script in models/ makes one building
# with the kit in hv.py, and this writes it to public/models/hearthvale/
# (with the palette they all share, Textures/palette.png).
#
#   npm run models                 every model
#   npm run models -- town-hall    just these
#   npm run models -- --preview out.png town-hall school
#                                  also render them side by side to a picture
#   (add --preview-only to render the built ones without building again;
#   scripts/blender.mjs then hands Blender plain copies of them with
#   --from <folder>, as Blender can't read the packed files)
#
# (npm run models finds Blender: scripts/blender.mjs.)

import importlib.util
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hv  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'hearthvale')
MODELS = os.path.join(HERE, 'models')
# Redrawn as cartoon models (assets-src/cartoon): building these would put
# the old ones back.
REPLACED = {'oil-refinery', 'semi'}


def load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(MODELS, name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def preview(names, path, folder=OUT):
    """Render the models in `folder` (the built ones, unless told) side by side."""
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Lined up along the camera's left-to-right, 3.2 apart.
    yaw = math.radians(41)
    across = (math.cos(yaw), math.sin(yaw))
    gap = 3.2
    for i, name in enumerate(names):
        bpy.ops.import_scene.gltf(filepath=os.path.join(folder, name + '.glb'))
        for o in bpy.context.selected_objects:
            if o.parent is None:
                o.location.x += across[0] * gap * i
                o.location.y += across[1] * gap * i
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x, scene.render.resolution_y = 520 * max(1, len(names)), 560
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.8, 0.92, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.001))
    grass = bpy.data.materials.new('grass')
    grass.use_nodes = True
    grass.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.3, 0.6, 0.25, 1)
    bpy.context.object.data.materials.append(grass)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    # Wide enough for the row, or for the biggest model in it.
    from mathutils import Vector
    biggest = 0.0
    for o in scene.objects:
        if o.type == 'MESH' and o.data.vertices and o.name != 'Plane':
            corners = [o.matrix_world @ Vector(c) for c in o.bound_box]
            biggest = max(biggest, max(c.x for c in corners) - min(c.x for c in corners), max(c.z for c in corners) - min(c.z for c in corners))
    cam.data.ortho_scale = max(gap * len(names) + 0.4, biggest * 1.45)
    mid = gap * (len(names) - 1) / 2
    cx, cy = across[0] * mid, across[1] * mid
    # The game's view: looking down from the front-right.
    d = 20
    cam.rotation_euler = (math.radians(55), 0, yaw)
    look = (-math.sin(yaw) * math.sin(math.radians(55)), math.cos(yaw) * math.sin(math.radians(55)), -math.cos(math.radians(55)))
    cam.location = (cx - look[0] * d, cy - look[1] * d, 0.5 - look[2] * d)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    shot = None
    if '--preview' in args:
        i = args.index('--preview')
        shot = args[i + 1]
        del args[i:i + 2]
    if '--verbose' in args:
        args.remove('--verbose')
        hv.VERBOSE = True
    only_preview = '--preview-only' in args
    if only_preview:
        args.remove('--preview-only')
    # Where to read the models to picture from (blender.mjs's plain copies).
    source = OUT
    if '--from' in args:
        i = args.index('--from')
        source = args[i + 1]
        del args[i:i + 2]
    names = args or sorted(f[:-3] for f in os.listdir(MODELS) if f.endswith('.py'))
    os.makedirs(OUT, exist_ok=True)
    for name in [] if only_preview else names:
        module = load(name)
        if hasattr(module, 'build'):  # a set of vehicles has only PARTS
            hv.reset()
            module.build(hv)
            hv.export(os.path.join(OUT, name + '.glb'))
            print(f'built {name}')
        # Moving parts, each its own file (name.part.glb), modelled about the
        # point the game moves it around.
        for part, make in getattr(module, 'PARTS', {}).items():
            hv.reset()
            make(hv)
            hv.export(os.path.join(OUT, f'{name}.{part}.glb'))
            print(f'built {name}.{part}')
    if shot:
        preview(names, shot, source)
        print(f'preview {shot}')


main()
