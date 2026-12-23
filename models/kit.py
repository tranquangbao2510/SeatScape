"""Bộ đồ nghề dựng ghế: nệm có gờ và đường may; ống, khối vát cạnh, vật tròn xoay.

Trục Z hướng lên, ghế nhìn về phía Y dương, đơn vị mét, gốc nằm trên sàn dưới tâm ghế.
"""

import math

import bpy
import bmesh
import numpy as np
from mathutils import Vector

# Các mức chi tiết. Mỗi hàm bên dưới tự bớt điểm theo mức đang dựng.
NEAR, MID, FAR = range(3)
level = NEAR


def per_level(near, mid, far):
    return (near, mid, far)[level]


def spline(t, p):
    """Đường cong trơn đi qua các điểm `p` tại các mốc `t`, hai đầu không cong."""
    h = np.diff(t)
    n = len(t)
    a, b = np.eye(n), np.zeros_like(p)
    slope = np.diff(p, axis=0) / h[:, None]
    for i in range(1, n - 1):
        a[i, i - 1 : i + 2] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]
        b[i] = 6 * (slope[i] - slope[i - 1])
    m = np.linalg.solve(a, b)

    def at(q):
        i = np.clip(np.searchsorted(t, q, side="right") - 1, 0, n - 2)
        d, w = (q - t[i])[:, None], h[i][:, None]
        bend = m[i] / 2 * d**2 + (m[i + 1] - m[i]) / (6 * w) * d**3
        return p[i] + (slope[i] - w * (2 * m[i] + m[i + 1]) / 6) * d + bend

    return at


