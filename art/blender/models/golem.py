"""
Magma Golem, guardian of the forge: faceted basalt boulders held together by
rivers of lava, a molten core in the chest, obsidian horns.

Joints (bosses.tsx, MagmaGolem): `torso` at (0, 1.0, 0) holding `lArm` /
`rArm` at (∓0.82, 0.95, 0.05) and `head` at (0, 1.38, 0.15). The legs are
static boulders at (∓0.42, 0, 0).
"""

import math
import random

from mathutils import Vector

from kit import g_sphere, glow, material, roughen
from shapes import horn

HEIGHT = 2.9
WIDTH = 2.4
ANGLES = (-30, 60, 200)

ROCK = "#292524"
ROCK2 = "#3f3a36"
LAVA = (4.0, 1.2, 0.15)


def _rock(seed, detail=8):
    """A faceted boulder: a coarse sphere pushed around by noise (flat shaded)."""
    return roughen(g_sphere(1, detail, rings=max(4, detail * 3 // 4)), 0.22, 1.6, seed=seed)


def _crack(part, rng, center, radius, n=3, length=0.5, r=0.022):
    """Glowing seams running over the surface of a boulder."""
    c = Vector(center)
    for _ in range(n):
        a, b = rng.uniform(0, math.tau), rng.uniform(-0.6, 0.6)
        pts = []
        for k in range(5):
            t = k / 4
            aa = a + t * length / radius * 1.2
            bb = b + math.sin(t * 5 + a) * 0.25
            d = Vector((math.sin(aa) * math.cos(bb), math.sin(bb), math.cos(aa) * math.cos(bb)))
            pts.append(tuple(c + d * radius * 1.01))
        part.tube(pts, [r * 0.5, r, r, r * 0.8, r * 0.3], seg=4)


def build(root):
    rng = random.Random(5)
    rock = material("rock", ROCK, rough=0.6)
    rock2 = material("rock2", ROCK2, rough=0.6)
    obsidian = material("obsidian", "#0c0a09", rough=0.25, metal=0.4)
    lava = glow("lava", LAVA)
    eye = glow("eyes", (4.0, 2.6, 0.3))

    # legs: two stacked boulders each, with lava between them
    for sx in (-1, 1):
        root.part(rock, smooth=False).add(_rock(1 + sx), at=(0.42 * sx, 0.3, 0), s=(0.34, 0.32, 0.36))
        root.part(rock2, smooth=False).add(_rock(3 + sx), at=(0.42 * sx, 0.72, 0), s=(0.31, 0.3, 0.31))
        root.part(lava, smooth=False).ball(0.2, at=(0.42 * sx, 0.52, 0), s=(1, 0.35, 1), seg=10)
        _crack(root.part(lava, smooth=False), rng, (0.42 * sx, 0.3, 0), 0.33, n=2, length=0.4)

    torso = root.joint("torso", (0, 1.0, 0))
    torso.part(rock, smooth=False).add(_rock(11, 10), at=(0, 0.55, 0), s=(0.86, 0.75, 0.68))
    tl = torso.part(lava, smooth=False)
    # the core: a molten heart in a cracked cage of stone
    tl.add(roughen(g_sphere(1, 12), 0.1, 3, seed=2), at=(0, 0.55, 0.5), s=0.24)
    cage = torso.part(rock2, smooth=False)
    for i in range(5):
        a = i / 5 * math.tau
        cage.add(_rock(20 + i, 6), at=(math.sin(a) * 0.27, 0.55 + math.cos(a) * 0.27, 0.56), s=(0.11, 0.11, 0.09))
    _crack(tl, rng, (0, 0.55, 0), 0.72, n=7, length=0.7, r=0.03)
    # boulder shoulders and a back of jagged obsidian spikes
    for sx in (-1, 1):
        torso.part(rock2, smooth=False).add(_rock(30 + sx, 8), at=(0.72 * sx, 1.0, 0), s=(0.38, 0.34, 0.36))
        _crack(tl, rng, (0.72 * sx, 1.0, 0), 0.36, n=2, length=0.3)
    obs = torso.part(obsidian, smooth=False)
    for i in range(5):
        x = (i - 2) * 0.22
        obs.cone(0.09, 0.45 - abs(i - 2) * 0.08, seg=4, at=(x, 1.05 + 0.1 * (2 - abs(i - 2)), -0.35), r=(-0.6, 0, -x * 0.5))

    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = torso.joint(name, (0.82 * sx, 0.95, 0.05))
        arm.part(rock, smooth=False).add(_rock(40 + sx, 7), at=(0.05 * sx, -0.4, 0), s=(0.27, 0.3, 0.27))
        arm.part(rock2, smooth=False).add(_rock(50 + sx, 8), at=(0.06 * sx, -0.88, 0.05), s=(0.38, 0.36, 0.4))  # the fist
        al = arm.part(lava, smooth=False)
        al.ball(0.13, at=(0.05 * sx, -0.62, 0.02), s=(1, 0.45, 1), seg=8)
        _crack(al, rng, (0.06 * sx, -0.88, 0.05), 0.38, n=3, length=0.35)
        ok = arm.part(obsidian, smooth=False)
        for k in range(3):
            ok.cone(0.05, 0.16, seg=4, at=(0.06 * sx + (k - 1) * 0.12, -0.86, 0.4), r=(math.pi / 2, 0, 0))

    head = torso.joint("head", (0, 1.38, 0.15))
    head.part(rock2, smooth=False).add(_rock(60, 8), s=(0.3, 0.27, 0.3))
    head.part(rock, smooth=False).box(0.42, 0.09, 0.14, at=(0, 0.08, 0.17), r=(0.25, 0, 0))  # heavy brow
    e = head.part(eye, smooth=False)
    for sx in (-1, 1):
        e.box(0.1, 0.035, 0.04, at=(0.1 * sx, 0.01, 0.26), r=(0, 0, 0.2 * sx))
    head.part(lava, smooth=False).box(0.16, 0.03, 0.03, at=(0, -0.12, 0.25))  # a molten maw
    obs_h = head.part(obsidian, smooth=False)
    for sx in (-1, 1):
        horn(obs_h, (0.18 * sx, 0.15, 0.0), (0.8 * sx, 1, -0.2), 0.42, 0.075, curl=0.9, seg=5, steps=5)
    for i in range(3):
        obs_h.cone(0.05, 0.22 - i * 0.04, seg=4, at=((i - 1) * 0.09, 0.27, -0.03), r=(-0.2, 0, -(i - 1) * 0.4))
