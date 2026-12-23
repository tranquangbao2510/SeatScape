"""Dựng các mẫu ghế trong Blender rồi xuất ra frontend/src/venue/scene/seats/<mẫu>.glb.

Chạy: blender --background --factory-startup --python-exit-code 1 --python models/seats.py
Cách chạy trên Windows nằm trong README. Hình từng ghế nằm trong chairs.py.

Mỗi file có ba mức chi tiết (near, mid, far), để app vẽ ghế gần cho đẹp và ghế xa cho nhẹ. Mỗi mức có
phần thân (body) và phần hai ghế cạnh nhau dùng chung (arm). Mỗi phần chia hai mesh: vải (fabric) đổi
màu được, và khung (frame). Tên mesh ghép từ ba chữ đó, ví dụ near_body_fabric.

Trong Blender trục Z hướng lên và ghế nhìn về phía Y dương. Lúc xuất, Blender đổi sang quy ước của
web: Y hướng lên, ghế nhìn về phía Z âm. Đơn vị là mét, gốc toạ độ nằm trên sàn dưới tâm ghế.
"""

import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import bpy
import bmesh
import kit
import numpy as np
from chairs import CHAIRS, PITCH
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUTPUT = HERE.parent / "frontend/src/venue/scene/seats"

# Số tam giác tối đa của một ghế, tính cả một tay vịn. Test của frontend cũng giữ các mức này.
LEVELS = {"near": (kit.NEAR, 9000), "mid": (kit.MID, 1800), "far": (kit.FAR, 500)}

# Đường may và viền là vải tối hơn, nên đổi màu theo ghế. Số là độ sáng so với vải.
FABRIC_PAINTS = {"fabric": 1.0, "seam": 0.45, "piping": 0.45}
FRAME_PAINTS = {
    "shell": "#1f2024",
    "black_steel": "#1b1c20",
    "dark": "#0c0c0e",
    "rubber": "#141416",
    "steel": "#8d9096",
    "chrome": "#b9bcc1",
    "plate": "#d8d8de",
    "clip": "#e07a1f",
}


class Shared(list):
    """Gom các vật thể được dựng trong khối `with`."""

    def __enter__(self):
        self.before = set(bpy.data.objects)

    def __exit__(self, *error):
        self += [o for o in bpy.data.objects if o not in self.before]


def linear(colour):
    channels = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]


def hemisphere(count):
    """Các hướng rải đều quanh trục Z, dày hơn ở gần trục."""
    golden_angle = math.pi * (3 - math.sqrt(5))
    for i in range(count):
        height = math.sqrt(1 - (i + 0.5) / count)
        radius = math.sqrt(1 - height * height)
        yield Vector((radius * math.cos(i * golden_angle), radius * math.sin(i * golden_angle), height))


def surface(meshes, shifts=(0,), floor=False):
    """Gộp nhiều mesh thành một vật cản cho tia. `shifts` là các bản sao dời theo bề ngang."""
    vertices, faces = [], []
    if floor:
        vertices += [Vector(p) for p in ((-2, -2, 0), (2, -2, 0), (2, 2, 0), (-2, 2, 0))]
        faces.append((0, 1, 2, 3))
    for mesh in meshes:
        for shift in shifts:
            start = len(vertices)
            vertices += [v.co + Vector((shift, 0, 0)) for v in mesh.vertices]
            faces += [tuple(start + i for i in p.vertices) for p in mesh.polygons]
    return BVHTree.FromPolygons(vertices, faces)


def outward(normal):
    return normal.to_track_quat("Z", "Y").to_matrix()


def remove_hidden_faces(objects, obstacles):
    """Bỏ các mặt nằm lọt trong ghế, không tia nào từ đó ra được bên ngoài."""
    directions = list(hemisphere(40))
    for obj in objects:
        shape = bmesh.new()
        shape.from_mesh(obj.data)
        hidden = []
        for face in shape.faces:
            turn = outward(face.normal)
            centre = face.calc_center_median()
            # Mặt to có thể bị che ở giữa mà vẫn lòi ra ở góc.
            origins = [p + face.normal * 0.0005 for p in (centre, *(v.co.lerp(centre, 0.1) for v in face.verts))]
            if all(obstacles.ray_cast(o, turn @ d, 2)[0] is not None for o in origins for d in directions):
                hidden.append(face)
        bmesh.ops.delete(shape, geom=hidden, context="FACES")
        shape.to_mesh(obj.data)
        shape.free()


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


def triangles(objects):
    return sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)


