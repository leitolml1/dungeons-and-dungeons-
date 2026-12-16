"""
The four heroes, built on one shared body (CharacterMesh.tsx, HeroBody):

    lLeg / rLeg  (∓0.085, 0.38, 0)
    torso        (0, 0.38, 0)   holding
      lArm / rArm  (∓0.225, 0.38, 0)
      cape         (0, 0.44, -0.12)
      head         (0, 0.48, 0)  (gear modelled for a 0.27 head, scaled 0.78)

Gear the player upgrades is modelled once per tier as hidden variants the
game switches on: `weapon_t0..3` under the right arm, `offhand_t0..3` under
the left, `armor_t0..3` on the torso (pauldrons and the chest gem).
"""

import math

from mathutils import Vector

from kit import TAU, glow, material, rgb
from shapes import gem, horn, smooth

HAND_Y = -0.28
HEAD_SCALE = 0.78
HEAD_Y = 0.2

CLASS_COLOR = {0: "#f59e0b", 1: "#a78bfa", 2: "#34d399", 3: "#f472b6"}
TIER = ["#94a3b8", "#e2e8f0", "#38bdf8", "#fbbf24"]
TIER_GLOW = [None, None, (0.25, 1.6, 2.9), (3.0, 2.0, 0.35)]
LOOK = {
    0: dict(tunic="#5c626c", pants="#3a3f48", boots="#3a3f48", sleeve="#5c626c", accent="#7a2a1c", eye=(3.0, 1.4, 0.4)),
    1: dict(tunic="#2b2438", pants="#1f1a29", boots="#2a2018", sleeve="#2b2438", accent="#5b4a86", eye=(0.9, 1.9, 4.0)),
    2: dict(tunic="#2e2a24", pants="#1f1d1a", boots="#231a12", sleeve="#3a3229", accent="#2f5a49", eye=(3.0, 2.3, 0.8)),
    3: dict(tunic="#4a1f2c", pants="#24161b", boots="#2b1d14", sleeve="#3d1a25", accent="#b08d57", eye=(3.0, 1.3, 0.7)),
}


def _hex(rgb_):
    return "#" + "".join(f"{max(0, min(255, round(c * 255))):02x}" for c in rgb_)


