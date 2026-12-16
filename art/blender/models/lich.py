"""
The Lich King, guardian of the last floor.

Joints (bosses.tsx, LichKing): `robe` at the origin (it sways), holding
`lArm` (-0.56, 1.62, 0), `rArm` (0.56, 1.62, 0) and `head` (0, 2.02, 0);
`orbs` at (0, 1.3, 0) spins on its own. The game keeps the rune circle on
the floor and the sparkles, and scales the whole model by 1.25.
"""

import math
import random

from mathutils import Vector, noise

from kit import TAU, Geo, g_sphere, g_surface, g_tube, glow, material, roughen

HEIGHT = 2.6
WIDTH = 2.8
ANGLES = (-30, 50, 180)

PURPLE = "#2e1a47"


def _robe_fn(rng):
    """The long robe: flared, folded, with a ragged hem that lifts at the tears."""
    tears = [rng.uniform(0, 1) for _ in range(7)]

    def fn(u, v):
        theta = TAU * u
        y = 0.04 + v * 1.56
        base = 0.86 + (0.34 - 0.86) * (v ** 0.72)
        folds = (0.055 * math.sin(theta * 9 + v * 2.2) + 0.03 * math.sin(theta * 17 + 1.3)) * (1 - v) ** 1.2
        r = base + folds
        if v == 0:
            lift = 0.06 * (noise.noise(Vector((math.cos(theta) * 3, math.sin(theta) * 3, 0.5))) + 1)
            for t in tears:
                d = abs(((u - t + 0.5) % 1.0) - 0.5)
                lift += max(0.0, 0.17 - d * 3.4)
            y += lift
            r += 0.04
        return Vector((r * math.sin(theta), y, r * math.cos(theta)))

    return fn


def _sleeve_fn(rng):
    """A wide bell sleeve hanging from the shoulder (v = 0 at the cuff)."""
    def fn(u, v):
        theta = TAU * u
        y = -0.62 + v * 0.62
        r = 0.2 + (0.105 - 0.2) * v ** 0.7 + 0.02 * math.sin(theta * 6 + v * 3) * (1 - v)
        if v == 0:
            y += 0.05 * max(0.0, math.sin(theta * 3 + 0.7)) + 0.02 * rng.random()
        return Vector((r * math.sin(theta), y, r * math.cos(theta) + 0.02))

    return fn


def _mantle_fn():
    """A heavy mantle over the shoulders and back, open over the ribcage, ragged at the edge."""
    def fn(u, v):
        theta = TAU * (0.11 + 0.78 * u)
        y = 1.3 + v * 0.42
        r = 0.62 + (0.3 - 0.62) * v ** 1.4 + 0.035 * math.sin(theta * 7) * (1 - v)
        if v == 0:
            y -= 0.07 * (math.sin(theta * 11) * 0.5 + 0.5)
        return Vector((r * math.sin(theta), y, r * math.cos(theta) * 0.85))

    return fn


def _hood_fn():
    """A cowl around the skull: open at the face, peaked and pulled back at the top."""
    def fn(u, v):
        gap = 0.95 * (1 - _smooth(0.72, 1.0, v)) + 0.08
        theta = gap + (TAU - 2 * gap) * u
        y = -0.3 + v * 0.62
        r = 0.36 - 0.08 * v + 0.012 * math.sin(theta * 5) - 0.3 * v ** 5
        back = -0.04 - 0.16 * v ** 3
        return Vector((r * math.sin(theta), y, r * math.cos(theta) * 1.08 + back))

    return fn


def _smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _hand(part, claws, at, curl=0.5, spread=0.07):
    """Skeletal hand: a bony palm and four long fingers curling forward."""
    x0, y0, z0 = at
    part.ball(0.06, at=(x0, y0, z0), s=(1.1, 0.8, 0.7), seg=10)
    for k in range(4):
        x = x0 + (k - 1.5) * spread * 0.6
        pts = [(x, y0 - 0.03, z0 + 0.02)]
        a = 0.0
        p = Vector(pts[0])
        for seg_len in (0.07, 0.06, 0.05):
            a += curl
            p = p + Vector((0, -math.cos(a) * seg_len, math.sin(a) * seg_len))
            pts.append(tuple(p))
        part.tube(pts, [0.016, 0.014, 0.012, 0.01], seg=6)
        claws.cone(0.011, 0.05, seg=5, at=tuple(p + Vector((0, -0.015, 0.012))), r=(math.pi - curl * 2.2, 0, 0))
    thumb = [(x0 + 0.05 * (1 if spread > 0 else -1), y0, z0 + 0.03), (x0 + 0.06 * (1 if spread > 0 else -1), y0 - 0.05, z0 + 0.08)]
    part.tube(thumb, 0.014, seg=6)


