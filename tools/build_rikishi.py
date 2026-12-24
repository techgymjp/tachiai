"""力士の3D形状をつくる。出力: models/rikishi.bin（形と骨）、img/skin.webp（肌）
MakeHuman（CC0）の人体を力士体型に寄せ、握りこぶし・目・髷・まわしを足して、26本の骨にまとめる。"""
import json, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
from body_shape import *
import body_shape
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
g = lambda x, s: np.exp(-(x / s) ** 2)
nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

V, VT, G = build(RIKISHI + [('stomach/stomach-pregnant-incr', .45), ('torso/torso-scale-depth-incr', .25)])
W0 = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']
names = list(W0); W = np.zeros((len(V), len(names)), np.float32)
for j, n in enumerate(names):
    for i, w in W0[n]: W[i, j] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-6)

# ---- 体の厚みを足す（関節の目印も同じ式で動くので、骨とずれない）
x, y, z = V.T.copy()
trunk = ss(.86, .98, y) * (1 - ss(1.40, 1.56, y))
V[:, 0] += np.sign(x) * np.minimum(np.abs(x), .21) * (.17 * trunk + .10 * g(y - 1.08, .14))
tw = np.array([sum(W[:, names.index(n)] for n in names if n.startswith(('spine', 'pelvis', 'root', 'breast', 'clavicle', 'shoulder')))])[0]
front = ss(-.02, .10, z) * tw
V[:, 2] += front * (.075 * g(y - 1.09, .13) + .03 * g(y - 1.37, .09)) * (1 - .5 * ss(.1, .3, np.abs(x)))
V[:, 2] -= (1 - ss(-.12, .02, z)) * tw * (.03 * g(y - 1.05, .15) + .025 * g(y - 1.40, .12))
B = skeleton(V)
bid = np.array(sorted({c[0] for f in G['body'] for c in f}))
T = tris(G['body']); F = T[:, :, 0]

def normals(P, F):
    n = np.zeros_like(P); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for k in range(3): np.add.at(n, F[:, k], f)
    return nrm(n)

# ---- 握りこぶし（別の形として持ち、開いた手と行き来させる）
def rot(ax, a):
    x, y, z = nrm(np.array(ax)); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])
HAND = {}
def curl(P, side, amt):
    out = P.copy(); wr = B[f'wrist.{side}']['head']
    k2, k5, k3 = (B[f'finger{i}-1.{side}']['head'] for i in (2, 5, 3))
    f = nrm(k3 - wr); across = nrm(k2 - k5); palm = nrm(np.cross(f, across))
    if palm @ (B[f'finger1-3.{side}']['tail'] - k2) < 0: palm = -palm # 親指のある側が手のひら
    HAND[side] = dict(f=f, palm=palm, len=float(np.linalg.norm(k3 - wr)))
    pose = {}
    for fi in range(1, 6):
        M = np.eye(4)
        for ji, a in zip((1, 2, 3), ((74, 88, 40) if fi > 1 else (34, 40, 48))):
            b = B[f'finger{fi}-{ji}.{side}']; d = nrm(b['tail'] - b['head']); L = np.eye(4)
            ax = np.cross(d, palm) if fi > 1 else np.cross(d, nrm(-across + palm * (.9 if ji == 1 else .2)))
            L[:3, :3] = rot(ax, np.radians(a) * amt); L[:3, 3] = b['head'] - L[:3, :3] @ b['head']
            M = M @ L; pose[names.index(f'finger{fi}-{ji}.{side}')] = M.copy()
    H = np.c_[P, np.ones(len(P))]; keep = 1 - sum(W[:, j] for j in pose)
    out = P * keep[:, None]
    for j, M in pose.items(): out += (H @ M.T)[:, :3] * W[:, [j]]
    return out
fist = V.copy()
for s in 'LR': fist = curl(fist, s, 1.0)
for s in 'LR': V = curl(V, s, .16) # 開いた手も、少しだけ丸める

