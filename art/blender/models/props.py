"""
Dungeon props. The game draws each kind of prop as one instanced mesh for
the whole floor and keeps its own materials (they follow each floor's
palette), so this file only supplies the *shapes*: one mesh per prop, named
like its batch in BoardProps.tsx and centred and sized like the primitive it
replaces (a door post is 0.1 x 1.0 x 0.26 around its centre, a flame is a
0.32-tall cone around its centre...).
"""

import math

from mathutils import Vector

from kit import COLLECTION, TAU, g_sphere, g_surface, material, roughen
from shapes import bone, gem

HEIGHT = 1.4
WIDTH = 6.0
ANGLES = (-25,)

ORDER = []


def _part(root, name, mat, **mods):
    ORDER.append(name)
    return root.part(mat, name=name, **mods)


def _flame(height, radius, tongues=4, twist=2.5):
    """A licking flame: a lathe whose radius ripples round and twists upward."""
    def fn(u, v):
        theta = TAU * u
        y = -height / 2 + v * height
        bulge = math.sin(min(1.0, v * 1.6) * math.pi / 2) * (1 - v) ** 0.9
        r = radius * bulge * (1 + 0.28 * math.sin(theta * tongues + v * twist * TAU / 2))
        return Vector((r * math.sin(theta), y, r * math.cos(theta)))

    return g_surface(fn, 16, 8)


