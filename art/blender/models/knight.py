"""
Bone Knight, guardian of the crypts: a giant skeleton in satin plate, a torn
banner-blue cape, a rune-etched greatsword and a tower shield with a skull.

Built at unit scale: the game wraps it in a 2.3x group (bosses.tsx,
BoneKnight). Joints: `torso` at (0, 0.44, 0) holding `cape` (0, 0.42,
-0.16), `lArm` / `rArm` (∓0.28, 0.38, 0) and `head` (0, 0.58, 0.01).
"""

import math

from mathutils import Vector

from kit import TAU, glow, material
from shapes import bone, horn, skull

HEIGHT = 1.25
WIDTH = 0.9
ANGLES = (-30, 60, 200)

IRON = "#9aa3b2"
IRON_DARK = "#667080"
BONE = "#e7e2d3"
RUNE = (0.6, 1.7, 4.0)


def _cape(u, v):
    """A heavy cape hanging from the shoulders, torn into strips at the hem."""
    x = (u - 0.5) * (0.36 + 0.14 * (1 - v))
    y = -0.66 + v * 0.66
    z = -0.03 - 0.05 * (1 - v) + 0.02 * math.sin(u * 9)
    if v == 0:
        y += 0.12 * (0.5 + 0.5 * math.sin(u * 23)) * (0.4 + 0.6 * abs(math.sin(u * 7)))
    return Vector((x, y, z))


def build(root):
    iron = material("iron", IRON, rough=0.42, metal=0.3)
    iron_d = material("iron_dark", IRON_DARK, rough=0.45, metal=0.3)
    bone_m = material("bone", BONE, rough=0.55)
    blade_m = material("blade", "#cbd5e1", rough=0.25, metal=0.6)
    leather = material("leather", "#4b3621", rough=0.6)
    cape_m = material("cape", "#1e3a8a", rough=0.85, double=True)
    void = material("void", "#05070c", rough=0.9)
    rune = glow("rune", RUNE)

    # legs: bone thighs, greaves, knee cops and sabatons
    for sx in (-1, 1):
        x = 0.11 * sx
        b = root.part(bone_m, sharp=60)
        bone(b, (x, 0.42, 0), (x, 0.22, 0.01), 0.045, knob=1.2)
        p = root.part(iron, bevel=0.006, bevel_seg=1, sharp=40)
        p.cyl(0.075, 0.09, 0.2, seg=10, at=(x, 0.15, 0.02))
        p.ball(0.06, at=(x, 0.28, 0.06), s=(1, 0.8, 0.9), seg=10)
        p.cone(0.03, 0.06, seg=5, at=(x, 0.28, 0.12), r=(math.pi / 2, 0, 0))
        root.part(iron_d, bevel=0.006, bevel_seg=1, sharp=40).box(0.13, 0.06, 0.22, at=(x, 0.03, 0.06))
        root.part(iron_d, sharp=40).cone(0.065, 0.06, seg=4, at=(x, 0.04, 0.18), r=(math.pi / 2, math.pi / 4, 0), s=(1, 1, 0.5))

    torso = root.joint("torso", (0, 0.44, 0))
    pl = torso.part(iron, bevel=0.006, bevel_seg=1, sharp=40)
    pd = torso.part(iron_d, bevel=0.006, bevel_seg=1, sharp=40)
    # faulds: overlapping skirt plates
    for k in range(3):
        pd.cyl(0.175 + k * 0.012, 0.16 + k * 0.012, 0.05, seg=12, at=(0, 0.05 - k * 0.045, 0), open_ended=True)
    # cuirass: a curved breastplate with a ridge, over a backplate
    pl.lathe([(0.17, 0.08), (0.2, 0.18), (0.235, 0.3), (0.2, 0.4), (0.12, 0.45)], 14, s=(1, 1, 0.82), cap_bottom=True, cap_top=True)
    pl.box(0.03, 0.3, 0.03, at=(0, 0.27, 0.19), r=(0.15, math.pi / 4, 0))
    torso.part(rune, smooth=False).box(0.045, 0.18, 0.02, at=(0, 0.26, 0.198), r=(0.13, 0, 0))
    # the ribs show through a rent in the side of the cuirass
    rb = torso.part(bone_m, sharp=60)
    for i in range(3):
        rb.torus(0.19, 0.012, at=(0.03, 0.17 + i * 0.05, 0), r=(math.pi / 2, 0, 0), s=(1, 0.8, 1), rs=4, ts=10, arc=0.9)
    torso.part(void, smooth=False).ball(1, at=(0.19, 0.22, 0.02), s=(0.04, 0.09, 0.06), seg=8)
    # gorget and layered pauldrons with bone spikes
    pd.cyl(0.13, 0.16, 0.07, seg=12, at=(0, 0.46, 0))
    for sx in (-1, 1):
        for k in range(3):
            pl.ball(0.13 - k * 0.012, at=(0.25 * sx + 0.025 * sx * k, 0.4 - 0.04 * k, 0), s=(1.05, 0.75, 1.05), seg=14, thetal=math.pi / 2)
        for i in range(2):
            horn(torso.part(bone_m, sharp=50), (0.27 * sx, 0.46, (i - 0.5) * 0.08), (0.45 * sx, 1, 0), 0.16, 0.026, curl=0.5)
    # belt with a skull buckle
    torso.part(leather, smooth=False).torus(0.17, 0.016, at=(0, 0.09, 0), r=(math.pi / 2, 0, 0), s=(1, 0.85, 1), rs=4, ts=16)
    skull(torso.part(bone_m, sharp=60), torso.part(void, smooth=False), scale=0.22, at=(0, 0.09, 0.155), teeth=False, seed=8)

    cape = torso.joint("cape", (0, 0.42, -0.16))
    cape.part(cape_m, sharp=70).surface(_cape, 10, 8, closed=False)
    cape.part(iron_d, sharp=40).torus(0.025, 0.008, at=(0.16, 0.0, -0.02), rs=4, ts=10).torus(0.025, 0.008, at=(-0.16, 0.0, -0.02), rs=4, ts=10)

    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = torso.joint(name, (0.28 * sx, 0.38, 0))
        bone(arm.part(bone_m, sharp=60), (0, -0.02, 0), (0, -0.16, 0), 0.04, knob=1.2)
        vam = arm.part(iron, bevel=0.005, bevel_seg=1, sharp=40)
        vam.cyl(0.065, 0.058, 0.16, seg=10, at=(0, -0.24, 0))
        vam.ball(0.055, at=(0, -0.16, -0.02), s=(1, 0.8, 1), seg=10)  # elbow cop
        arm.part(iron_d, bevel=0.004, bevel_seg=1, sharp=40).ball(0.058, at=(0, -0.33, 0.02), s=(1, 0.8, 1.1), seg=10)
        if sx > 0:
            _greatsword(arm, blade_m, iron_d, leather, rune)
        else:
            _tower_shield(arm, iron_d, iron, bone_m, void, rune)

    head = torso.joint("head", (0, 0.58, 0.01))
    skull(head.part(bone_m, sharp=60), head.part(void, smooth=False), None, scale=0.6, at=(0, -0.01, 0.0), menace=0.4, seed=2)
    helm = head.part(iron, bevel=0.005, bevel_seg=1, sharp=40)
    helm.ball(0.15, at=(0, 0.03, 0), seg=18, thetal=math.pi * 0.58, phi0=math.pi / 2 + 0.7, phil=TAU - 1.4)
    helm.box(0.025, 0.07, 0.3, at=(0, 0.17, -0.01))  # crest
    head.part(rune, smooth=False).box(0.15, 0.022, 0.03, at=(0, 0.0, 0.125))
    for sx in (-1, 1):
        horn(head.part(bone_m, sharp=50), (0.12 * sx, 0.09, 0), (0.9 * sx, 0.6, -0.1), 0.24, 0.035, curl=1.4, seg=7, steps=7)