# ---- 骨を26本にまとめる
BONES = ['hips', 'waist', 'chest', 'belly', 'neck', 'head', 'eyeL', 'eyeR'] + [b + s for s in 'LR' for b in ('clav', 'ua', 'fa', 'ft', 'hand', 'th', 'sh', 'foot', 'toe')]
def to(n):
    s = n[-1] if n[-2:] in ('.L', '.R') else ''; b = n[:-2] if s else n
    if b in ('root', 'pelvis', 'spine05'): return 'hips'
    if b in ('spine04', 'spine03'): return 'waist'
    if b in ('spine02', 'spine01', 'breast'): return 'chest'
    if b.startswith('neck'): return 'neck'
    for p, q in (('clavicle', 'clav'), ('shoulder', 'clav'), ('upperarm', 'ua'), ('lowerarm01', 'fa'), ('lowerarm02', 'ft'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('upperleg', 'th'), ('lowerleg', 'sh'), ('foot', 'foot'), ('toe', 'toe')):
        if b.startswith(p): return q + s
    return 'head'
w = np.zeros((len(V), len(BONES)))
for j, n in enumerate(names): w[:, BONES.index(to(n))] += W[:, j]
ix = BONES.index
x, y, z = V.T
b = .85 * g(y - 1.08, .15) * ss(.02, .16, z) * (1 - .6 * ss(.12, .3, np.abs(x))) # 腹の前側は、少し遅れて揺れる
for n in ('hips', 'waist', 'chest'): w[:, ix('belly')] += w[:, ix(n)] * b; w[:, ix(n)] *= 1 - b
# 脚の付け根と肩のつながりを滑らかに
adj = [[] for _ in V]
for a, c in {tuple(sorted((f[i], f[(i + 1) % 3]))) for f in F.tolist() for i in range(3)}: adj[a].append(c); adj[c].append(a)
sm = [i for i in bid if .74 < V[i, 1] < 1.56 and np.abs(V[i, 0]) < .36]
for _ in range(7):
    q = w.copy()
    for i in sm: q[i] = .4 * w[i] + .6 * w[adj[i]].mean(0)
    w = q
joint = {'hips': B['spine05']['head'], 'waist': B['spine04']['head'], 'chest': B['spine02']['head'], 'belly': np.array([0, 1.07, .06]), 'neck': B['neck01']['head'], 'head': B['head']['head']}
for s in 'LR':
    joint.update({'eye' + s: B['eye.' + s]['head'], 'clav' + s: B['clavicle.' + s]['head'], 'ua' + s: B['upperarm01.' + s]['head'], 'fa' + s: B['lowerarm01.' + s]['head'],
                  'ft' + s: B['lowerarm02.' + s]['head'], 'hand' + s: B['wrist.' + s]['head'], 'th' + s: B['upperleg01.' + s]['head'], 'sh' + s: B['lowerleg01.' + s]['head'],
                  'foot' + s: B['foot.' + s]['head'], 'toe' + s: B['toe2-1.' + s]['head']})

# ---- 肌の絵
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
N = normals(V, F); mesh = trimesh.Trimesh(V, F, process=False); R = RayMeshIntersector(mesh)
def occlusion(P, Nn, n=72, reach=.30):
    d = nrm(rng.normal(size=(n, 3))); occ = np.zeros(len(P))
    for v in d:
        c = Nn @ v; D = np.where(c[:, None] < 0, -v, v); a = np.abs(c)
        loc, ray, _ = R.intersects_location(P + Nn * .0015, D, multiple_hits=False)
        h = np.zeros(len(P)); h[ray] = np.clip(1 - np.linalg.norm(loc - P[ray], axis=1) / reach, 0, 1) ** .6
        occ += h * a
    return 1 - occ / (n * .5)
ao = np.ones(len(V)); ao[bid] = np.clip(occlusion(V[bid], N[bid]), 0, 1)

S = 2048; tex_p = np.zeros((S, S, 3), np.float32); tex_ao = np.ones((S, S), np.float32); tex_n = np.zeros((S, S, 3), np.float32); hit = np.zeros((S, S), bool)
uv = VT * [S, -S] + [0, S]
for tri in T:
    a, b_, c = uv[tri[:, 1]]; lo = np.floor(np.minimum(np.minimum(a, b_), c)).astype(int) - 1; hi = np.ceil(np.maximum(np.maximum(a, b_), c)).astype(int) + 1
    lo = np.clip(lo, 0, S - 1); hi = np.clip(hi, 0, S - 1)
    X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + .5, np.arange(lo[1], hi[1] + 1) + .5)
    d = (b_[1] - c[1]) * (a[0] - c[0]) + (c[0] - b_[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    u = ((b_[1] - c[1]) * (X - c[0]) + (c[0] - b_[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
    ok = (u > -.02) & (v > -.02) & (u + v < 1.02); L = np.stack([u, v, 1 - u - v], -1)[ok]; yy, xx = (Y[ok] - .5).astype(int), (X[ok] - .5).astype(int)
    tex_p[yy, xx] = L @ V[tri[:, 0]]; tex_ao[yy, xx] = L @ ao[tri[:, 0]]; tex_n[yy, xx] = L @ N[tri[:, 0]]; hit[yy, xx] = True
P = tex_p[hit]; A = tex_ao[hit]; Nt = nrm(tex_n[hit]); px, py, pz = P.T; ax_ = np.abs(px)
grid = rng.random((64, 64, 64)).astype(np.float32)
def noise(f): return map_coordinates(grid, (P * f % 64).T, order=1, mode='grid-wrap') - .5
srgb = lambda h: np.array([(h >> 16 & 255), (h >> 8 & 255), h & 255]) / 255
C = np.tile(srgb(0xd9a583), (len(P), 1))
mix = lambda k, h: C.__iadd__((srgb(h) - C) * np.clip(k, 0, 1)[:, None])
n1 = noise(9) * .5 + noise(23) * .5; n2 = noise(90); n3 = noise(420)
C *= (1 + n1 * .10 + n2 * .05 + n3 * .06)[:, None]
mix(np.clip(noise(5) + noise(14) * .7, 0, 1) * .35, 0xc4785c)     # 血の気のむら
eL, eR = joint['eyeL'], joint['eyeR']; hd = joint['head']; ey = eL[1]
M_ = B['oris05']['head']; mouth = np.array([0, (B['oris05']['tail'][1] + B['oris01']['tail'][1]) / 2, max(B['oris05']['tail'][2], B['oris01']['tail'][2])])
head = ss(hd[1] - .02, hd[1] + .02, py)
blob = lambda c, r: np.exp(-(((P - c) / r) ** 2).sum(1))
for s in 'LR':
    k = {'L': 1, 'R': -1}[s]
    mix(.34 * blob([k * .055, ey - .052, eL[2] + .02], [.035, .03, .05]), 0xc05a45)            # ほお
    mix(.35 * blob(joint['hand' + s] + (HAND[s]['f'] * .09), [.05, .05, .05]), 0xb8624a)
    mix(.30 * blob(joint['fa' + s] - [0, 0, .05], [.06, .06, .06]), 0xa85a42); mix(.30 * blob(joint['sh' + s] + [0, 0, .07], [.07, .06, .06]), 0xa85a42)
    br = B['breast.' + s]['tail']
    nip = V[bid][np.argmin(np.abs(V[bid][:, 1] - br[1]) * 1 + np.abs(V[bid][:, 0] - br[0]) - (V[bid][:, 2] > .05) * 1)]
    mix(.85 * ss(.021, .013, np.linalg.norm((P - nip) * [1, 1, .5], axis=1)), 0x8f4f3e)
mix(.40 * blob([0, ey - .04, eL[2] + .05], [.022, .022, .05]), 0xbb5a46)                      # 鼻
mix(.45 * head * ss(.085, .10, ax_) * ss(.06, .02, np.abs(py - ey + .02)), 0xb85c48)          # 耳
mix(.40 * ss(.07, .0, py), 0xb06c50)                                                          # 足
lipz = ss(mouth[2] - .045, mouth[2] - .02, pz)
lipy = (py - mouth[1]) / (.0092 * np.sqrt(np.clip(1 - (px / .029) ** 2, 0, 1)) + 1e-5)
mix(.55 * lipz * (ax_ < .029) * ss(1.25, .7, np.abs(lipy)), 0x9c4a40)
mix(.5 * blob([0, mouth[1], mouth[2]], [.03, .0022, .05]), 0x4a1c18)
for k, e in ((1, eL), (-1, eR)): # 眉。毛の流れを細い筋で描く
    t = (px * k - (abs(e[0]) - .020)) / .056; top = ey + .0175 + .017 * np.clip(t, 0, 1) ** .9 - .009 * ss(.65, 1, t)
    band = ss(-.05, .08, t) * ss(1.02, .72, t) * g(py - top, .0058 * (1 - .35 * np.clip(t, 0, 1)))
    st = map_coordinates(grid[0], np.array([(py - .7 * px * k) * 1500 % 64, (px * k + py) * 160 % 64]), order=1, mode='grid-wrap')
    mix(head * (pz > .05) * np.clip(band * (1.25 + (st - .5) * 1.9), 0, .84), 0x17100e)
    d = np.linalg.norm(P - e, axis=1); er = float(np.linalg.norm(V[sorted({c[0] for f in G['helper-l-eye'] for c in f})] - eL, axis=1).max())
    mix(.80 * ss(er + .0032, er + .0008, d) * (pz > e[2]), 0x2a1512)                           # まぶたの縁
    mix(.22 * ss(er + .014, er + .003, d), 0x8a4a3a)
beard = head * ss(ey - .055, ey - .085, py) * ss(-.01, .04, pz) * (1 - .8 * blob(mouth, [.04, .016, .05]))
mix(beard * (.10 + .25 * np.clip(noise(700), 0, 1)), 0x4d4a4c)                                # ひげそり跡
C *= (1 - .75 * (1 - np.clip(A, 0, 1)) ** 1.15)[:, None] * np.array([1, 1, 1]) ; C[:, 1:] *= (1 - .16 * (1 - A))[:, None]
# 髪の生え際
def hairline(P):
    k = np.abs(P[:, 0]); f = P[:, 2] - hd[2]; h = P[:, 1] - ey
    edge = np.where(f > .03, .072 - 2.2 * np.maximum(k - .045, 0) ** 1.25 * 1.2, .0)
    edge = edge * ss(.0, .07, f) + (1 - ss(.0, .07, f)) * (-.018 - .062 * ss(-.005, -.055, f))
    return h - edge
hl = hairline(P); mix(head * np.clip(ss(-.006, .006, hl + .006 + noise(300) * .012), 0, 1), 0x100d0e)
img = np.zeros((S, S, 3), np.float32); img[hit] = np.clip(C, 0, 1)
near = distance_transform_edt(~hit, return_distances=False, return_indices=True); img = img[near[0], near[1]]
Image.fromarray((img * 255).astype(np.uint8)).save(f'{ROOT}/img/skin.webp', quality=84, method=6)
Image.fromarray((img * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{ROOT}/img/skin_s.webp', quality=84, method=6)

# ---- 肌の形を書き出し用に（絵の継ぎ目で点を分ける）
arm = [ix(n + s) for s in 'LR' for n in ('ua', 'fa', 'ft', 'hand')]
isarm = (w[:, arm].sum(1) > .5)[F].all(1); T = np.concatenate([T[~isarm], T[isarm]]); armStart = int((~isarm).sum() * 3)
key, inv = np.unique(T.reshape(-1, 2), axis=0, return_inverse=True); inv = inv.reshape(-1)
Nf = normals(fist, F)

# ---- ここから髪・目・まわし（色は頂点、模様は小さな絵）
part = dict(p=[], n=[], c=[], uv=[], w=[], i=[]); cnt = 0
def emit(P, I, col, uvs, wt, nn=None):
    global cnt
    P = np.asarray(P, float); I = np.asarray(I).reshape(-1, 3); nn = normals(P, I) if nn is None else nn
    col = np.asarray(col, float); col = np.tile(col, (len(P), 1)) if col.ndim == 1 else col
    if isinstance(wt, str): q = np.zeros((len(P), len(BONES))); q[:, ix(wt)] = 1; wt = q
    part['p'].append(P); part['n'].append(nn); part['c'].append(col); part['uv'].append(np.asarray(uvs, float)); part['w'].append(wt); part['i'].append(I + cnt); cnt += len(P)
def gridfaces(n, m, wrap=False, flip=False):
    I = []
    for a in range(n - 1):
        for c in range(m if wrap else m - 1):
            d = (c + 1) % m; q = [a * m + c, a * m + d, (a + 1) * m + d, (a + 1) * m + c]
            I += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    I = np.array(I); return I[:, ::-1] if flip else I
CLOTH = lambda n: np.tile([.75, .5], (n, 1)) # 絵の右半分は布目
# 目
for s in 'LR':
    e = joint['eye' + s]; th = np.array([0, .16, .19, .30, .36, .50, .56, .8, 1.1, 1.5, 2.0]); ph = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    PP = np.array([e + er * .985 * np.array([np.sin(t) * np.cos(q), np.sin(t) * np.sin(q), np.cos(t)]) for t in th for q in ph])
    cc = {0: 0x050303, .16: 0x050303, .19: 0x2a140b, .30: 0x4a2817, .36: 0x3a1d10, .50: 0x1a0d08, .56: 0xd9cdc2}
    col = np.array([srgb(cc.get(t, 0xe2d6cb if t < 1 else 0xc99a8c)) for t in th for q in ph])
    emit(PP, gridfaces(len(th), 20, True, True), col, np.tile([.75, .02], (len(PP), 1)), 'eye' + s, nrm(PP - e))
# 髪：頭皮を持ち上げた殻。後ろ頭の髷の根もとへ向けて梳く
hv = V.copy(); hh = hairline(V); root = np.array([0, V[bid][:, 1].max() - .020, hd[2] - .075]); hmask = (V[:, 1] > hd[1] - .03) & (w[:, ix('head')] + w[:, ix('neck')] > .8)
sel = np.array([f for f in F if hmask[f].all() and (hh[f] > -.016).any() and not (np.abs(V[f, 0]) > .094).any()])
# 細分して、櫛目を彫る
def subdiv(P, I):
    e = {}; P = list(P); out = []
    def mid(a, b):
        kk = (min(a, b), max(a, b))
        if kk not in e: e[kk] = len(P); P.append((P[a] + P[b]) / 2)
        return e[kk]
    for a, b, c in I: x_, y_, z_ = mid(a, b), mid(b, c), mid(c, a); out += [[a, x_, z_], [x_, b, y_], [z_, y_, c], [x_, y_, z_]]
    return np.array(P), np.array(out)
used = np.unique(sel); m = -np.ones(len(V), int); m[used] = np.arange(len(used)); Q, I = subdiv(V[used], m[sel]); Nh, _ = subdiv(N[used], m[sel]); Nh = nrm(Nh); k = hairline(Q); f_ = Q[:, 2] - hd[2]
side = ss(.05, .09, np.abs(Q[:, 0])) * ss(-.09, -.02, f_) * ss(.07, .02, f_) * ss(.0, .03, k) * ss(.11, .05, k)
nape = ss(-.03, -.08, f_) * ss(.0, .03, k + .0) * ss(.10, .03, k)
th = -.007 + .008 * ss(-.012, .002, k) + .013 * ss(-.002, .026, k) + .006 * side + .018 * nape
Q = Q + Nh * th[:, None] + np.outer(nape, [0, -.012, -.010])
d = Q - root; axis = nrm(np.array([0, .72, -.70])); e1 = np.array([1., 0, 0]); e2 = np.cross(axis, e1); az = np.abs(np.arctan2(d @ e1, d @ e2)) / np.pi; ds = np.linalg.norm(d, axis=1)
nq = normals(Q, I); Q += nq * (.0011 * np.sin(az * 150) * ss(.02, .06, ds))[:, None]
HAIR = srgb(0x1b1718)
emit(Q, I, HAIR, np.c_[az * .48 + .01, np.clip(ds / .3, 0, 1) * .9 + .05], 'head')
def tube(path, rx, ry, col, wt, seg=20, uvh=True, up=(1, 0, 0)):
    path = np.array(path, float); t = nrm(np.gradient(path, axis=0)); a = nrm(np.tile(up, (len(path), 1)) - (t @ np.array(up))[:, None] * t); b2 = np.cross(t, a)
    q = np.linspace(0, 2 * np.pi, seg, endpoint=False); PP = np.array([path[i] + a[i] * rx[i] * np.cos(u) + b2[i] * ry[i] * np.sin(u) for i in range(len(path)) for u in q])
    U = np.array([[(.5 - abs(j / seg - .5)) * .9 + .02 if uvh else .75, i / len(path)] for i in range(len(path)) for j in range(seg)]); emit(PP, gridfaces(len(path), seg, True), col, U, wt)
top = V[bid][:, 1].max(); zc = hd[2]
from scipy.interpolate import CubicSpline
u = np.linspace(0, 1, 18); cs = CubicSpline([0, .18, .38, .6, .82, 1], np.array([[0, top - .022, zc - .070], [0, top + .018, zc - .082], [0, top + .043, zc - .058], [0, top + .040, zc - .012], [0, top + .026, zc + .034], [0, top + .021, zc + .058]]))
rx = np.interp(u, [0, .12, .22, .5, .85, .97, 1], [.030, .021, .017, .021, .029, .031, .004]); ry = np.interp(u, [0, .12, .22, .5, .85, .97, 1], [.026, .019, .016, .014, .010, .009, .002])
tube(cs(u), rx, ry, HAIR, 'head')
c0 = cs(np.linspace(.12, .27, 6)); tube(c0, np.array([.0195, .0225, .022, .021, .0205, .017]), np.array([.018, .021, .0205, .0195, .019, .016]), srgb(0xeee6d6), 'head', uvh=False)

# まわし
tor = [ix(n) for n in ('hips', 'waist', 'chest', 'belly', 'thL', 'thR')]
bodyT = trimesh.Trimesh(V, F[(w[:, tor].sum(1) > .75)[F].all(1)], process=False); RT = RayMeshIntersector(bodyT)
cz = -.01; na = 96; an = np.linspace(0, 2 * np.pi, na, endpoint=False); nb = 22
def radius(h): # 高さは前ほど低い（腹の下を通る）
    D = np.c_[np.sin(an), np.zeros(na), np.cos(an)]; yy = h - .055 * ss(-.2, 1, np.cos(an)); O = np.c_[np.zeros(na), yy, np.full(na, cz)] + D * 1.0
    loc, ray, _ = RT.intersects_location(O, -D, multiple_hits=False); r = np.full(na, .2); r[ray] = np.hypot(loc[:, 0], loc[:, 2] - cz)
    pts = np.c_[np.sin(an) * r, np.cos(an) * r]; out = np.array([np.max(pts @ [np.sin(q), np.cos(q)] * 1.0 / np.maximum(1, 1)) if 0 else np.max((pts @ np.array([np.sin(q), np.cos(q)]))[np.cos(an - q) > .85]) for q in an]) # くぼみを渡す
    return gaussian_filter(out, 2, mode='wrap'), yy
hs = np.linspace(.885, 1.035, nb); rows = []; vv = []
for i, h in enumerate(hs):
    r, yy = radius(h); t = i / (nb - 1); fold = .0045 * np.abs(np.sin(t * np.pi * 4)) ** .5
    lip = .030 * np.sqrt(np.clip(1 - (2 * t - 1) ** 6, 0, 1)) - .010; r = r + lip + fold
    rows.append(np.c_[np.sin(an) * r, yy, np.cos(an) * r + cz])
BW = srgb(0xffffff)
shade = np.array([.62 + .38 * np.abs(np.sin(i / (nb - 1) * np.pi * 4)) ** .5 for i in range(nb) for _ in an])
belt = np.concatenate(rows); emit(belt, gridfaces(nb, na, True, True)[:, ::-1], np.outer(shade, BW), np.c_[np.tile(an / (2 * np.pi), nb) * .44 + .53, np.repeat(np.linspace(0, 1, nb), na)], 'hips')
beltr = np.array(rows) # [nb,na,3]
# 縦の布：前の帯の内から股をくぐり、後ろの結び目へ
FR = beltr[:, 0]; BK = beltr[:, na // 2]
bodyA = trimesh.Trimesh(V, F[(w[:, tor].sum(1) > .5)[F].all(1)], process=False); RA = RayMeshIntersector(bodyA); cc = np.array([0, .975, -.01])
def rim(phi): # 体の真ん中の断面を、前から股の下を通って後ろまで
    D = np.array([0, -np.sin(phi), np.cos(phi)]); rr = []
    for xx in (-.022, 0, .022):
        loc, _, _ = RA.intersects_location([cc + [xx, 0, 0] + D], [-D], multiple_hits=False); rr.append(np.linalg.norm(loc[0] - cc - [xx, 0, 0]) if len(loc) else .17)
    return np.mean(rr)
ph = np.linspace(.42, np.pi - .30, 26); rr = gaussian_filter(np.array([rim(q) for q in ph]), 1.6) + .008
mid = np.array([cc + (r_ * np.array([0, -np.sin(q), np.cos(q)])) for q, r_ in zip(ph, rr)])
pts = np.concatenate([[[0, FR[-2, 1] + .004, FR[-2, 2] + .006], [0, FR[8, 1], FR[8, 2] + .010], [0, FR[1, 1], FR[1, 2] + .004]], mid[mid[:, 1] < min(FR[0, 1], BK[0, 1]) - .015], [[0, BK[2, 1], BK[2, 2] - .008], [0, BK[10, 1], BK[10, 2] - .012], [0, BK[-1, 1] + .010, BK[-1, 2] - .008]]])
L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; ns = 52; u = np.linspace(0, 1, ns); pa = np.array([np.interp(u, L_ / L_[-1], pts[:, i]) for i in range(3)]).T; pa = gaussian_filter(pa, (1.1, 0), mode='nearest')
wd = np.interp(u, [0, .18, .32, .5, .62, .8, 1], [.085, .088, .082, .045, .032, .036, .040]); tn = nrm(np.gradient(pa, axis=0)); out = np.cross(tn, [1., 0, 0]); out = -out if out[0, 2] < 0 else out
seg = 24; PP = []; sh = []
for i in range(ns):
    for q in np.linspace(0, 2 * np.pi, seg, endpoint=False):
        c, s_ = np.cos(q), np.sin(q); xx = np.sign(c) * abs(c) ** .6 * wd[i]; fold = .0035 * np.sin(xx / wd[i] * 7.5) * (s_ > 0); PP.append(pa[i] + [xx, 0, 0] + out[i] * (.015 * np.sign(s_) * abs(s_) ** .5 + fold)); sh.append(.8 + .2 * np.sin(xx / wd[i] * 7.5 + .6))
emit(PP, gridfaces(ns, seg, True), np.outer(sh, BW), np.array([[.53 + .44 * j / seg, i / ns * 2] for i in range(ns) for j in range(seg)]), 'hips')
# 後ろの結び目
bk = BK[nb // 2]
kn = lambda a, c, r1, r2, col=.9: tube(np.linspace(a, c, 9) + np.outer(np.sin(np.linspace(0, np.pi, 9)), [0, 0, -.022]), np.interp(np.linspace(0, 1, 9), [0, .12, .5, .88, 1], [r1 * .3, r1, r1 * .92, r1, r1 * .3]), np.interp(np.linspace(0, 1, 9), [0, .12, .5, .88, 1], [r2 * .3, r2, r2, r2, r2 * .3]), BW * col, 'hips', uvh=False, up=(0, 1, 0) if abs(a[0] - c[0]) > .02 else (1, 0, 0))
kn(bk + [-.085, .052, -.012], bk + [.085, .052, -.012], .034, .026); kn(bk + [0, .098, -.018], bk + [0, -.045, -.018], .042, .026, .8)
# さがり（前に垂らす、奇数本のひも）。色を分けるため、頂点色の印を負にしておく
fr = FR[2]
for i in range(-8, 9):
    a = i * .0185; j = int(round(np.arcsin(np.clip(a / .24, -1, 1)) / (2 * np.pi) * na)) % na; p0 = beltr[2, j] + [0, .03, .006]
    q = np.linspace(0, 1, 6); path = p0 + np.outer(q, [i * .003, -.265 + abs(i) * .003, .012 + .0]) + np.outer(np.sin(q * np.pi), [0, 0, .006]); tube(path, np.full(6, .0052), np.full(6, .0052), -BW, 'hips', seg=7, uvh=False, up=(1, 0, 0))

q = {k: np.concatenate(v) for k, v in part.items()}

def top4(w):
    o = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, o, 1); v /= v.sum(1, keepdims=True); r = np.round(v * 255).astype(int); r[:, 0] += 255 - r.sum(1); return o.astype(np.uint8), r.astype(np.uint8)
# 通信で縮みやすい並べ方：点を使う順に並べ替え、となりとの差をとり、上位と下位のバイトを分ける
def reorder(I, *arrs):
    I = np.asarray(I).reshape(-1); u, first, inv_ = np.unique(I, return_index=True, return_inverse=True); rank = np.empty(len(u), int); rank[np.argsort(first)] = np.arange(len(u))
    old = u[np.argsort(first)]; return rank[inv_.reshape(-1)], old
buf = bytearray(); head_ = {}
def put(k, a, c, index=False):
    a = np.asarray(a).astype(np.int64)
    if index: # これまでに出た最大の番号+1 からの差
        a = a.reshape(-1); top = np.r_[0, np.maximum.accumulate(a)[:-1] + 1]; d = top - a
    else:
        a = a.reshape(-1, c); d = np.diff(a, axis=0, prepend=np.zeros((1, c), int)).T.reshape(-1)
    z = np.where(d >= 0, d * 2, -d * 2 - 1); two = bool(z.max() > 255); assert z.max() < 65536
    head_[k] = [len(buf), len(z), 1 if index else c, int(two), int(index)]; buf.extend((z & 255).astype(np.uint8).tobytes())
    if two: buf.extend((z >> 8).astype(np.uint8).tobytes())
KP = 5000; pq = lambda P: np.round((P - [0, .95, 0]) * KP); n8 = lambda n: np.round(np.clip(n, -1, 1) * 63); uq = lambda u: np.round(np.clip(u, 0, 1) * 8191)
I1, old = reorder(inv); vi = key[old, 0]; ji, wi = top4(w[vi])
put('p', pq(V[vi]), 3); put('n', n8(N[vi]), 3); put('uv', uq(VT[key[old, 1]]), 2); put('j', ji, 4); put('w', wi, 4); put('i', I1, 1, True)
dm = np.nonzero(np.linalg.norm(fist[vi] - V[vi], axis=1) > 3e-4)[0]; put('fi', dm, 1); put('fp', pq(fist[vi][dm]), 3); put('fn', n8(Nf[vi][dm]), 3)
I2, o2 = reorder(q['i']); jq, wq = top4(q['w'][o2]); put('p2', pq(q['p'][o2]), 3); put('n2', n8(q['n'][o2]), 3); put('c2', np.round(np.clip(q['c'][o2], -1, 1) * 127), 3); put('uv2', uq(q['uv'][o2] % 1.0001), 2); put('j2', jq, 4); put('w2', wq, 4); put('i2', I2, 1, True)
meta = dict(bones=BONES, joint={k: np.round(v, 5).tolist() for k, v in joint.items()}, tip={s: np.round(B[f'finger3-1.{s}']['head'], 5).tolist() for s in 'LR'},
            hand={s: dict(f=np.round(h['f'], 4).tolist(), palm=np.round(h['palm'], 4).tolist(), len=round(h['len'], 4)) for s, h in HAND.items()}, armStart=armStart, data=head_)
j = json.dumps(meta).encode(); j += b' ' * (-len(j) % 4)
os.makedirs(f'{ROOT}/models', exist_ok=True)
open(f'{ROOT}/models/rikishi.bin', 'wb').write(np.uint32(len(j)).tobytes() + j + bytes(buf))
import gzip; print('gz', len(gzip.compress(bytes(buf), 9)), 'verts', len(vi), cnt, 'tris', len(T), len(q['i']), 'bytes', len(buf), {k: np.round(v, 3).tolist() for k, v in joint.items() if k[-1] != 'R'}, HAND['L'], 'er', er)
if len(sys.argv) > 1:
    from preview import render
    AP = np.concatenate([V, q['p']]); AF = np.concatenate([F, q['i'] + len(V)])
    uvi = np.zeros((len(V), 2)); uvi[key[:, 0]] = VT[key[:, 1]]; cv = img[np.clip(((1 - uvi[:, 1]) * S).astype(int), 0, S - 1), np.clip((uvi[:, 0] * S).astype(int), 0, S - 1)]
    AC = np.concatenate([cv, np.abs(q['c']) * np.where(q['w'][:, [ix('hips')]] > .5, [[.65, .15, .1]], [[1, 1, 1]])])
    render(AP, AF, [(0, 0), (.8, 0), (1.57, 0), (3.14, 0)], sys.argv[1] + '/body.png', col=AC)
    render(AP, AF, [(0, 0), (.7, .1), (1.57, 0), (3.14, .3)], sys.argv[1] + '/face.png', center=hd + [0, .09, 0], span=.42, size=(420, 420), col=AC)
    AP[:len(V)] = fist; render(AP, AF, [(0, 0), (.9, 0), (1.57, 0), (-1.57, 0)], sys.argv[1] + '/hand.png', center=joint['handL'] + HAND['L']['f'] * .06, span=.3, size=(420, 420), col=AC)
    a, b_, c = (Image.open(f'{sys.argv[1]}/{n}.png') for n in ('body', 'face', 'hand')); I_ = Image.new('RGB', (1680, 1600)); I_.paste(a, (0, 0)); I_.paste(b_, (0, 760)); I_.paste(c, (0, 1180)); I_.save(sys.argv[1] + '/../A.png')
