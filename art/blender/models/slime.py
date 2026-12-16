"""
Slime: a glossy, sagging blob with drips running into a puddle, a rusted
sword stuck in its back, bubbles and wide eyes.

Joint (monsters.tsx, Slime): `body` at the origin; the game squashes and
stretches its scale.
"""

import math

from mathutils import Vector, noise

from kit import TAU, g_sphere, g_surface, material
from shapes import gem

HEIGHT = 0.62
WIDTH = 0.8
ANGLES = (-30, 60, 200)

TINT = "#4ade80"


def _blob(u, v):
    """The body: wide at the floor, a soft dome on top, lumpy, drooping in lobes."""
    theta = TAU * u
    phi = v * math.pi / 2  # 0 at the floor rim, pi/2 at the top
    lobes = 1 + 0.06 * math.sin(theta * 5 + 0.4) + 0.03 * math.sin(theta * 9)
    r = 0.38 * math.cos(phi) ** 0.85 * lobes + 0.002
    y = 0.03 + 0.43 * math.sin(phi) ** 1.1
    p = Vector((r * math.sin(theta), y, r * math.cos(theta)))
    return p + Vector((noise.noise(p * 5), 0, noise.noise(p * 5 + Vector((9, 0, 0))))) * 0.015


def build(root):
    gel = material("gel", TINT, rough=0.18, metal=0.05, emissive=TINT, ei=0.15)
    gel_dark = material("gel_dark", "#25703f", rough=0.25)
    gel_light = material("gel_light", "#a7f3c4", rough=0.12)
    white = material("eye_white", "#f8fafc", rough=0.3)
    pupil = material("pupil", "#0f172a", rough=0.4)
    rust = material("rust", "#7a6448", rough=0.45, metal=0.6)
    grip = material("grip", "#3b2618", rough=0.6)

    body = root.joint("body")
    g = body.part(gel, sharp=80)
    g.add(g_surface(_blob, 40, 12))
    # drips sliding down into the puddle
    for i in range(5):
        a = i / 5 * TAU + 0.5
        g.tube([(math.sin(a) * 0.33, 0.15, math.cos(a) * 0.33), (math.sin(a) * 0.36, 0.08, math.cos(a) * 0.36), (math.sin(a) * 0.385, 0.025, math.cos(a) * 0.385)], [0.018, 0.024, 0.032], seg=8)
    body.part(gel_dark, sharp=80).ball(0.46, at=(0, 0.0, 0), s=(1, 0.08, 1), seg=24)
    # bubbles and highlights
    hl = body.part(gel_light, sharp=80)
    for x, y, z, r in ((0.13, 0.42, -0.05, 0.05), (-0.16, 0.36, 0.06, 0.035), (0.02, 0.45, 0.12, 0.03), (-0.08, 0.3, -0.25, 0.04), (0.24, 0.22, 0.2, 0.025)):
        hl.ball(r, at=(x, y, z), seg=10)
    # big eyes and a little mouth
    for sx in (-1, 1):
        body.part(white, sharp=80).ball(0.07, at=(0.1 * sx, 0.34, 0.27), s=(1, 1.1, 0.8), seg=12)
        body.part(pupil, sharp=80).ball(0.035, at=(0.1 * sx, 0.335, 0.325), seg=10)
    body.part(pupil, smooth=False).torus(0.055, 0.012, at=(0, 0.23, 0.335), r=(0, 0, math.pi), rs=4, ts=10, arc=math.pi)
    # a sword some adventurer left in it
    blade = body.part(rust, bevel=0.002, bevel_seg=1, sharp=30).within(at=(-0.12, 0.38, -0.12), r=(-0.5, 0.3, 0.35))
    blade.extrude([(-0.018, -0.12), (0.018, -0.12), (0.014, 0.1), (0.0, 0.13), (-0.014, 0.1)], 0.008)
    blade.box(0.1, 0.02, 0.025, at=(0, 0.13, 0))
    body.part(grip, smooth=False).within(at=(-0.12, 0.38, -0.12), r=(-0.5, 0.3, 0.35)).cyl(0.012, 0.012, 0.07, seg=6, at=(0, 0.175, 0))
    body.part(rust, sharp=40).add(gem(), at=(0.2, 0.08, -0.22), r=(0.4, 0.2, 0), s=(0.03, 0.02, 0.03))
    g.add(g_sphere(1, 8), at=(0.2, 0.07, -0.22), s=(0.05, 0.02, 0.05))
