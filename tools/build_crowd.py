"""観客の一覧画像（crowd.webp）を作る。MakeHuman（CC0）の人体に髪と服を着せ、4つの姿勢で描く。
横：12人　縦：見守る / 身を乗り出す / 立って拍手（開く） / 立って拍手（閉じる・腕を上げる）"""
import json, os, sys, numpy as np, trimesh
from collections import defaultdict
from scipy.spatial import cKDTree
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector
from body_shape import DATA, build, tris, skeleton
CW, CH, SS = 128, 192, 3          # 1人分の大きさと、なめらかさ
SPAN, BASE = 1.66, .36            # 画像の縦が何メートル分か、下端の高さ（すねから下は前の席に隠れる）
OUT = os.path.join(os.path.dirname(__file__), '..', 'img'); os.makedirs(OUT, exist_ok=True)
W = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']
nrm = lambda v: np.array(v, float) / np.linalg.norm(v)
def rot_ab(a, b):
    a, b = nrm(a), nrm(b); v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c + 1e-9)
def rx(t): c, s = np.cos(t), np.sin(t); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(t): c, s = np.cos(t), np.sin(t); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

def pose(V, B, p):
    """p: spine/head の前傾、手足の向き（左右対称は x を反転）。骨ごとの回転を決めて、皮膚を動かす"""
    M = {}
    def solve(b):
        if b in M: return M[b]
        d = B[b]; par = d['parent']; R, T = solve(par) if par and par in B else (np.eye(3), np.zeros(3))
        s = b[-1]; side = 1 if s == 'L' else -1; r = None
        if b == 'root': r = rx(p.get('hip', 0))
        elif b in ('spine04', 'spine03', 'spine02'): r = rx(p.get('spine', 0) / 3) @ R
        elif b in ('neck01', 'head'): r = R @ ry(p.get('turn', 0) / 2) @ rx(p.get('head', 0) / 2)
        elif b == 'jaw': r = R @ rx(p.get('jaw', 0))
        for key, names in (('ua', ('upperarm01', 'upperarm02')), ('fa', ('lowerarm01', 'lowerarm02')), ('th', ('upperleg01', 'upperleg02')), ('sh', ('lowerleg01', 'lowerleg02'))):
            if b[:-2] in names:
                e = {'ua': 'lowerarm01', 'fa': 'wrist', 'th': 'lowerleg01', 'sh': 'foot'}[key]
                v = p[key + s] if key + s in p else p[key]
                r = rot_ab(B[e + '.' + s]['head'] - B[names[0] + '.' + s]['head'], np.array(v) * [side, 1, 1])
        if r is None: r = R
        h = d['head']; M[b] = (r, (R @ h + T) - r @ h); return M[b]
    out, tot = np.zeros_like(V), np.zeros(len(V))
    for b, w in W.items():
        R, T = solve(b); a = np.array(w); i = a[:, 0].astype(int); k = a[:, 1]
        out[i] += (V[i] @ R.T + T) * k[:, None]; tot[i] += k
    ok = tot > 1e-6; out[ok] /= tot[ok, None]; out[~ok] = V[~ok]
    return out, M

