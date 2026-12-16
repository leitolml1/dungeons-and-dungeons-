"""
Swordsman (class 0): worn plate over a faded tabard, a closed great helm with
ember eyes behind the visor, a riveted buckler and a sword that changes with
every weapon tier. See hero.py for the shared body and joints.
"""

import math

from hero import HAND_Y, HEAD_SCALE, HEAD_Y, TIER, Mats, armor_variants, arms, cape, head_joint, legs, torso_base
from kit import g_lathe, glow, material, rgb

HEIGHT = 1.15
ANGLES = (-30, 60, 200)

GREAT_HELM = [(0.255, -0.2), (0.262, -0.17), (0.245, -0.12), (0.238, 0.02), (0.236, 0.14), (0.222, 0.24), (0.19, 0.31), (0.13, 0.365), (0.06, 0.392), (0.0, 0.398)]


def build(root):
    m = Mats(0)
    legs(root, m)
    torso = torso_base(root, m)
    plate = torso.part(material("breastplate", "#6b717c", rough=0.3, metal=0.6), bevel=0.004, bevel_seg=1, sharp=40)
    plate.lathe([(0.175, 0.14), (0.205, 0.24), (0.21, 0.32), (0.19, 0.4), (0.14, 0.45)], 20, at=(0, 0, 0.012), s=(1.02, 1, 0.9), t0=-1.35, tl=2.7)
    plate.box(0.03, 0.26, 0.03, at=(0, 0.28, 0.185), r=(0.08, math.pi / 4, 0))  # ridge
    for k in range(3):  # plackart lames over the belly
        plate.cyl(0.165 - k * 0.004, 0.16 - k * 0.004, 0.04, seg=16, at=(0, 0.14 - k * 0.035, 0.012), t0=-1.2, tl=2.4, open_ended=True, s=(1, 1, 0.9))
    tab = torso.part(m.dark, sharp=60)
    tab.box(0.13, 0.28, 0.02, at=(0, -0.02, 0.175), r=(0.12, 0, 0))
    torso.part(m.gold, sharp=40).box(0.14, 0.02, 0.025, at=(0, -0.15, 0.19), r=(0.12, 0, 0))
    tassets = torso.part(material("tasset", "#555b65", rough=0.35, metal=0.6), bevel=0.004, bevel_seg=1, sharp=40)
    for s in (-1, 1):
        for k in range(2):
            tassets.box(0.11, 0.08, 0.2, at=(0.15 * s, 0.03 - k * 0.07, 0.06), r=(0.1, 0, 0.18 * s))
    torso.part(m.iron, bevel=0.004, bevel_seg=1, sharp=40).cyl(0.13, 0.17, 0.07, seg=16, at=(0, 0.46, 0))  # gorget

    hands = arms(torso, m)
    cape(torso, m)
    armor_variants(torso, m)

    head = head_joint(torso)
    f = dict(s=HEAD_SCALE)
    helm = head.part(m.iron, bevel=0.004, bevel_seg=1, sharp=35).within(**f)
    helm.add(g_lathe(GREAT_HELM, 28, cap_top=True), at=(0, HEAD_Y, 0))
    band = head.part(m.iron_light, bevel=0.003, bevel_seg=1, sharp=35).within(**f)
    band.torus(0.238, 0.014, at=(0, HEAD_Y + 0.1, 0), r=(math.pi / 2, 0, 0), rs=6, ts=32)
    band.box(0.035, 0.32, 0.03, at=(0, HEAD_Y + 0.04, 0.245))  # nasal ridge
    ridge = [(0, y + 0.015, r + 0.015) for r, y in GREAT_HELM[4:]] + [(0, y + 0.015, -r - 0.015) for r, y in reversed(GREAT_HELM[4:-1])]
    band.tube([(x, y + HEAD_Y, z) for x, y, z in ridge], 0.022, seg=4, s=(0.6, 1, 1))  # crest
    for j in range(8):
        a = j / 8 * math.tau
        band.ball(0.012, at=(math.sin(a) * 0.25, HEAD_Y + 0.1, math.cos(a) * 0.25), seg=6, rings=3)
    void = head.part(m.void, smooth=False).within(**f)
    void.box(0.3, 0.035, 0.04, at=(0, HEAD_Y + 0.03, 0.235))  # visor slit
    for x in (-0.08, -0.04, 0.04, 0.08):
        void.box(0.012, 0.06, 0.02, at=(x, HEAD_Y - 0.09, 0.245))  # breaths
    eyes = head.part(m.eye, smooth=False).within(**f)
    for s in (-1, 1):
        eyes.ball(0.014, at=(0.07 * s, HEAD_Y + 0.03, 0.258), s=(1.6, 0.6, 0.5), seg=8)
    head.part(material("gorget_low", "#555b65", rough=0.35, metal=0.6), sharp=40).within(**f).cyl(0.2, 0.27, 0.1, seg=22, at=(0, HEAD_Y - 0.22, 0))

    # the buckler never changes; the sword does, tier by tier
    shield = hands["lArm"]
    buck = dict(at=(-0.06, HAND_Y + 0.06, 0.05), r=(0, 0, math.pi / 2))
    sp = shield.part(material("buckler", "#4a4f58", rough=0.38, metal=0.55), bevel=0.004, bevel_seg=1, sharp=40).within(**buck)
    sp.cyl(0.18, 0.18, 0.04, seg=28)
    sp.torus(0.13, 0.01, at=(0, 0.024, 0), r=(math.pi / 2, 0, 0), rs=4, ts=28)
    shield.part(m.cloth, sharp=40).within(**buck).torus(0.172, 0.022, at=(0, 0.024, 0), r=(math.pi / 2, 0, 0), rs=6, ts=30)
    boss = shield.part(m.steel, sharp=40).within(**buck)
    boss.ball(0.055, at=(0, 0.03, 0), s=(1, 0.6, 1), seg=14)
    boss.cone(0.02, 0.05, seg=6, at=(0, 0.075, 0))
    for j in range(8):
        a = j / 8 * math.tau
        boss.ball(0.01, at=(math.sin(a) * 0.15, 0.024, math.cos(a) * 0.15), seg=6, rings=3)

    for tier in range(4):
        _sword(hands["rArm"], m, tier)


