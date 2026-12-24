import sys, numpy as np, trimesh
from PIL import Image
def render(V, F, views, path, size=(420, 760), col=None, center=None, span=2.0):
    m = trimesh.Trimesh(V, F, process=False); n = m.vertex_normals; ims = []
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    R = RayMeshIntersector(m); w, h = size
    c = np.array(center if center is not None else [0, (V[:,1].max())/2, 0])
    for yaw, pit in views:
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pit), np.sin(pit)
        d = np.array([-sy*cp, -sp, -cy*cp]); r = np.array([cy, 0, -sy]); u = np.cross(r, d); u = u if u[1] > 0 else -u
        X, Y = np.meshgrid((np.arange(w)-w/2)/h*span, (h/2-np.arange(h))/h*span)
        O = c - d*5 + X[...,None]*r + Y[...,None]*u; O = O.reshape(-1,3); D = np.tile(d, (len(O),1))
        t = R.intersects_first(O, D); im = np.zeros((len(O),3)); ok = t >= 0
        p = trimesh.triangles.points_to_barycentric(V[F[t[ok]]], trimesh.intersections.planes_lines(V[F[t[ok],0]], m.face_normals[t[ok]], O[ok], D[ok])[0] if 0 else O[ok] + D[ok]*(np.einsum('ij,ij->i', V[F[t[ok],0]]-O[ok], m.face_normals[t[ok]])/np.einsum('ij,ij->i', D[ok], m.face_normals[t[ok]]))[:,None])
        N = np.einsum('ij,ijk->ik', p, n[F[t[ok]]]); N /= np.linalg.norm(N,axis=1)[:,None]
        L = np.array([.4,.75,.5]); L = L/np.linalg.norm(L); L = r*.5 + u*.7 - d*.5; L/=np.linalg.norm(L)
        sh = .18 + .82*np.clip(N@L, 0, 1)
        base = np.array([.85,.66,.52]) if col is None else np.einsum('ij,ijk->ik', p, col[F[t[ok]]])
        im[ok] = sh[:,None]*base; ims.append((np.clip(im,0,1)**.8*255).astype(np.uint8).reshape(h,w,3))
    Image.fromarray(np.concatenate(ims,1)).save(path)
if __name__ == '__main__':
    from body_shape import *
    V, VT, G = build(); T = tris(G['body'])[:,:,0]
    render(V, T, [(0,0),(.8,0),(1.57,0),(3.14,0)], sys.argv[1]+'/body.png')
    b = skeleton(V); h = b['head']['head']; print(h, b['upperarm01.L'], b['lowerarm01.L'], b['wrist.L'], b['upperleg01.L'], b['lowerleg01.L'], b['foot.L'])
    render(V, T, [(0,0),(.7,.1),(1.57,0)], sys.argv[1]+'/face.png', center=h+[0,.07,0], span=.42, size=(560,560))