def hue(h): return (np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255) ** 2.2
# 性別, 年齢, 体重, 背, 髪型, 髪色, 上着, 襟元の色, 下, 肌, 袖(1=長袖)
PEOPLE = [
    ('m', 'young', 'average', 1.72, 'short', '17120f', '2c3b57', 'e8e6e0', '23252b', 'd9a982', 1),
    ('f', 'young', 'average', 1.60, 'long', '2a1a12', 'b9545a', 'f3e6df', '3a3540', 'e6bd9b', 1),
    ('m', 'old', 'average', 1.65, 'bald', 'b9b6b0', '6b6f63', 'd8d2c4', '3d3a34', 'cf9f7a', 1),
    ('f', 'old', 'max', 1.54, 'bob', '8d8783', '7a5a86', 'eadfe6', '2f2b36', 'dcb08d', 1),
    ('m', 'young', 'max', 1.75, 'short', '1b1410', 'a9a79f', 'a9a79f', '2b3444', 'd2a077', 0),
    ('f', 'young', 'min', 1.63, 'bun', '1a1210', '3f7a72', 'f5efe2', '2c2c30', 'eac4a4', 1),
    ('m', 'old', 'max', 1.68, 'thin', '77716b', '3a3f4d', 'c9c4b8', '262626', 'c99670', 1),
    ('m', 'child', 'average', 1.28, 'short', '1d1511', 'a8602c', 'a8602c', '33415c', 'e3b692', 0),
    ('f', 'young', 'average', 1.58, 'bob', '3a2418', 'd9cdb4', 'fbf7ee', '5a4a42', 'e4b896', 1),
    ('m', 'young', 'min', 1.76, 'mid', '120e0c', '7c2f2c', '1e1c1c', '24262e', 'd6a680', 1),
    ('f', 'old', 'average', 1.52, 'bun', '6a625e', '4f6b86', 'efeae2', '34303a', 'd8ad8b', 1),
    ('m', 'old', 'min', 1.66, 'short', '4a4542', '8c7a55', 'efe9dc', '312d29', 'cc9b75', 1),
]
POSES = [
    dict(spine=.12, head=.08, th=(.16, -.12, 1), sh=(.02, -1, -.1), ua=(.12, -1, .22), fa=(-.42, -.42, .8)),
    dict(spine=.5, head=-.28, jaw=.22, th=(.24, -.1, 1), sh=(.02, -1, -.18), ua=(.3, -.85, .55), fa=(-.25, -.55, .8)),
    dict(spine=.02, head=-.05, jaw=.3, th=(.05, -1, .02), sh=(.02, -1, -.03), ua=(.38, -.75, .5), fa=(-.05, .62, .78)),
    dict(spine=.06, head=-.1, jaw=.34, th=(.05, -1, .02), sh=(.02, -1, -.03), ua=(.24, -.78, .55), fa=(-.55, .6, .7)),
]
ARMS_UP = dict(ua=(.42, .75, .25), fa=(.1, 1, .12))   # 腕を突き上げる人
SEAT = .46

