"""
Bard (class 3): a doublet with brass buttons and a high collar, a lute slung
on the back, a wide-brimmed hat with a broken plume over a shadowed face,
and a flute whose charm glows brighter with the weapon tier. Shared body and
joints in hero.py; the floating notes stay procedural.
"""

import math

from hero import HAND_Y, HEAD_SCALE, HEAD_Y, TIER, Mats, armor_variants, arms, cape, head_joint, legs, shadowed, show_tier, torso_base
from kit import glow, material, rgb

HEIGHT = 1.2
ANGLES = (-30, 60, 200)


def build(root):
    m = Mats(3)
    legs(root, m)
    torso = torso_base(root, m)
    collar = torso.part(material("collar", "#3d1a25", rough=0.7, double=True), sharp=60)
    collar.cyl(0.16, 0.12, 0.14, seg=20, at=(0, 0.48, -0.02), open_ended=True)
    buttons = torso.part(m.brass, sharp=40)
    for y in (0.34, 0.27, 0.2, 0.13):
        buttons.ball(0.016, at=(0, y, 0.188 - (0.34 - y) * 0.05), seg=8, rings=4)
    torso.part(m.cloth, sharp=50).tube([(-0.17, 0.4, 0.05), (-0.02, 0.24, 0.17), (0.15, 0.06, 0.12)], 0.022, seg=6)  # sash
    # the lute on the back
    lute = dict(at=(0.02, 0.24, -0.2), r=(0.1, 0, 0.7))
    wood = torso.part(material("lute", "#5e3a1d", rough=0.45), sharp=50).within(**lute)
    wood.ball(0.14, s=(1, 1.2, 0.5), seg=18)
    wood.box(0.045, 0.28, 0.035, at=(0, 0.27, 0))
    wood.box(0.06, 0.08, 0.03, at=(0, 0.44, -0.01), r=(-0.5, 0, 0))  # pegbox
    torso.part(m.void, smooth=False).within(**lute).ball(0.04, at=(0, 0, 0.068), s=(1, 1, 0.2), seg=12)
    strings = torso.part(material("strings", "#d8d2c0", rough=0.3, metal=0.5), smooth=False).within(**lute)
    for x in (-0.012, 0.0, 0.012):
        strings.box(0.003, 0.4, 0.003, at=(x, 0.16, 0.072))

    hands = arms(torso, m)
    cape(torso, m)
    armor_variants(torso, m)

    head = head_joint(torso)
    f = dict(s=HEAD_SCALE)
    shadowed(head, m, material("hair", "#2a1a12", rough=0.8), at=0.2, spread=0.07)
    head.part(material("muffler", "#3d1a25", rough=0.75), sharp=60).within(**f).cyl(0.2, 0.17, 0.16, seg=22, at=(0, HEAD_Y - 0.12, 0.05))
    hat = head.part(material("hat", "#1f1418", rough=0.7), bevel=0.004, bevel_seg=1, sharp=40).within(**f)
    brim = dict(at=(0, HEAD_Y + 0.16, 0), r=(-0.1, 0, 0.12))
    hat.within(**brim).lathe([(0.45, -0.012), (0.46, 0.0), (0.44, 0.02), (0.22, 0.02), (0.0, 0.02)], 36, cap_bottom=True)
    hat.within(**brim).cyl(0.17, 0.21, 0.22, seg=24, at=(0.02, 0.12, -0.01))
    head.part(m.gold, sharp=40).within(**f).within(**brim).torus(0.205, 0.022, at=(0.02, 0.05, -0.01), r=(math.pi / 2, 0, 0), rs=5, ts=26)
    plume = head.part(material("plume", "#cfc6b0", rough=0.7), sharp=60).within(**f)
    plume.tube([(-0.17, HEAD_Y + 0.28, -0.08), (-0.27, HEAD_Y + 0.42, -0.16), (-0.33, HEAD_Y + 0.48, -0.3), (-0.31, HEAD_Y + 0.44, -0.4)], [0.012, 0.03, 0.026, 0.006], seg=8)

    for tier in range(4):
        _flute(hands["rArm"], m, tier)


def _flute(arm, m, tier):
    node = arm.joint(f"weapon_t{tier}")
    node.obj["joint"] = False
    frame = dict(at=(0, HAND_Y, 0.05), r=(math.pi / 2 - 0.4, 0, 0))
    body = node.part(material("flute", "#cbb994", rough=0.45), sharp=50).within(**frame)
    body.cyl(0.022, 0.022, 0.32, seg=12, at=(0, 0.13, 0))
    rings = node.part(m.brass, sharp=40).within(**frame)
    for y in (-0.02, 0.26):
        rings.torus(0.024, 0.006, at=(0, y, 0), r=(math.pi / 2, 0, 0), rs=4, ts=12)
    holes = node.part(m.void, smooth=False).within(**frame)
    for y in (0.06, 0.1, 0.14, 0.18):
        holes.ball(0.007, at=(0, y, 0.02), s=(1, 1, 0.4), seg=6, rings=3)
    charm = tuple(c * 3 for c in rgb(TIER[tier])) if tier >= 2 else (3.0, 2.2, 0.6)
    node.part(glow(f"charm_t{tier}", charm), smooth=False).within(**frame).ball(0.035 + tier * 0.008, at=(0, 0.3, 0), seg=12)


def arrange():
    show_tier(0)
