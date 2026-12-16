"""
Goblin raider: hunched, big notched ears, hooked nose and an underbite,
leather scraps, a dented cap and a spiked club.

Joints (monsters.tsx, Goblin): `lLeg` / `rLeg` at (∓0.08, 0.24, 0);
`body` at (0, 0.24, 0) holding `lArm` / `rArm` at (∓0.17, 0.22, 0) and the
ears `lEar` / `rEar` at (∓0.14, 0.42, 0.03). The game leans the body forward
and turns the ears out (rotation z ±1.2): model them pointing up.
"""

import math

from kit import g_lathe, g_sphere, glow, material, roughen
from shapes import claw, horn

HEIGHT = 0.95
ANGLES = (-30, 60, 200)

SKIN = "#6aa84f"
SKIN_DARK = "#4d7f37"


def build(root):
    skin = material("skin", SKIN, rough=0.6)
    skin_d = material("skin_dark", SKIN_DARK, rough=0.6)
    leather = material("leather", "#6e4122", rough=0.6)
    strap = material("strap", "#3f2d1d", rough=0.6)
    iron = material("iron", "#57534e", rough=0.45, metal=0.55)
    spikes = material("spikes", "#9ca3af", rough=0.3, metal=0.8)
    wood = material("club", "#6b4423", rough=0.6)
    tooth = material("tooth", "#fef3c7", rough=0.45)
    nail = material("nail", "#2a2118", rough=0.5)
    eyes = glow("eyes", (3.0, 2.6, 0.2))

    for name, sx in (("lLeg", -1), ("rLeg", 1)):
        leg = root.joint(name, (0.08 * sx, 0.24, 0))
        p = leg.part(skin_d, sharp=60)
        p.tube([(0, 0, 0), (0.01 * sx, -0.1, 0.04), (0, -0.2, 0.0)], [0.05, 0.042, 0.035], seg=8)
        p.ball(0.045, at=(0.01 * sx, -0.1, 0.04), seg=8)
        foot = leg.part(skin, sharp=50)
        foot.ball(1, at=(0, -0.215, 0.04), s=(0.055, 0.03, 0.09), seg=10)
        for k in (-1, 0, 1):
            claw(leg.part(nail, sharp=40), (k * 0.025, -0.22, 0.12), (0, -0.3, 1), 0.035, 0.009)
        leg.part(strap, smooth=False).cyl(0.04, 0.045, 0.05, seg=8, at=(0, -0.17, 0.0))

    body = root.joint("body", (0, 0.24, 0))
    s = body.part(skin, sharp=60)
    sd = body.part(skin_d, sharp=60)
    s.add(roughen(g_sphere(1, 16), 0.01, 8, seed=2), at=(0, 0.13, 0), s=(0.17, 0.16, 0.145))
    sd.ball(0.11, at=(0, 0.24, -0.08), s=(1.3, 0.8, 0.9), seg=12)  # hunched back
    # loincloth and belt, a crossed strap with a pouch
    lt = body.part(leather, smooth=False)
    lt.cyl(0.16, 0.2, 0.15, seg=9, at=(0, 0.05, 0), open_ended=True)
    st = body.part(strap, smooth=False)
    st.torus(0.165, 0.018, at=(0, 0.12, 0), r=(math.pi / 2, 0, 0), s=(1, 0.88, 1), rs=4, ts=16)
    st.torus(0.165, 0.012, at=(0, 0.19, 0), r=(0, 0, 0.75), s=(1, 1, 0.82), rs=4, ts=18)
    lt.box(0.06, 0.06, 0.03, at=(0.12, 0.08, 0.1), r=(0, -0.6, 0))
    # head: a big lumpy skull, heavy brow, hooked nose, underbite, cap
    hc = (0, 0.4, 0.03)

    def h(x, y, z):
        return (hc[0] + x, hc[1] + y, hc[2] + z)

    s.add(roughen(g_sphere(1, 18), 0.012, 7, seed=5), at=h(0, 0, 0), s=(0.165, 0.14, 0.15))
    sd.ball(1, at=h(0, 0.055, 0.115), s=(0.13, 0.03, 0.05), seg=12)  # brow
    s.tube([h(0, 0.03, 0.14), h(0, -0.005, 0.2), h(0, -0.04, 0.215), h(0, -0.06, 0.2)], [0.03, 0.028, 0.02, 0.012], seg=8)
    sd.ball(1, at=h(0, -0.075, 0.1), s=(0.11, 0.045, 0.075), seg=12)  # jaw
    for sx in (-1, 1):
        body.part(eyes, smooth=False).ball(0.024, at=h(0.055 * sx, 0.025, 0.13), seg=8)
        body.part(tooth, sharp=40).cone(0.012, 0.045, seg=4, at=h(0.045 * sx, -0.045, 0.165))
        s.ball(0.03, at=h(0.12 * sx, -0.03, 0.08), seg=8)  # cheek
    cap = body.part(iron, bevel=0.003, bevel_seg=1, sharp=40)
    cap.ball(0.15, at=h(0, 0.035, -0.015), seg=16, thetal=math.pi * 0.36)
    cap.torus(0.12, 0.01, at=h(0, 0.035 + 0.15 * math.cos(math.pi * 0.36), -0.015), r=(math.pi / 2, 0, 0), rs=4, ts=20)
    horn(body.part(spikes, sharp=40), h(0, 0.18, -0.02), (0, 1, -0.3), 0.07, 0.018, curl=0.2)

    for name, sx in (("lEar", -1), ("rEar", 1)):
        ear = body.joint(name, (0.14 * sx, 0.42, 0.03))
        e = ear.part(skin, sharp=50)
        e.cone(0.06, 0.24, seg=6, at=(0, 0.11, 0), s=(0.45, 1, 1))
        ear.part(skin_d, smooth=False).cone(0.04, 0.16, seg=5, at=(0, 0.09, 0.012), s=(0.3, 1, 0.5))
        ear.part(iron, sharp=40).torus(0.012, 0.004, at=(0, 0.04, 0.02), r=(0, math.pi / 2, 0), rs=4, ts=8)

    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = body.joint(name, (0.17 * sx, 0.22, 0))
        a = arm.part(skin, sharp=60)
        a.tube([(0, 0, 0), (0.015 * sx, -0.12, -0.01), (0.01 * sx, -0.24, 0.02)], [0.042, 0.036, 0.034], seg=8)
        a.ball(0.04, at=(0.015 * sx, -0.12, -0.01), seg=8)
        arm.part(strap, smooth=False).cyl(0.042, 0.038, 0.07, seg=8, at=(0.012 * sx, -0.2, 0.012))
        hand = arm.part(skin_d, sharp=50)
        hand.ball(0.045, at=(0.01 * sx, -0.26, 0.025), s=(1, 0.85, 1), seg=10)
        for k in (-1, 0, 1):
            claw(arm.part(nail, sharp=40), (0.01 * sx + k * 0.02, -0.28, 0.055), (0, -0.6, 1), 0.04, 0.008)
        if sx > 0:
            frame = dict(at=(0, -0.26, 0.04), r=(math.pi / 2 - 0.3, 0, 0))
            club = arm.part(wood, sharp=50).within(**frame)
            club.add(roughen(_club(), 0.008, 14, seed=3))
            arm.part(strap, smooth=False).within(**frame).cyl(0.03, 0.03, 0.06, seg=8, at=(0, 0.03, 0))
            sp = arm.part(spikes, sharp=40).within(**frame)
            for i in range(7):
                ang = i * 1.7
                y = 0.22 + (i % 3) * 0.05
                rr = 0.045 + 0.02 * (y - 0.2) / 0.15
                sp.cone(0.014, 0.06, seg=4, at=(math.sin(ang) * rr, y, math.cos(ang) * rr), r=(math.cos(ang) * 1.45, 0, -math.sin(ang) * 1.45))


def _club():
    return g_lathe([(0.022, -0.02), (0.026, 0.1), (0.05, 0.22), (0.07, 0.31), (0.055, 0.37), (0.0, 0.39)], 10, cap_bottom=True)