def person(i):
    sex, age, wt, hgt, hair, hc, top, neck, low, skin, sleeve = PEOPLE[i]
    g = 'male' if sex == 'm' else 'female'; rng = np.random.default_rng(i)
    mw = {'average': 'averageweight', 'max': 'maxweight', 'min': 'minweight'}[wt]
    r = [(f'macrodetails/universal-{g}-{age}-averagemuscle-{mw}', .8), (f'macrodetails/universal-{g}-{age}-averagemuscle-averageweight', .2), (f'macrodetails/asian-{g}-{age}', 1)]
    if wt == 'max': r.append(('stomach/stomach-pregnant-incr', .3))
    V, _, G = build(r, hgt); B = skeleton(V); F = tris(G['body'])[:, :, 0]
    n = trimesh.Trimesh(V, F, process=False).vertex_normals
    dom = np.full(len(V), '', object); best = np.zeros(len(V)); hw = np.zeros(len(V))
    for b, w in W.items():
        for a, k in w:
            if k > best[int(a)]: best[int(a)] = k; dom[int(a)] = b
            if b.startswith(('head', 'jaw', 'special', 'oculi', 'orbic', 'levator', 'temporalis', 'risorius', 'oris')): hw[int(a)] += k
    H, top_y = B['head']['head'], V[F.ravel(), 1].max(); hs = top_y - H[1]
    C = np.tile(hue(skin), (len(V), 1)); O = np.zeros(len(V)); cloth = np.zeros(len(V))
    q = (V - H) / hs    # 頭の大きさで割った座標
    face = q[:, 2]
    shl = np.array([d.startswith(('spine', 'breast', 'clavicle', 'shoulder', 'root', 'pelvis')) for d in dom])
    up = np.array([d.startswith('upperarm') for d in dom]); lo = np.array([d.startswith('lowerarm') for d in dom])
    leg = np.array([d.startswith(('upperleg', 'lowerleg', 'pelvis', 'root')) for d in dom]); foot = np.array([d.startswith(('foot', 'toe')) for d in dom])
    waist = B['spine05']['head'][1] - .02
    collar = B['neck01']['head'][1] + .015
    hem = B['upperleg01.L']['head'][1] - .03 + .012 * np.sin(V[:, 0] * 30)
    shirt = ((shl | leg | up | (lo & bool(sleeve))) & (V[:, 1] > hem) & (V[:, 1] < collar + .02 * (V[:, 2] < H[2])))
    if not sleeve: shirt &= ~(up & (np.abs(V[:, 0]) > np.abs(B['lowerarm01.L']['head'][0]) * .88))
    pants = (leg | ((np.abs(V[:, 0]) < .2) & (V[:, 1] < waist))) & ~shirt
    C[pants] = hue(low); O[pants] = .018; cloth[pants] = 1
    C[shirt] = hue(top); O[shirt] = .02 + .008 * rng.random(); cloth[shirt] = 1
    vee = shirt & (V[:, 2] > H[2]) & (np.abs(V[:, 0]) < .035 + (V[:, 1] - collar + .13) * .35) & (V[:, 1] > collar - .13)
    C[vee] = hue(neck); O[vee] = .012
    C[foot] = hue('1c1a1a'); O[foot] = .01
    # 髪：頭の皮膚をふくらませる
    head = hw > .5
    line = {'bald': 9, 'thin': .78, 'short': .74, 'mid': .70, 'bob': .70, 'long': .72, 'bun': .75}[hair]
    ear = np.abs(q[:, 0]); back = q[:, 2] < .28
    hh = head & ((q[:, 1] > line + .02 * np.sin(q[:, 0] * 40)) | (back & (q[:, 1] > {'bob': -.02, 'long': -.1, 'mid': .1, 'bald': .28}.get(hair, .2)) & ((ear > (.5 if hair in ('bob', 'long', 'mid') else .0)) | (q[:, 2] < .1))))
    if hair == 'bald': hh &= (q[:, 1] < .62)
    if hair in ('bob', 'long'): hh |= head & (q[:, 2] < .36) & (ear > .36) & (q[:, 1] > .02)
    C[hh] = hue(hc) * (.75 + .5 * rng.random((hh.sum(), 1))); O[hh] = {'bald': .003, 'thin': .006, 'short': .014, 'mid': .026, 'bob': .034, 'long': .03, 'bun': .016}[hair]
    # 顔：眉、唇、ほお
    eyes = [np.unique(np.array([[c[0] for c in f] for f in G[f'helper-{s}-eye']]).ravel()) for s in 'lr']
    for e in eyes:
        c = (V[e].mean(0) - H) / hs; d = q - c
        C[head & (np.abs(d[:, 0]) < .13) & (d[:, 1] > .085) & (d[:, 1] < .135) & (face > .3)] = hue(hc) * .8 + .02
        C[head & (np.abs(d[:, 0]) < .1) & (np.abs(d[:, 1]) < .045) & (face > .3)] *= .62
    lips = np.array([d.startswith(('oris', 'orbicularis03')) for d in dom]) & (face > .4)
    mouth = np.abs(q[:, 1] - (V[[k for k in range(len(V)) if dom[k].startswith('oris')], 1].mean() - H[1]) / hs) < .05
    C[lips & mouth & (np.abs(q[:, 0]) < .14)] = hue(skin) * [.86, .52, .5]
    P = V + n * O[:, None]
    if cloth.any(): # 服のしわ
        ph = rng.uniform(0, 6, 4); w = np.sin(V[:, 1] * 55 + np.sin(V[:, 0] * 23 + ph[0]) * 2 + ph[1]) * np.sin(V[:, 0] * 31 + V[:, 2] * 27 + ph[2])
        P += n * (cloth * w * .006)[:, None]
    parts = [(P, F, C)]
    Fe = np.concatenate([tris(G[f'helper-{s}-eye'])[:, :, 0] for s in 'lr']); Ce = np.tile(hue('e9e4dc'), (len(V), 1))
    for e in eyes:
        c = V[e].mean(0); r0 = np.linalg.norm(V[e] - c, axis=1).max(); Ce[e[(np.hypot(*(V[e] - c)[:, :2].T) < r0 * .56) & (V[e, 2] > c[2])]] = hue('120b08')
    extra = []
    if hair == 'bun': extra.append(H + np.array([0, .82, .02]) * hs)
    hairf = None
    if hair in ('long', 'bob'):
        hf = tris(G['helper-hair'])[:, :, 0]; hf = hf[(q[hf, 1].min(1) > (-1.5 if hair == 'long' else -.12))]
        m = q[hf].mean(1); hf = hf[~((np.abs(m[:, 0]) < .47) & (m[:, 2] > .3) & (m[:, 1] < .76))]; hairf = hf
        for v in np.unique(hf): C[v] = hue(hc) * (.88 + .24 * rng.random())
    return dict(hairf=hairf, V=V, P=P, F=F, C=C, Fe=Fe, Ce=Ce, B=B, bun=extra, hc=hue(hc), H=H, hs=hs, up=i in (4, 7, 9))

