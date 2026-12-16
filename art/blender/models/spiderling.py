"""
Spiderling: a bloated, banded abdomen with a glowing sigil, a bristly head
with a cluster of red eyes and hooked fangs. The legs stay procedural (the
game animates eight of them), so this model has no joints: it fills the
`body` group in monsters.tsx (Spiderling).
"""

import math

from kit import g_sphere, glow, material, roughen
from shapes import claw, horn

HEIGHT = 0.45
WIDTH = 0.6
ANGLES = (-30, 60, 200)


def build(root):
    shell = material("shell", "#3b0764", rough=0.35, metal=0.1)
    shell_dark = material("shell_dark", "#24063f", rough=0.4)
    head_m = material("head", "#4c1d95", rough=0.35, metal=0.1)
    bristle = material("bristle", "#1e0a33", rough=0.6)
    fang = material("fang", "#e5e7eb", rough=0.35)
    sigil = glow("sigil", (0.4, 2.6, 0.8))
    eyes = glow("eyes", (4.0, 0.4, 0.4))

    a = root.part(shell, sharp=60)
    a.add(roughen(g_sphere(1, 18), 0.006, 9, seed=6), at=(0, 0.22, -0.14), s=(0.15, 0.128, 0.18))
    bands = root.part(shell_dark, sharp=60)
    for z in (-0.07, -0.2):
        r = 0.15 * math.sqrt(max(0.05, 1 - ((z + 0.14) / 0.18) ** 2))
        bands.torus(r + 0.002, 0.008, at=(0, 0.22, z), s=(1, 0.85, 1), rs=4, ts=20)
    root.part(sigil, smooth=False).torus(0.07, 0.014, at=(0, 0.33, -0.14), r=(math.pi / 2, 0, 0), rs=4, ts=16)
    root.part(sigil, smooth=False).add(_cross(), at=(0, 0.345, -0.14), s=0.06)
    # spinnerets
    root.part(shell_dark, sharp=50).cone(0.025, 0.05, seg=6, at=(0, 0.2, -0.33), r=(-math.pi / 2, 0, 0))

    h = root.part(head_m, sharp=60)
    h.add(roughen(g_sphere(1, 16), 0.006, 10, seed=2), at=(0, 0.18, 0.06), s=(0.1, 0.085, 0.11))
    br = root.part(bristle, sharp=40)
    for i in range(10):
        ang = i / 10 * math.pi * 2
        horn(br, (math.sin(ang) * 0.08, 0.24, 0.06 + math.cos(ang) * 0.08), (math.sin(ang), 1.2, math.cos(ang)), 0.05, 0.007, curl=0.5, seg=4, steps=3)
    e = root.part(eyes, smooth=False)
    for x, y, z, r in ((-0.04, 0.22, 0.155, 0.018), (0.04, 0.22, 0.155, 0.018), (-0.022, 0.25, 0.145, 0.012), (0.022, 0.25, 0.145, 0.012), (-0.065, 0.205, 0.13, 0.009), (0.065, 0.205, 0.13, 0.009)):
        e.ball(r, at=(x, y, z), seg=8)
    for sx in (-1, 1):
        claw(root.part(fang, sharp=40), (0.03 * sx, 0.14, 0.15), (0.2 * sx, -1, 0.5), 0.07, 0.014)


def _cross():
    from kit import Geo

    v = [(0, 1, 0), (0.25, 0.25, 0), (1, 0, 0), (0.25, -0.25, 0), (0, -1, 0), (-0.25, -0.25, 0), (-1, 0, 0), (-0.25, 0.25, 0)]
    # a flat four-pointed star lying on top of the abdomen (faces up)
    v = [(x, 0, -y) for x, y, _ in v]
    return Geo(v, [list(range(8))[::-1]])
