"""
Spider Queen, guardian of the catacombs: an armoured, spined abdomen with a
glowing sigil, a plated thorax and a crowned head with a cluster of eyes and
great fangs. The game animates her eight legs procedurally, so this model
fills the `body` group (bosses.tsx, SpiderQueen) and carries one joint,
`head` at (0, 0.95, 0.75).
"""

import math

from kit import g_sphere, glow, material, roughen
from shapes import claw, gem, horn

HEIGHT = 1.9
WIDTH = 2.0
ANGLES = (-35, 55, 170)


def build(root):
    shell = material("shell", "#2e1065", rough=0.32, metal=0.15)
    plate = material("plate", "#3b0764", rough=0.3, metal=0.2)
    head_m = material("head", "#4c1d95", rough=0.3, metal=0.15)
    spine_m = material("spine", "#1e1b4b", rough=0.35)
    fang_m = material("fang", "#e5e7eb", rough=0.3)
    gold = material("gold", "#facc15", rough=0.2, metal=0.9, emissive="#a16207", ei=0.5)
    mark = glow("mark", (0.4, 3.0, 0.9))
    eyes = glow("eyes", (4.0, 0.3, 0.5))

    # abdomen: a big ribbed shell, a ridge of spines, a glowing hourglass sigil
    ab = root.part(shell, sharp=60)
    ab.add(roughen(g_sphere(1, 28), 0.012, 4, seed=3), at=(0, 0.95, -0.55), s=(0.8, 0.66, 1.0))
    ribs = root.part(plate, bevel=0.01, bevel_seg=1, sharp=40)
    for i in range(5):
        z = -0.05 - i * 0.24
        rr = math.sqrt(max(0.04, 1 - ((z + 0.55) / 1.0) ** 2))
        ribs.torus(0.8 * rr + 0.01, 0.03, at=(0, 0.95, z), s=(1, 0.82, 1), rs=4, ts=28, arc=math.pi)
    sp = root.part(spine_m, sharp=40)
    for i in range(6):
        z = -0.1 - i * 0.2
        y = 0.95 + 0.66 * math.sqrt(max(0.0, 1 - ((z + 0.55) / 1.0) ** 2))
        horn(sp, (0.14, y - 0.03, z), (0.3, 1, -0.5), 0.3 - abs(i - 2.5) * 0.04, 0.06, curl=0.4)
        horn(sp, (-0.14, y - 0.03, z), (-0.3, 1, -0.5), 0.3 - abs(i - 2.5) * 0.04, 0.06, curl=0.4)
        for sx in (-1, 1):
            horn(sp, (0.4 * sx, y - 0.18, z), (sx, 0.8, -0.3), 0.18, 0.04, curl=0.3)
    m = root.part(mark, smooth=False)
    # the hourglass on her back
    m.extrude([(-0.17, 0.26), (0.17, 0.26), (0.03, 0.0), (0.17, -0.26), (-0.17, -0.26), (-0.03, 0.0)], 0.03, at=(0, 1.6, -0.55), r=(-math.pi / 2, 0, 0))
    m.add(gem(), at=(0, 1.0, -1.53), r=(math.pi / 2, 0, 0), s=(0.12, 0.2, 0.05))
    root.part(spine_m, sharp=50).cone(0.12, 0.2, seg=8, at=(0, 0.9, -1.55), r=(-math.pi / 2, 0, 0))

    # thorax: plated, with a collar where the head sits
    th = root.part(plate, sharp=50)
    th.add(roughen(g_sphere(1, 20), 0.01, 5, seed=1), at=(0, 0.85, 0.3), s=(0.5, 0.42, 0.5))
    for k in range(3):
        root.part(shell, bevel=0.008, bevel_seg=1, sharp=40).ball(0.4 - k * 0.07, at=(0, 1.0 + k * 0.06, 0.25 - k * 0.05), s=(1.15, 0.5, 1.1), seg=16, thetal=math.pi / 2)

    head = root.joint("head", (0, 0.95, 0.75))
    h = head.part(head_m, sharp=60)
    h.add(roughen(g_sphere(1, 20), 0.008, 6, seed=4), s=(0.32, 0.29, 0.33))
    head.part(shell, sharp=60).ball(1, at=(0, 0.12, 0.12), s=(0.26, 0.08, 0.2), seg=14)  # brow plate
    e = head.part(eyes, smooth=False)
    for i, (x, y) in enumerate([(-0.1, 0.1), (0.1, 0.1), (-0.17, 0.02), (0.17, 0.02), (-0.06, 0.18), (0.06, 0.18), (-0.21, 0.1), (0.21, 0.1)]):
        e.ball(0.05 if i < 2 else 0.03, at=(x, y, 0.27 - abs(x) * 0.25), seg=8)
    # chelicerae with hooked fangs, and mandible bristles
    for sx in (-1, 1):
        head.part(head_m, sharp=50).ball(1, at=(0.09 * sx, -0.16, 0.22), r=(0.4, 0, 0.2 * sx), s=(0.07, 0.11, 0.07), seg=10)
        claw(head.part(fang_m, sharp=40), (0.09 * sx, -0.25, 0.27), (0.25 * sx, -1, 0.6), 0.2, 0.04, seg=6)
    # the queen's crown
    cr = head.part(gold, bevel=0.004, bevel_seg=1, sharp=35)
    cr.torus(0.2, 0.02, at=(0, 0.28, -0.04), r=(math.pi / 2 + 0.2, 0, 0), rs=4, ts=20)
    for i in range(7):
        a = (i - 3) / 6 * 2.2
        tall = 0.28 if i == 3 else (0.2 if i % 2 else 0.14)
        cr.cone(0.035, tall, seg=4, at=(math.sin(a) * 0.2, 0.3 + tall / 2, math.cos(a) * 0.2 * 0.6 - 0.04), r=(0.2, 0, -math.sin(a) * 0.3))
    head.part(mark, smooth=False).add(gem(), at=(0, 0.33, 0.12), s=(0.04, 0.06, 0.03))