def _sword(arm, m, tier):
    node = arm.joint(f"weapon_t{tier}")
    node.obj["joint"] = False
    if tier <= 1:
        blade_m = material(f"blade_t{tier}", "#aab1bc", rough=0.22, metal=0.6)
    else:
        blade_m = material(f"blade_t{tier}", TIER[tier], rough=0.22, metal=0.6, emissive=TIER[tier], ei=0.9 if tier == 3 else 0.55)
    frame = dict(at=(0, HAND_Y, 0.04), r=(math.pi / 2 - 0.2, 0, 0))
    length = 0.56 + tier * 0.06
    half = (0.075 + tier * 0.008) / 2
    blade = node.part(blade_m, bevel=0.003, bevel_seg=1, sharp=25).within(**frame)
    tip = length * 0.16
    blade.extrude([(-half, 0.075), (half, 0.075), (half * 0.92, 0.075 + length - tip), (0, 0.075 + length), (-half * 0.92, 0.075 + length - tip)], 0.016)
    fuller = node.part(material("fuller", "#3e434b", rough=0.4, metal=0.6), smooth=False).within(**frame)
    fuller.box(0.012, length * 0.62, 0.018, at=(0, 0.075 + length * 0.36, 0))
    if tier >= 2:
        rune = node.part(glow(f"rune_t{tier}", tuple(c * 2.4 for c in rgb(TIER[tier]))), smooth=False).within(**frame)
        rune.box(0.006, length * 0.5, 0.02, at=(0, 0.075 + length * 0.36, 0))
    guard = node.part(m.gold, bevel=0.003, bevel_seg=1, sharp=35).within(**frame)
    guard.box(0.2 + tier * 0.02, 0.03, 0.04, at=(0, 0.06, 0))
    for sd in (-1, 1):
        guard.cone(0.02, 0.06 + tier * 0.012, seg=6, at=((0.105 + tier * 0.01) * sd, 0.045, 0), r=(0, 0, -0.5 * sd))
        if tier == 3:
            guard.cone(0.016, 0.09, seg=5, at=(0.07 * sd, 0.1, 0), r=(0, 0, -1.0 * sd))  # winged guard
    guard.ball(0.036, at=(0, -0.1, 0), s=(1, 0.85, 1), seg=12)
    grip = node.part(material("grip", "#2b1d14", rough=0.75), smooth=False).within(**frame)
    for y in (0.025, -0.005, -0.035, -0.065):
        grip.cyl(0.026, 0.024, 0.026, seg=10, at=(0, y, 0))


def arrange():
    from hero import show_tier

    show_tier(0)