def monotone(t, p):
    """Đường cong trơn qua các điểm mà không vọt lố giữa hai điểm (phép nội suy PCHIP)."""
    h, slope = np.diff(t), np.diff(p) / np.diff(t)
    d = np.zeros(len(t))
    for i in range(1, len(t) - 1):
        if slope[i - 1] * slope[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            d[i] = (a + b) / (a / slope[i - 1] + b / slope[i])
    d[0], d[-1] = slope[0], slope[-1]

    def at(q):
        i = np.clip(np.searchsorted(t, q, side="right") - 1, 0, len(t) - 2)
        u = (q - t[i]) / h[i]
        start = (1 + 2 * u) * p[i] + u * h[i] * d[i]
        end = (3 - 2 * u) * p[i + 1] - (1 - u) * h[i] * d[i + 1]
        return (1 - u) ** 2 * start + u**2 * end

    return at


def finish(obj, paint, angle=40, weighted=True, box_uv=True):
    """Ghi tên màu vào vật thể, làm mịn bề mặt và trải vân vải theo kích thước thật."""
    obj["paint"] = paint
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    if obj.modifiers:
        bpy.ops.object.convert(target="MESH")
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    if weighted:
        obj.modifiers.new("wn", "WEIGHTED_NORMAL").keep_sharp = True
        bpy.ops.object.convert(target="MESH")
    if box_uv:
        mesh = obj.data
        uv = mesh.uv_layers.new(name="uv").data
        for poly in mesh.polygons:
            n = [abs(c) for c in poly.normal]
            axis = n.index(max(n))
            a, b = [(1, 2), (0, 2), (0, 1)][axis]
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                uv[li].uv = (co[a], co[b])
    return obj


def link(name, mesh):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def groove(d, width):
    """Rãnh may: sâu nhất ngay đường may, hết hẳn sau khoảng 2 lần `width`."""
    return np.exp(-((d / width) ** 2))


def _edge_steps(zone, count):
    return zone * (1 - np.cos(np.linspace(0, math.pi / 2, count + 1)))


class Panel:
    """Tấm nệm hoặc vỏ nhựa chạy dọc một đường cong trong mặt phẳng (y, z).

    Đường cong đi từ mép trước ra sau với mặt ngồi, từ dưới lên với tựa lưng, để mặt có người ngồi luôn là mặt `front`.
    width: nửa bề ngang, là số hoặc danh sách (tỉ lệ dọc, nửa bề ngang).
    front, back: bề dày hai phía. edge: bán kính bo mép.
    detail, back_detail: hàm (x, s) cho độ nhô thêm. Mức `FAR` quá ít điểm để thấy nên bỏ qua.
    bend: hàm (x, s) uốn cả tấm. split: hàm (s) cho vị trí đường may dọc.
    cuts: vị trí s của đường may ngang. res: khoảng cách giữa các điểm ở mức `NEAR`.
    """

    def __init__(self, spine, width, front, back, corner=0.05, edge=(0.03, 0.02), crown=0.0,
                 detail=None, back_detail=None, bend=None, split=None, cuts=(), res=0.007):
        p = np.array(spine, float)
        t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        curve = spline(t, p) if len(p) > 2 else lambda q: p[0] + (p[1] - p[0]) * np.asarray(q)[..., None] / t[-1]
        q = curve(np.linspace(0, t[-1], 600))
        self.arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        self.q, self.L = q, self.arc[-1]
        g = np.gradient(q, self.arc, axis=0)
        self.g = g / np.linalg.norm(g, axis=1, keepdims=True)
        if np.isscalar(width):
            self.W = lambda s: np.full_like(np.asarray(s, float), width)
        else:
            w = np.array(width, float)
            f = monotone(w[:, 0] * self.L, w[:, 1])
            self.W = lambda s: f(np.clip(s, 0, self.L))
        self.front, self.back, self.corner, self.edge, self.crown = front, back, corner, edge, crown
        self.detail, self.back_detail = (None, None) if level == FAR else (detail, back_detail)
        self.bend, self.split, self.cuts = bend, split, () if level == FAR else cuts
        self.res = res * per_level(1, 3.5, 14)

    def limit(self, s):
        """Nửa bề ngang sau khi trừ góc bo."""
        r = self.corner
        d = np.minimum(s, self.L - s)
        return self.W(s) - np.where(d < r, r - np.sqrt(np.clip(r * r - (r - d) ** 2, 0, None)), 0)

    def depth(self, x, s):
        r = self.corner
        qx, qs = np.abs(x) - self.W(s) + r, np.abs(s - self.L / 2) - self.L / 2 + r
        out = np.hypot(np.maximum(qx, 0), np.maximum(qs, 0)) + np.minimum(np.maximum(qx, qs), 0) - r
        return np.maximum(-out, 0)

    def at(self, x, s, side=1, lift=0.0):
        x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float))
        d = self.depth(x, s)
        e = self.edge[0 if side > 0 else 1]
        round_ = np.sqrt(np.clip(1 - (1 - np.minimum(d, e) / e) ** 2, 0, None))
        if side > 0:
            h = self.front * round_
            if self.crown:
                h = h + self.crown * round_ * (1 - (x / self.W(s)) ** 2) * np.sin(np.pi * np.clip(s / self.L, 0, 1)) ** 0.5
            if self.detail:
                h = h + self.detail(x, s) * round_
        else:
            h = self.back * round_
            if self.back_detail:
                h = h + self.back_detail(x, s) * round_
            h = -h
        h = h + side * lift
        if self.bend:
            h = h + self.bend(x, s)
        y, z = np.interp(s, self.arc, self.q[:, 0]), np.interp(s, self.arc, self.q[:, 1])
        ty, tz = np.interp(s, self.arc, self.g[:, 0]), np.interp(s, self.arc, self.g[:, 1])
        return np.stack([x, y + tz * h, z - ty * h], -1)

    def outline(self, inset=0.0):
        """Đường viền quanh tấm, cách mép một đoạn `inset`, trả về (x, s)."""
        r = max(self.corner - inset, 0.004)
        L = self.L
        arc = np.linspace(0, math.pi / 2, 12)
        s = np.concatenate([inset + r - r * np.cos(arc), np.linspace(inset + r, L - inset - r, 60)[1:-1], L - inset - r + r * np.sin(arc)])
        dx = np.concatenate([r - r * np.sin(arc), np.zeros(58), r - r * np.cos(arc)])
        x = self.W(s) - inset - dx
        xs, ss = np.concatenate([x, -x[::-1]]), np.concatenate([s, s[::-1]])
        # Chia đều lại theo chiều dài.
        xs, ss = np.append(xs, xs[0]), np.append(ss, ss[0])
        t = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(ss)))])
        k = np.linspace(0, t[-1], per_level(260, 48, 16) + 1)[:-1]
        return np.interp(k, t, xs), np.interp(k, t, ss)

    def build(self, name, paint):
        L, res = self.L, self.res
        ring = max(max(self.edge), self.corner)
        ends = _edge_steps(min(ring, L * 0.45), per_level(12, 4, 2))
        stops = sorted([ends[-1], *[c for c in self.cuts if ends[-1] < c < L - ends[-1]], L - ends[-1]])
        mid = np.concatenate([np.linspace(a, b, max(1, round((b - a) / res)) + 1)[:-1] for a, b in zip(stops, stops[1:])] + [[stops[-1]]])
        S = np.concatenate([ends[:-1], mid, (L - ends[:-1])[::-1]])
        side = _edge_steps(1.0, per_level(9, 3, 2))
        w0 = float(np.max(self.W(S)))
        e = max(self.edge)
        nc = max(per_level(4, 3, 1), round((w0 - e) / res))
        rows = []
        for s in S:
            w = float(self.limit(s))
            z = min(e, w * 0.45)
            inner = w - z
            if self.split and level != FAR:
                k = float(self.split(s))
                n1 = max(2, round(nc * 0.72))
                k = min(k, inner * 0.97)
                half = np.concatenate([np.linspace(0, k, n1 + 1), np.linspace(k, inner, max(2, nc - n1) + 1)[1:]])
            else:
                half = np.linspace(0, inner, nc + 1)
            half = np.concatenate([half, (w - side[:-1] * z)[::-1]])
            rows.append(np.concatenate([-half[:0:-1], half]))
        X = np.array(rows)
        SS = np.repeat(S[:, None], X.shape[1], 1)
        n, m = X.shape
        f, b = self.at(X, SS, 1), self.at(X, SS, -1)
        verts = np.concatenate([f.reshape(-1, 3), b.reshape(-1, 3)])
        i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing="ij")
        a = (i * m + j).ravel()
        # Chiều quay của mặt: nhìn từ phía `front` thì ngược kim đồng hồ.
        qf = np.stack([a, a + m, a + m + 1, a + 1], 1)
        qb = np.stack([a, a + 1, a + m + 1, a + m], 1) + n * m
        faces = np.concatenate([qf, qb])
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts.tolist(), [], faces.tolist())
        uv = mesh.uv_layers.new(name="uv").data
        flat = np.stack([X.ravel(), SS.ravel()], 1)
        flat = np.concatenate([flat, flat * [-1, 1]])
        loops = faces.ravel()
        uv.foreach_set("uv", flat[loops].astype(np.float32).ravel())
        obj = link(name, mesh)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        # Mọi mặt đã quay cùng chiều, chỉ cần biết chiều đó hướng vào hay hướng ra.
        if bm.calc_volume(signed=True) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return finish(obj, paint, angle=75, weighted=False, box_uv=False)


