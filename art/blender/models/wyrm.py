"""
Frost Wyrm, guardian of the frozen abyss: one long scaled body coiled on the
floor, a crest of ice shards down its spine, a horned head on a rearing
neck and torn dragon wings.

Joints (bosses.tsx, FrostWyrm): `lWing` / `rWing` at (∓0.35, 1.2, -0.2)
(the game raises them about z), `neck` at (0, 0.6, 0.5) holding `jaw` at
(0, 1.63, 0.65) (the head is fixed on the neck at (0, 1.75, 0.55)).
"""

import math

from mathutils import Vector

from kit import glow, material
from shapes import claw, gem, horn, membrane

HEIGHT = 2.8
WIDTH = 2.6
ANGLES = (-30, 60, 200)

SCALE = "#0e8fd6"
BELLY = "#b6e3fb"
ICE = (1.2, 3.2, 4.0)


def _catmull(points, steps):
    """A smooth path through `points` (Catmull-Rom), `steps` samples per span."""
    pts = [Vector(p) for p in points]
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(steps):
            t = k / steps
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(pts[-1])
    return out


def build(root):
    scale_m = material("scales", SCALE, rough=0.35, metal=0.2)
    belly_m = material("belly", BELLY, rough=0.4, metal=0.1)
    horn_m = material("horn", "#e0f2fe", rough=0.3)
    wing_bone = material("wing_bone", "#0c4a6e", rough=0.4)
    wing_m = material("wing", "#5cc4f5", rough=0.5, emissive="#0369a1", ei=0.2, double=True)
    tooth = material("tooth", "#f8fafc", rough=0.3)
    ice = glow("ice", ICE)
    eyes = glow("eyes", (2.5, 4.0, 4.0))

    # the coil: one continuous body through the old sphere chain, tapering to the tail
    coil = []
    for i in range(9):
        a = i * 0.72
        r = 0.95 - i * 0.05
        s = 0.42 - i * 0.025
        lift = 0.16 * max(0.0, math.sin(i * 1.25 + 0.6))  # the coil heaves over itself
        coil.append(((math.cos(a) * r, s * 0.8 + lift, math.sin(a) * r - 0.1), s))
    tail_end = (coil[8][0][0] - 0.5, 0.45, coil[8][0][2] + 0.2)
    path_pts = [c for c, _ in coil] + [tail_end]
    radii_key = [s for _, s in coil] + [0.03]
    path = _catmull(path_pts, 5)
    radii = []
    for k in range(len(path)):
        f = k / (len(path) - 1) * (len(radii_key) - 1)
        i = min(int(f), len(radii_key) - 2)
        radii.append(radii_key[i] + (radii_key[i + 1] - radii_key[i]) * (f - i))
    body = root.part(scale_m, sharp=70)
    body.tube([tuple(p) for p in path], radii, seg=14)
    # belly plates along the underside, ice shards along the spine
    plates = root.part(belly_m, sharp=50)
    crest = root.part(ice, smooth=False)
    for k in range(2, len(path) - 2, 2):
        p, r = path[k], radii[k]
        plates.ball(r * 0.95, at=(p.x, p.y - r * 0.45, p.z), s=(1, 0.45, 1), seg=10)
        if k % 4 == 0:
            crest.add(gem(), at=(p.x, p.y + r * 0.95, p.z), s=(0.07 + r * 0.15, 0.12 + r * 0.25, 0.07))
    tail_fin = root.part(ice, smooth=False)
    tail_fin.add(gem(), at=tail_end, r=(0, 0, 0.9), s=(0.08, 0.22, 0.05))
    tail_fin.add(gem(), at=(tail_end[0] + 0.06, tail_end[1] - 0.08, tail_end[2]), r=(0, 0, 2.1), s=(0.06, 0.16, 0.04))

    # wings: a long arm, three fingers and a torn membrane
    for name, sx in (("lWing", -1), ("rWing", 1)):
        wing = root.joint(name, (0.35 * sx, 1.2, -0.2))
        wb = wing.part(wing_bone, sharp=50)
        elbow = (0.55 * sx, 0.45, -0.05)
        wrist = (1.0 * sx, 0.62, -0.1)
        wb.tube([(0, 0, 0), elbow, wrist], [0.06, 0.045, 0.035], seg=7)
        tips = [(1.45 * sx, 0.55, -0.15), (1.35 * sx, 0.05, -0.1), (1.0 * sx, -0.25, -0.05), (0.5 * sx, -0.2, -0.02)]
        for t in tips[:3]:
            wb.tube([wrist, t], [0.025, 0.008], seg=5)
        claw(wing.part(horn_m, sharp=40), wrist, (0.3 * sx, 1, 0), 0.16, 0.03)
        membrane(wing.part(wing_m, smooth=False), wrist, tips, sag=0.2, thickness=0.01)
        membrane(wing.part(wing_m, smooth=False), (0.05 * sx, 0.0, 0), [elbow, wrist, tips[-1]], sag=0.1, thickness=0.01)

    # the neck rears up from the coil; the head sits on it
    neck = root.joint("neck", (0, 0.6, 0.5))
    # an S: out over the coil, back, then forward to the head
    neck_path = _catmull([(0, -0.1, -0.1), (0, 0.3, 0.25), (0, 0.75, 0.38), (0, 1.15, 0.2), (0, 1.5, 0.3), (0, 1.72, 0.5)], 4)
    neck_r = [0.38 - 0.16 * (k / (len(neck_path) - 1)) for k in range(len(neck_path))]
    neck.part(scale_m, sharp=70).tube([tuple(p) for p in neck_path], neck_r, seg=14)
    nb = neck.part(belly_m, sharp=50)
    for k in range(1, len(neck_path) - 1, 2):
        p, r = neck_path[k], neck_r[k]
        nb.ball(r * 0.9, at=(p.x, p.y, p.z + r * 0.5), s=(0.9, 0.5, 0.45), seg=10)
    nc = neck.part(ice, smooth=False)
    for k in range(1, len(neck_path) - 1, 3):
        p, r = neck_path[k], neck_r[k]
        nc.add(gem(), at=(p.x, p.y + 0.05, p.z - r * 0.95), r=(-0.5, 0, 0), s=(0.06, 0.12, 0.05))

    hc = Vector((0, 1.75, 0.55))

    def h(x, y, z):
        return tuple(hc + Vector((x, y, z)))

    hs = neck.part(scale_m, sharp=60)
    hs.ball(0.3, at=h(0, 0, 0), s=(1, 0.75, 1.1), seg=16)
    hs.lathe([(0.0, 0.0), (0.18, 0.02), (0.2, 0.2), (0.15, 0.4), (0.06, 0.5), (0.0, 0.52)], 12, at=h(0, 0.02, 0.12), r=(math.pi / 2, 0, 0), s=(1, 0.75, 1))  # snout
    for sx in (-1, 1):
        neck.part(belly_m, sharp=50).ball(1, at=h(0.13 * sx, 0.13, 0.2), r=(0, 0, 0.3 * sx), s=(0.09, 0.04, 0.16), seg=10)  # brow ridge
        neck.part(eyes, smooth=False).ball(1, at=h(0.14 * sx, 0.08, 0.27), r=(0, 0.3 * sx, 0.3 * sx), s=(0.05, 0.025, 0.03), seg=8)
        horn(neck.part(horn_m, sharp=40), h(0.15 * sx, 0.18, -0.15), (0.3 * sx, 0.6, -1), 0.5, 0.06, curl=0.6, seg=7, steps=6)
        horn(neck.part(horn_m, sharp=40), h(0.22 * sx, 0.0, -0.1), (1 * sx, 0.1, -0.6), 0.25, 0.035, curl=0.5)
        for k in range(3):
            neck.part(tooth, sharp=40).cone(0.018, 0.07, seg=4, at=h(0.07 * sx, -0.08, 0.35 + k * 0.08), r=(math.pi, 0, 0))
    neck.part(ice, smooth=False).add(gem(), at=h(0, 0.2, 0.08), r=(0.5, 0, 0), s=(0.07, 0.11, 0.05))

    jaw = neck.joint("jaw", (0, 1.63, 0.65))
    jaw.part(belly_m, sharp=60).lathe([(0.0, 0.0), (0.16, 0.02), (0.15, 0.25), (0.08, 0.42), (0.0, 0.44)], 10, at=(0, -0.04, -0.02), r=(math.pi / 2, 0, 0), s=(1, 0.38, 1))
    t = jaw.part(tooth, sharp=40)
    for k in range(4):
        for sx in (-1, 1):
            t.cone(0.016, 0.06, seg=4, at=(0.065 * sx * (1 - k * 0.15), 0.02, 0.12 + k * 0.08))