def _mix(a, b, t):
    ca = [int(a[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    cb = [int(b[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return _hex([x + (y - x) * t for x, y in zip(ca, cb)])


class Mats:
    """The palette of one hero."""

    def __init__(self, cid):
        look = LOOK[cid]
        plate = cid == 0
        self.cid = cid
        self.look = look
        cloth_hex = _mix(CLASS_COLOR[cid], "#2a2622", 0.55)
        dark_hex = _mix(look["accent"], "#000000", 0.25)
        self.tunic = material("tunic", look["tunic"], rough=0.35 if plate else 0.75, metal=0.55 if plate else 0.0)
        self.pants = material("pants", look["pants"], rough=0.6, metal=0.5 if plate else 0.0)
        self.boots = material("boots", look["boots"], rough=0.5, metal=0.5 if plate else 0.0)
        self.sleeve = material("sleeve", look["sleeve"], rough=0.35 if plate else 0.75, metal=0.55 if plate else 0.0)
        self.cloth = material("cloth", cloth_hex, rough=0.75)
        self.cape = material("cape", dark_hex if plate else look["accent"], rough=0.8, double=True)
        self.dark = material("dark", dark_hex, rough=0.8)
        self.hood = material("hood", dark_hex if cid == 2 else look["tunic"], rough=0.8, double=True)
        self.leather = material("leather", "#3b2a1c", rough=0.6)
        self.strap = material("strap", "#1b1510", rough=0.6)
        self.brass = material("brass", "#8a7650", rough=0.35, metal=0.6)
        self.gold = material("gold", "#a8864a", rough=0.32, metal=0.6)
        self.steel = material("steel", "#8d949f", rough=0.3, metal=0.6)
        self.iron = material("iron", "#666c77", rough=0.3, metal=0.65)
        self.iron_light = material("iron_light", "#7a808b", rough=0.28, metal=0.65)
        self.glove = material("glove", "#4a4f58" if plate else "#2b211a", rough=0.5, metal=0.5 if plate else 0.0)
        self.void = material("void", "#060608", rough=0.9)
        self.eye = glow("eyes", look["eye"])


# ---------------------------------------------------------------------------
# Shared body
# ---------------------------------------------------------------------------

def legs(root, m):
    plate = m.cid == 0
    for name, sx in (("lLeg", -1), ("rLeg", 1)):
        leg = root.joint(name, (0.085 * sx, 0.38, 0))
        p = leg.part(m.pants, sharp=60)
        p.tube([(0, 0.0, 0), (0, -0.13, 0.008), (0, -0.25, 0)], [0.066, 0.058, 0.054], seg=10)
        boot = leg.part(m.boots, bevel=0.004 if plate else 0.0, bevel_seg=1, sharp=40)
        boot.ball(0.08, at=(0, -0.3, 0.035), s=(1, 0.72, 1.45), seg=14)
        boot.cyl(0.078, 0.07, 0.12, seg=14, at=(0, -0.2, 0))
        if plate:
            g = leg.part(m.iron, bevel=0.005, bevel_seg=1, sharp=40)
            g.cyl(0.074, 0.068, 0.15, seg=12, at=(0, -0.19, 0.006), t0=-1.7, tl=3.4, open_ended=True)  # greave
            g.ball(0.05, at=(0, -0.12, 0.05), s=(1, 0.8, 0.7), seg=10)  # knee cop
            g.cone(0.035, 0.05, seg=6, at=(0, -0.12, 0.09), r=(math.pi / 2, 0, 0), s=(1.2, 1, 0.6))
            for k in range(3):
                g.ball(0.07 - k * 0.006, at=(0, -0.3 + k * 0.012, 0.06 + k * 0.03), s=(1, 0.45, 0.6), seg=10, thetal=math.pi / 2)  # sabaton lames
        else:
            st = leg.part(m.strap, smooth=False)
            for y in (-0.06, -0.16):
                st.torus(0.062, 0.008, at=(0, y, 0.003), r=(math.pi / 2, 0, 0), rs=4, ts=14)
            leg.part(m.leather, sharp=40).cyl(0.082, 0.08, 0.035, seg=14, at=(0, -0.145, 0))  # turned-down boot cuff


def torso_base(root, m):
    plate = m.cid == 0
    torso = root.joint("torso", (0, 0.38, 0))
    t = torso.part(m.tunic, bevel=0.004 if plate else 0.0, bevel_seg=1, sharp=45)
    t.lathe([(0.15, 0.08), (0.17, 0.16), (0.2, 0.3), (0.195, 0.38), (0.15, 0.44), (0.1, 0.47)], 20, s=(1, 1, 0.86), cap_top=True)
    skirt = torso.part(m.pants if plate else m.tunic, sharp=50)
    skirt.surface(_skirt(0.16, 0.235, 0.2, plate), 22, 3)
    belt = torso.part(m.leather, smooth=False)
    belt.torus(0.164, 0.022, at=(0, 0.1, 0), r=(math.pi / 2, 0, 0), s=(1, 0.86, 1), rs=5, ts=24)
    torso.part(m.brass, bevel=0.003, bevel_seg=1, sharp=40).box(0.05, 0.04, 0.015, at=(0, 0.1, 0.145))
    torso.part(m.leather, sharp=40).box(0.06, 0.07, 0.035, at=(-0.13, 0.06, 0.07), r=(0, 0.6, 0))  # pouch
    return torso


def _skirt(r_top, r_bottom, h, plate):
    def fn(u, v):
        theta = TAU * u
        y = 0.1 - h + v * h
        r = r_bottom + (r_top - r_bottom) * v
        if not plate:
            r += 0.012 * math.sin(theta * 8) * (1 - v)
            if v == 0:
                y += 0.03 * (0.5 + 0.5 * math.sin(theta * 5))
        return Vector((r * math.sin(theta), y, r * math.cos(theta) * 0.9))

    return fn


def arms(torso, m):
    plate = m.cid == 0
    out = {}
    for name, sx in (("lArm", -1), ("rArm", 1)):
        arm = torso.joint(name, (0.225 * sx, 0.38, 0))
        a = arm.part(m.sleeve, bevel=0.003 if plate else 0.0, bevel_seg=1, sharp=50)
        a.tube([(0, 0.02, 0), (0, -0.12, 0), (0, -0.24, 0.01)], [0.058, 0.052, 0.048], seg=10)
        g = arm.part(m.glove, sharp=50)
        g.ball(0.058, at=(0, HAND_Y + 0.01, 0), s=(1, 1.05, 1), seg=12)
        if plate:
            v = arm.part(m.iron, bevel=0.004, bevel_seg=1, sharp=40)
            v.cyl(0.058, 0.052, 0.1, seg=12, at=(0, -0.2, 0.0))  # vambrace
            v.ball(0.05, at=(0, -0.12, -0.02), s=(1, 0.85, 0.8), seg=10)  # couter
            v.cone(0.06, 0.05, seg=10, at=(0, -0.25, 0), r=(math.pi, 0, 0))  # gauntlet cuff
        else:
            arm.part(m.cloth if m.cid != 2 else m.leather, sharp=40).cyl(0.06, 0.056, 0.05, seg=12, at=(0, -0.23, 0.01))  # cuff / bracer
        out[name] = arm
    return out


def _cape_fn(cid):
    def fn(u, v):
        theta = math.pi * (0.6 + 0.8 * u)  # the back half, like the procedural cape
        y = -0.62 + v * 0.62
        r = 0.27 + (0.16 - 0.27) * v + 0.012 * math.sin(u * 30) * (1 - v)
        if v == 0:
            y += 0.09 * (0.5 + 0.5 * math.sin(u * 37 + cid)) * (0.4 + 0.6 * abs(math.sin(u * 11)))
        return Vector((r * math.sin(theta), y, r * math.cos(theta) - 0.04))

    return fn


def cape(torso, m):
    c = torso.joint("cape", (0, 0.44, -0.12))
    c.part(m.cape, sharp=70).surface(_cape_fn(m.cid), 18, 8, closed=False)
    return c


def armor_variants(torso, m):
    """Pauldrons and the chest gem for each armour tier (the warrior wears iron ones from the start)."""
    plate = m.cid == 0
    for tier in range(4):
        node = torso.joint(f"armor_t{tier}")
        node.obj["joint"] = False  # a switch, not an animated joint
        if tier == 0 and not plate:
            continue
        col = TIER[tier] if tier > 0 else LOOK[m.cid]["tunic"]
        ei = 0.3 if tier == 3 else (0.05 if tier > 0 else 0.0)
        mat = material(f"pauldron_t{tier}", col, rough=0.32, metal=0.6, emissive=col if ei else None, ei=ei)
        p = node.part(mat, bevel=0.005, bevel_seg=1, sharp=40)
        rr = 0.105 + tier * 0.012
        for s in (-1, 1):
            for layer in range(3):
                c = (0.22 * s + 0.025 * s * layer, 0.4 - 0.035 * layer, 0)
                p.within(at=c, r=(0, 0, -0.35 * s)).ball(rr - layer * 0.012, seg=16, thetal=math.pi / 2)
            if tier >= 2:
                horn(node.part(mat, sharp=40), (0.24 * s, 0.47, 0), (0.6 * s, 1, 0), 0.06 + 0.02 * tier, 0.016, curl=0.4)
        if tier > 0:
            g = node.part(glow(f"gem_t{tier}", tuple(c * 2.2 for c in rgb(TIER[tier]))), smooth=False)
            g.add(gem(), at=(0, 0.28, 0.19), s=0.032 + tier * 0.006)
            node.part(m.gold, sharp=40).torus(0.042 + tier * 0.006, 0.006, at=(0, 0.28, 0.185), rs=4, ts=14)


def head_joint(torso):
    return torso.joint("head", (0, 0.48, 0))


def shadowed(head, m, back, rim=None, at=0.2, spread=0.07):
    """A face lost in the shadow of a hood or helm: a dark void and two embers."""
    y = HEAD_Y
    f = dict(s=HEAD_SCALE)
    head.part(back, sharp=60).within(**f).ball(0.235, at=(0, y, -0.01), seg=18)
    head.part(m.void, smooth=False).within(**f).ball(0.17, at=(0, y - 0.02, 0.13), s=(1, 1.1, 0.4), seg=16)
    if rim is not None:
        head.part(rim, sharp=60).within(**f).torus(0.185, 0.045, at=(0, y - 0.01, 0.175), r=(-0.18, 0, 0), s=(1, 1.18, 1), rs=8, ts=26)
    e = head.part(m.eye, smooth=False).within(**f)
    for s in (-1, 1):
        e.ball(0.02, at=(spread * s, y + 0.01, at), s=(1.4, 0.7, 0.6), seg=8)


def hood_fn(r0=0.31, peak=0.18):
    """A cowl draped round the head and shoulders, open at the face, peaked at the back."""
    def fn(u, v):
        gap = 0.95 * (1 - smooth(0.7, 1.0, v)) + 0.1
        theta = gap + (TAU - 2 * gap) * u
        y = HEAD_Y - 0.3 + v * 0.62
        r = r0 - 0.04 * v + 0.012 * math.sin(theta * 5) - 0.25 * v ** 5
        back = -0.05 - peak * v ** 3
        return Vector((r * math.sin(theta), y, r * math.cos(theta) * 1.06 + back))

    return fn



def show_tier(tier):
    """Preview only: hide every gear variant but `tier` (SD_TIER in the environment)."""
    import os
    import re

    import bpy

    import kit

    tier = int(os.environ.get("SD_TIER", tier))
    coll = bpy.data.collections[kit.COLLECTION]

    def variant_of(o):
        while o is not None:
            hit = re.match(r"^(weapon|offhand|armor)_t(\d)$", o.name)
            if hit:
                return int(hit.group(2))
            o = o.parent
        return None

    for o in coll.objects:
        t = variant_of(o)
        o.hide_render = t is not None and t != tier
