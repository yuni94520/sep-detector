#!/usr/bin/env python3
"""Bake a skinned, animated glTF animal (.glb) into present/assets/anim_<name>.js.

Output (window.PRESENT_ANIM[name]):
  S samples on the body surface: rest position (int16), 4 joints (uint8), 4 weights (uint8), luminance (uint8)
  F frames of one loop: per-joint 3x4 skin matrices (float32), already normalised so that
  the animal is centred, head toward +x, back toward +y, body length = 1.
present/anim.js skins the samples on the CPU each frame (S x 4 joints) and feeds the particle buffer.

Usage: python3 tools/present_anim.py shark.glb shark Swimming [S=12000] [F=48]
Needs: pip install pygltflib pillow numpy
"""
import sys, io, base64, json, struct
import numpy as np
from pygltflib import GLTF2
from PIL import Image

src, name, anim_name = sys.argv[1], sys.argv[2], sys.argv[3]
S = int(sys.argv[4]) if len(sys.argv) > 4 else 12000
F = int(sys.argv[5]) if len(sys.argv) > 5 else 48
g = GLTF2().load(src)
blob = g.binary_blob()

def acc(i):
    a = g.accessors[i]
    if a.bufferView is None:
        return np.zeros((a.count, {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a.type]))
    bv = g.bufferViews[a.bufferView]
    comp = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a.componentType]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a.type]
    off = (bv.byteOffset or 0) + (a.byteOffset or 0)
    stride = bv.byteStride or np.dtype(comp).itemsize * n
    raw = np.frombuffer(blob, dtype=np.uint8, count=stride * (a.count - 1) + np.dtype(comp).itemsize * n, offset=off)
    out = np.lib.stride_tricks.as_strided(raw, shape=(a.count, np.dtype(comp).itemsize * n), strides=(stride, 1)).copy()
    out = out.view(comp).reshape(a.count, n).astype(np.float64)
    if a.normalized:
        out /= {np.uint8: 255., np.uint16: 65535., np.int8: 127., np.int16: 32767.}[comp]
    return out

