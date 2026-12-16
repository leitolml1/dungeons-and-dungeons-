"""
Treasure chest: iron-bound planks, a barrel lid on a hinge, a gold lock and a
hoard inside that shows when the lid swings open.

Joint (EnemyMesh.tsx, ChestBody): `lid` at (0, 0.33, -0.2), the hinge at the
back of the body; the game turns it about x to open it.
"""

import math
import random

from kit import Geo, glow, material

HEIGHT = 0.55
WIDTH = 0.6
ANGLES = (-35, 55, 160)

W, H, D = 0.56, 0.33, 0.40  # body
LID_R = 0.2


def _planks(part_a, part_b, rng, length, rows, height, y0, z, thick, along_x=True, side=1):
    """Horizontal planks stacked on one face, alternating two woods."""
    gap = 0.007
    ph = (height - gap * (rows - 1)) / rows
    for i in range(rows):
        part = part_a if i % 2 == 0 else part_b
        y = y0 + ph / 2 + i * (ph + gap)
        tilt = rng.uniform(-0.012, 0.012)
        out = rng.uniform(-0.002, 0.003)
        if along_x:
            part.box(length, ph, thick, at=(0, y, z + side * out), r=(0, 0, tilt))
        else:
            part.box(thick, ph, length, at=(z + side * out, y, 0), r=(tilt, 0, 0))


def _rivets(part, points, r=0.011):
    for p in points:
        part.ball(r, at=p, s=(1, 1, 0.6) if abs(p[2]) > abs(p[0]) else (0.6, 1, 1), seg=6, rings=3)


