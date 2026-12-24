"""MakeHuman（CC0）の人体データから、力士体型の形を組み立てる。"""
import json, os, re
import numpy as np

DATA = os.environ.get('MH_DATA', '/home/user/makehumancommunity/makehuman/makehuman/data')

def load_base():
    V, VT, groups, cur = [], [], {}, None
    for line in open(f'{DATA}/3dobjs/base.obj'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': cur = groups.setdefault(p[1], [])
        elif p[0] == 'f': cur.append([[int(a) - 1 for a in c.split('/')[:2]] for c in p[1:]])
    return np.array(V), np.array(VT), groups

def target(name):
    d = [[float(x) for x in l.split()] for l in open(f'{DATA}/targets/{name}.target') if l.strip() and l[0] != '#']
    d = np.array(d).reshape(-1, 4) # 標準体型は中身が空
    return d[:, 0].astype(int), d[:, 1:4]

BOTH = lambda s, w: [(s.replace('#', 'l'), w), (s.replace('#', 'r'), w)]
U = 'macrodetails/universal-male-young-'
H = 'macrodetails/height/male-young-maxmuscle-maxweight-'
RIKISHI = [
    (U + 'maxmuscle-maxweight', .62), (U + 'averagemuscle-maxweight', .38),
    ('macrodetails/asian-male-young', 1), (H + 'maxheight', .12),
    ('macrodetails/proportions/male-young-maxmuscle-maxweight-uncommonproportions', .25),
    ('stomach/stomach-pregnant-incr', .5), ('stomach/stomach-tone-decr', .75),
    ('pelvis/pelvis-tone-decr', .4), ('buttocks/buttocks-volume-incr', .7),
    ('torso/torso-scale-depth-incr', .3), ('torso/torso-scale-horiz-incr', .25), ('torso/torso-vshape-decr', .3),
    ('torso/torso-muscle-pectoral-incr', .25), ('hip/hip-scale-horiz-incr', .35), ('hip/hip-scale-depth-incr', .25),
    ('neck/neck-scale-horiz-incr', .55), ('neck/neck-scale-depth-incr', .45), ('neck/neck-scale-vert-decr', .5), ('neck/neck-double-incr', .55),
    ('head/head-fat-incr', .8), ('head/head-round', .35), ('head/head-square', .2),
    ('chin/chin-width-incr', .3), ('chin/chin-prominent-decr', .1),
    ('mouth/mouth-angles-down', .3), ('mouth/mouth-scale-horiz-decr', .1),
    ('eyebrows/eyebrows-trans-down', .35), ('eyebrows/eyebrows-angle-down', .45),
    ('nose/nose-width2-incr', .3), ('nose/nose-width3-incr', .35),
    *BOTH('cheek/#-cheek-volume-incr', .55),
    *BOTH('eyes/#-eye-scale-decr', .2), *BOTH('eyes/#-eye-height2-decr', .3),
    *BOTH('armslegs/#-upperleg-fat-incr', .65), *BOTH('armslegs/#-upperleg-scale-horiz-incr', .3), *BOTH('armslegs/#-upperleg-muscle-incr', .5),
    *BOTH('armslegs/#-lowerleg-fat-incr', .5), *BOTH('armslegs/#-lowerleg-muscle-incr', .6),
    *BOTH('armslegs/#-upperarm-fat-incr', .6), *BOTH('armslegs/#-upperarm-muscle-incr', .4), *BOTH('armslegs/#-lowerarm-fat-incr', .4),
    *BOTH('armslegs/#-hand-fingers-diameter-incr', .5), *BOTH('armslegs/#-hand-scale-incr', .15),
]

def build(recipe=RIKISHI, height=1.82):
    V, VT, G = load_base()
    for name, w in recipe:
        i, d = target(name); V[i] += d * w
    body = sorted({c[0] for f in G['body'] for c in f})
    lo, hi = V[body, 1].min(), V[body, 1].max()
    V[:, 1] -= lo
    V *= height / (hi - lo)
    return V, VT, G

def tris(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1): out.append([f[0], f[k], f[k + 1]])
    return np.array(out)  # [n,3,(v,vt)]

def skeleton(V):
    s = json.load(open(f'{DATA}/rigs/default.mhskel'))
    J = {k: V[v].mean(0) for k, v in s['joints'].items()}
    return {b: dict(head=J[d['head']], tail=J[d['tail']], parent=d['parent']) for b, d in s['bones'].items()}