def q2m(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

def trs(t, r, s):
    m = np.eye(4); m[:3, :3] = q2m(r) * np.array(s)[None, :]; m[:3, 3] = t; return m

def slerp(a, b, u):
    d = np.dot(a, b)
    if d < 0: b, d = -b, -d
    if d > .9995: q = a + (b - a) * u; return q / np.linalg.norm(q)
    th = np.arccos(d); return (np.sin((1-u)*th)*a + np.sin(u*th)*b) / np.sin(th)

prim = g.meshes[0].primitives[0]; at = prim.attributes
P = acc(at.POSITION); J = acc(at.JOINTS_0).astype(int); W = acc(at.WEIGHTS_0); UV = acc(at.TEXCOORD_0)
I = acc(prim.indices).astype(int).reshape(-1, 3)
skin = g.skins[0]; joints = skin.joints; IBM = acc(skin.inverseBindMatrices).reshape(-1, 4, 4).transpose(0, 2, 1)
parent = {c: i for i, n in enumerate(g.nodes) for c in (n.children or [])}

# texture -> luminance
tex = g.textures[g.materials[prim.material].pbrMetallicRoughness.baseColorTexture.index]
img = g.images[tex.source if tex.source is not None else tex.extensions['EXT_texture_webp']['source']]; bv = g.bufferViews[img.bufferView]
im = Image.open(io.BytesIO(blob[(bv.byteOffset or 0):(bv.byteOffset or 0) + bv.byteLength])).convert("L")
tw, th = im.size; lum_img = np.asarray(im, dtype=np.float64) / 255.

anim = [a for a in g.animations if a.name == anim_name][0]
chan = {}
for c in anim.channels:
    s = anim.samplers[c.sampler]; chan[(c.target.node, c.target.path)] = (acc(s.input)[:, 0], acc(s.output))
T0 = min(v[0][0] for v in chan.values()); T1 = max(v[0][-1] for v in chan.values())

def local(ni, t):
    n = g.nodes[ni]
    if n.matrix: return np.array(n.matrix).reshape(4, 4).T
    tr = np.array(n.translation or [0, 0, 0], float); ro = np.array(n.rotation or [0, 0, 0, 1], float); sc = np.array(n.scale or [1, 1, 1], float)
    for path in ("translation", "rotation", "scale"):
        if (ni, path) not in chan: continue
        ts, vs = chan[(ni, path)]; k = np.clip(np.searchsorted(ts, t) - 1, 0, len(ts) - 2)
        u = 0 if ts[k+1] == ts[k] else np.clip((t - ts[k]) / (ts[k+1] - ts[k]), 0, 1)
        if path == "rotation": ro = slerp(vs[k], vs[k+1], u)
        else:
            v = vs[k] * (1-u) + vs[k+1] * u
            if path == "translation": tr = v
            else: sc = v
    return trs(tr, ro, sc)

def glob(ni, t):
    m = local(ni, t)
    while ni in parent: ni = parent[ni]; m = local(ni, t) @ m
    return m

def skin_mats(t): return np.stack([glob(j, t) @ IBM[i] for i, j in enumerate(joints)])

def skin_pts(M, p, j, w):
    hp = np.concatenate([p, np.ones((len(p), 1))], 1)
    out = np.zeros((len(p), 3))
    for k in range(4): out += w[:, k:k+1] * np.einsum('nij,nj->ni', M[j[:, k]], hp)[:, :3]
    return out

# surface samples, area weighted
rs = np.random.default_rng(7)
a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
area = np.linalg.norm(np.cross(b - a, c - a), axis=1); tri = rs.choice(len(I), S, p=area / area.sum())
r1, r2 = rs.random(S), rs.random(S); su = np.sqrt(r1); bw = np.stack([1-su, su*(1-r2), su*r2], 1)
vid = I[tri]; pos = (P[vid] * bw[:, :, None]).sum(1); uv = (UV[vid] * bw[:, :, None]).sum(1)
# per sample: joints/weights of the nearest of the 3 corners' influences (merge the 3 corners' weights)
jj = np.zeros((S, 4), int); ww = np.zeros((S, 4))
for s in range(S):
    d = {}
    for cnr in range(3):
        for k in range(4):
            jv, wv = J[vid[s, cnr], k], W[vid[s, cnr], k] * bw[s, cnr]
            if wv > 0: d[jv] = d.get(jv, 0) + wv
    top = sorted(d.items(), key=lambda x: -x[1])[:4]; tot = sum(x[1] for x in top) or 1
    for k, (jv, wv) in enumerate(top): jj[s, k] = jv; ww[s, k] = wv / tot
lum = lum_img[np.clip((uv[:, 1] % 1) * th, 0, th-1).astype(int), np.clip((uv[:, 0] % 1) * tw, 0, tw-1).astype(int)]

# frames, then normalise: centre, axes (length -> x, head = less motion end, back = darker side), length 1
mats = [skin_mats(T0 + (T1 - T0) * f / F) for f in range(F)]
frames = np.stack([skin_pts(M, pos, jj, ww) for M in mats])
mean = frames.mean((0, 1)); X = frames.reshape(-1, 3) - mean
ev, evec = np.linalg.eigh(np.cov(X.T)); ax = evec[:, ::-1]           # ax[:,0] long axis
rest = frames.mean(0) - mean; s0 = rest @ ax[:, 0]; motion = frames.std(0).sum(1)
if motion[s0 > 0].mean() > motion[s0 < 0].mean(): ax[:, 0] *= -1  # tail moves more: put head at +x
# the axis the tail sweeps along is lateral (fish bend sideways); the other short axis is up
mv = [((frames - mean) @ ax[:, k]).std(0).mean() for k in (1, 2)]
if mv[0] > mv[1]: ax[:, [1, 2]] = ax[:, [2, 1]]
s1 = rest @ ax[:, 1]; sel = np.abs(s1) > np.percentile(np.abs(s1), 60)
if lum[sel & (s1 > 0)].mean() > lum[sel & (s1 < 0)].mean(): ax[:, 1] *= -1  # dark back up (countershading)
ax[:, 2] = np.cross(ax[:, 0], ax[:, 1])
L = np.ptp(rest @ ax[:, 0])
R = np.eye(4); R[:3, :3] = ax.T / L; R[:3, 3] = -(ax.T @ mean) / L        # world -> normalised
mats_n = np.stack([np.einsum('ij,njk->nik', R, M) for M in mats])     # F x J x 4 x 4
chk = np.stack([skin_pts(M, pos, jj, ww) for M in mats_n])
print("normalised extent", chk.min((0, 1)).round(3), chk.max((0, 1)).round(3), "joints", len(joints), "loop s", round(T1 - T0, 3))

pmin, pmax = pos.min(0), pos.max(0); q = np.round((pos - pmin) / (pmax - pmin) * 65535 - 32768).astype(np.int16)
pk = np.concatenate([q.view(np.uint8).reshape(S, 6), jj.astype(np.uint8), np.round(ww * 255).astype(np.uint8),
                     np.round(np.clip(lum, 0, 1) * 255).astype(np.uint8)[:, None]], 1)  # 15 bytes/sample
M34 = mats_n[:, :, :3, :].astype(np.float32)                           # F x J x 3 x 4
out = {"S": S, "F": F, "J": len(joints), "dur": round(float(T1 - T0), 4), "pmin": pmin.round(5).tolist(), "pmax": pmax.round(5).tolist(),
       "smp": base64.b64encode(pk.tobytes()).decode(), "mat": base64.b64encode(M34.tobytes()).decode()}
credit = sys.argv[6] if len(sys.argv) > 6 else ""
open(f"present/assets/anim_{name}.js", "w").write(
    f"/* generated by tools/present_anim.py from {src.split('/')[-1]} ({anim_name}). {credit} */\n"
    f"(window.PRESENT_ANIM=window.PRESENT_ANIM||{{}})[{json.dumps(name)}]={json.dumps(out)};\n")
print("wrote", f"present/assets/anim_{name}.js", len(out["smp"]) + len(out["mat"]), "bytes b64")
