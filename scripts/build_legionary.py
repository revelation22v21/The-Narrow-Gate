"""Build a posed Roman legionary GLB for /interactive/.

Body mesh: MakeHuman hm08 base, CC0.
Armor, cloth, weapons, and the prayer stand are original geometry authored here.

Run:
    blender --background --python scripts/build_legionary.py
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[1]
SRC_OBJ = Path("/tmp/roman-models/makehuman-body.obj")
OUT_GLB = ROOT / "site" / "assets" / "interactive" / "roman-legionary.glb"
PREVIEW = Path("/tmp/roman-models/legionary-preview.png")

KEEP_GROUPS = {"body", "helper-l-eye", "helper-r-eye"}


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.images):
        for item in list(block):
            block.remove(item)


def principled(name: str, color, metallic=0.0, roughness=0.5, subsurface=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    elif "Subsurface" in bsdf.inputs:
        bsdf.inputs["Subsurface"].default_value = subsurface
    return mat


def assign(obj, mat) -> None:
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def shade_smooth(obj) -> None:
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True


def add_subsurf(obj, levels=2) -> None:
    mod = obj.modifiers.new("subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels


def apply_mods(obj) -> None:
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except RuntimeError:
            pass
    obj.select_set(False)


def mesh_bounds(obj):
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    xs = [c.x for c in corners]
    ys = [c.y for c in corners]
    zs = [c.z for c in corners]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def import_body():
    bpy.ops.wm.obj_import(filepath=str(SRC_OBJ))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("MakeHuman body was not imported")
    body = meshes[0]
    body.name = "body"
    # MakeHuman Y-up; Blender OBJ import usually converts to Z-up.
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    minx, maxx, miny, maxy, minz, maxz = mesh_bounds(body)
    height = maxz - minz
    scale = 1.82 / height
    body.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(scale=True)
    minx, maxx, miny, maxy, minz, maxz = mesh_bounds(body)
    body.location.z -= minz
    body.location.x -= (minx + maxx) * 0.5
    body.location.y -= (miny + maxy) * 0.5
    bpy.ops.object.transform_apply(location=True)
    shade_smooth(body)
    return body


def bone(arm, name, head, tail, parent=None):
    b = arm.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = arm.edit_bones[parent]
    return b


def rig_and_pose(body):
    # Landmarks from the grounded, scaled body.
    minx, maxx, miny, maxy, minz, maxz = mesh_bounds(body)
    h = maxz - minz
    arm_data = bpy.data.armatures.new("rig")
    arm_obj = bpy.data.objects.new("rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    # Approximate MakeHuman proportions on the scaled mesh. +Y is back in Blender
    # after OBJ import? We'll detect facing from the nose later if needed.
    bone(arm_data, "pelvis", (0, 0, h * 0.52), (0, 0, h * 0.58))
    bone(arm_data, "spine", (0, 0, h * 0.58), (0, 0, h * 0.72), "pelvis")
    bone(arm_data, "chest", (0, 0, h * 0.72), (0, 0, h * 0.82), "spine")
    bone(arm_data, "neck", (0, 0, h * 0.82), (0, 0, h * 0.88), "chest")
    bone(arm_data, "head", (0, 0, h * 0.88), (0, 0, h * 0.98), "neck")

    bone(arm_data, "shoulder.L", (0.04, 0, h * 0.80), (0.18, 0, h * 0.80), "chest")
    bone(arm_data, "upper_arm.L", (0.18, 0, h * 0.80), (0.36, 0.02, h * 0.66), "shoulder.L")
    bone(arm_data, "forearm.L", (0.36, 0.02, h * 0.66), (0.42, 0.08, h * 0.52), "upper_arm.L")
    bone(arm_data, "hand.L", (0.42, 0.08, h * 0.52), (0.44, 0.12, h * 0.46), "forearm.L")

    bone(arm_data, "shoulder.R", (-0.04, 0, h * 0.80), (-0.18, 0, h * 0.80), "chest")
    bone(arm_data, "upper_arm.R", (-0.18, 0, h * 0.80), (-0.36, 0.02, h * 0.66), "shoulder.R")
    bone(arm_data, "forearm.R", (-0.36, 0.02, h * 0.66), (-0.42, 0.08, h * 0.52), "upper_arm.R")
    bone(arm_data, "hand.R", (-0.42, 0.08, h * 0.52), (-0.44, 0.12, h * 0.46), "forearm.R")

    bone(arm_data, "thigh.L", (0.09, 0, h * 0.52), (0.10, 0.01, h * 0.28), "pelvis")
    bone(arm_data, "shin.L", (0.10, 0.01, h * 0.28), (0.10, 0.0, h * 0.06), "thigh.L")
    bone(arm_data, "foot.L", (0.10, 0.0, h * 0.06), (0.10, -0.12, 0.02), "shin.L")

    bone(arm_data, "thigh.R", (-0.09, 0, h * 0.52), (-0.10, 0.01, h * 0.28), "pelvis")
    bone(arm_data, "shin.R", (-0.10, 0.01, h * 0.28), (-0.10, 0.0, h * 0.06), "thigh.R")
    bone(arm_data, "foot.R", (-0.10, 0.0, h * 0.06), (-0.10, -0.12, 0.02), "shin.R")

    bpy.ops.object.mode_set(mode="OBJECT")

    body.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pose = arm_obj.pose.bones

    # Left arm brings the shield forward and in. Right arm lowers the sword.
    pose["upper_arm.L"].rotation_mode = "XYZ"
    pose["upper_arm.L"].rotation_euler = Euler((math.radians(-28), math.radians(8), math.radians(-38)), "XYZ")
    pose["forearm.L"].rotation_mode = "XYZ"
    pose["forearm.L"].rotation_euler = Euler((math.radians(-42), 0, math.radians(-12)), "XYZ")

    pose["upper_arm.R"].rotation_mode = "XYZ"
    pose["upper_arm.R"].rotation_euler = Euler((math.radians(8), math.radians(-6), math.radians(18)), "XYZ")
    pose["forearm.R"].rotation_mode = "XYZ"
    pose["forearm.R"].rotation_euler = Euler((math.radians(-12), 0, math.radians(8)), "XYZ")

    bpy.ops.object.mode_set(mode="OBJECT")

    # Apply posed mesh.
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    for mod in body.modifiers:
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)
    body.parent = None
    bpy.data.objects.remove(arm_obj, do_unlink=True)
    shade_smooth(body)
    return body


def duplicate_region(body, name, zmin, zmax, offset=0.012, keep_back_only=False, xmax=None):
    import bmesh

    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = name
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    doomed = []
    for v in bm.verts:
        outside = v.co.z < zmin or v.co.z > zmax
        if xmax is not None and abs(v.co.x) > xmax:
            outside = True
        if keep_back_only and v.co.y < 0.0:
            outside = True
        if outside:
            doomed.append(v)
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    for v in obj.data.vertices:
        v.co += v.normal * offset
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.012
    solid.offset = 1.0
    add_subsurf(obj, 1)
    apply_mods(obj)
    shade_smooth(obj)
    print(name, "verts", len(obj.data.vertices))
    return obj


def make_torus(name, major, minor, loc, rot=(math.pi / 2, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=48,
        minor_segments=16,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


def make_cube(name, scale, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return obj


def make_uv_sphere(name, radius, loc, segments=32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=segments, ring_count=16)
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


def make_cylinder(name, radius, depth, loc, rot=(0, 0, 0), verts=32):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, rotation=rot, vertices=verts)
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


def join_named(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    shade_smooth(joined)
    return joined


def landmarks(body):
    verts = [body.matrix_world @ v.co for v in body.data.vertices]
    top = max(v.z for v in verts)
    head = [v for v in verts if v.z > top - 0.24]
    left_hand = max(verts, key=lambda v: v.x)
    right_hand = min(verts, key=lambda v: v.x)
    feet = [v for v in verts if v.z < 0.08]
    return {
        "top": top,
        "head": Vector((
            sum(v.x for v in head) / len(head),
            sum(v.y for v in head) / len(head),
            sum(v.z for v in head) / len(head),
        )),
        "left_hand": left_hand,
        "right_hand": right_hand,
        "foot_l": Vector((0.10, -0.04, 0.02)),
        "foot_r": Vector((-0.10, -0.04, 0.02)),
    }


def build_armor(body, mats):
    minx, maxx, miny, maxy, minz, maxz = mesh_bounds(body)
    h = maxz - minz
    marks = landmarks(body)
    print("landmarks", marks)

    tunic = duplicate_region(body, "tunic", h * 0.38, h * 0.80, offset=0.016, xmax=0.24)
    assign(tunic, mats["wool"])

    cloak = duplicate_region(body, "cloak", h * 0.42, h * 0.84, offset=0.03, keep_back_only=True, xmax=0.26)
    assign(cloak, mats["cloak"])

    # Lorica segmentata: stacked torso bands plus shoulder plates.
    bands = []
    for i, zf in enumerate((0.60, 0.64, 0.68, 0.72, 0.76)):
        band = make_torus(f"band{i}", 0.175 - i * 0.004, 0.016, (0, 0.01, h * zf), rot=(math.pi / 2, 0, 0))
        band.scale = (1.05, 0.78, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        bands.append(band)
    chest = duplicate_region(body, "chestplate", h * 0.58, h * 0.80, offset=0.028, xmax=0.20)
    shoulder_l = make_cube("shoulder_l", (0.07, 0.05, 0.025), (0.16, 0.0, h * 0.80), rot=(0, 0, math.radians(18)))
    shoulder_r = make_cube("shoulder_r", (0.07, 0.05, 0.025), (-0.16, 0.0, h * 0.80), rot=(0, 0, math.radians(-18)))
    breastplate = join_named("piece_breastplate", [chest, *bands, shoulder_l, shoulder_r])
    assign(breastplate, mats["iron"])

    belt = make_torus("belt", 0.155, 0.016, (0, 0.0, h * 0.545))
    buckle = make_cube("buckle", (0.035, 0.012, 0.028), (0, -0.16, h * 0.545))
    straps = []
    for i in range(10):
        ang = (i / 10) * math.tau
        strap = make_cube(
            f"strap{i}",
            (0.018, 0.008, 0.09),
            (math.sin(ang) * 0.15, -math.cos(ang) * 0.12, h * 0.48),
            rot=(math.radians(8), 0, ang),
        )
        straps.append(strap)
    girdle = join_named("piece_girdle", [belt, buckle, *straps])
    assign(girdle, mats["leather"])
    assign_second = buckle
    # Recolor buckle by assigning iron to the joined mesh is hard; leave leather belt,
    # the buckle remains part of the girdle group.

    # Helmet seated on the measured head.
    hx, hy, hz = marks["head"]
    dome = make_uv_sphere("dome", 0.128, (hx, hy, hz + 0.02), segments=40)
    dome.scale = (0.96, 1.06, 0.9)
    bpy.context.view_layer.objects.active = dome
    bpy.ops.object.transform_apply(scale=True)
    brow = hz - 0.02
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(dome.data)
    doomed = [v for v in bm.verts if (dome.matrix_world @ v.co).z < brow]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bm.to_mesh(dome.data)
    bm.free()
    brim = make_cylinder("brim", 0.136, 0.02, (hx, hy, hz - 0.03), verts=40)
    cheek_l = make_cube("cheek_l", (0.016, 0.028, 0.065), (hx + 0.10, hy - 0.03, hz - 0.08))
    cheek_r = make_cube("cheek_r", (0.016, 0.028, 0.065), (hx - 0.10, hy - 0.03, hz - 0.08))
    neck = make_cube("neckguard", (0.085, 0.022, 0.035), (hx, hy + 0.09, hz - 0.07), rot=(math.radians(24), 0, 0))
    crest = make_cube("crest", (0.012, 0.12, 0.085), (hx, hy, hz + 0.14))
    helmet = join_named("piece_helmet", [dome, brim, cheek_l, cheek_r, neck, crest])
    assign(helmet, mats["brass"])

    # Rectangular scutum held at the left hand.
    lh = marks["left_hand"]
    shield_loc = (lh.x + 0.02, lh.y - 0.12, lh.z - 0.02)
    shield_plate = make_cube("scutum", (0.18, 0.016, 0.34), shield_loc, rot=(0, 0, math.radians(8)))
    for v in shield_plate.data.vertices:
        v.co.y -= (v.co.x * v.co.x) * 0.45
    boss = make_uv_sphere("boss", 0.04, (shield_loc[0], shield_loc[1] - 0.03, shield_loc[2]))
    rim = make_cube("rim", (0.195, 0.01, 0.355), (shield_loc[0], shield_loc[1] + 0.008, shield_loc[2]))
    shield = join_named("piece_shield", [shield_plate, boss, rim])
    assign(shield, mats["brass"])

    # Sword in the right hand, blade down.
    rh = marks["right_hand"]
    blade = make_cube("blade", (0.016, 0.006, 0.32), (rh.x + 0.03, rh.y + 0.01, rh.z - 0.30))
    tip = make_cube("tip", (0.01, 0.005, 0.035), (rh.x + 0.03, rh.y + 0.01, rh.z - 0.48))
    guard = make_cube("guard", (0.065, 0.012, 0.012), (rh.x + 0.03, rh.y + 0.01, rh.z - 0.04))
    grip = make_cylinder("grip", 0.013, 0.10, (rh.x + 0.03, rh.y + 0.01, rh.z + 0.02))
    pommel = make_uv_sphere("pommel", 0.02, (rh.x + 0.03, rh.y + 0.01, rh.z + 0.09))
    sword = join_named("piece_sword", [blade, tip, guard, grip, pommel])
    assign(sword, mats["iron"])

    # Caligae and greaves on the feet.
    feet_parts = []
    for sx in (0.22, -0.22):
        sole = make_cube("sole", (0.048, 0.12, 0.012), (sx, -0.03, 0.012))
        strap_a = make_torus("sa", 0.042, 0.005, (sx, -0.01, 0.048), rot=(0, math.pi / 2, 0))
        strap_b = make_torus("sb", 0.04, 0.005, (sx, 0.0, 0.09), rot=(0, math.pi / 2, 0))
        greave = make_cylinder("greave", 0.052, 0.26, (sx, 0.01, 0.30), verts=24)
        feet_parts.extend([sole, strap_a, strap_b, greave])
    feet = join_named("piece_feet", feet_parts)
    assign(feet, mats["leather"])

    # Prayer stand and scroll, deliberately placed beside the soldier.
    base = make_cylinder("pedestal_base", 0.09, 0.04, (0.62, -0.08, 0.02), verts=28)
    shaft = make_cylinder("pedestal_shaft", 0.055, 0.46, (0.62, -0.08, 0.27), verts=28)
    top = make_cylinder("pedestal_top", 0.08, 0.03, (0.62, -0.08, 0.515), verts=28)
    scroll = make_cylinder("scroll", 0.018, 0.16, (0.62, -0.08, 0.56), rot=(0, math.pi / 2, 0), verts=20)
    sheet = make_cube("sheet", (0.07, 0.05, 0.003), (0.62, -0.08, 0.545))
    prayer = join_named("piece_prayer", [base, shaft, top, scroll, sheet])
    assign(prayer, mats["stone"])

    assign(body, mats["skin"])
    return {
        "body": body,
        "tunic": tunic,
        "cloak": cloak,
        "piece_breastplate": breastplate,
        "piece_girdle": girdle,
        "piece_helmet": helmet,
        "piece_shield": shield,
        "piece_sword": sword,
        "piece_feet": feet,
        "piece_prayer": prayer,
    }


def setup_preview():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1200
    scene.render.filepath = str(PREVIEW)
    scene.render.film_transparent = False

    world = bpy.data.worlds.new("studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.04, 0.035, 0.03, 1)
    bg.inputs[1].default_value = 0.6

    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (1.9, -3.8, 1.25)
    cam.rotation_euler = Euler((math.radians(80), 0, math.radians(24)), "XYZ")
    scene.camera = cam

    key = bpy.data.lights.new("key", "AREA")
    key.energy = 400
    key.color = (1.0, 0.86, 0.68)
    key_obj = bpy.data.objects.new("key", key)
    key_obj.location = (1.8, -1.6, 2.4)
    bpy.context.collection.objects.link(key_obj)

    fill = bpy.data.lights.new("fill", "AREA")
    fill.energy = 120
    fill.color = (0.75, 0.62, 0.48)
    fill_obj = bpy.data.objects.new("fill", fill)
    fill_obj.location = (-1.8, -1.2, 1.6)
    bpy.context.collection.objects.link(fill_obj)

    rim = bpy.data.lights.new("rim", "AREA")
    rim.energy = 180
    rim.color = (0.95, 0.78, 0.5)
    rim_obj = bpy.data.objects.new("rim", rim)
    rim_obj.location = (-0.4, 1.8, 2.0)
    bpy.context.collection.objects.link(rim_obj)


def export_glb():
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def main():
    if not SRC_OBJ.is_file():
        raise SystemExit(f"missing source mesh {SRC_OBJ}")
    clear_scene()
    mats = {
        "skin": principled("skin", (0.62, 0.45, 0.34), roughness=0.48, subsurface=0.12),
        "wool": principled("wool", (0.42, 0.12, 0.10), roughness=0.82),
        "cloak": principled("cloak", (0.28, 0.08, 0.07), roughness=0.86),
        "leather": principled("leather", (0.28, 0.16, 0.09), roughness=0.62),
        "iron": principled("iron", (0.55, 0.52, 0.46), metallic=0.92, roughness=0.32),
        "brass": principled("brass", (0.72, 0.55, 0.28), metallic=0.95, roughness=0.28),
        "stone": principled("stone", (0.38, 0.33, 0.28), roughness=0.7),
    }
    body = import_body()
    print("imported", mesh_bounds(body), "verts", len(body.data.vertices))
    body = rig_and_pose(body)
    print("posed", mesh_bounds(body), "verts", len(body.data.vertices))
    build_armor(body, mats)
    print("body after armor", len(body.data.vertices))
    setup_preview()
    bpy.ops.render.render(write_still=True)
    export_glb()
    print(f"wrote {OUT_GLB} ({OUT_GLB.stat().st_size} bytes)")
    print(f"preview {PREVIEW}")


if __name__ == "__main__":
    main()