def tube(name, points, radius, paint, closed=False, sides=10):
    sides = per_level(sides, 6, 4)
    p = np.asarray(points, float)
    n = len(p)
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    ref = np.array([1.0, 0, 0]) if abs(t[0][0]) < 0.8 else np.array([0, 0, 1.0])
    u = np.cross(t[0], ref)
    u /= np.linalg.norm(u)
    us = [u]
    for i in range(1, n):
        u = us[-1] - t[i] * np.dot(us[-1], t[i])
        us.append(u / np.linalg.norm(u))
    us = np.array(us)
    if closed:  # khử xoắn để hai đầu khớp nhau
        end = us[-1] - t[0] * np.dot(us[-1], t[0])
        end /= np.linalg.norm(end)
        twist = math.atan2(np.dot(np.cross(us[0], end), t[0]), np.dot(us[0], end))
        ang = -twist * np.arange(n) / n
        vs = np.cross(t, us)
        us = us * np.cos(ang)[:, None] + vs * np.sin(ang)[:, None]
    vs = np.cross(t, us)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    v = (p[:, None] + radius * (us[:, None] * np.cos(a)[None, :, None] + vs[:, None] * np.sin(a)[None, :, None])).reshape(-1, 3)
    faces = []
    for i in range(n if closed else n - 1):
        k = (i + 1) % n
        faces += [(i * sides + j, i * sides + (j + 1) % sides, k * sides + (j + 1) % sides, k * sides + j) for j in range(sides)]
    if not closed:
        faces += [tuple(reversed(range(sides))), tuple(range((n - 1) * sides, n * sides))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(v.tolist(), [], faces)
    return finish(link(name, mesh), paint, angle=50, weighted=False)


def smooth_path(points, radius=0.05):
    """Đường gấp khúc với các góc uốn tròn, như ống thép uốn."""
    p = [np.array(q, float) for q in points]
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        u, v = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b)
        half = math.acos(np.clip(np.dot(u, v), -1, 1)) / 2
        if half > 1.55:
            out.append(b)
            continue
        cut = min(radius / math.tan(half), 0.48 * np.linalg.norm(a - b), 0.48 * np.linalg.norm(c - b))
        for t in np.linspace(0, 1, per_level(9, 5, 3)):
            out.append((1 - t) ** 2 * (b + u * cut) + 2 * t * (1 - t) * b + t * t * (b + v * cut))
    out.append(p[-1])
    return np.array(out)


