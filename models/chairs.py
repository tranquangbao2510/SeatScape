"""Ba mẫu ghế của app. Mỗi hàm dựng một ghế vào cảnh đang trống.

Phần nào hai ghế cạnh nhau dùng chung (tay vịn, chân bên) thì chỉ dựng ở bên trái, tại x = -PITCH / 2,
và cho vào `shared`. App đặt thêm một phần như vậy ở đầu bên phải của mỗi dãy.
"""

from dataclasses import dataclass
from typing import Callable

import kit
import numpy as np
from kit import FAR, NEAR, Panel, bolts, cup, cylinder, fillet, groove, lathe, rect, slab, smooth_path, smoothstep, tube

SIDES = (-1, 1)
# Khoảng cách giữa hai ghế cạnh nhau. Backend không cho xếp ghế có tay vịn chung gần hơn mức này.
PITCH = 0.6


def back_cover(shell, start, end, width, thickness, bend):
    """Tấm vải ốp sau lưng ghế.

    Góc toàn cảnh nhìn phòng từ phía sau, nên lưng ghế phải có vải thì mới thấy màu trạng thái và màu điểm.
    """
    at = np.linspace(start, end, 5)
    spine = [(np.interp(s, shell.arc, shell.q[:, 0]), np.interp(s, shell.arc, shell.q[:, 1])) for s in at]
    # Vỏ ở mức xa không có chỗ lõm cho tấm vải, nên tấm vải phải nhô ra thêm mới không bị vỏ che.
    thickness += kit.per_level(0, 0, 0.009)
    Panel(spine, width, 0.001, thickness, corner=0.035, edge=(0.001, 0.010), bend=bend, res=0.007).build("back_cover", "fabric")


