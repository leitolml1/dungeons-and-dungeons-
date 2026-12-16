"""
Wraith: a floating shroud in tatters, a deep hood with two cold eyes in the
dark, long skeletal claws and a broken chain trailing from one wrist.

Joints (monsters.tsx, Wraith): `body` at the origin (the game floats it and
tilts it), holding `lArm` / `rArm` at (∓0.2, 0.62, 0.02).
"""

import math

from mathutils import Vector

from kit import TAU, glow, material
from shapes import chain, claw, smooth

HEIGHT = 1.1
ANGLES = (-30, 60, 200)

CLOAK = "#1e293b"


def _shroud(u, v):
    """Narrow at the shoulders, flaring into long uneven tatters below."""
    theta = TAU * u
    y = -0.25 + v * 1.02
    r = 0.33 - 0.17 * v ** 1.3 + 0.03 * math.sin(theta * 7 + v * 3) * (1 - v)
    if v < 0.25:
        tatter = (0.5 + 0.5 * math.sin(theta * 9 + 1.1)) * (0.6 + 0.4 * math.sin(theta * 4))
        y += (0.25 - v) * 1.1 * tatter
        r += 0.03 * math.sin(theta * 13)
    return Vector((r * math.sin(theta), y, r * math.cos(theta) * 0.92))


def _hood(u, v):
    gap = 0.85 * (1 - smooth(0.7, 1.0, v)) + 0.1
    theta = gap + (TAU - 2 * gap) * u
    y = 0.62 + v * 0.36
    r = 0.2 - 0.03 * v - 0.16 * v ** 5 + 0.008 * math.sin(theta * 5)
    back = -0.03 - 0.14 * v ** 3
    return Vector((r * math.sin(theta), y, r * math.cos(theta) * 1.08 + back))


def _sleeve(u, v):
    theta = TAU * u
    y = -0.34 + v * 0.34
    r = 0.075 - 0.035 * v + 0.012 * math.sin(theta * 5)
    if v == 0:
        y += 0.04 * (0.5 + 0.5 * math.sin(theta * 3))
    return Vector((r * math.sin(theta), y, r * math.cos(theta)))


def build(root):
    cloak = material("cloak", CLOAK, rough=0.8, double=True)
    cloak_dark = material("cloak_dark", "#0f172a", rough=0.85, double=True)
    void = material("void", "#020617", rough=1.0)
    bone = material("bone", "#d9d4c5", rough=0.55)
    iron = material("iron", "#4b5563", rough=0.4, metal=0.7)
    eyes = glow("eyes", (0.6, 3.6, 4.0))
    mist = glow("mist", (0.25, 1.2, 1.5))

    body = root.joint("body")
    body.part(cloak, sharp=70).surface(_shroud, 36, 12)
    body.part(cloak_dark, sharp=70).surface(_hood, 26, 8, closed=False)
    face = body.part(void, smooth=False)
    face.ball(0.15, at=(0, 0.76, 0.03), s=(1, 1.05, 0.9), seg=14)
    for sx in (-1, 1):
        body.part(eyes, smooth=False).ball(1, at=(0.05 * sx, 0.78, 0.155), r=(0, 0, 0.3 * sx), s=(0.03, 0.018, 0.012), seg=8)
    # a faint inner glow where the body should be, seen between the tatters
    body.part(mist, smooth=False).cone(0.12, 0.35, seg=8, at=(0, 0.1, 0), r=(math.pi, 0, 0))
    # a clasp and a cracked amulet on the chest
    body.part(iron, sharp=40).torus(0.03, 0.008, at=(0, 0.6, 0.15), rs=4, ts=10)

    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = body.joint(name, (0.2 * sx, 0.62, 0.02))
        arm.part(cloak, sharp=70).surface(_sleeve, 12, 5)
        b = arm.part(bone, sharp=50)
        b.tube([(0, -0.28, 0.01), (0, -0.36, 0.03)], 0.016, seg=6)
        b.ball(0.022, at=(0, -0.37, 0.035), s=(1, 0.8, 0.8), seg=8)
        for k in (-1, 0, 1):
            pts = [(k * 0.014, -0.38, 0.04), (k * 0.02, -0.43, 0.06), (k * 0.022, -0.47, 0.1)]
            b.tube(pts, [0.007, 0.006, 0.005], seg=5)
            claw(b, pts[-1], (0, -0.3, 1), 0.035, 0.006)
        if sx < 0:
            iron_p = arm.part(iron, sharp=40)
            iron_p.cyl(0.03, 0.03, 0.03, seg=10, at=(0, -0.3, 0.015))
            chain(iron_p, (0, -0.31, 0.015), (0.02, -0.62, -0.05), 7, r=0.009)
