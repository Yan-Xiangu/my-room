# VRoid の顔に起伏を付ける。sister.py と painter.py が使う
import numpy as np


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# 顔の起伏。座標は mm で、正面から見た位置 x, y だけで決めるので、まつげや眉も同じだけ動く
MOUTH = 1350.6


def blob(x, y, at, size):
    return np.exp(-.5 * (((x - at[0]) / size[0]) ** 2 + ((y - at[1]) / size[1]) ** 2))


def relief(x, y):
    a = np.abs(x)
    both = lambda at, size: blob(a, y, at, size)
    # 鼻筋、丸い鼻先、小鼻、鼻の穴、人中
    out = 1.1 * blob(x, y, (0, 1399), (4.6, 11)) + .6 * blob(x, y, (0, 1375), (4, 3.4))
    out += .8 * both((4.6, 1371.6), (2, 2.2)) - .8 * both((9, 1372), (2.4, 4)) - .8 * both((2.5, 1368), (1.3, 1))
    out += .2 * both((2.7, 1360), (1.4, 3.4)) - .3 * blob(x, y, (0, 1360), (1.6, 3.6))
    # 唇。合わせ目は動かさず、上下をふくらませ、口角と下唇の下をくぼませる
    wide = np.clip(1 - (a / 13.2) ** 2, 0, 1)
    over, under = y - MOUTH, MOUTH - y
    bow = 4.4 + .9 * np.exp(-.5 * ((a - 2.9) / 1.5) ** 2) - .5 * np.exp(-.5 * (a / 1.1) ** 2)
    hump = lambda t: np.where((t > 0) & (t < 1), np.sin(np.pi * np.clip(t, 0, 1) ** .8), 0)
    out += 1.7 * hump(over / (bow * np.maximum(wide, .05) ** .5 + .3)) * wide ** .6 + 2 * hump(under / (6.2 * np.maximum(wide, .05) ** .5 + .3)) * wide ** .6
    out += -1.2 * blob(x, y, (0, 1341), (7.5, 2.4)) + 1.3 * blob(x, y, (0, 1327), (8, 6)) - .9 * both((15, 1350.5), (2.4, 2.6))
    # 眼窩、眉の下、頬の高いところ、その下のこけ
    out += -2.2 * both((17, 1411), (5, 8)) - 1.5 * both((39, 1424.5), (15, 3)) + 1.1 * both((36, 1437), (17, 5))
    return out + 1.3 * both((40, 1375), (12, 8)) - 1.1 * both((40, 1352), (9, 9))


# like は起伏の位置を決める座標（mm）。別の人物の顔では、同じ頂点が元の顔で居た所を渡す。amount は起伏の強さ
def sculpt(at, normal, tri, like=None, amount=1):
    mm = at.astype(float) * 1000
    _, weld = np.unique(np.round(at, 5), axis=0, return_inverse=True)
    weld, count = weld.ravel(), weld.max() + 1
    P = np.zeros((count, 3))
    P[weld] = mm
    shift = np.zeros((count, 3))
    if like is not None:
        shift[weld] = like - mm
    Q = P + shift
    t = weld[tri]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    edge = np.sort(np.concatenate([t[:, :2], t[:, 1:], t[:, ::2]]), 1)
    edge, used = np.unique(edge, axis=0, return_counts=True)
    rim = np.unique(edge[used == 1])
    rim = P[rim[Q[rim, 2] < -55]]
    front = smooth(-58, -76, Q[:, 2]) * smooth(68, 56, np.abs(Q[:, 0])) * smooth(1316, 1324, Q[:, 1]) * smooth(1462, 1446, Q[:, 1])
    gap = np.array([np.sqrt(((rim - p) ** 2).sum(1).min()) if w else 0 for p, w in zip(P, front)])
    # 粗い元の形に残る稜線を、目と口の縁を留めたままならす
    soft = (front * smooth(1, 6, gap))[:, None]
    i, j = edge.T
    degree = np.bincount(np.r_[i, j], minlength=count)[:, None]
    for step in (.5, -.52) * 9:
        total = np.zeros_like(P)
        np.add.at(total, i, P[j])
        np.add.at(total, j, P[i])
        P += (total / np.maximum(degree, 1) - P) * step * soft
    for _ in range(3):
        total = np.zeros_like(P)
        np.add.at(total, i, P[j])
        np.add.at(total, j, P[i])
        P += (total / np.maximum(degree, 1) - P) * .5 * soft
    Q = P + shift
    P[:, 2] -= relief(Q[:, 0], Q[:, 1]) * front * amount
    lean = np.zeros_like(P)
    face = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3):
        np.add.at(lean, t[:, k], face)
    lean /= np.linalg.norm(lean, axis=1, keepdims=True) + 1e-12
    w = (front * .85)[weld][:, None]
    mixed = normal * (1 - w) + lean[weld] * w
    return (P[weld] / 1000).astype(np.float32), (mixed / np.linalg.norm(mixed, axis=1, keepdims=True)).astype(np.float32)


# 貼り絵の各画素が、顔のどこ（mm）に当たるかを描き出す
def chart(at, uv, tri, size):
    out = np.full((size, size, 3), np.nan)
    mm, px = at * 1000, uv * size - .5
    for t in tri[(at[tri][:, :, 2] < -.03).all(1)]:
        a, b, c = px[t]
        lo, hi = np.floor(np.minimum(np.minimum(a, b), c)).astype(int).clip(0), np.ceil(np.maximum(np.maximum(a, b), c)).astype(int).clip(None, size - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(det) < 1e-9 or (hi < lo).any():
            continue
        y, x = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
        u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det
        v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det
        ok = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
        out[y[ok], x[ok]] = (np.stack([1 - u - v, u, v], -1) @ mm[t])[ok]
    return out
