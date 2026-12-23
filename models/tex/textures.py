"""Sinh vân bề mặt lặp được (normal map) cho vải và da, ghi vào chính thư mục này.

Ảnh đã có sẵn trong repo, chỉ chạy lại khi muốn đổi vân:
    pip install numpy scipy pillow
    python models/tex/textures.py
"""

from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent
N = 512
rng = np.random.default_rng(7)
Y, X = np.mgrid[0:N, 0:N] / N


def save_normal(name, height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8)).save(OUT / f"{name}.png")


def noise(sigma):
    n = gaussian_filter(rng.standard_normal((N, N)), sigma, mode="wrap")
    return n / n.std()


# Vải dệt đan rổ: sợi ngang và sợi dọc thay nhau nổi lên.
k = 32
u, v = X * k, Y * k
over = (np.floor(u) + np.floor(v)) % 2 == 0
warp = np.sin(np.pi * (u % 1)) ** 0.6 * (0.55 + 0.45 * np.sin(np.pi * (v % 1)))
weft = np.sin(np.pi * (v % 1)) ** 0.6 * (0.55 + 0.45 * np.sin(np.pi * (u % 1)))
weave = np.where(over, warp, weft) + 0.05 * noise(1)
save_normal("weave", gaussian_filter(weave, 0.8, mode="wrap"), 1.5)

# Da: các hạt da không đều, ngăn nhau bằng rãnh nhỏ.
pts = rng.random((1500, 2))
tiled = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
warpx, warpy = 0.004 * noise(9), 0.004 * noise(9)
d, _ = cKDTree(tiled).query(np.dstack([X + warpx, Y + warpy]).reshape(-1, 2), k=2)
grain = np.clip((d[:, 1] - d[:, 0]).reshape(N, N) * 70, 0, 1) ** 0.6
save_normal("leather", gaussian_filter(grain, 1.0, mode="wrap") + 0.04 * noise(2), 1.3)

# Vải bố dệt chéo, sợi thô hơn: mỗi sợi nổi qua hai sợi kia rồi lệch dần một bước.
k = 40
u, v = X * k, Y * k
over = (np.floor(u) + np.floor(v)) % 4 < 2
slub = 1 + 0.12 * noise(3)
twill = np.where(over, np.sin(np.pi * (u % 1)) ** 0.7, 0.75 * np.sin(np.pi * (v % 1)) ** 0.7) * slub
save_normal("heather", gaussian_filter(twill, 0.9, mode="wrap") + 0.05 * noise(1.2), 1.9)
