"""Dựng ghế rạp trong Blender rồi xuất ra frontend/src/venue/scene/seat.glb.

Chạy: blender --background --factory-startup --python-exit-code 1 --python models/seat.py
Cách chạy trên Windows nằm trong README.

Trong Blender trục Z hướng lên và ghế nhìn về phía Y dương. Lúc xuất, Blender đổi sang quy ước của
web: Y hướng lên, ghế nhìn về phía Z âm. Đơn vị là mét, gốc toạ độ nằm trên sàn dưới tâm ghế.
"""

import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUTPUT = Path(__file__).resolve().parents[1] / "frontend/src/venue/scene/seat.glb"

# Màu sRGB và độ nhám của từng chất liệu.
MATERIALS = {
    "fabric": ("#c23349", 0.85),
    "frame": ("#3b3e4d", 0.6),
}

# Nửa mặt cắt của nệm, đi từ giữa mặt ngồi ra mép rồi vòng về giữa mặt lưng.
# Mỗi điểm: (ngang, dày, phần gờ), tính theo tỉ lệ nửa bề ngang và nửa bề dày.
# Phần gờ cho biết điểm đó nhô lên bao nhiêu so với lòng nệm.
CUSHION_HALF = [
    (0.0, 1.0, 0.0),
    (0.52, 1.0, 0.0),
    (0.78, 1.0, 1.0),
    (0.95, 0.72, 0.8),
    (1.0, 0.0, 0.0),
    (0.9, -0.8, 0.0),
    (0.55, -1.0, 0.0),
]


def mirrored(half):
    """Lật nửa mặt cắt sang bên kia để được một vòng kín. Điểm đầu nằm đúng trên trục giữa."""
    return half + [(-x, *rest) for x, *rest in reversed(half[1:])]


def loft(rings):
    """Nối các vòng điểm liên tiếp thành một khối kín."""
    size = len(rings[0])
    vertices = [point for ring in rings for point in ring]
    faces = [tuple(reversed(range(size)))]
    for start in range(0, size * (len(rings) - 1), size):
        for i in range(size):
            j = (i + 1) % size
            faces.append((start + i, start + j, start + size + j, start + size + i))
    faces.append(tuple(range(len(vertices) - size, len(vertices))))
    return vertices, faces


def cushion(stations, across):
    """Nệm có gờ ôm hai bên.

    Mỗi trạm: (tâm y, tâm z, nửa bề ngang, nửa bề dày, độ cao gờ).
    `across` là hướng vuông góc với mặt nệm, tính theo (y, z).
    """
    rings = []
    for y, z, half_width, half_depth, bolster in stations:
        ring = []
        for u, v, lift in mirrored(CUSHION_HALF):
            offset = v * half_depth + lift * bolster
            ring.append((u * half_width, y + across[0] * offset, z + across[1] * offset))
        rings.append(ring)
    return loft(rings)


def shrink(outline, amount):
    """Kéo mọi điểm về phía tâm một đoạn `amount`."""
    centre = sum(map(Vector, outline), Vector((0, 0))) / len(outline)
    return [point + (centre - point).normalized() * amount for point in map(Vector, outline)]


def extrude(outline, x_from, x_to, bevel_from=0.0, bevel_to=0.0):
    """Kéo một hình trên mặt phẳng (y, z) theo bề ngang, vát cạnh ở một hoặc cả hai đầu."""
    direction = 1 if x_to > x_from else -1
    layers = [(x_from + direction * bevel_from, outline), (x_to - direction * bevel_to, outline)]
    if bevel_from:
        layers.insert(0, (x_from, shrink(outline, bevel_from)))
    if bevel_to:
        layers.append((x_to, shrink(outline, bevel_to)))
    return loft([[(x, y, z) for y, z in points] for x, points in layers])


def backrest():
    return cushion(
        [
            (-0.185, 0.40, 0.195, 0.030, 0.000),
            (-0.190, 0.42, 0.225, 0.052, 0.008),
            (-0.198, 0.54, 0.235, 0.062, 0.026),
            (-0.222, 0.68, 0.238, 0.060, 0.030),
            (-0.252, 0.82, 0.236, 0.054, 0.026),
            (-0.276, 0.91, 0.222, 0.048, 0.014),
            (-0.284, 0.94, 0.195, 0.028, 0.000),
        ],
        across=(0.98, 0.2),
    )


def headrest():
    return cushion(
        [
            (-0.272, 0.935, 0.165, 0.030, 0.000),
            (-0.272, 0.955, 0.195, 0.056, 0.006),
            (-0.284, 1.040, 0.200, 0.062, 0.016),
            (-0.302, 1.120, 0.182, 0.050, 0.008),
            (-0.310, 1.145, 0.145, 0.024, 0.000),
        ],
        across=(0.98, 0.2),
    )


