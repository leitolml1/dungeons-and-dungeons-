"""
Skeleton warrior: a real bone frame in scraps of rusted armour, a notched
falchion and a split round shield.

Joints (monsters.tsx, Skeleton): `lLeg` / `rLeg` at (∓0.08, 0.36, 0);
`spine` at (0, 0.36, 0) holding `lArm` / `rArm` at (∓0.155, 0.37, 0) and
`head` at (0, 0.5, 0), which holds `jaw` at (0, -0.06, 0.02).
"""

import math

from kit import glow, material
from shapes import bone, skull

HEIGHT = 1.05
ANGLES = (-30, 60, 200)

BONE = "#e7e2d3"
BONE_DARK = "#b9b29f"


def build(root):
    bone_m = material("bone", BONE, rough=0.55)
    bone_d = material("bone_dark", BONE_DARK, rough=0.6)
    rust = material("rust", "#6b5a45", rough=0.5, metal=0.6)
    steel = material("steel", "#8b7f6c", rough=0.35, metal=0.7)
    wood = material("wood", "#5c4630", rough=0.6)
    leather = material("leather", "#3b2618", rough=0.6)
    cloth_m = material("cloth", "#4a1f1f", rough=0.85, double=True)
    void = material("void", "#0a0707", rough=0.9)
    eyes = glow("eyes", (3.5, 0.5, 0.3))

    # ------------------------------------------------------------- legs
    for name, sx in (("lLeg", -1), ("rLeg", 1)):
        leg = root.joint(name, (0.08 * sx, 0.36, 0))
        b = leg.part(bone_m, sharp=60)
        bone(b, (0, -0.01, 0), (0, -0.17, 0.012), 0.022)
        bone(b, (0, -0.18, 0.012), (0, -0.32, 0), 0.019, knob=1.3)
        b.ball(0.026, at=(0, -0.175, 0.03), s=(1, 0.8, 0.6), seg=8)  # kneecap
        feet = leg.part(bone_d, sharp=50)
        feet.box(0.06, 0.025, 0.06, at=(0, -0.335, 0.01))
        for k in (-1, 0, 1):
            feet.tube([(k * 0.02, -0.34, 0.035), (k * 0.024, -0.345, 0.085)], 0.009, seg=5)
        if sx < 0:
            leg.part(rust, bevel=0.004, bevel_seg=1).cyl(0.034, 0.03, 0.11, seg=10, at=(0, -0.25, 0.012), t0=-1.2, tl=2.4, open_ended=True)

    # ------------------------------------------------------------- spine
    spine = root.joint("spine", (0, 0.36, 0))
    b = spine.part(bone_m, sharp=60)
    d = spine.part(bone_d, sharp=50)
    # pelvis: two wings and the sacrum
    for sx in (-1, 1):
        b.ball(1, at=(0.06 * sx, 0.03, -0.01), r=(0, 0, 0.5 * sx), s=(0.06, 0.05, 0.035), seg=10)
    d.ball(1, at=(0, 0.0, -0.03), s=(0.04, 0.05, 0.03), seg=8)
    # vertebrae up the back in a slight S
    for i in range(9):
        y = 0.03 + i * 0.038
        z = -0.035 - 0.015 * math.sin(i / 8 * math.pi)
        d.cyl(0.018, 0.02, 0.026, seg=7, at=(0, y, z))
        b.cone(0.01, 0.03, seg=4, at=(0, y, z - 0.025), r=(-math.pi / 2 - 0.4, 0, 0))
    # ribcage: ribs sweep down to the front, a sternum joins them
    for i, y in enumerate((0.16, 0.21, 0.26, 0.31)):
        r = 0.11 - abs(i - 1.6) * 0.012
        b.torus(r, 0.013, at=(0, y, -0.005), r=(math.pi / 2 + 0.35, 0, -math.pi * 0.3 + math.pi / 2), s=(1, 0.8, 1), rs=5, ts=16, arc=math.pi * 1.6)
    d.box(0.03, 0.17, 0.02, at=(0, 0.24, 0.085), r=(0.15, 0, 0))
    # collar bones
    for sx in (-1, 1):
        bone(b, (0.02 * sx, 0.355, 0.05), (0.145 * sx, 0.375, 0.0), 0.011, knob=1.4)
    # a scrap of rusted pauldron on the left shoulder, strapped on
    plate = spine.part(rust, bevel=0.004, bevel_seg=1, sharp=40)
    for k in range(2):
        plate.ball(0.075 - k * 0.012, at=(-0.17 - k * 0.012, 0.39 - k * 0.03, 0), s=(1, 0.7, 1.05), seg=12, thetal=math.pi * 0.52)
    spine.part(leather, smooth=False).torus(0.12, 0.008, at=(-0.04, 0.3, 0), r=(0, 0, 0.75), s=(1, 1, 0.8), rs=4, ts=16)
    # tattered loincloth front and back, on a belt
    spine.part(leather, smooth=False).torus(0.085, 0.012, at=(0, 0.05, -0.01), r=(math.pi / 2, 0, 0), s=(1.1, 0.85, 1), rs=4, ts=16)
    cloth = spine.part(cloth_m, smooth=False)
    for z, tilt in ((0.075, 0.12), (-0.09, -0.12)):
        cloth.extrude([(-0.06, 0.04), (0.06, 0.04), (0.055, -0.1), (0.02, -0.14), (0.0, -0.11), (-0.03, -0.16), (-0.055, -0.1)], 0.004, at=(0, 0.02, z), r=(tilt, 0, 0))

    # ------------------------------------------------------------- arms
    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = spine.joint(name, (0.155 * sx, 0.37, 0))
        ab = arm.part(bone_m, sharp=60)
        bone(ab, (0, -0.01, 0), (0, -0.17, 0), 0.019)
        bone(ab, (0.006, -0.175, 0.002), (0.006, -0.31, 0.02), 0.011, knob=1.4)
        bone(ab, (-0.008, -0.175, 0.0), (-0.008, -0.31, 0.015), 0.01, knob=1.4)
        hand = arm.part(bone_d, sharp=50)
        hand.ball(0.024, at=(0, -0.33, 0.025), s=(1, 0.8, 0.7), seg=8)
        for k in (-1, 0, 1):
            hand.tube([(k * 0.012, -0.345, 0.03), (k * 0.014, -0.37, 0.05), (k * 0.012, -0.375, 0.07)], 0.006, seg=4)
        if sx > 0:
            _falchion(arm, steel, rust, leather)
        else:
            _shield(arm, wood, rust, leather)

    # ------------------------------------------------------------- head
    head = spine.joint("head", (0, 0.5, 0))
    hb = head.part(bone_m, sharp=60)
    hv = head.part(void, smooth=False)
    skull(hb, hv, head.part(eyes, smooth=False), scale=0.58, at=(0, 0.0, -0.005), menace=0.35, seed=4)
    # rusted kettle helm with a crest, pushed back on the skull
    helm = head.part(rust, bevel=0.003, bevel_seg=1, sharp=40)
    helm.ball(0.132, at=(0, 0.035, -0.015), s=(1, 1, 1.05), seg=18, thetal=math.pi * 0.42)
    helm.torus(0.128, 0.008, at=(0, 0.035 + 0.132 * math.cos(math.pi * 0.42) - 0.005, -0.015), r=(math.pi / 2, 0, 0), s=(1, 1.05, 1), rs=4, ts=24)
    helm.box(0.016, 0.05, 0.2, at=(0, 0.16, -0.02), r=(0.1, 0, 0))
    helm.cone(0.018, 0.07, seg=5, at=(0, 0.19, 0.06), r=(0.5, 0, 0))
    jaw = head.joint("jaw", (0, -0.06, 0.02))
    jb = jaw.part(bone_m, sharp=60)
    jb.torus(0.05, 0.012, at=(0, -0.03, 0.02), r=(math.pi / 2 - 0.15, 0, math.pi), s=(1, 1.2, 1), rs=5, ts=12, arc=math.pi)
    jb.box(0.065, 0.025, 0.03, at=(0, -0.03, 0.065))
    for i in range(5):
        x = (i - 2) * 0.012
        jb.box(0.009, 0.018, 0.009, at=(x, -0.012, 0.07 - abs(x) * 0.3))