def build(root):
    rng = random.Random(11)
    robe_m = material("robe", PURPLE, rough=0.8)
    hood_m = material("hood", PURPLE, rough=0.8, double=True)
    robe_dark = material("robe_dark", "#21103a", rough=0.85)
    trim_m = material("gold", "#b07a12", rough=0.3, metal=0.85)
    crown_m = material("crown", "#f2c230", rough=0.22, metal=0.9, emissive="#a16207", ei=0.5)
    bone_m = material("bone", "#d9d1bc", rough=0.5)
    bone_dark = material("bone_dark", "#b9b29f", rough=0.55)
    plate_m = material("plate", "#2c1a4a", rough=0.32, metal=0.7)
    void_m = material("void", "#050308", rough=0.9)
    soul = glow("soul", (0.4, 4.0, 1.6))
    eyes = glow("eyes", (0.4, 4.0, 1.4))
    arcane = glow("arcane", (2.2, 0.6, 4.0))
    ruby = glow("ruby", (4.0, 0.4, 0.6))

    robe = root.joint("robe")
    cloth = robe.part(robe_m, sharp=70)
    cloth_dark = robe.part(robe_dark, sharp=70)
    gold = robe.part(trim_m, bevel=0.008, bevel_seg=1, sharp=35)
    bone = robe.part(bone_m, sharp=50)
    bone2 = robe.part(bone_dark, sharp=50)
    plate = robe.part(plate_m, bevel=0.01, bevel_seg=1, sharp=35)
    void = robe.part(void_m, smooth=False)

    # robe, an inner layer showing at the hem, and the mantle
    cloth.surface(_robe_fn(rng), 64, 14)
    cloth_dark.cyl(0.4, 0.88, 0.5, seg=40, at=(0, 0.27, 0), open_ended=True)
    robe.part(hood_m, sharp=70).surface(_mantle_fn(), 40, 6, closed=False)
    # front panel (tabard) with gold borders and runes
    for z_sign in (1, -1):
        panel = roughen(Geo().add(_panel_geo()), 0.01, 7, seed=z_sign)
        cloth_dark.add(panel, at=(0, 0.0, 0), r=(0, 0 if z_sign > 0 else math.pi, 0))
    for x in (-0.15, 0.15):
        gold.tube([(x * 1.3, 0.12, 0.93), (x * 1.2, 0.6, 0.76), (x, 1.05, 0.5)], 0.018, seg=6)
    # belt with a skull clasp
    gold.torus(0.47, 0.035, at=(0, 1.02, 0), r=(math.pi / 2, 0, 0), s=(1, 0.95, 1), rs=6, ts=40)
    bone.ball(0.075, at=(0, 1.02, 0.5), s=(1, 1.05, 0.8), seg=12)
    void.ball(0.022, at=(-0.028, 1.03, 0.56), seg=6).ball(0.022, at=(0.028, 1.03, 0.56), seg=6)

    # the exposed ribcage and the soul in it
    void.ball(1, at=(0, 1.45, 0.31), s=(0.19, 0.24, 0.06), seg=16)
    for i, y in enumerate((1.3, 1.39, 1.48, 1.57)):
        bone.torus(0.2 - i * 0.012, 0.026, at=(0, y, 0.31), r=(math.pi / 2 + 0.3, 0, 0), s=(1, 0.8, 1), rs=6, ts=16, arc=math.pi)
    bone2.box(0.045, 0.36, 0.035, at=(0, 1.45, 0.47))
    robe.part(soul, smooth=False).add(g_sphere(1, 12), at=(0, 1.43, 0.39), s=(0.075, 0.09, 0.06))

    # pauldrons: three overlapping lames with gold edges and bone spikes
    for sx in (-1, 1):
        for k in range(3):
            c = (0.44 * sx + 0.05 * sx * k, 1.72 - 0.07 * k, 0)
            plate.ball(0.25 - 0.03 * k, at=c, s=(1.05, 0.6, 1.0), seg=20, thetal=math.pi * 0.5)
            gold.torus(0.25 - 0.03 * k, 0.012, at=c, r=(math.pi / 2, 0, 0), s=(1.05, 1, 1), rs=4, ts=28)
        for i in range(3):
            bone.cone(0.04, 0.28 - i * 0.05, seg=7, at=(0.44 * sx + 0.08 * sx * i, 1.9 - i * 0.03, (i - 1) * 0.11), r=(0, 0, -sx * (0.35 + 0.15 * i)))
        bone2.ball(0.055, at=(0.66 * sx, 1.62, 0.1), s=(1, 1.1, 0.9), seg=10)
    # high collar framing the skull
    plate.cyl(0.36, 0.26, 0.3, seg=24, at=(0, 1.86, -0.06), t0=math.pi * 0.55, tl=math.pi * 0.9, open_ended=True)
    gold.torus(0.36, 0.016, at=(0, 2.01, -0.06), r=(-math.pi / 2, 0, math.pi * 0.05), rs=5, ts=24, arc=math.pi * 0.9)

    # ------------------------------------------------------------------ arms
    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = robe.joint(name, (0.56 * sx, 1.62, 0))
        sleeve = arm.part(robe_m, sharp=70)
        sleeve.surface(_sleeve_fn(rng), 18, 6)
        arm.part(robe_dark, smooth=False).cyl(0.14, 0.18, 0.04, seg=16, at=(0, -0.6, 0.02))
        arm.part(trim_m, sharp=35).torus(0.19, 0.016, at=(0, -0.57, 0.02), r=(math.pi / 2, 0, 0), rs=5, ts=20)
        bones = arm.part(bone_m, sharp=50)
        claws = arm.part(bone_dark, sharp=40)
        bones.tube([(0, -0.5, 0.02), (0, -0.66, 0.04)], 0.03, seg=6)
        _hand(bones, claws, (0, -0.7, 0.05), curl=0.65 if sx < 0 else 0.9, spread=0.08 * sx)
        if sx < 0:
            # a sphere of arcane fire cupped in the left hand
            arm.part(arcane, smooth=False).add(g_sphere(1, 14), at=(0, -0.86, 0.12), s=0.12)
            arm.part(trim_m).torus(0.15, 0.008, at=(0, -0.86, 0.12), r=(0.6, 0.3, 0), rs=4, ts=24)
        else:
            _staff(arm, robe_m, trim_m, bone_m, bone_dark, soul)

    # ------------------------------------------------------------------ head
    head = robe.joint("head", (0, 2.02, 0))
    skull = head.part(bone_m, sharp=60)
    skull2 = head.part(bone_dark, sharp=50)
    dark = head.part(void_m, smooth=False)
    skull.add(roughen(g_sphere(1, 22), 0.025, 5, seed=3), at=(0, 0.05, -0.02), s=(0.2, 0.22, 0.235))
    skull.ball(1, at=(0, 0.02, 0.14), s=(0.19, 0.045, 0.07), seg=14)  # brow ridge
    skull.ball(0.1, at=(0, -0.09, 0.09), s=(1.05, 0.85, 0.95), seg=14)  # maxilla
    for sx in (-1, 1):
        skull.ball(0.05, at=(0.11 * sx, -0.045, 0.11), s=(0.9, 0.6, 0.8), seg=10)  # cheekbones
        dark.ball(1, at=(0.068 * sx, -0.015, 0.165), r=(0, 0, 0.3 * sx), s=(0.055, 0.04, 0.035), seg=12)  # slanted sockets
    dark.cone(0.025, 0.05, seg=3, at=(0, -0.075, 0.19), r=(math.pi, 0, 0), s=(1, 1, 0.5))
    head.part(eyes, smooth=False).ball(0.024, at=(-0.068, -0.018, 0.185), seg=8).ball(0.024, at=(0.068, -0.018, 0.185), seg=8)
    # jaw and teeth
    skull2.box(0.17, 0.05, 0.12, at=(0, -0.18, 0.07), r=(0.15, 0, 0))
    for i in range(6):
        x = (i - 2.5) * 0.024
        skull.box(0.017, 0.035, 0.017, at=(x, -0.135, 0.16 - abs(x) * 0.4))
        skull.box(0.017, 0.03, 0.017, at=(x, -0.165, 0.148 - abs(x) * 0.4))
    # a deep cowl: drapes onto the shoulders, open at the face, peaked at the back
    head.part(hood_m, sharp=70).surface(_hood_fn(), 30, 10, closed=False)
    # the crown: a gold band, tall and short spikes, gems
    crown = head.part(crown_m, bevel=0.005, bevel_seg=1, sharp=35)
    crown.cyl(0.225, 0.215, 0.07, seg=28, at=(0, 0.17, 0), open_ended=False)
    crown.torus(0.225, 0.012, at=(0, 0.205, 0), r=(math.pi / 2, 0, 0), rs=5, ts=28)
    for i in range(9):
        a = i / 9 * TAU
        tall = 0.36 if i == 0 else (0.26 if i % 2 == 0 else 0.16)
        crown.cone(0.042, tall, seg=4, at=(math.sin(a) * 0.215, 0.2 + tall / 2, math.cos(a) * 0.215), r=(0.15 * math.cos(a), a, 0))
    gems = head.part(ruby, smooth=False)
    gems.add(_gem(), at=(0, 0.175, 0.232), s=(0.035, 0.045, 0.025))
    for a in (1.4, -1.4):
        gems.add(_gem(), at=(math.sin(a) * 0.228, 0.17, math.cos(a) * 0.228), r=(0, a, 0), s=(0.02, 0.026, 0.016))

    # ------------------------------------------------------------------ orbs
    orbs = root.joint("orbs", (0, 1.3, 0))
    orb = orbs.part(arcane, smooth=False)
    cage = orbs.part(bone_dark, sharp=40)
    for i in range(4):
        a = i / 4 * TAU
        c = (math.sin(a) * 1.3, math.sin(a * 2) * 0.3, math.cos(a) * 1.3)
        orb.add(g_sphere(1, 12), at=c, s=0.09)
        for k in range(3):
            cage.torus(0.12, 0.007, at=c, r=(k * 1.05, a, 0), rs=4, ts=16)