def seat_pad():
    return cushion(
        [
            (-0.170, 0.415, 0.215, 0.045, 0.000),
            (-0.130, 0.415, 0.235, 0.062, 0.010),
            (0.040, 0.420, 0.240, 0.068, 0.020),
            (0.190, 0.432, 0.240, 0.068, 0.014),
            (0.265, 0.428, 0.232, 0.056, 0.004),
            (0.292, 0.415, 0.205, 0.026, 0.000),
        ],
        across=(0.0, 1.0),
    )


ARMREST = [
    (-0.235, 0.600),
    (0.200, 0.612),
    (0.238, 0.628),
    (0.245, 0.650),
    (0.225, 0.668),
    (-0.235, 0.655),
]
SIDE_PANEL = [
    (-0.200, 0.000),
    (0.110, 0.000),
    (0.120, 0.030),
    (0.060, 0.180),
    (0.090, 0.400),
    (0.150, 0.605),
    (-0.215, 0.605),
]
# Ốp nhựa phía sau, che phần dưới của tựa lưng.
BACK_SHELL = [
    (-0.150, 0.330),
    (-0.150, 0.560),
    (-0.275, 0.660),
    (-0.292, 0.640),
    (-0.262, 0.380),
    (-0.225, 0.330),
]
SEAT_PAN = [
    (-0.200, 0.310),
    (0.170, 0.335),
    (0.215, 0.375),
    (-0.200, 0.375),
]


def frame_parts():
    # Hai ghế cạnh nhau cách 0,6 m, nên tay vịn của chúng gần chạm nhau, trông như một tay vịn chung.
    for side in (-1, 1):
        yield extrude(ARMREST, side * 0.297, side * 0.243, bevel_to=0.010)
        yield extrude(SIDE_PANEL, side * 0.290, side * 0.255, bevel_to=0.008)
    yield extrude(BACK_SHELL, -0.225, 0.225, bevel_from=0.018, bevel_to=0.018)
    # Khung đỡ ăn vào hai tấm hông để nệm không lơ lửng. Hai đầu bị che nên không cần vát.
    yield extrude(SEAT_PAN, -0.262, 0.262)


def linear(channel):
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def make_material(name):
    colour, roughness = MATERIALS[name]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    shader = material.node_tree.nodes["Principled BSDF"]
    rgb = [linear(int(colour[i : i + 2], 16) / 255) for i in (1, 3, 5)]
    shader.inputs["Base Color"].default_value = (*rgb, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    return material


def make_part(name, shapes, sharp_angle):
    vertices, faces = [], []
    for shape_vertices, shape_faces in shapes:
        start = len(vertices)
        vertices += shape_vertices
        faces += [tuple(start + i for i in face) for face in shape_faces]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.validate()
    mesh.materials.append(make_material(name))

    part = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(part)
    bpy.ops.object.select_all(action="DESELECT")
    part.select_set(True)
    bpy.context.view_layer.objects.active = part
    # Mặt nào cũng phải quay ra ngoài, vì web không vẽ mặt sau.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp_angle))
    return part


def hemisphere(count):
    """Các hướng rải đều quanh trục Z, dày hơn ở gần trục."""
    golden_angle = math.pi * (3 - math.sqrt(5))
    for i in range(count):
        height = math.sqrt(1 - (i + 0.5) / count)
        radius = math.sqrt(1 - height * height)
        yield Vector((radius * math.cos(i * golden_angle), radius * math.sin(i * golden_angle), height))


def shade_corners(parts):
    """Tính sẵn bóng tối ở khe kẽ rồi ghi vào màu của từng đỉnh, để lúc chạy web không phải tính."""
    floor = ([(-2, -2, 0), (2, -2, 0), (2, 2, 0), (-2, 2, 0)], [(0, 1, 2, 3)])
    vertices, faces = list(map(Vector, floor[0])), list(floor[1])
    for part in parts:
        start = len(vertices)
        vertices += [v.co.copy() for v in part.data.vertices]
        faces += [tuple(start + i for i in p.vertices) for p in part.data.polygons]
    obstacles = BVHTree.FromPolygons(vertices, faces)
    directions = list(hemisphere(256))

    for part in parts:
        mesh = part.data
        shade = mesh.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
        mesh.color_attributes.active_color = shade
        for i, loop in enumerate(mesh.loops):
            normal = mesh.corner_normals[i].vector
            origin = mesh.vertices[loop.vertex_index].co + normal * 0.004
            turn = Matrix.Rotation(0, 3, "X") @ normal.to_track_quat("Z", "Y").to_matrix()
            hits = sum(obstacles.ray_cast(origin, turn @ d, 0.35)[0] is not None for d in directions)
            light = 1 - 0.75 * hits / len(directions)
            shade.data[i].color = (light, light, light, 1.0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    fabric = make_part("fabric", [backrest(), headrest(), seat_pad()], sharp_angle=80)
    frame = make_part("frame", frame_parts(), sharp_angle=40)
    shade_corners([fabric, frame])

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=False,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_animations=False,
    )
    triangles = sum(len(p.vertices) - 2 for part in (fabric, frame) for p in part.data.polygons)
    print(f"{OUTPUT.name}: {triangles} tam giác, {OUTPUT.stat().st_size / 1024:.1f} KB")


main()