def _falchion(arm, steel, rust, leather):
    """Notched, rusted blade in the right hand (the procedural sword's frame)."""
    frame = dict(at=(0, -0.33, 0.03), r=(math.pi / 2 - 0.3, 0, 0))
    blade = arm.part(steel, bevel=0.002, bevel_seg=1, sharp=30).within(**frame)
    blade.extrude([(-0.02, 0.03), (0.024, 0.03), (0.03, 0.2), (0.022, 0.26), (0.03, 0.31), (0.0, 0.42), (-0.022, 0.33), (-0.018, 0.22), (-0.026, 0.16)], 0.01)
    fittings = arm.part(rust, bevel=0.002, bevel_seg=1, sharp=40).within(**frame)
    fittings.box(0.13, 0.026, 0.035).ball(0.02, at=(0, -0.095, 0), seg=8)
    arm.part(leather).within(**frame).cyl(0.014, 0.016, 0.09, seg=8, at=(0, -0.045, 0))


def _shield(arm, wood, rust, leather):
    """A round wooden shield, a chunk split off, iron rim and boss (the procedural shield's frame)."""
    frame = dict(at=(-0.02, -0.25, 0.05), r=(0, -math.pi / 2 + 0.3, math.pi / 2))
    planks = arm.part(wood, bevel=0.003, bevel_seg=1, sharp=30).within(**frame)
    for i in range(5):
        x = (i - 2) * 0.056
        h = math.sqrt(max(0.0, 0.145 ** 2 - x ** 2)) * 2 * (0.6 if i == 4 else 1.0)
        planks.box(0.052, 0.022, h, at=(x, 0, 0))
    iron = arm.part(rust, bevel=0.002, bevel_seg=1, sharp=40).within(**frame)
    iron.torus(0.145, 0.009, at=(0, 0.006, 0), r=(math.pi / 2, 0, -math.pi * 0.05), rs=5, ts=28, arc=math.pi * 1.55)
    iron.ball(0.04, at=(0, 0.01, 0), seg=12, thetal=math.pi / 2)
    for x in (-0.054, 0.054):
        iron.box(0.02, 0.008, 0.2, at=(x, 0.013, 0), r=(0, 0.9, 0))
    arm.part(leather, smooth=False).within(**frame).box(0.03, 0.01, 0.12, at=(0, -0.015, 0))
