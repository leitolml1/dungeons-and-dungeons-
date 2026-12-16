"""
Reusable pieces for the monster and hero scripts: gems, bones, horns, claws,
skulls, wing membranes. Everything returns kit.Geo in game space (or adds
straight to a Part) so a model can place it with at / r / s.
"""

import math

from mathutils import Vector

from kit import TAU, Geo, g_sphere, roughen


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def gem():
    """A cut stone (octahedron), unit size: scale it with s=(w, h, d)."""
    v = [(0, 1, 0), (0, -1, 0), (0.7, 0, 0), (-0.7, 0, 0), (0, 0, 0.7), (0, 0, -0.7)]
    f = [[0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4], [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]]
    return Geo(v, f)


def bone(part, a, b, r, knob=1.5, seg=6):
    """A long bone from a to b: a slightly waisted shaft with knobbly ends."""
    a, b = Vector(a), Vector(b)
    mid = (a + b) / 2
    part.tube([tuple(a), tuple(a.lerp(mid, 0.5)), tuple(mid), tuple(b.lerp(mid, 0.5)), tuple(b)], [r, r * 0.85, r * 0.75, r * 0.85, r], seg=seg)
    for p in (a, b):
        part.ball(r * knob, at=tuple(p), seg=seg + 2, rings=max(3, seg // 2 + 1))


def horn(part, base, direction, length, r, curl=0.6, seg=6, steps=6, up=(0, 1, 0)):
    """A horn or spike that curls as it tapers, from `base` along `direction`."""
    d = Vector(direction).normalized()
    side = d.cross(Vector(up))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    bend = side.cross(d).normalized()
    pts, radii = [], []
    p = Vector(base)
    step = length / steps
    for k in range(steps + 1):
        t = k / steps
        pts.append(tuple(p))
        radii.append(max(r * (1 - t) ** 1.1, r * 0.04))
        d = (d + bend * curl * step * 2).normalized()
        p = p + d * step
    part.tube(pts, radii, seg=seg)


def claw(part, base, direction, length, r, seg=5):
    """A short hooked claw."""
    horn(part, base, direction, length, r, curl=1.6, seg=seg, steps=3)


def membrane(part, root, tips, sag=0.25, thickness=0.006):
    """
    A wing membrane stretched from `root` to each pair of neighbouring finger
    `tips`, sagging between them like a bat wing. Two-sided by thickness.
    """
    root = Vector(root)
    g = Geo()
    for i in range(len(tips) - 1):
        a, b = Vector(tips[i]), Vector(tips[i + 1])
        mid = (a + b) / 2
        dip = root + (mid - root) * (1 - sag)
        base = len(g.verts)
        g.verts += [tuple(root), tuple(a), tuple(dip), tuple(b)]
        g.faces += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
    back = Geo([tuple(Vector(v) + Vector((0, 0, -thickness))) for v in g.verts], [f[::-1] for f in g.faces])
    part.add(g)
    part.add(back)


def skull(bone_part, dark_part, eye_part=None, scale=1.0, at=(0, 0, 0), menace=0.3, teeth=True, seed=1):
    """
    A skull facing +z, about 0.26 * scale tall: cranium, brow, maxilla,
    cheekbones, slanted sockets, nose hole and a row of teeth. Eyes glow if
    an `eye_part` is given. The jaw is left to the caller (it often moves).
    """
    o = Vector(at)
    k = scale

    def p(x, y, z):
        return tuple(o + Vector((x, y, z)) * k)

    bone_part.add(roughen(g_sphere(1, 18), 0.02, 6, seed=seed), at=p(0, 0.05, -0.02), s=(0.2 * k, 0.21 * k, 0.23 * k))
    bone_part.ball(1, at=p(0, 0.02, 0.14), s=(0.19 * k, 0.045 * k, 0.07 * k), seg=12)
    bone_part.ball(0.1 * k, at=p(0, -0.09, 0.09), s=(1.05, 0.85, 0.95), seg=12)
    for sx in (-1, 1):
        bone_part.ball(0.05 * k, at=p(0.11 * sx, -0.045, 0.11), s=(0.9, 0.6, 0.8), seg=8)
        dark_part.ball(1, at=p(0.068 * sx, -0.015, 0.165), r=(0, 0, menace * sx), s=(0.055 * k, 0.042 * k, 0.035 * k), seg=10)
        if eye_part is not None:
            eye_part.ball(0.022 * k, at=p(0.068 * sx, -0.018, 0.185), seg=6, rings=4)
    dark_part.cone(0.025 * k, 0.05 * k, seg=3, at=p(0, -0.075, 0.19), r=(math.pi, 0, 0), s=(1, 1, 0.5))
    if teeth:
        for i in range(6):
            x = (i - 2.5) * 0.024
            bone_part.box(0.017 * k, 0.035 * k, 0.017 * k, at=p(x, -0.135, 0.16 - abs(x) * 0.4))


def ragged_ring(r, y, seg, depth, seed=0.0):
    """Points of a hem that lifts in uneven tatters (for cloaks and robes)."""
    pts = []
    for i in range(seg):
        a = TAU * i / seg
        lift = depth * (0.5 + 0.5 * math.sin(a * 7 + seed)) * (0.6 + 0.4 * math.sin(a * 3 + seed * 2))
        pts.append((r * math.sin(a), y + lift, r * math.cos(a)))
    return pts


def chain(part, a, b, links, r=0.012):
    """A hanging chain of alternating links between a and b."""
    a, b = Vector(a), Vector(b)
    for i in range(links):
        t = (i + 0.5) / links
        p = a.lerp(b, t) + Vector((0, -math.sin(t * math.pi) * 0.05, 0))
        part.torus(r * 2.2, r * 0.55, at=tuple(p), r=(0, (i % 2) * math.pi / 2, math.pi / 2), rs=4, ts=8)