def _greatsword(arm, blade_m, iron_d, leather, rune):
    frame = dict(at=(0, -0.34, 0.05), r=(math.pi / 2 - 0.15, 0, 0))
    blade = arm.part(blade_m, bevel=0.003, bevel_seg=1, sharp=25).within(**frame)
    blade.extrude([(-0.04, 0.08), (0.04, 0.08), (0.042, 0.8), (0.0, 0.94), (-0.042, 0.8)], 0.022)
    arm.part(rune, smooth=False).within(**frame).box(0.016, 0.62, 0.026, at=(0, 0.45, 0))
    guard = arm.part(iron_d, bevel=0.004, bevel_seg=1, sharp=40).within(**frame)
    guard.box(0.28, 0.045, 0.06, at=(0, 0.06, 0))
    for sx in (-1, 1):
        guard.cone(0.03, 0.08, seg=5, at=(0.15 * sx, 0.08, 0), r=(0, 0, -sx * 0.9))
    guard.ball(0.035, at=(0, -0.13, 0), seg=10)
    arm.part(leather, smooth=False).within(**frame).cyl(0.025, 0.025, 0.14, seg=8, at=(0, -0.04, 0))


def _tower_shield(arm, iron_d, iron, bone_m, void, rune):
    frame = dict(at=(-0.06, -0.22, 0.12), r=(0, -0.3, 0))
    face = arm.part(iron_d, bevel=0.006, bevel_seg=1, sharp=35).within(**frame)
    face.extrude([(-0.18, 0.25), (0.18, 0.25), (0.19, -0.1), (0.0, -0.27), (-0.19, -0.1)], 0.04)
    rim = arm.part(iron, bevel=0.003, bevel_seg=1, sharp=35).within(**frame)
    pts = [(-0.18, 0.25), (0.18, 0.25), (0.19, -0.1), (0.0, -0.27), (-0.19, -0.1), (-0.18, 0.25)]
    rim.tube([(x, y, 0.024) for x, y in pts], 0.014, seg=5)
    rim.box(0.3, 0.05, 0.012, at=(0, 0.0, 0.025))
    skull(arm.part(bone_m, sharp=60).within(**frame), arm.part(void, smooth=False).within(**frame), arm.part(rune, smooth=False).within(**frame), scale=0.45, at=(0, 0.06, 0.0), teeth=True, seed=5)