def rocker(shared):
    """Ghế rạp phim kiểu Liberty Rocker: nệm rút múi, vỏ nhựa đen, tay vịn liền lỗ để ly."""
    seams = (0.150, 0.295, 0.440)
    gusset = lambda s: np.interp(s, [0, 0.35, 0.71], [0.192, 0.186, 0.172])

    def tufts(x, s):
        d = np.zeros_like(x)
        inside = smoothstep(gusset(s) + 0.002, gusset(s) - 0.02, np.abs(x))
        for c in seams:
            d -= 0.010 * groove(s - c, 0.007) * inside
            d -= 0.012 * groove(s - c, 0.026) * inside
            # Hai điểm rút trên mỗi đường may, kéo vải lõm sâu và hằn nếp sang ngang.
            d -= 0.026 * np.exp(-(((np.abs(x) - 0.084) / 0.034) ** 2) - ((s - c) / 0.022) ** 2)
        return d - 0.007 * groove(np.abs(x) - gusset(s), 0.006)

    curl = lambda x, s: 0.012 * (np.abs(x) / 0.24) ** 3
    back = Panel(
        [(-0.158, 0.405), (-0.170, 0.53), (-0.206, 0.72), (-0.256, 0.92), (-0.296, 1.085)],
        [(0, 0.236), (0.5, 0.236), (1, 0.226)],
        0.076,
        0.012,
        corner=0.050,
        edge=(0.050, 0.012),
        crown=0.008,
        detail=tufts,
        bend=curl,
        split=gusset,
        cuts=seams,
        res=0.0045,
    )
    back.build("back", "fabric")
    if kit.level == NEAR:
        for side in SIDES:
            s = np.linspace(0.02, back.L - 0.025, 60)
            tube("back_seam", back.at(side * gusset(s), s, lift=-0.0006), 0.0014, "seam", sides=4)
    # Ở mức xa thì nệm phẳng, ba vạch này thay cho đường may.
    for c in seams:
        x = np.linspace(-1, 1, kit.per_level(50, 9, 3)) * (gusset(c) - 0.004)
        tube("back_seam", back.at(x, np.full(len(x), c), lift=-0.0006), kit.per_level(0.0013, 0.003, 0.006), "seam", sides=4)

    # Vỏ nhựa to hơn nệm một chút nên lộ viền đen quanh tựa lưng.
    shell = Panel(
        [(-0.166, 0.335), (-0.182, 0.53), (-0.219, 0.72), (-0.269, 0.92), (-0.313, 1.100)],
        [(0, 0.225), (0.15, 0.248), (0.6, 0.249), (1, 0.240)],
        0.026,
        0.024,
        corner=0.060,
        edge=(0.010, 0.022),
        bend=curl,
        back_detail=lambda x, s: -0.007 * smoothstep(0.186, 0.176, np.abs(x)) * smoothstep(0.10, 0.115, s) * smoothstep(0.66, 0.645, s),
    )
    shell.build("back_shell", "shell")
    back_cover(shell, 0.105, 0.655, 0.174, 0.021, curl)

    side_seam = lambda s: np.full_like(np.asarray(s, float), 0.196)
    # Mặt trước là một mặt phẳng ngả ra sau, gặp mặt ngồi ở một gờ khá sắc.
    profile = smooth_path([(0, 0.316, 0.352), (0, 0.290, 0.424), (0, 0.05, 0.418), (0, -0.145, 0.404)], 0.018)[:, 1:]
    seat = Panel(
        profile,
        0.232,
        0.028,
        0.030,
        corner=0.020,
        edge=(0.022, 0.022),
        crown=0.008,
        detail=lambda x, s: -0.007 * groove(np.abs(x) - 0.196, 0.006),
        split=side_seam,
        res=0.0055,
    )
    seat.build("seat", "fabric")
    if kit.level == NEAR:
        for side in SIDES:
            s = np.linspace(0.015, seat.L - 0.02, 60)
            tube("seat_seam", seat.at(side * side_seam(s), s, lift=-0.0006), 0.0014, "seam", sides=4)
    # Vỏ dưới mặt ngồi: gờ trước vát xéo, bụng thu hẹp dần.
    pan = [(0.356, 0.362), (0.358, 0.342), (0.288, 0.278), (-0.120, 0.300), (-0.165, 0.335), (-0.160, 0.394), (0.10, 0.402), (0.262, 0.400), (0.290, 0.366)]
    slab("seat_pan", fillet(pan, [0.006, 0.012, 0.03, 0.04, 0.03, 0.01, 0, 0.03, 0.01]) if kit.level != FAR else pan, -0.236, 0.236, "shell", bevel=0.010, segments=4)
    belly = [(0.275, 0.300), (0.215, 0.248), (0.02, 0.244), (-0.100, 0.262), (-0.125, 0.330), (0.24, 0.330)]
    slab("seat_belly", fillet(belly, [0.02, 0.05, 0.08, 0.05, 0.02, 0.01]) if kit.level != FAR else belly, -0.196, 0.196, "shell", bevel=0.022, segments=5)

    for side in SIDES:
        x = side * PITCH / 2
        if kit.level != FAR:
            bracket = fillet([(-0.232, 0.470), (-0.160, 0.470), (-0.172, 0.600), (-0.236, 0.600)], 0.012)
            slab("back_bracket", bracket, *sorted((x - side * 0.036, x - side * 0.066)), "shell", bevel=0.005)
            cylinder("pivot", (x - side * 0.036, -0.095, 0.340), 0.036, *sorted((0, -side * 0.030)), (1, 0, 0), "shell", bevel=0.005)
    if kit.level == NEAR:
        lathe("plate", [(0.021, 0), (0.021, 0.0015), (0.020, 0.0022), (0, 0.0022)], shell.at(0, 0.715, -1), "steel", axis=(0, -0.97, -0.235), sides=32)

    with shared:
        x = -PITCH / 2
        boot = [(-0.235, 0.552), (-0.158, 0.552), (-0.146, 0.440), (-0.080, 0.362), (0.095, 0.335), (0.160, 0.280), (0.145, 0.150), (0.062, 0.092), (-0.030, 0.118), (-0.150, 0.250), (-0.215, 0.400)]
        if kit.level == NEAR:
            boot = fillet(boot, [0.012, 0.016, 0.10, 0.10, 0.06, 0.05, 0.06, 0.05, 0.08, 0.15, 0.12])
            centre = np.mean(boot, axis=0)
            core = [tuple((np.array(p) - centre) * [0.965, 0.98] + centre) for p in boot]
            slab("boot_core", core, x - 0.030, x + 0.030, "shell", bevel=0)
            for side in SIDES:
                slab("boot_skin", boot, *sorted((x + side * 0.020, x + side * 0.036)), "shell", bevel=0.005, segments=3)
        else:
            slab("boot", boot, x - 0.036, x + 0.036, "shell", bevel=0.008)
        slab("leg", [(-0.100, 0.0), (0.030, 0.0), (0.012, 0.20), (-0.075, 0.20)], x - 0.015, x + 0.015, "black_steel", bevel=0.003)
        if kit.level != FAR:
            slab("foot", [(b, a) for a, b in rect(-0.150, x - 0.040, 0.110, x + 0.040, 0.012)], 0, 0.006, "black_steel", axis="z", bevel=0.002)
        bolts([(x + o, y, 0.006) for o in (-0.028, 0.028) for y in (0.095, -0.135)], "steel", radius=0.005)

        # Tay vịn: thân nhựa kéo dài thành ống để ly, trên lót nệm, dưới có dải vải.
        arm = [(-0.250, 0.552), (0.120, 0.545), (0.170, 0.522), (0.258, 0.522), (0.258, 0.603), (0.170, 0.606), (0.150, 0.616), (-0.235, 0.634), (-0.254, 0.616)]
        if kit.level == FAR:
            arm = [(-0.250, 0.552), (0.120, 0.545), (0.170, 0.522), (0.250, 0.522), (0.250, 0.603), (-0.250, 0.630)]
            slab("arm", arm, x - 0.042, x + 0.042, "shell")
            slab("arm_pad", [(0.150, 0.608), (0.140, 0.634), (-0.225, 0.652), (-0.236, 0.628)], x - 0.038, x + 0.038, "fabric")
            lathe("cup_body", [(0.055, 0), (0.052, -0.086)], (x, 0.250, 0.606), "shell")
            lathe("cup_inner", [(0.045, 0.003), (0.045, 0.002)], (x, 0.250, 0.606), "dark")
        else:
            arm = fillet(arm, [0.012, 0.05, 0.03, 0, 0, 0.02, 0.01, 0.02, 0.015])
            slab("arm", arm, x - 0.042, x + 0.042, "shell", bevel=0.005, segments=3, holes=[((x, 0.250, 0.40), 0.0495, 0, 0.4, (0, 0, 1))])
            cup_body = [(0.0482, -0.001), (0.0505, 0.0008), (0.0538, 0.0), (0.0552, -0.003), (0.0552, -0.080), (0.052, -0.086), (0, -0.086), (0, -0.076), (0.043, -0.076), (0.0465, -0.072)]
            lathe("cup_body", cup_body, (x, 0.250, 0.605), "shell", sides=48, angle=45, loop=True)
            pad = Panel([(0.150, 0.604), (0.10, 0.613), (-0.05, 0.624), (-0.236, 0.626)], 0.0395, 0.028, 0.004, corner=0.012, edge=(0.020, 0.004), crown=0.004, res=0.008)
            pad.build("arm_pad", "fabric").location.x = x
            strip = fillet([(-0.145, 0.500), (0.060, 0.512), (0.135, 0.545), (0.120, 0.556), (-0.150, 0.560)], [0.01, 0.05, 0.01, 0, 0])
            slab("arm_strip", strip, x - 0.031, x + 0.031, "fabric", bevel=0.007)


