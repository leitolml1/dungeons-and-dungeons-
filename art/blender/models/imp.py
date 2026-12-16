"""
Imp: a pot-bellied little fire demon with curled horns, bat wings, a spaded
tail and a ball of fire in its right hand.

Joints (monsters.tsx, Imp): `body` at the origin (the game bobs it up),
holding `lWing` / `rWing` at (∓0.06, 0.3, -0.1), `lArm` / `rArm` at
(∓0.15, 0.3, 0) and `tail` at (0, 0.12, -0.12).
"""

import math

from kit import g_sphere, glow, material, roughen
from shapes import claw, horn, membrane

HEIGHT = 0.8
ANGLES = (-30, 60, 200)

RED = "#b91c1c"


def build(root):
    skin = material("skin", RED, rough=0.5)
    belly = material("belly", "#f87171", rough=0.55)
    dark = material("dark", "#7f1d1d", rough=0.55)
    wing_m = material("wing", "#5c1212", rough=0.6, double=True)
    black = material("horn", "#1c1917", rough=0.35)
    tooth = material("tooth", "#fef3c7", rough=0.4)
    eyes = glow("eyes", (4.0, 3.0, 0.2))
    fire = glow("fire", (4.0, 1.4, 0.2))
    core = glow("core", (4.0, 3.2, 1.2))

    body = root.joint("body")
    s = body.part(skin, sharp=60)
    s.add(roughen(g_sphere(1, 16), 0.008, 9, seed=1), at=(0, 0.22, 0), s=(0.15, 0.16, 0.135))
    body.part(belly, sharp=60).ball(0.12, at=(0, 0.2, 0.07), s=(0.8, 0.9, 0.5), seg=12)
    # crooked legs with clawed feet
    for sx in (-1, 1):
        d = body.part(dark, sharp=60)
        d.tube([(0.07 * sx, 0.1, 0), (0.09 * sx, 0.04, 0.05), (0.075 * sx, -0.04, 0.0)], [0.035, 0.028, 0.022], seg=7)
        for k in (-1, 1):
            claw(body.part(black, sharp=40), (0.075 * sx + k * 0.012, -0.05, 0.015), (0, -0.4, 1), 0.04, 0.009)
    # head: horns, pointed ears, glowing eyes, a wide grin
    hc = (0, 0.45, 0.02)

    def h(x, y, z):
        return (hc[0] + x, hc[1] + y, hc[2] + z)

    s.add(roughen(g_sphere(1, 16), 0.01, 8, seed=4), at=h(0, 0, 0), s=(0.135, 0.125, 0.13))
    body.part(dark, sharp=60).ball(1, at=h(0, 0.045, 0.1), s=(0.11, 0.028, 0.04), seg=10)  # brow
    hb = body.part(black, sharp=40)
    for sx in (-1, 1):
        horn(hb, h(0.07 * sx, 0.08, 0.0), (0.4 * sx, 1, -0.2), 0.17, 0.032, curl=1.6, seg=7, steps=7)
        s.cone(0.045, 0.13, seg=5, at=h(0.13 * sx, 0.01, -0.01), r=(0, 0, -1.25 * sx), s=(0.55, 1, 1))
        body.part(eyes, smooth=False).ball(1, at=h(0.048 * sx, 0.02, 0.112), r=(0, 0, 0.35 * sx), s=(0.028, 0.018, 0.015), seg=8)
    body.part(black, smooth=False).ball(1, at=h(0, -0.045, 0.105), s=(0.07, 0.022, 0.03), seg=10)
    teeth = body.part(tooth, sharp=40)
    for i in range(6):
        x = (i - 2.5) * 0.02
        teeth.cone(0.007, 0.022, seg=3, at=h(x, -0.04, 0.125 - abs(x) * 0.5), r=(math.pi, 0, 0))

    # wings: bony fingers with a membrane, folded out to the side
    for name, sx in (("lWing", -1), ("rWing", 1)):
        wing = body.joint(name, (0.06 * sx, 0.3, -0.1))
        bones = wing.part(dark, sharp=50)
        root_pt = (0.0, 0.0, 0.0)
        elbow = (0.14 * sx, 0.12, -0.02)
        tips = [(0.36 * sx, 0.18, -0.04), (0.38 * sx, 0.04, -0.03), (0.3 * sx, -0.08, -0.02), (0.16 * sx, -0.12, -0.01)]
        bones.tube([root_pt, elbow], [0.018, 0.014], seg=6)
        for t in tips:
            bones.tube([elbow, t], [0.011, 0.004], seg=5)
        claw(wing.part(black, sharp=40), elbow, (0.2 * sx, 1, 0), 0.05, 0.012)
        membrane(wing.part(wing_m, smooth=False), elbow, [(0.05 * sx, 0.06, -0.01)] + tips, sag=0.22)

    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = body.joint(name, (0.15 * sx, 0.3, 0))
        a = arm.part(skin, sharp=60)
        a.tube([(0, 0, 0), (0.01 * sx, -0.08, 0.01), (0.005 * sx, -0.15, 0.03)], [0.03, 0.026, 0.022], seg=7)
        a.ball(0.028, at=(0.005 * sx, -0.16, 0.035), seg=8)
        for k in (-1, 0, 1):
            claw(arm.part(black, sharp=40), (0.005 * sx + k * 0.012, -0.175, 0.05), (0, -0.5, 1), 0.035, 0.007)
        if sx > 0:
            arm.part(fire, smooth=False).add(roughen(g_sphere(1, 12), 0.18, 3, seed=2), at=(0, -0.2, 0.04), s=0.065)
            arm.part(core, smooth=False).ball(0.035, at=(0, -0.2, 0.06), seg=8)

    tail = body.joint("tail", (0, 0.12, -0.12))
    pts = [(0, 0, 0), (0, -0.04, -0.08), (0, -0.02, -0.17), (0, 0.04, -0.23), (0, 0.1, -0.25)]
    tail.part(dark, sharp=60).tube(pts, [0.022, 0.018, 0.014, 0.011, 0.009], seg=6)
    tail.part(black, sharp=40).extrude([(0, -0.03), (0.035, 0.0), (0.0, 0.06), (-0.035, 0.0)], 0.012, at=(0, 0.11, -0.25), r=(0, math.pi / 2, 0))
