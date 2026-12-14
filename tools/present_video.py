#!/usr/bin/env python3
"""Turn a side-view animal video (black background, animal swimming in place, head to the right)
into present/assets/anim_<name>.js for present/anim.js ("pca" format).

1. pick one swim cycle [a, b) (frames where frame b looks like frame a)
2. sample S points on the animal in frame a, follow them frame by frame with dense optical flow
3. close the loop (spread the end-to-start drift over the cycle) so it repeats seamlessly
4. compress the S x F trajectories with PCA (mean + K basis shapes + K coefficients per frame)
Depth (z) comes from the silhouette's distance transform, like tools/present_shapes.py.

Usage: python3 tools/present_video.py video.mp4 humpback a b [S=16000] [K=8] [F=48] ["credit"]
Needs: pip install opencv-python numpy
"""
import sys, json, base64
import numpy as np, cv2

src, name, A, B = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
S = int(sys.argv[5]) if len(sys.argv) > 5 else 16000
K = int(sys.argv[6]) if len(sys.argv) > 6 else 8
F = int(sys.argv[7]) if len(sys.argv) > 7 else 48
credit = sys.argv[8] if len(sys.argv) > 8 else ""

cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS) or 24; frames = []
while True:
    ok, f = cap.read()
    if not ok: break
    g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
    if __import__('os').environ.get('ROT') == 'cw': g = cv2.rotate(g, cv2.ROTATE_90_CLOCKWISE)   # ROT=cw: video with the head pointing up
    frames.append(g)
seg = frames[A:B + 1]; H, W = seg[0].shape

SPLASH = __import__("os").environ.get("MASK") == "splash"   # MASK=splash: drop bright white water splashes around the body
def mask_of(g):
    if SPLASH:
        m = ((g > 14) & (g < 150)).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    else:
        m = (cv2.GaussianBlur(g, (5, 5), 0) > 16).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n > 1: m = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    cnt, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); m = np.zeros_like(m); cv2.drawContours(m, cnt, -1, 1, -1)   # fill holes (spots)
    return m

m0 = mask_of(seg[0]); g0 = seg[0].astype(np.float32) / 255.
dist = cv2.distanceTransform(m0, cv2.DIST_L2, 5); dmax = dist.max()
# sampling weights: brightness + edges + a floor, like imgShape()
edge = cv2.morphologyEx(m0, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
lap = np.abs(cv2.Laplacian(cv2.GaussianBlur(g0, (3, 3), 0), cv2.CV_32F))
wt = (m0 * (.25 + g0 ** 1.2 + np.minimum(1.2, lap * 6) + edge * .9)).ravel()
rs = np.random.default_rng(11); idx = rs.choice(H * W, S, p=wt / wt.sum())
pts = np.stack([idx % W + rs.random(S), idx // W + rs.random(S)], 1).astype(np.float32)
lum = g0[pts[:, 1].astype(int), pts[:, 0].astype(int)]
lo, hi = np.percentile(lum, [3, 97]); lum = np.clip((lum - lo) / (hi - lo + 1e-6), 0, 1)   # dark animal on black: stretch
dep = np.sqrt(dist[pts[:, 1].astype(int), pts[:, 0].astype(int)] / dmax)        # rounder cross-section
inner = rs.random(S) < .12
z = np.where(rs.random(S) < .5, -1, 1) * dep * np.where(inner, rs.random(S), 1)

dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
traj = [pts.copy()]; p = pts.copy()
for i in range(len(seg) - 1):
    fl = dis.calc(seg[i], seg[i + 1], None)
    # bilinear sample of the flow at the points
    dx = cv2.remap(fl[..., 0], p[:, 0:1], p[:, 1:2], cv2.INTER_LINEAR)[:, 0]
    dy = cv2.remap(fl[..., 1], p[:, 0:1], p[:, 1:2], cv2.INTER_LINEAR)[:, 0]
    p = p + np.stack([dx, dy], 1)
    # keep points on the animal: pull escapees to the nearest silhouette pixel
    mk = mask_of(seg[i + 1]); xi = np.clip(p[:, 0].astype(int), 0, W - 1); yi = np.clip(p[:, 1].astype(int), 0, H - 1)
    off = mk[yi, xi] == 0
    if off.any():
        _, lab = cv2.distanceTransformWithLabels(1 - mk, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        ys, xs = np.nonzero(mk == 1); lut = np.zeros(lab.max() + 1, int); lut[lab[ys, xs]] = np.arange(len(ys))
        k = lut[lab[yi[off], xi[off]]]; p[off] = np.stack([xs[k], ys[k]], 1) + .5
    traj.append(p.copy())
traj = np.array(traj)                                   # (L+1) x S x 2, last frame ~ first frame
L = len(traj) - 1
drift = traj[L] - traj[0]
traj = traj[:L] - drift[None] * (np.arange(L)[:, None, None] / L)   # close the loop
print("cycle frames", L, "s", round(L / fps, 3), "mean loop drift px", round(float(np.linalg.norm(drift, axis=1).mean()), 2))

# resample to F frames, normalise: head +x, up +y, length 1, centred
tt = np.arange(F) * L / F; i0 = np.floor(tt).astype(int); u = (tt - i0)[:, None, None]
tr = traj[i0] * (1 - u) + traj[(i0 + 1) % L] * u
xs = tr[..., 0]; ln = np.percentile(xs.max(1) - xs.min(1), 50)
cx, cy = (xs.max() + xs.min()) / 2, (tr[..., 1].max() + tr[..., 1].min()) / 2
X = (tr[..., 0] - cx) / ln; Y = -(tr[..., 1] - cy) / ln
zz = z * dmax / ln                                       # half-thickness in body lengths (scaled again at runtime)
D = np.concatenate([X, Y], 1)                            # F x 2S
mean = D.mean(0); U, sv, Vt = np.linalg.svd(D - mean, full_matrices=False)
var = sv ** 2 / (sv ** 2).sum(); print("PCA kept", K, "explains", round(float(var[:K].sum()) * 100, 2), "%")
basis = Vt[:K]; coef = (D - mean) @ basis.T              # F x K
err = np.abs(coef @ basis + mean - D).max(); print("max recon err (body lengths)", round(float(err), 4))

def q16(a):
    lo, hi = float(a.min()), float(a.max()); q = np.round((a - lo) / (hi - lo + 1e-12) * 65535 - 32768).astype(np.int16); return q, lo, hi
qm, mlo, mhi = q16(mean); qb, blo, bhi = q16(basis); qz, zlo, zhi = q16(zz)
out = {"type": "pca", "S": S, "F": F, "K": K, "dur": round(L / fps, 4),
       "mean": base64.b64encode(qm.tobytes()).decode(), "mr": [mlo, mhi],
       "basis": base64.b64encode(qb.tobytes()).decode(), "br": [blo, bhi],
       "z": base64.b64encode(qz.tobytes()).decode(), "zr": [zlo, zhi],
       "lum": base64.b64encode(np.round(lum * 255).astype(np.uint8).tobytes()).decode(),
       "coef": [round(float(v), 5) for v in coef.ravel()]}
open(f"present/assets/anim_{name}.js", "w").write(
    f"/* generated by tools/present_video.py from {src.split('/')[-1]} frames {A}-{B}. {credit} */\n"
    f"(window.PRESENT_ANIM=window.PRESENT_ANIM||{{}})[{json.dumps(name)}]={json.dumps(out, separators=(',', ':'))};\n")
print("wrote", f"present/assets/anim_{name}.js")
