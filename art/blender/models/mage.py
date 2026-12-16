"""
Mage (class 1): a robe to the floor with a frayed hem, a mantle and a hanging
tome; a deep cowl with cold eyes under a tall, bent hat; a gnarled staff
whose orb grows and changes colour with the weapon tier. Shared body and
joints in hero.py.
"""

import math

from mathutils import Vector

from hero import HAND_Y, HEAD_SCALE, HEAD_Y, TIER, Mats, armor_variants, arms, cape, head_joint, hood_fn, legs, shadowed, show_tier, torso_base
from kit import TAU, glow, material, rgb

HEIGHT = 1.35
ANGLES = (-30, 60, 200)


def _robe(u, v):
    theta = TAU * u
    y = -0.37 + v * 0.47
    r = 0.3 + (0.2 - 0.3) * v + 0.018 * math.sin(theta * 9 + v * 2) * (1 - v)
    if v == 0:
        y += 0.035 * (0.5 + 0.5 * math.sin(theta * 13)) * (0.5 + 0.5 * math.sin(theta * 3))
    return Vector((r * math.sin(theta), y, r * math.cos(theta) * 0.92))


def _mantle(u, v):
    """A short shoulder cape in the class colour, scalloped at the edge."""
    theta = TAU * u
    y = 0.3 + v * 0.17
    r = 0.28 + (0.13 - 0.28) * v
    if v == 0:
        y += 0.025 * (0.5 + 0.5 * math.cos(theta * 8))
    return Vector((r * math.sin(theta), y, r * math.cos(theta) * 0.92))


def _hat_tip():
    """The cone of the hat, bending back at the tip."""
    pts, radii = [], []
    for k in range(9):
        t = k / 8
        bend = max(0.0, t - 0.55) / 0.45
        pts.append((0, t * 0.5, -0.02 - 0.22 * bend ** 2))
        radii.append(0.2 * (1 - t) ** 0.9 + 0.006)
    return pts, radii


def build(root):
    m = Mats(1)
    legs(root, m)
    torso = torso_base(root, m)
    robe = torso.part(m.tunic, sharp=70)
    robe.surface(_robe, 30, 6)
    mantle = torso.part(m.cloth, sharp=60)
    mantle.surface(_mantle, 26, 3)
    trim = torso.part(m.cloth, sharp=50)
    trim.torus(0.3, 0.014, at=(0, -0.35, 0), r=(math.pi / 2, 0, 0), s=(1, 0.92, 1), rs=4, ts=36)
    trim.tube([(0, -0.34, 0.285), (0, -0.1, 0.24), (0, 0.1, 0.17)], 0.02, seg=5)  # a band down the front
    # the tome hanging from the belt, on a chain
    tome = dict(at=(0.17, 0.04, 0.1), r=(0, -0.5, 0.15))
    torso.part(material("tome", "#4a3423", rough=0.6), bevel=0.004, bevel_seg=1, sharp=35).within(**tome).box(0.1, 0.13, 0.045)
    torso.part(material("pages", "#e7dcc0", rough=0.7), smooth=False).within(**tome).box(0.09, 0.115, 0.034, at=(0.008, 0, 0))
    torso.part(m.brass, sharp=40).within(**tome).box(0.03, 0.03, 0.05, at=(0, 0.0, 0.0)).ball(0.012, at=(-0.03, 0.065, 0), seg=6)

    hands = arms(torso, m)
    cape(torso, m)
    armor_variants(torso, m)

    head = head_joint(torso)
    f = dict(s=HEAD_SCALE)
    shadowed(head, m, m.tunic, at=0.2, spread=0.07)
    head.part(m.hood, sharp=70).within(**f).surface(hood_fn(0.31, 0.12), 28, 9, closed=False)
    hat = head.part(material("hat", "#1f1a29", rough=0.78), sharp=60).within(**f)
    hat.cyl(0.43, 0.45, 0.025, seg=36, at=(0, HEAD_Y + 0.19, 0), r=(-0.12, 0, 0))
    pts, radii = _hat_tip()
    hat.within(at=(0, HEAD_Y + 0.2, -0.02), r=(-0.2, 0, 0.06)).tube(pts, radii, seg=16)
    head.part(m.cloth, sharp=50).within(**f).within(at=(0, HEAD_Y + 0.2, -0.02), r=(-0.2, 0, 0.06)).torus(0.19, 0.022, at=(0, 0.03, -0.004), r=(math.pi / 2, 0, 0), rs=6, ts=26)

    # off hand: a spark that never changes
    hands["lArm"].part(glow("spark", (0.8, 1.6, 4.0)), smooth=False).ball(0.045, at=(0, HAND_Y - 0.06, 0.05), seg=10)
    for tier in range(4):
        _staff(hands["rArm"], m, tier)


def _staff(arm, m, tier):
    node = arm.joint(f"weapon_t{tier}")
    node.obj["joint"] = False
    base = Vector((0, HAND_Y, 0.03))
    wood = node.part(material("staff", "#3a2a1c", rough=0.6), sharp=50)
    pts, radii = [], []
    for k in range(10):
        t = k / 9
        pts.append(tuple(base + Vector((0.012 * math.sin(t * 11), -0.27 + t * 0.95, 0.01 * math.cos(t * 8)))))
        radii.append(0.03 - 0.008 * t + 0.006 * math.sin(t * 17) ** 2)
    wood.tube(pts, radii, seg=7)
    top = base + Vector((0, 0.7, 0))
    gold = node.part(m.gold, sharp=40)
    gold.torus(0.08 + tier * 0.006, 0.02, at=tuple(top), rs=5, ts=18)
    for k in range(3):
        a = k / 3 * TAU
        gold.tube([tuple(top + Vector((0, -0.07, 0))), tuple(top + Vector((math.sin(a) * 0.07, 0.0, math.cos(a) * 0.07))), tuple(top + Vector((math.sin(a) * 0.04, 0.1, math.cos(a) * 0.04)))], [0.014, 0.012, 0.004], seg=5)
    if tier == 3:
        gold.torus(0.13, 0.01, at=tuple(top + Vector((0, 0.02, 0))), r=(0, 0, 0), rs=4, ts=20, arc=math.pi * 1.2)
    orb_c = tuple(c * 3 for c in rgb(TIER[tier])) if tier >= 2 else (1.4, 1.0, 4.0)
    node.part(glow(f"orb_t{tier}", orb_c), smooth=False).ball(0.075 + tier * 0.012, at=tuple(top + Vector((0, 0.02, 0))), seg=14)


def arrange():
    show_tier(0)