def simplify(objects, budget):
    """Bớt tam giác ở những chỗ phẳng trước, tới khi cả ghế vừa mức cho phép."""
    # Tay vịn mảnh, bớt mạnh như thân thì gãy mất, nên cho nó tối đa một phần ba số tam giác.
    arm = [o for o in objects if "_arm_" in o.name]
    body = [o for o in objects if o not in arm]
    arm_budget = min(triangles(arm), budget // 3)
    ratios = {"arm": arm_budget / max(1, triangles(arm)), "body": (budget - arm_budget) / triangles(body)}
    print(f"    trước khi bớt: thân {triangles(body)}, tay vịn {triangles(arm)}")
    for obj in objects:
        ratio = ratios["arm" if obj in arm else "body"]
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        if ratio < 1:
            obj.modifiers.new("decimate", "DECIMATE").ratio = ratio
            bpy.ops.object.convert(target="MESH")
        if obj.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))
        obj.modifiers.new("normals", "WEIGHTED_NORMAL").keep_sharp = True
        bpy.ops.object.convert(target="MESH")


def paint(obj, colours):
    """Ghi màu vào từng đỉnh. Khung nhiều màu mà vẫn chỉ cần một chất liệu, tức là một lần vẽ."""
    attribute = obj.data.color_attributes.new("colour", "FLOAT_COLOR", "CORNER")
    obj.data.color_attributes.active_color = attribute
    attribute.data.foreach_set("color", np.tile([*colours, 1.0], len(obj.data.loops)).astype(np.float32))


def shade_corners(objects, obstacles):
    """Tính sẵn bóng tối ở khe kẽ rồi nhân vào màu đỉnh, để lúc chạy web không phải tính."""
    directions = list(hemisphere(160))
    for obj in objects:
        mesh = obj.data
        colours = mesh.color_attributes["colour"].data
        known = {}
        for i, loop in enumerate(mesh.loops):
            normal = mesh.corner_normals[i].vector
            key = (loop.vertex_index, *(round(c, 2) for c in normal))
            if key not in known:
                origin = mesh.vertices[loop.vertex_index].co + normal * 0.004
                turn = outward(normal)
                hits = sum(obstacles.ray_cast(origin, turn @ d, 0.35)[0] is not None for d in directions)
                known[key] = 1 - 0.7 * hits / len(directions)
            colours[i].color = (*[c * known[key] for c in colours[i].color[:3]], 1)


def make_material(name, colour, roughness, weave=None, bump=1.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Roughness"].default_value = roughness
    if weave:
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(HERE / f"tex/{weave}.png"))
        image.image.colorspace_settings.name = "Non-Color"
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = bump
        links.new(image.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    return material


def build_level(name, chair, level):
    kit.level, budget = LEVELS[level]
    bpy.ops.object.select_all(action="DESELECT")
    before = set(bpy.data.objects)
    shared = Shared()
    chair.build(shared)
    built = [o for o in bpy.data.objects if o not in before]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in built:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = built[0]
    bpy.ops.object.transform_apply()

    body = [o for o in built if o not in shared]
    whole = surface([o.data for o in body])
    if shared:
        remove_hidden_faces(shared, surface([o.data for o in shared]))
    # Mặt của thân có thể bị che bởi thân hoặc bởi một trong hai tay vịn.
    remove_hidden_faces(body, whole)

    parts = {}
    for obj in built:
        is_fabric = obj["paint"] in FABRIC_PAINTS
        paint(obj, [FABRIC_PAINTS[obj["paint"]]] * 3 if is_fabric else linear(FRAME_PAINTS[obj["paint"]]))
        part = f"{level}_{'arm' if obj in shared else 'body'}_{'fabric' if is_fabric else 'frame'}"
        parts.setdefault(part, []).append(obj)
    parts = [join(part, objects) for part, objects in parts.items()]
    simplify(parts, budget)
    # Tính cả hai ghế bên cạnh, vì đa số ghế nằm giữa hàng.
    around = surface([o.data for o in parts], (-PITCH, 0, PITCH), floor=True)
    shade_corners(parts, around)

    has_weave = level == "near"
    for obj in parts:
        is_fabric = obj.name.endswith("fabric")
        obj.data.materials.clear()
        if is_fabric:
            weave = chair.weave if has_weave else None
            obj.data.materials.append(make_material("fabric", linear(chair.fabric), chair.roughness, weave, chair.bump))
        else:
            obj.data.materials.append(make_material("frame", (1, 1, 1), chair.frame_roughness))
        layer = obj.data.uv_layers.active
        if is_fabric and has_weave:
            for corner in layer.data:
                corner.uv = corner.uv / chair.tile
        else:
            obj.data.uv_layers.remove(layer)
    print(f"  {level}: {triangles(parts)} tam giác, " + ", ".join(f"{o.name} {triangles([o])}" for o in parts))
    return parts


def main():
    OUTPUT.mkdir(exist_ok=True)
    wanted = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(CHAIRS)
    for name in wanted:
        print(name)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for level in LEVELS:
            build_level(name, CHAIRS[name], level)
        bpy.ops.object.select_all(action="SELECT")
        path = OUTPUT / f"{name}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(path),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_vertex_color="ACTIVE",
            export_all_vertex_colors=False,
            export_image_format="WEBP",
            export_image_quality=85,
            export_animations=False,
        )
        print(f"  {path.name}: {path.stat().st_size / 1024:.0f} KB")


main()