def build(root):
    rng = random.Random(7)
    wood_a = material("wood", "#4e2d16", rough=0.58)
    wood_b = material("wood_light", "#5f3a1d", rough=0.55)
    iron = material("iron", "#3a3c42", rough=0.42, metal=0.75)
    gold = material("gold", "#c79a2a", rough=0.28, metal=0.9)
    dark = material("inside", "#1a110a", rough=0.9)
    keyhole = glow("keyhole", (3.0, 2.0, 0.45))
    gem_red = glow("gem_red", (3.2, 0.35, 0.5))
    gem_blue = glow("gem_blue", (0.4, 1.4, 3.6))

    body_a = root.part(wood_a, bevel=0.006, bevel_seg=1, sharp=30)
    body_b = root.part(wood_b, bevel=0.006, bevel_seg=1, sharp=30)
    metal = root.part(iron, bevel=0.004, bevel_seg=1, sharp=30)
    trim = root.part(gold, bevel=0.004, bevel_seg=1, sharp=30)
    core = root.part(dark, smooth=False)

    # core block (its top is the floor of the hoard) and the planked walls
    core.box(W - 0.05, 0.27, D - 0.05, at=(0, 0.155, 0))
    for side in (1, -1):
        _planks(body_a, body_b, rng, W - 0.02, 3, H - 0.03, 0.03, side * (D / 2 - 0.016), 0.032, True, side)
        _planks(body_b, body_a, rng, D - 0.05, 3, H - 0.03, 0.03, side * (W / 2 - 0.016), 0.032, False, side)
    # bottom skids
    for x in (-0.2, 0.2):
        metal.box(0.07, 0.035, D + 0.01, at=(x, 0.0175, 0))

    # iron bands wrapping front, back and both sides
    for x in (-0.19, 0.19):
        for side in (1, -1):
            metal.box(0.05, H - 0.02, 0.012, at=(x, H / 2 + 0.005, side * (D / 2 + 0.004)))
    # drop handles on both ends
    for side in (1, -1):
        metal.box(0.012, 0.06, 0.1, at=(side * (W / 2 + 0.006), 0.22, 0))
        metal.torus(0.045, 0.009, at=(side * (W / 2 + 0.02), 0.19, 0), r=(0, math.pi / 2, 0), rs=6, ts=14, arc=math.pi)

    # corner brackets with rivets
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y in (0.06, H - 0.03):
                metal.box(0.07, 0.06, 0.012, at=(sx * (W / 2 - 0.03), y, sz * (D / 2 + 0.007)))
                metal.box(0.012, 0.06, 0.07, at=(sx * (W / 2 + 0.007), y, sz * (D / 2 - 0.03)))
                _rivets(trim, [(sx * (W / 2 - 0.035), y, sz * (D / 2 + 0.014)), (sx * (W / 2 + 0.014), y, sz * (D / 2 - 0.035))], 0.009)
    for x in (-0.19, 0.19):
        _rivets(trim, [(x, y, D / 2 + 0.012) for y in (0.08, 0.17, 0.26)])

    # lock plate with a keyhole and a little skull-less crest
    trim.box(0.13, 0.11, 0.018, at=(0, 0.245, D / 2 + 0.012))
    trim.cone(0.03, 0.04, seg=4, at=(0, 0.185, D / 2 + 0.012), r=(math.pi, math.pi / 4, 0), s=(1, 1, 0.3))
    metal.box(0.09, 0.075, 0.01, at=(0, 0.245, D / 2 + 0.022))
    root.part(keyhole, smooth=False).ball(0.011, at=(0, 0.255, D / 2 + 0.028), s=(1, 1, 0.4), seg=8, rings=5).box(
        0.008, 0.026, 0.004, at=(0, 0.237, D / 2 + 0.028)
    )

    # the hoard: a heap of coins, a few loose ones and two gems
    hoard = root.part(gold, sharp=30)
    hoard.ball(0.2, at=(0, 0.285, 0), s=(1.15, 0.32, 0.72), seg=14)
    for _ in range(26):
        x, z = rng.uniform(-0.21, 0.21), rng.uniform(-0.13, 0.13)
        y = 0.29 + 0.06 * max(0.0, 1 - (x / 0.24) ** 2 - (z / 0.16) ** 2)
        hoard.cyl(0.024, 0.024, 0.006, seg=8, at=(x, y, z), r=(rng.uniform(-0.5, 0.5), 0, rng.uniform(-0.5, 0.5)))
    root.part(gem_red, smooth=False).add(_gem(), at=(0.07, 0.355, 0.02), r=(0.3, 0.4, 0.2), s=0.028)
    root.part(gem_blue, smooth=False).add(_gem(), at=(-0.09, 0.34, -0.04), r=(-0.2, 0.9, 0.1), s=0.024)

    # ------------------------------------------------------------------ lid
    lid = root.joint("lid", (0, H, -D / 2))
    lid_a = lid.part(wood_a, bevel=0.005, bevel_seg=1, sharp=30)
    lid_b = lid.part(wood_b, bevel=0.005, bevel_seg=1, sharp=30)
    lid_metal = lid.part(iron, bevel=0.003, bevel_seg=1, sharp=30)
    lid_trim = lid.part(gold, sharp=30)
    staves = 6
    for i in range(staves):
        phi = (i + 0.5) / staves * math.pi
        part = lid_a if i % 2 == 0 else lid_b
        rr = LID_R - 0.016 + rng.uniform(-0.002, 0.002)
        width = math.pi * LID_R / staves - 0.006
        part.box(W - 0.01, 0.032, width, at=(0, rr * math.sin(phi), D / 2 + rr * math.cos(phi)), r=(math.pi / 2 - phi, 0, 0))
    for sx in (-1, 1):
        # end caps and the band around each one
        lid_a.cyl(LID_R - 0.01, LID_R - 0.01, 0.026, seg=18, t0=0, tl=math.pi, at=(sx * (W / 2 - 0.013), 0, D / 2), r=(0, 0, math.pi / 2))
    for x in (-0.19, 0.19, -W / 2 + 0.006, W / 2 - 0.006):
        _arc_band(lid_metal, x, LID_R + 0.004, 0.05 if abs(x) < 0.25 else 0.018, 0.012, 10)
    _rivets(lid_trim, [(x, LID_R * math.sin(a) + 0.01 * math.sin(a), D / 2 + (LID_R + 0.01) * math.cos(a)) for x in (-0.19, 0.19) for a in (0.35, 1.2, 1.95, 2.8)])
    # rim along the front edge and the hasp that drops onto the lock
    lid_metal.box(W + 0.01, 0.02, 0.02, at=(0, 0.008, D - 0.004))
    lid_trim.box(0.07, 0.1, 0.014, at=(0, -0.035, D + 0.012))
    lid_trim.torus(0.02, 0.006, at=(0, -0.085, D + 0.014), rs=6, ts=12)


def _arc_band(part, x, r, width, thick, n):
    """A flat iron strap over the barrel lid, from the hinge to the front."""
    for i in range(n):
        a0, a1 = i / n * math.pi, (i + 1) / n * math.pi
        mid = (a0 + a1) / 2
        seg_len = 2 * r * math.sin((a1 - a0) / 2) + 0.002
        part.box(width, thick, seg_len, at=(x, r * math.sin(mid), D / 2 + r * math.cos(mid)), r=(math.pi / 2 - mid, 0, 0))


def _gem():
    """An octahedron-ish cut stone, unit size."""
    v = [(0, 1, 0), (0, -1, 0), (0.7, 0, 0), (-0.7, 0, 0), (0, 0, 0.7), (0, 0, -0.7)]
    f = [[0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4], [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]]
    return Geo(v, f)