def fillet(points, radii):
    """Bo tròn các góc của một hình phẳng."""
    n = len(points)
    radii = [radii] * n if np.isscalar(radii) else radii
    out = []
    for i in range(n):
        a, b, c = (np.array(points[k % n], float) for k in (i - 1, i, i + 1))
        r = radii[i]
        u, v = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b)
        half = math.acos(np.clip(np.dot(u, v), -1, 1)) / 2
        if r <= 0 or half > 1.5:
            out.append(tuple(b))
            continue
        cut = min(r / math.tan(half), 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(c - b))
        real = cut * math.tan(half)
        steps = max(per_level(3, 2, 1), min(12, round((math.pi - 2 * half) / per_level(0.2, 0.5, 1.6))))
        centre = b + (u + v) / np.linalg.norm(u + v) * real / math.sin(half)
        a0 = b + u * cut - centre
        a1 = b + v * cut - centre
        total = math.atan2(a0[0] * a1[1] - a0[1] * a1[0], np.dot(a0, a1))
        for k in range(steps + 1):
            t = total * k / steps
            out.append(tuple(centre + [a0[0] * math.cos(t) - a0[1] * math.sin(t), a0[0] * math.sin(t) + a0[1] * math.cos(t)]))
    return out


def slab(name, outline, lo, hi, paint, axis="x", bevel=0.004, segments=3, holes=()):
    """Kéo khối từ một hình phẳng rồi vát mép. axis="x": hình trong (y, z); "z": (x, y); "y": (x, z).

    holes: danh sách (tâm, bán kính, từ, đến, trục) để khoét lỗ tròn. Mức `FAR` không khoét, không vát.
    """
    put = {"x": lambda a, b, h: (h, a, b), "z": lambda a, b, h: (a, b, h), "y": lambda a, b, h: (a, h, b)}[axis]
    n = len(outline)
    v = [put(a, b, h) for h in (lo, hi) for a, b in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(v, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(name, mesh)
    if bevel and level != FAR:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, per_level(segments, 1, 0), "ANGLE", math.radians(35)
    cutters = [cylinder("cut", *h, paint, raw=True) for h in (() if level == FAR else holes)]
    for c in cutters:
        mod = obj.modifiers.new("cut", "BOOLEAN")
        mod.operation, mod.object, mod.solver = "DIFFERENCE", c, "EXACT"
    obj = finish(obj, paint)
    for c in cutters:
        bpy.data.objects.remove(c)
    return obj


def lathe(name, profile, centre, paint, axis=(0, 0, 1), sides=48, raw=False, angle=40, loop=False):
    """Vật tròn xoay. loop: mặt cắt khép kín (như vành cốc). profile: danh sách (bán kính, độ cao) dọc theo trục."""
    if not raw:
        sides = per_level(sides, 14, 7)
    turn = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()).to_matrix()
    v, faces = [], []
    for r, h in profile:
        for k in range(sides):
            a = 2 * math.pi * k / sides
            v.append(tuple(turn @ Vector((max(r, 1e-5) * math.cos(a), max(r, 1e-5) * math.sin(a), h)) + Vector(centre)))
    m = len(profile)
    for i in range(m if loop else m - 1):
        j = (i + 1) % m
        faces += [(i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k) for k in range(sides)]
    if not loop:
        faces += [tuple(reversed(range(sides))), tuple(range((m - 1) * sides, m * sides))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(v, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=3e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(name, mesh)
    return obj if raw else finish(obj, paint, angle=angle)


def cylinder(name, centre, radius, lo, hi, axis, paint, bevel=0.0, raw=False, sides=40):
    b = bevel
    prof = [(radius - b, lo), (radius, lo + b), (radius, hi - b), (radius - b, hi)] if b else [(radius, lo), (radius, hi)]
    if b:
        prof = [(radius - b, lo), (radius - b * 0.3, lo + b * 0.3), (radius, lo + b), (radius, hi - b), (radius - b * 0.3, hi - b * 0.3), (radius - b, hi)]
    return lathe(name, prof, centre, paint, axis=axis, raw=raw, sides=sides)


def cup(centre, radius, paint, inner, depth=0.075):
    """Lỗ để ly nằm chìa ra khỏi tay vịn: vành, lòng cốc tối và thân ngoài."""
    r = radius
    body = [(r + 0.007, -0.002), (r + 0.007, -0.02), (r + 0.004, -depth * 0.75), (r - 0.004, -depth - 0.004), (r - 0.014, -depth - 0.012)]
    if level == FAR:
        lathe("cup_body", [(r + 0.007, 0.0), (r - 0.004, -depth - 0.012)], centre, paint)
        lathe("cup_inner", [(r - 0.004, 0.003), (r - 0.004, 0.002)], centre, inner)
        return
    lathe("cup_ring", [(r + 0.0, -0.004), (r + 0.007, -0.003), (r + 0.0085, 0.001), (r + 0.006, 0.0045), (r + 0.002, 0.005), (r - 0.002, 0.003), (r - 0.003, -0.004)], centre, paint, sides=64, angle=60, loop=True)
    lathe("cup_inner", [(r - 0.001, 0.001), (r - 0.0025, 0.001), (r - 0.005, -depth + 0.006), (r - 0.011, -depth), (0, -depth), (0, -depth - 0.003), (r - 0.008, -depth - 0.003), (r - 0.0015, -depth + 0.004)], centre, inner, sides=64, loop=True)
    lathe("cup_body", [(r - 0.001, 0.0), *body, (0, -depth - 0.014), (0, -depth - 0.006), (r - 0.012, -depth - 0.004), (r - 0.001, -0.01)], centre, paint, sides=64, angle=50, loop=True)


def rect(a0, b0, a1, b1, r=0.0):
    pts = [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]
    return fillet(pts, r) if r else pts


def bolts(points, paint, axis=(0, 0, 1), radius=0.008):
    if level != NEAR:
        return
    for p in points:
        lathe("bolt", [(radius * 1.5, 0), (radius * 1.5, 0.002), (radius * 1.1, 0.0025), (radius, 0.007), (radius * 0.8, 0.008), (0, 0.008)], p, paint, axis=axis, sides=12, angle=30)