def _staff(arm, robe_m, trim_m, bone_m, bone_dark, soul):
    """The staff in the right hand: twisted bone-wood, gold bands, a soul crystal in claws."""
    wood = arm.part(material("staff", "#1f1b2e", rough=0.55), sharp=50)
    gold = arm.part(trim_m, sharp=35)
    bone = arm.part(bone_m, sharp=45)
    base = Vector((0, -0.64, 0.05))
    pts, radii = [], []
    for k in range(13):
        t = k / 12
        y = -0.62 + t * 2.32
        pts.append(tuple(base + Vector((0.025 * math.sin(t * 9), y, 0.02 * math.cos(t * 7)))))
        radii.append(0.05 - 0.012 * t)
    wood.add(g_tube(pts, radii, seg=8))
    for y in (-0.5, 0.2, 1.4):
        gold.torus(0.05, 0.015, at=tuple(base + Vector((0, y, 0))), r=(math.pi / 2, 0, 0), rs=5, ts=14)
    top = base + Vector((0, 1.78, 0))
    gold.torus(0.17, 0.028, at=tuple(top), rs=6, ts=24)
    for k in range(4):
        a = k / 4 * TAU + 0.4
        tip = top + Vector((math.sin(a) * 0.15, 0.22, math.cos(a) * 0.15))
        bone.tube([tuple(top + Vector((math.sin(a) * 0.05, -0.08, math.cos(a) * 0.05))), tuple(top + Vector((math.sin(a) * 0.17, 0.05, math.cos(a) * 0.17))), tuple(tip)], [0.022, 0.018, 0.006], seg=6)
    arm.part(soul, smooth=False).add(_gem(), at=tuple(top + Vector((0, 0.05, 0))), s=(0.13, 0.2, 0.13))


def _panel_geo():
    """The long tabard hanging down the front, narrowing to the waist."""

    def fn(u, v):
        x = (u - 0.5) * (0.34 + 0.16 * (1 - v))
        y = 0.1 + v * 1.0
        r = 0.95 + (0.5 - 0.95) * v ** 0.9
        z = r + 0.035 + 0.015 * math.sin(u * 9)
        return Vector((x, y, z))

    return g_surface(fn, 6, 8, closed=False)


def _gem():
    v = [(0, 1, 0), (0, -1, 0), (0.7, 0, 0), (-0.7, 0, 0), (0, 0, 0.7), (0, 0, -0.7)]
    f = [[0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4], [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]]
    return Geo(v, f)