def arena(shared):
    """Ghế cố định của nhà hát: vỏ nhựa đen, nệm tím, tay vịn có lỗ để ly."""
    curl = lambda x, s: 0.040 * (np.abs(x) / 0.235) ** 2.4
    shell = Panel(
        [(-0.158, 0.395), (-0.168, 0.52), (-0.200, 0.68), (-0.240, 0.83), (-0.268, 0.925)],
        [(0, 0.215), (0.2, 0.238), (0.75, 0.236), (1, 0.205)],
        0.013,
        0.018,
        corner=0.075,
        edge=(0.013, 0.018),
        bend=curl,
        res=0.0045,
    )
    shell.build("back_shell", "shell")
    back_cover(shell, 0.050, 0.450, 0.180, 0.024, curl)
    seams = (0.165, 0.330)
    Panel(
        [(-0.146, 0.425), (-0.153, 0.52), (-0.185, 0.68), (-0.224, 0.83), (-0.246, 0.905)],
        [(0, 0.196), (0.25, 0.214), (0.75, 0.212), (1, 0.184)],
        0.046,
        0.006,
        corner=0.06,
        edge=(0.036, 0.006),
        bend=curl,
        res=0.005,
        crown=0.006,
        cuts=seams,
        detail=lambda x, s: sum(-0.016 * groove(s - c, 0.009) for c in seams) + 0.010 * smoothstep(0.13, 0.19, np.abs(x)),
    ).build("back", "fabric")

    Panel(
        [(0.262, 0.358), (0.270, 0.392), (0.238, 0.420), (0.10, 0.414), (-0.04, 0.402), (-0.140, 0.402)],
        [(0, 0.200), (0.25, 0.236), (1, 0.226)],
        0.010,
        0.040,
        corner=0.06,
        edge=(0.010, 0.035),
        res=0.0055,
        back_detail=lambda x, s: -0.010 * smoothstep(0.17, 0.155, np.abs(x)) * smoothstep(0.12, 0.14, s) * smoothstep(0.42, 0.40, s),
    ).build("seat_shell", "shell")
    Panel(
        [(0.268, 0.385), (0.262, 0.410), (0.226, 0.428), (0.10, 0.423), (-0.04, 0.411), (-0.135, 0.411)],
        [(0, 0.190), (0.25, 0.220), (1, 0.212)],
        0.046,
        0.006,
        corner=0.055,
        edge=(0.036, 0.006),
        res=0.005,
        crown=0.008,
        cuts=(0.13,),
        detail=lambda x, s: -0.014 * groove(s - 0.13, 0.009) + 0.010 * smoothstep(0.14, 0.20, np.abs(x)),
    ).build("seat", "fabric")

    for side in SIDES:
        x = side * PITCH / 2
        cylinder("pivot", (x - side * 0.038, -0.118, 0.405), 0.030, -0.026, 0.026, (1, 0, 0), "shell", bevel=0.005)
        if kit.level != FAR:
            bracket = fillet([(-0.212, 0.455), (-0.150, 0.455), (-0.165, 0.555), (-0.212, 0.555)], 0.010)
            slab("back_bracket", bracket, *sorted((x, x - side * 0.082)), "black_steel", bevel=0.003)
    if kit.level == NEAR:
        plate = shell.at(0, shell.L - 0.055, -1)
        lathe("plate", [(0.021, 0), (0.021, 0.0015), (0.020, 0.0022), (0, 0.0022)], plate, "plate", axis=(0, -0.96, -0.28), sides=32)

    with shared:
        x = -PITCH / 2
        if kit.level == FAR:
            post = [(-0.165, 0.0), (0.070, 0.0), (-0.055, 0.10), (-0.050, 0.40), (0.060, 0.585), (-0.215, 0.585), (-0.140, 0.25)]
        else:
            post = [(-0.165, 0.0), (0.070, 0.0), (0.076, 0.018), (-0.030, 0.055), (-0.060, 0.20), (-0.050, 0.40), (0.030, 0.535), (0.060, 0.585), (-0.215, 0.585), (-0.175, 0.42), (-0.135, 0.20), (-0.145, 0.055)]
            post = fillet(post, [0.004, 0.004, 0.01, 0.06, 0.2, 0.2, 0.1, 0.01, 0.01, 0.2, 0.3, 0.05])
        slab("standard", post, x - 0.014, x + 0.014, "black_steel", bevel=0.004)
        arm = [(-0.225, 0.572), (0.10, 0.572), (0.226, 0.584), (0.226, 0.604), (-0.225, 0.610)]
        if kit.level != FAR:
            arm = fillet(arm, [0.012, 0.2, 0.008, 0.008, 0.014])
        slab("arm", arm, x - 0.031, x + 0.031, "shell", bevel=kit.per_level(0.009, 0.004, 0), segments=3, holes=[((x, 0.262, 0.5), 0.047, 0, 0.2, (0, 0, 1))])
        cup((x, 0.262, 0.596), 0.043, "shell", "dark", depth=0.07)
        if kit.level != FAR:
            slab("foot", [(b, a) for a, b in rect(-0.180, x - 0.040, 0.090, x + 0.040, 0.012)], 0, 0.007, "black_steel", axis="z", bevel=0.002)
        bolts([(x + o, y, 0.007) for o in (-0.029, 0.029) for y in (-0.150, 0.060)], "steel", radius=0.006)