def draw(o, k):
    p = dict(POSES[k])
    if k >= 2 and o['up']: p.update(ARMS_UP if k == 3 else dict(ARMS_UP, ua=(.6, .5, .3), fa=(.25, 1, .1)))
    V, M = pose(o['V'], o['B'], p)
    # 服と髪のふくらみは、元の形との差を同じ骨で回して乗せる
    P, _ = pose(o['P'], o['B'], p)
    F = np.concatenate([o['F'], o['Fe'] + len(P)]); X = np.concatenate([P, V]); C = np.concatenate([o['C'], o['Ce']])
    if o['hairf'] is not None: # 長い髪は頭と一緒に動かす
        R, T = M['head']; F = np.concatenate([F, o['hairf'] + len(X)]); X = np.concatenate([X, o['V'] @ R.T + T]); C = np.concatenate([C, o['C']])
    for b in o['bun']:
        s = trimesh.creation.icosphere(2, .052); R, T = M['head']; F = np.concatenate([F, s.faces + len(X)]); X = np.concatenate([X, s.vertices * [1, .85, 1] + R @ b + T]); C = np.concatenate([C, np.tile(o['hc'], (len(s.vertices), 1))])
    if k < 2: X = X - [0, o['B']['upperleg01.L']['head'][1] - SEAT, 0]     # 座る
    m = trimesh.Trimesh(X, F, process=False); N = m.vertex_normals; R = RayMeshIntersector(m)
    w, h = CW * SS, CH * SS; px = SPAN / h
    gx, gy = np.meshgrid((np.arange(w) + .5 - w / 2) * px, BASE + SPAN - (np.arange(h) + .5) * px)
    D = nrm([0, -.1, -1]); org = np.stack([gx, gy, np.full_like(gx, 0)], -1).reshape(-1, 3) - D * 4
    t = R.intersects_first(org, np.tile(D, (len(org), 1))); ok = t >= 0; f = F[t[ok]]; fn = m.face_normals[t[ok]]
    hit = org[ok] + D * (np.einsum('ij,ij->i', X[f[:, 0]] - org[ok], fn) / (fn @ D))[:, None]
    bc = np.clip(trimesh.triangles.points_to_barycentric(X[f], hit), 0, 1); bc /= bc.sum(1, keepdims=True)
    n = np.einsum('ij,ijk->ik', bc, N[f]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; c = np.einsum('ij,ijk->ik', bc, C[f])
    p0 = hit + fn * .004
    def lit(d, col, soft=.15):
        d = nrm(d); sh = R.intersects_any(p0, np.tile(d, (len(p0), 1))); return np.clip((n @ d + soft) / (1 + soft), 0, 1)[:, None] * (1 - .85 * sh)[:, None] * np.array(col)
    rng = np.random.default_rng(3); ao = np.zeros(len(p0))
    for _ in range(10):
        d = nrm(rng.normal(size=3) + [0, .5, .5]); ao += ~R.intersects_any(p0, np.tile(d, (len(p0), 1)))
    # 土俵からの照り返し（前）、天井の明かり（上）、うしろのふちどり
    L = lit([.15, .45, 1], [1.0, .84, .66]) * .95 + lit([-.5, 1, -.35], [.55, .62, .8]) * .8 + (.12 + .4 * ao / 10)[:, None] * [.5, .42, .38]
    im = np.zeros((w * h, 4)); im[ok, :3] = c * L * (.45 + .55 * np.clip((hit[:, 1:2] - BASE) / .5, 0, 1)); im[ok, 3] = 1
    im = im.reshape(h, w, 4).reshape(CH, SS, CW, SS, 4).mean((1, 3)); a = im[..., 3:]
    rgb = np.where(a > 0, im[..., :3] / np.maximum(a, 1e-6), 0); rgb = np.clip(rgb * 1.5 / (1 + rgb * .5), 0, 1) ** (1 / 2.2)
    return np.concatenate([rgb, a], -1)

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    global job
    def job(i): o = person(i); return [draw(o, k) for k in range(4)]
    import multiprocessing as mp
    with mp.get_context('fork').Pool(4) as pool: cols = pool.map(job, range(len(PEOPLE)))
    A = np.concatenate([np.concatenate([cols[i][k] for i in range(len(PEOPLE))], 1) for k in range(4)], 0)
    # 縁がにじまないよう、透明な所へ色を広げる
    a = A[..., 3]; idx = cKDTree(np.argwhere(a > .5)).query(np.argwhere(a <= .5), distance_upper_bound=6)
    src = np.argwhere(a > .5); dst = np.argwhere(a <= .5); good = np.isfinite(idx[0]); A[tuple(dst[good].T) + (slice(0, 3),)] = A[tuple(src[idx[1][good]].T) + (slice(0, 3),)]
    im = Image.fromarray((A * 255).astype(np.uint8)); im.save(f'{OUT}/crowd.webp', quality=82, alpha_quality=80, exact=True)
    if len(sys.argv) > 1: bg = Image.new('RGBA', im.size, (60, 50, 48, 255)); bg.alpha_composite(im); bg.convert('RGB').save(sys.argv[1])