def build(root):
    ORDER.clear()
    wood = material("wood", "#6b4526", rough=0.6)
    stone = material("stone", "#4b4658", rough=0.6)
    iron = material("iron", "#4a4a52", rough=0.4, metal=0.7)
    bone_m = material("bone", "#d6d0c0", rough=0.55)
    wax = material("wax", "#e7e2d3", rough=0.5)
    fungus = material("fungus", "#4ade80", rough=0.5)
    crystal = material("crystal", "#bae6fd", rough=0.15)
    flame = material("flame", "#ffb347", rough=0.5)

    # doors -----------------------------------------------------------------
    p = _part(root, "doorPost", wood, bevel=0.012, bevel_seg=1, sharp=30)
    p.box(0.09, 0.86, 0.23)
    p.box(0.1, 0.07, 0.26, at=(0, -0.465, 0)).box(0.1, 0.06, 0.26, at=(0, 0.47, 0))
    p.box(0.1, 0.03, 0.25, at=(0, 0.3, 0)).box(0.1, 0.03, 0.25, at=(0, -0.3, 0))
    p = _part(root, "doorLintel", wood, bevel=0.012, bevel_seg=1, sharp=30)
    p.box(0.9, 0.08, 0.25).box(1.0, 0.03, 0.28, at=(0, 0.035, 0)).box(0.18, 0.1, 0.27, at=(0, -0.005, 0))
    p = _part(root, "doorBand", iron, bevel=0.006, bevel_seg=1, sharp=30)
    p.box(0.125, 0.045, 0.275)
    for x, z in ((0.065, 0.08), (0.065, -0.08), (-0.065, 0.08), (-0.065, -0.08)):
        p.ball(0.012, at=(x, 0, z), seg=6, rings=3)
    _part(root, "doorGem", crystal, smooth=False).add(gem(), s=(0.075, 0.1, 0.075))

    # traps -----------------------------------------------------------------
    p = _part(root, "trapPlate", iron, bevel=0.006, bevel_seg=1, sharp=30)
    p.box(0.74, 0.74, 0.02, at=(0, 0, -0.01))
    for x, w, h in ((0.38, 0.04, 0.8), (-0.38, 0.04, 0.8)):
        p.box(w, h, 0.035, at=(x, 0, 0.0))
    for y in (0.38, -0.38):
        p.box(0.72, 0.04, 0.035, at=(0, y, 0.0))
    for dx in (-0.2, 0, 0.2):
        for dy in (-0.2, 0, 0.2):
            p.torus(0.045, 0.01, at=(dx, dy, 0.0), rs=4, ts=10)
    p = _part(root, "trapSpike", iron, sharp=30)
    p.cone(0.045, 0.19, seg=4, at=(0, 0.015, 0), r=(0, math.pi / 4, 0))
    p.cyl(0.05, 0.055, 0.03, seg=8, at=(0, -0.095, 0))

    # boulders, coal ----------------------------------------------------------
    for name, r, seed, detail in (("boulderBig", 0.42, 1, 7), ("boulderMid", 0.18, 2, 6), ("boulderSmall", 0.14, 3, 5)):
        g = roughen(g_sphere(1, detail, rings=max(4, detail * 3 // 4)), 0.18, 1.7, seed=seed)
        _part(root, name, stone, smooth=False).add(g, s=(r, r * 0.85, r))
    _part(root, "coal", stone, smooth=False).add(roughen(g_sphere(1, 5, rings=4), 0.25, 2, seed=9), s=0.08)

    # arena braziers ------------------------------------------------------------
    p = _part(root, "brazierCol", stone, bevel=0.01, bevel_seg=1, sharp=35)
    p.cyl(0.4, 0.42, 0.1, seg=8, at=(0, -0.5, 0)).cyl(0.36, 0.4, 0.06, seg=8, at=(0, -0.42, 0))
    shaft = []
    for i in range(16):
        a = i / 16 * TAU
        rr = 0.31 if i % 2 == 0 else 0.28
        shaft.append((math.sin(a) * rr, math.cos(a) * rr))
    p.extrude(shaft, 0.84, r=(math.pi / 2, 0, 0), at=(0, 0.02, 0))
    p.cyl(0.38, 0.32, 0.1, seg=8, at=(0, 0.5, 0))
    p = _part(root, "brazierBowl", iron, sharp=40)
    p.lathe([(0.0, -0.1), (0.18, -0.1), (0.3, -0.02), (0.36, 0.08), (0.38, 0.1), (0.34, 0.1), (0.3, 0.06), (0.0, 0.04)], 16)
    for k in range(3):
        a = k / 3 * TAU
        p.box(0.04, 0.1, 0.03, at=(math.sin(a) * 0.3, 0.02, math.cos(a) * 0.3), r=(0, a, 0))
    _part(root, "brazierFlame", flame, smooth=True).add(_flame(0.5, 0.2, tongues=5))

    # themed clutter --------------------------------------------------------------
    bone(_part(root, "boneShaft", bone_m, sharp=50), (0, -0.13, 0), (0, 0.13, 0), 0.02, knob=1.5)
    sk = _part(root, "boneSkull", bone_m, sharp=60)
    sk.add(roughen(g_sphere(1, 12), 0.02, 6, seed=2), at=(0, 0.01, -0.005), s=(0.06, 0.06, 0.065))
    sk.ball(0.04, at=(0, -0.03, 0.03), s=(1, 0.8, 1), seg=10)
    p = _part(root, "mushStem", wax, sharp=60)
    p.tube([(0, -0.08, 0), (0.008, -0.02, 0.004), (0.004, 0.04, 0), (0, 0.08, 0)], [0.036, 0.028, 0.026, 0.028], seg=8)
    p = _part(root, "mushCap", fungus, sharp=60)
    p.lathe([(0.0, 0.0), (0.06, 0.0), (0.095, 0.012), (0.09, 0.04), (0.06, 0.075), (0.0, 0.09)], 14, cap_bottom=False)
    p.lathe([(0.088, 0.008), (0.03, 0.02)], 14)
    _part(root, "crack", flame, smooth=False).extrude([(-0.25, 0.0), (-0.12, 0.012), (-0.05, -0.008), (0.04, 0.014), (0.13, -0.004), (0.25, 0.006), (0.25, -0.002), (0.13, -0.018), (0.04, 0.0), (-0.05, -0.024), (-0.12, -0.004), (-0.25, -0.01)], 0.012, r=(math.pi / 2, 0, 0))
    p = _part(root, "crystal", crystal, smooth=False)
    p.lathe([(0.0, -0.2), (0.06, -0.17), (0.07, 0.08), (0.0, 0.2)], 6)
    p.lathe([(0.0, -0.06), (0.03, -0.05), (0.035, 0.05), (0.0, 0.11)], 6, at=(0.05, -0.12, 0.02), r=(0, 0, -0.5))
    p = _part(root, "candle", wax, sharp=60)
    p.lathe([(0.034, -0.09), (0.035, 0.07), (0.03, 0.085), (0.012, 0.08), (0.0, 0.08)], 12, cap_bottom=True)
    for a in (0.3, 2.2, 4.1):
        p.tube([(math.sin(a) * 0.034, 0.08, math.cos(a) * 0.034), (math.sin(a) * 0.037, 0.03, math.cos(a) * 0.037), (math.sin(a) * 0.036, 0.0, math.cos(a) * 0.036)], [0.008, 0.009, 0.006], seg=5)
    p.cyl(0.002, 0.003, 0.02, seg=4, at=(0, 0.09, 0))
    _part(root, "candleFlame", flame).add(_flame(0.07, 0.022, tongues=2, twist=1))

    # wall sconces and spawn torches ------------------------------------------
    p = _part(root, "sconceStick", wood, sharp=50)
    p.cyl(0.03, 0.026, 0.24, seg=8, at=(0, -0.03, 0))
    p.cyl(0.05, 0.035, 0.06, seg=8, at=(0, 0.12, 0)).torus(0.035, 0.008, at=(0, -0.05, 0), r=(math.pi / 2, 0, 0), rs=4, ts=10)
    _part(root, "sconceFlame", flame).add(_flame(0.18, 0.06))
    p = _part(root, "torchPole", iron, sharp=40)
    pts = [(0.008 * math.sin(k * 1.3), -0.42 + k * 0.1, 0.008 * math.cos(k * 1.3)) for k in range(10)]
    p.tube(pts, [0.045 - k * 0.002 for k in range(10)], seg=6)
    for k in range(3):
        a = k / 3 * TAU
        p.tube([(0, -0.38, 0), (math.sin(a) * 0.16, -0.5, math.cos(a) * 0.16)], [0.03, 0.02], seg=5)
    p.torus(0.05, 0.012, at=(0, 0.15, 0), r=(math.pi / 2, 0, 0), rs=4, ts=10).torus(0.05, 0.012, at=(0, -0.2, 0), r=(math.pi / 2, 0, 0), rs=4, ts=10)
    p = _part(root, "torchCup", iron, sharp=40)
    p.torus(0.12, 0.012, at=(0, 0.05, 0), r=(math.pi / 2, 0, 0), rs=4, ts=16)
    p.cyl(0.08, 0.06, 0.03, seg=8, at=(0, -0.045, 0))
    for k in range(6):
        a = k / 6 * TAU
        p.tube([(math.sin(a) * 0.07, -0.045, math.cos(a) * 0.07), (math.sin(a) * 0.12, 0.05, math.cos(a) * 0.12)], 0.009, seg=4)
    _part(root, "torchFlame", flame).add(_flame(0.32, 0.1, tongues=4))


def arrange():
    """Line the props up in rows for the preview (the glb keeps them at the origin)."""
    import bpy

    coll = bpy.data.collections[COLLECTION]
    objs = {o.name: o for o in coll.objects}
    per_row = 9
    for i, name in enumerate(ORDER):
        o = objs.get(name)
        if o is None:
            continue
        row, col = divmod(i, per_row)
        o.location = Vector(((col - (per_row - 1) / 2) * 0.62, row * 1.3, 0.55 if name in ("doorPost", "brazierCol", "torchPole") else 0.25))