def folding(shared):
    """Ghế gấp khung thép bọc nệm của sân tự dựng. Ghế nào đứng riêng ghế nấy nên không có phần dùng chung."""
    H = 0.222
    r = 0.0115
    # Khung chính: từ chân trước chạy chéo lên đỉnh lưng rồi vòng sang bên kia.
    up = [(0.235, 0.012), (-0.128, 0.500), (-0.225, 0.875)]
    loop = [(-H, *p) for p in up] + [(H, *p) for p in reversed(up)]
    tube("frame", smooth_path(loop, 0.055), r, "chrome", sides=12)
    hr = H - 0.030
    rear = [(-hr, -0.245, 0.012), (-hr, 0.175, 0.418), (hr, 0.175, 0.418), (hr, -0.245, 0.012)]
    tube("rear_legs", smooth_path(rear, 0.035), r, "chrome", sides=12)
    tube("front_bar", [(-H, 0.170, 0.0993), (H, 0.170, 0.0993)], 0.008, "chrome")
    tube("rear_bar", [(-hr, -0.180, 0.0748), (hr, -0.180, 0.0748)], 0.008, "chrome")
    if kit.level != FAR:
        for side in SIDES:
            for x, y in ((side * H, 0.235), (side * hr, -0.245)):
                d = (0, 0.6, -0.8) if y > 0 else (0, -0.7, -0.7)
                lathe("foot", [(0.0145, -0.028), (0.016, -0.024), (0.017, 0.004), (0.014, 0.010), (0, 0.011)], (x, y, 0.013), "rubber", axis=d, sides=20, angle=50)
            x = side * (H - 0.0135)
            a, b = np.array([-0.118, 0.470]), np.array([-0.095, 0.158])
            n = np.array([0.011, 0.001])
            slab("brace", fillet([tuple(a - n), tuple(b - n), tuple(b + n), tuple(a + n)], 0.010), x - 0.0025, x + 0.0025, "steel", bevel=0.0008)
            rail = fillet([(-0.140, 0.418), (0.195, 0.424), (0.195, 0.444), (-0.140, 0.436)], 0.008)
            slab("seat_rail", rail, *sorted((side * (H - 0.019), side * (H - 0.015))), "steel", bevel=0.0008)
            # Móc nối hai ghế cạnh nhau.
            clip = fillet([(0.005, 0.300), (0.045, 0.300), (0.045, 0.338), (0.005, 0.338)], 0.008)
            slab("clip", clip, *sorted((side * (H + 0.006), side * (H + 0.030))), "clip", bevel=0.004)
            if kit.level == NEAR:
                # Đinh tán chỗ hai khung bắt chéo và ở hai đầu thanh giằng.
                cylinder("rivet", (side * (H - 0.015), 0.0215, 0.273), 0.009, -0.024, 0.024, (1, 0, 0), "steel", bevel=0.002, sides=16)
                for y, z in (a + [0, -0.008], b + [0, 0.008]):
                    cylinder("rivet", (x, y, z), 0.0065, -0.005, 0.005, (1, 0, 0), "steel", bevel=0.0015, sides=12)

    seat = Panel(
        [(0.222, 0.424), (0.216, 0.446), (0.180, 0.456), (0.03, 0.450), (-0.145, 0.444)],
        [(0, 0.176), (0.25, 0.200), (1, 0.188)],
        0.040,
        0.012,
        corner=0.05,
        edge=(0.034, 0.012),
        crown=0.012,
        res=0.0055,
        detail=lambda x, s: -0.010 * groove(np.abs(np.abs(x) - 0.145), 0.007) * smoothstep(0.07, 0.10, s) * smoothstep(0.36, 0.33, s)
        - 0.010 * groove(np.minimum(np.abs(s - 0.085), np.abs(s - 0.345)), 0.007) * smoothstep(0.152, 0.145, np.abs(x)),
    )
    seat.build("seat", "fabric")
    curl = lambda x, s: 0.022 * (np.abs(x) / 0.2) ** 2
    back = Panel(
        [(-0.156, 0.620), (-0.172, 0.690), (-0.196, 0.780), (-0.212, 0.852)],
        [(0, 0.190), (0.3, 0.206), (0.7, 0.206), (1, 0.186)],
        0.030,
        0.012,
        corner=0.045,
        edge=(0.028, 0.012),
        crown=0.008,
        res=0.005,
        bend=lambda x, s: curl(x, s) - 0.002,
        detail=lambda x, s: -0.008 * groove(np.abs(np.abs(x) - 0.158), 0.006) * smoothstep(0.03, 0.05, s) * smoothstep(0.21, 0.19, s)
        - 0.008 * groove(np.minimum(np.abs(s - 0.040), np.abs(s - back.L + 0.040)), 0.006) * smoothstep(0.165, 0.158, np.abs(x)),
    )
    back.build("back", "fabric")
    if kit.level != FAR:
        for panel in (seat, back):
            tube("piping", panel.at(*panel.outline(0.002)), 0.004, "piping", closed=True, sides=6)
    pan = Panel([(-0.170, 0.625), (-0.185, 0.690), (-0.209, 0.780), (-0.224, 0.846)], [(0, 0.182), (0.5, 0.200), (1, 0.180)], 0.004, 0.004, corner=0.04, edge=(0.004, 0.004), bend=curl, res=0.008)
    pan.build("back_pan", "fabric")
    for side in SIDES:
        bolts([(side * 0.150, *pan.at(0.150, s, -1)[1:]) for s in (0.05, 0.175)], "steel", axis=(0, -0.96, -0.25), radius=0.006)


@dataclass(frozen=True)
class Chair:
    build: Callable
    # Màu sRGB của vải khi ghế ở trạng thái bình thường.
    fabric: str
    # Ảnh vân vải trong thư mục tex, và bề ngang thật của một ô vân (mét).
    weave: str
    tile: float
    # Độ nổi của vân vải, độ nhám của vải và của khung.
    bump: float
    roughness: float
    frame_roughness: float


CHAIRS = {
    "rocker": Chair(rocker, "#b01230", "heather", 0.10, 0.8, 0.9, 0.45),
    "arena": Chair(arena, "#5a3fa6", "weave", 0.045, 1.0, 0.88, 0.42),
    "folding": Chair(folding, "#3f78b8", "leather", 0.075, 0.5, 0.5, 0.35),
}
