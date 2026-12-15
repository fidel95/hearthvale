# Turns Quaternius's Farm Animals (CC0, quaternius.com) from .fbx into the
# .glb files the game loads (public/models/animals/). Run it with Blender:
#
#   blender -b --factory-startup -P assets-src/blender/animals.py -- <folder with Cow.fbx etc.> public/models/animals
#
# then `npm run compress-models` to shrink them like every other model.
# (The pack's .fbx files are in git history: public/models/animals/*.fbx
# before they were converted.)
#
# Why convert: a .glb loads with the same loader as every other model, so the
# game no longer needs three.js's FBX loader (a big chunk of code), and glTF
# files can be compressed. Along the way:
# - Only the two animations the game plays are kept (Idle, and WalkSlow for
#   the cow and the horse); the pack's Death, Jump, Run and Walk go.
# - Each vertex follows at most 4 bones (the pack has up to 6), which is all
#   a graphics card's skinning reads anyway; the weights are evened out to
#   add up to 1 again.
# - Colors: the .fbx colors were read as sRGB (what three.js's FBX loader
#   assumed), but glTF colors are linear, so each is converted, and the
#   animals keep exactly the colors they had. Matte, like the rest of the town.

import os
import sys

import bpy

KEEP = ('Idle', 'WalkSlow')  # the animations AnimalView plays
ROUGHNESS = 0.9


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def convert(source, target):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=source)

    # Keep the animations the game uses, named plainly ("Armature|Armature|Idle" → "Idle").
    for action in list(bpy.data.actions):
        name = action.name.split('|')[-1]
        if name in KEEP:
            action.name = name
            action.use_fake_user = True  # so the exporter keeps it even when nothing plays it
        else:
            bpy.data.actions.remove(action)

    # At most 4 bones per vertex, weights adding up to 1.
    for obj in bpy.data.objects:
        if obj.type != 'MESH' or not obj.vertex_groups:
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        obj.select_set(False)

    # The same colors as before, written the way glTF wants them; matte.
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        bsdf = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        color = bsdf.inputs['Base Color'].default_value
        color[0], color[1], color[2] = (srgb_to_linear(color[i]) for i in range(3))
        bsdf.inputs['Roughness'].default_value = ROUGHNESS
        bsdf.inputs['Metallic'].default_value = 0.0
        # Solid: Blender reads the pack's "transparency" setting as fully see-through
        # (three.js's FBX loader ignored it), which would make the animals invisible.
        bsdf.inputs['Alpha'].default_value = 1.0
        # Outsides only, as three.js drew them from the .fbx (it's cheaper too).
        material.use_backface_culling = True

    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format='GLB',
        export_yup=True,
        export_materials='EXPORT',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_skins=True,
        export_influence_nb=4,
        export_optimize_animation_size=True,
    )
    print('converted', os.path.basename(source), '→', target)


args = sys.argv[sys.argv.index('--') + 1:]
source_dir, target_dir = args[0], args[1]
for name in sorted(os.listdir(source_dir)):
    if name.lower().endswith('.fbx'):
        convert(os.path.join(source_dir, name), os.path.join(target_dir, os.path.splitext(name)[0] + '.glb'))
