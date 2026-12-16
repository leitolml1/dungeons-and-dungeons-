"""
Rogue (class 2): leather and straps, a row of throwing knives, a deep cowl
with a cloth mask so only the eyes catch the light, and a pair of daggers
that change with the weapon tier. Shared body and joints in hero.py.
"""

import math

from hero import HAND_Y, HEAD_SCALE, HEAD_Y, TIER, Mats, armor_variants, arms, cape, head_joint, hood_fn, legs, shadowed, show_tier, torso_base
from kit import material

HEIGHT = 1.15
ANGLES = (-30, 60, 200)


def build(root):
    m = Mats(2)
    legs(root, m)
    torso = torso_base(root, m)
    straps = torso.part(m.strap, smooth=False)
    for y, rz in ((0.32, 0.55), (0.2, -0.55)):
        straps.torus(0.19, 0.016, at=(0, y, 0.01), r=(0, 0, rz), s=(1, 1, 0.86), rs=4, ts=26, arc=math.pi)
    knives = torso.part(material("knife", "#9aa2ad", rough=0.3, metal=0.6), sharp=30)
    handles = torso.part(m.leather, smooth=False)
    for k, x in enumerate((-0.06, 0.0, 0.06)):
        frame = dict(at=(x + 0.05, 0.3 - k * 0.03, 0.172), r=(0, 0, 0.55))
        knives.within(**frame).extrude([(-0.012, 0.0), (0.012, 0.0), (0.0, 0.08)], 0.006)
        handles.within(**frame).box(0.016, 0.035, 0.012, at=(0, -0.018, 0))
    for s in (-1, 1):
        torso.part(m.leather, sharp=50).ball(0.05, at=(0.15 * s, 0.08, 0.13), s=(1, 0.9, 0.7), seg=10)  # pouches
    torso.part(m.leather, bevel=0.003, bevel_seg=1, sharp=40).ball(0.11, at=(-0.22, 0.4, 0), s=(1.05, 0.6, 1.0), seg=14, thetal=math.pi / 2)  # leather pauldron
    scarf = torso.part(m.dark, sharp=60)
    scarf.torus(0.13, 0.04, at=(0, 0.45, 0), r=(math.pi / 2, 0, 0), s=(1, 0.9, 1), rs=6, ts=20)
    scarf.tube([(0.06, 0.44, 0.1), (0.09, 0.34, 0.15), (0.1, 0.22, 0.16)], [0.035, 0.03, 0.02], seg=6)

    hands = arms(torso, m)
    cape(torso, m)
    armor_variants(torso, m)

    head = head_joint(torso)
    f = dict(s=HEAD_SCALE)
    shadowed(head, m, m.dark, at=0.2, spread=0.065)
    head.part(material("mask", "#1b1814", rough=0.8, double=True), sharp=60).within(**f).ball(0.2, at=(0, HEAD_Y - 0.09, 0.12), seg=20, thetal=math.pi * 0.5, theta0=math.pi * 0.42)
    head.part(m.hood, sharp=70).within(**f).surface(hood_fn(0.3, 0.3), 28, 9, closed=False)

    for tier in range(4):
        _dagger(hands["rArm"], m, tier, "weapon", (0, HAND_Y, 0.04), length=0.24 + tier * 0.03, width=0.06 + tier * 0.006)
        _dagger(hands["lArm"], m, tier, "offhand", (0, HAND_Y, 0.04), length=0.2 + tier * 0.03, width=0.05 + tier * 0.005, curved=True)


def _blade_mat(m, tier):
    if tier <= 1:
        return material(f"blade_t{tier}", "#d1fae5", rough=0.15, metal=0.5, emissive="#4a7a64", ei=0.25)
    return material(f"blade_t{tier}", TIER[tier], rough=0.15, metal=0.5, emissive=TIER[tier], ei=0.9 if tier == 3 else 0.55)


def _dagger(arm, m, tier, slot, at, length, width, curved=False):
    node = arm.joint(f"{slot}_t{tier}")
    node.obj["joint"] = False
    frame = dict(at=at, r=(math.pi / 2, 0, 0))
    blade = node.part(_blade_mat(m, tier), bevel=0.002, bevel_seg=1, sharp=25).within(**frame)
    w = width / 2
    if curved:
        blade.extrude([(-w, 0.03), (w, 0.03), (w * 1.2, 0.03 + length * 0.5), (w * 0.3, 0.03 + length), (-w * 0.4, 0.03 + length * 0.55)], 0.012)
    else:
        blade.extrude([(-w, 0.03), (w, 0.03), (w * 0.8, 0.03 + length * 0.6), (0, 0.03 + length), (-w * 0.8, 0.03 + length * 0.6)], 0.012)
    guard = node.part(material("guard", "#4b5563", rough=0.35, metal=0.4), sharp=35).within(**frame)
    guard.box(0.07 + tier * 0.01, 0.018, 0.026, at=(0, 0.025, 0))
    guard.ball(0.016, at=(0, -0.075, 0), seg=8)
    node.part(m.leather, smooth=False).within(**frame).cyl(0.016, 0.016, 0.08, seg=8, at=(0, -0.025, 0))


def arrange():
    show_tier(0)
