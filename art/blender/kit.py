"""
Modelling kit for the Stellar Dungeon .glb models.

Everything here works in *game* space, the one the React/three.js code uses:
x to the right, y up, z towards the viewer (a model's face looks at +z).
Positions, sizes and rotations can be copied straight from the .tsx files,
and the primitives follow three.js (CylinderGeometry, SphereGeometry,
TorusGeometry...). The kit converts to Blender's z-up space when it writes
the mesh and the glTF exporter converts back, so the joints land exactly
where the code expects them.

A model is a tree of joints (empties the game animates, named like the refs
in the code and flagged `joint` so <Bake> keeps them apart) holding parts
(one mesh per material, merged by <Bake> into a couple of draw calls).
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

COLLECTION = "SD_Model"
TAU = math.pi * 2

# game (x, y, z) -> Blender (x, -z, y): a +90 degree turn about x.
TO_BLENDER = Matrix.Rotation(math.pi / 2, 4, "X")


# ---------------------------------------------------------------------------
# Transforms (three.js conventions: Euler order XYZ = Rx * Ry * Rz)
# ---------------------------------------------------------------------------

def rot(x=0.0, y=0.0, z=0.0):
    return Matrix.Rotation(x, 4, "X") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(z, 4, "Z")


def xf(at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
    """Translation @ rotation @ scale, like an Object3D's matrix."""
    if isinstance(s, (int, float)):
        s = (s, s, s)
    scale = Matrix.Diagonal((s[0], s[1], s[2], 1.0))
    return Matrix.Translation(Vector(at)) @ rot(*r) @ scale


# ---------------------------------------------------------------------------
# Colours and materials
# ---------------------------------------------------------------------------

def _lin(c):
    """sRGB 0..1 -> linear (what three.js does with '#rrggbb' colours)."""
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(color):
    """'#rrggbb' (sRGB, like the .tsx files) or a linear (r, g, b) tuple -> linear tuple."""
    if isinstance(color, str):
        h = color.lstrip("#")
        return tuple(_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))
    return tuple(color)


_materials = {}


def material(name, color, rough=0.6, metal=0.0, emissive=None, ei=0.0, double=False):
    """
    A lit PBR material (MeshStandardMaterial in the game). Names are unique
    per model. `double` draws both sides (cloth seen from inside); the game
    doubles those triangles, so keep it for thin sheets.
    """
    found = _materials.get(name)
    if found is not None:
        return found
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb(color), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emissive is not None and ei > 0:
        bsdf.inputs["Emission Color"].default_value = (*rgb(emissive), 1.0)
        bsdf.inputs["Emission Strength"].default_value = ei
    m.diffuse_color = (*rgb(color), 1.0)
    m.use_backface_culling = not double
    _materials[name] = m
    return m


def glow(name, hdr):
    """
    An unlit glowing material: eyes, orbs, runes. `hdr` is a linear colour
    that may go above 1 (like `color={[0.4, 4, 1.4]}` in the .tsx files).
    The game turns every `glow*` material into an untone-mapped basic one.
    """
    key = "glow_" + name
    found = _materials.get(key)
    if found is not None:
        return found
    peak = max(max(hdr), 1e-6)
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
    bsdf.inputs["Emission Color"].default_value = (*(c / peak for c in hdr), 1.0)
    bsdf.inputs["Emission Strength"].default_value = peak
    m.diffuse_color = (*(min(1.0, c) for c in hdr), 1.0)
    m.use_backface_culling = True
    _materials[key] = m
    return m


# ---------------------------------------------------------------------------
# Raw geometry: vertex and face lists in game space
# ---------------------------------------------------------------------------

class Geo:
    def __init__(self, verts=None, faces=None):
        self.verts = list(verts or [])
        self.faces = list(faces or [])

    def add(self, other, matrix=None):
        base = len(self.verts)
        m = matrix if matrix is not None else Matrix.Identity(4)
        self.verts.extend(tuple(m @ Vector(v)) for v in other.verts)
        flip = m.determinant() < 0
        for f in other.faces:
            f2 = [i + base for i in f]
            self.faces.append(f2[::-1] if flip else f2)
        return self


def _ring(r, y, seg, t0, tl, closed):
    n = seg if closed else seg + 1
    return [(r * math.sin(t0 + tl * i / seg), y, r * math.cos(t0 + tl * i / seg)) for i in range(n)]


def _bridge(faces, a, b, n, closed=True):
    """Quads from ring a up to ring b (both n vertices), facing outwards."""
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        faces.append([a + i, a + j, b + j, b + i])


def g_lathe(profile, seg=24, t0=0.0, tl=TAU, cap_bottom=False, cap_top=False):
    """three.js LatheGeometry: points (radius, y), bottom to top, turned about y."""
    closed = abs(tl - TAU) < 1e-6
    g = Geo()
    n = seg if closed else seg + 1
    for r, y in profile:
        g.verts.extend(_ring(max(r, 0.0), y, seg, t0, tl, closed))
    for k in range(len(profile) - 1):
        _bridge(g.faces, k * n, (k + 1) * n, n, closed)
    if cap_bottom and profile[0][0] > 0:
        c = len(g.verts)
        g.verts.append((0, profile[0][1], 0))
        for i in range(n if closed else n - 1):
            g.faces.append([c, (i + 1) % n, i])
    if cap_top and profile[-1][0] > 0:
        c = len(g.verts)
        base = (len(profile) - 1) * n
        g.verts.append((0, profile[-1][1], 0))
        for i in range(n if closed else n - 1):
            g.faces.append([c, base + i, base + (i + 1) % n])
    return g


def g_surface(fn, useg, vseg, closed=True):
    """
    A parametric sheet: fn(u, v) -> (x, y, z) with u in [0, 1) going round like
    the lathe (from +z towards +x) and v in [0, 1] from bottom to top, so the
    faces look outwards. Good for robes, sleeves, hoods and other cloth.
    """
    g = Geo()
    n = useg if closed else useg + 1
    for k in range(vseg + 1):
        v = k / vseg
        for i in range(n):
            g.verts.append(tuple(fn(i / useg, v)))
    for k in range(vseg):
        _bridge(g.faces, k * n, (k + 1) * n, n, closed)
    return g


def g_cylinder(r_top, r_bottom, h, seg=16, open_ended=False, t0=0.0, tl=TAU, rings=1):
    """three.js CylinderGeometry (centred, along y; thetaStart/thetaLength = t0/tl)."""
    prof = [(r_bottom + (r_top - r_bottom) * k / rings, -h / 2 + h * k / rings) for k in range(rings + 1)]
    return g_lathe(prof, seg, t0, tl, cap_bottom=not open_ended, cap_top=not open_ended)


def g_cone(r, h, seg=16, open_ended=False):
    """three.js ConeGeometry (centred, tip at +h/2)."""
    return g_lathe([(r, -h / 2), (0.0, h / 2)], seg, cap_bottom=not open_ended)


def g_sphere(r, seg=16, rings=None, phi0=0.0, phil=TAU, theta0=0.0, thetal=math.pi):
    """three.js SphereGeometry(r, seg, rings, phiStart, phiLength, thetaStart, thetaLength)."""
    rings = rings or max(3, int(seg * 0.75))
    prof = []
    for k in range(rings + 1):
        th = theta0 + thetal * k / rings
        prof.append((r * math.sin(th), r * math.cos(th)))
    prof.reverse()
    # three measures phi from -x; the lathe measures from +z.
    return g_lathe(prof, seg, phi0 - math.pi / 2, phil)


def g_torus(r, tube, rad_seg=8, tub_seg=24, arc=TAU):
    """three.js TorusGeometry: in the xy plane, around the z axis."""
    g = Geo()
    closed = abs(arc - TAU) < 1e-6
    n = tub_seg if closed else tub_seg + 1
    for i in range(n):
        u = arc * i / tub_seg
        cu, su = math.cos(u), math.sin(u)
        for j in range(rad_seg):
            v = TAU * j / rad_seg
            g.verts.append(((r + tube * math.cos(v)) * cu, (r + tube * math.cos(v)) * su, tube * math.sin(v)))
    for i in range(tub_seg):
        i2 = (i + 1) % n if closed else i + 1
        for j in range(rad_seg):
            j2 = (j + 1) % rad_seg
            g.faces.append([i * rad_seg + j, i2 * rad_seg + j, i2 * rad_seg + j2, i * rad_seg + j2])
    return g


def g_box(w, h, d):
    x, y, z = w / 2, h / 2, d / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]]
    return Geo(v, f)


def g_extrude(shape, depth):
    """A flat polygon (x, y) pushed through z, centred on z = 0."""
    area = sum(shape[i][0] * shape[(i + 1) % len(shape)][1] - shape[(i + 1) % len(shape)][0] * shape[i][1] for i in range(len(shape)))
    pts = list(shape) if area > 0 else list(shape)[::-1]
    n = len(pts)
    z0 = -depth / 2
    v = [(x, y, z0) for x, y in pts] + [(x, y, z0 + depth) for x, y in pts]
    f = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        f.append([i, j, n + j, n + i])
    return Geo(v, f)


def g_tube(points, radius, seg=8, cap=True):
    """A tube through `points`; `radius` is a number or one per point."""
    radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(points)
    pts = [Vector(p) for p in points]
    g = Geo()
    prev = None
    for k, p in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        if prev is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            prev = t.cross(ref).normalized()
        n = (prev - t * prev.dot(t)).normalized()  # parallel transport: no twisting
        b = t.cross(n)
        prev = n
        for j in range(seg):
            a = TAU * j / seg
            g.verts.append(tuple(p + (n * math.cos(a) + b * math.sin(a)) * radii[k]))
    for k in range(len(pts) - 1):
        _bridge(g.faces, k * seg, (k + 1) * seg, seg)
    if cap:
        g.faces.append(list(range(seg))[::-1])
        last = (len(pts) - 1) * seg
        g.faces.append(list(range(last, last + seg)))
    return g


# ---------------------------------------------------------------------------
# Deformers on Geo (game space)
# ---------------------------------------------------------------------------

def warp(geo, fn):
    geo.verts = [tuple(fn(Vector(v))) for v in geo.verts]
    return geo


def roughen(geo, amount, scale=6.0, seed=0.0):
    """Organic lumps: push every vertex along a smooth noise field."""
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))

    def f(v):
        p = v * scale + off
        d = Vector((noise.noise(p), noise.noise(p + Vector((31.0, 0, 0))), noise.noise(p + Vector((0, 47.0, 0)))))
        return v + d * amount

    return warp(geo, f)


# ---------------------------------------------------------------------------
# Scene objects: joints and parts
# ---------------------------------------------------------------------------

_nodes = []
_scene = []


def _collection():
    coll = bpy.data.collections.get(COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(COLLECTION)
    scene = _scene[0] if _scene else bpy.context.scene
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    return coll


def reset(live=False, scene=None):
    """
    Start a model: a fresh empty file headless, or, in a Blender someone is
    using, just our collection in `scene` (their own scenes stay untouched).
    """
    _materials.clear()
    _nodes.clear()
    _scene.clear()
    if not live:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    if scene is not None:
        _scene.append(scene)
    coll = _collection()
    for o in list(coll.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll_data in (bpy.data.meshes, bpy.data.materials):
        for item in list(coll_data):
            if item.users == 0:
                coll_data.remove(item)
    return root()


class Node:
    """A joint (or the model root) that parts and other joints hang from."""

    def __init__(self, obj):
        self.obj = obj
        self.parts = {}
        _nodes.append(self)

    def joint(self, name, at=(0, 0, 0)):
        """An empty the game animates. `at` is relative to this node, in game space."""
        o = bpy.data.objects.new(name, None)
        o.empty_display_type = "PLAIN_AXES"
        o.empty_display_size = 0.08
        o["joint"] = True
        _collection().objects.link(o)
        if self.obj is not None:
            o.parent = self.obj
        o.location = TO_BLENDER @ Vector(at)
        return Node(o)

    def part(self, mat, **mods):
        """The geometry of one material under this node; mods: smooth, sharp, bevel, subd."""
        key = (mat.name, tuple(sorted(mods.items())))
        if key not in self.parts:
            self.parts[key] = Part(self, mat, mods)
        return self.parts[key]


def root():
    return Node(None)


class Part:
    """Geometry with one material under one joint; becomes one mesh object."""

    def __init__(self, node, mat, mods):
        self.node = node
        self.mat = mat
        self.mods = mods
        self.geo = Geo()

    def add(self, geo, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        self.geo.add(geo, xf(at, r, s))
        return self

    def box(self, w, h, d, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        return self.add(g_box(w, h, d), at, r, s)

    def cyl(self, r_top, r_bottom, h, seg=16, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), **kw):
        return self.add(g_cylinder(r_top, r_bottom, h, seg, **kw), at, r, s)

    def cone(self, rad, h, seg=12, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), **kw):
        return self.add(g_cone(rad, h, seg, **kw), at, r, s)

    def ball(self, rad, at=(0, 0, 0), s=(1, 1, 1), r=(0, 0, 0), seg=16, **kw):
        return self.add(g_sphere(rad, seg, **kw), at, r, s)

    def torus(self, rad, tube, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), rs=8, ts=24, arc=TAU):
        return self.add(g_torus(rad, tube, rs, ts, arc), at, r, s)

    def lathe(self, profile, seg=24, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), **kw):
        return self.add(g_lathe(profile, seg, **kw), at, r, s)

    def tube(self, points, radius, seg=8, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), cap=True):
        return self.add(g_tube(points, radius, seg, cap), at, r, s)

    def extrude(self, shape, depth, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        return self.add(g_extrude(shape, depth), at, r, s)

    def surface(self, fn, useg, vseg, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), closed=True):
        return self.add(g_surface(fn, useg, vseg, closed), at, r, s)

    def within(self, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        """This part seen from a local frame (a held weapon, a shield): adds go through it."""
        return _Within(self, xf(at, r, s))

    def build(self, index):
        if not self.geo.faces:
            return None
        owner = self.node.obj.name if self.node.obj is not None else "root"
        label = self.mods.get("name")  # a part the game looks up by name (instanced props)
        mesh = bpy.data.meshes.new(label or f"{owner}.{self.mat.name}.{index}")
        bm = bmesh.new()
        verts = [bm.verts.new(TO_BLENDER @ Vector(v)) for v in self.geo.verts]
        for f in self.geo.faces:
            try:
                bm.faces.new([verts[i] for i in f])
            except ValueError:
                pass  # a repeated face from a degenerate primitive
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bm.normal_update()
        smooth = self.mods.get("smooth", True)
        sharp = math.radians(self.mods.get("sharp", 40))
        for face in bm.faces:
            face.smooth = smooth
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > sharp:
                e.smooth = False
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(label or mesh.name, mesh)
        _collection().objects.link(obj)
        if self.node.obj is not None:
            obj.parent = self.node.obj
            obj.matrix_parent_inverse = Matrix.Identity(4)
            # parts are written in the joint's space: undo the joint's offset
            obj.location = (0, 0, 0)
        bevel = self.mods.get("bevel", 0.0)
        if bevel > 0:
            m = obj.modifiers.new("bevel", "BEVEL")
            m.width = bevel
            m.segments = self.mods.get("bevel_seg", 2)
            m.limit_method = "ANGLE"
            m.angle_limit = math.radians(self.mods.get("bevel_angle", 35))
            m.harden_normals = True
        subd = self.mods.get("subd", 0)
        if subd > 0:
            m = obj.modifiers.new("subd", "SUBSURF")
            m.levels = subd
            m.render_levels = subd
        return obj


class _Within(Part):
    def __init__(self, part, matrix):  # noqa: D107 - a view, not a new part
        self.target = part
        self.matrix = matrix

    def add(self, geo, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        self.target.geo.add(geo, self.matrix @ xf(at, r, s))
        return self

    def within(self, at=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
        return _Within(self.target, self.matrix @ xf(at, r, s))


def finish():
    """Turn every part of every node into a mesh object; returns the count."""
    count = 0
    for node in _nodes:
        for i, part in enumerate(node.parts.values()):
            if part.build(i) is not None:
                count += 1
    return count


# ---------------------------------------------------------------------------
# Export, stats and preview
# ---------------------------------------------------------------------------

def export_glb(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    coll = _collection()
    for o in bpy.context.view_layer.objects:
        o.select_set(o.name in coll.objects)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_extras=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    return os.path.getsize(path)


def stats():
    """Triangles after modifiers, as the game will draw them."""
    deps = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in _collection().objects:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        ev.to_mesh_clear()
    return tris


def _engine(scene):
    for name in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = name
            return name
        except TypeError:
            continue
    scene.render.engine = "BLENDER_WORKBENCH"
    return "BLENDER_WORKBENCH"


def preview(path, angles=(-30, 60, 200), height=1.0, size=(1800, 760), elevation=20, width=None):
    """
    Render the model from several angles side by side into one PNG, from a
    separate scene so the model file stays clean. `height` (and `width`) are
    the model's size in game units, used to frame it.
    """
    coll = _collection()
    scene = bpy.data.scenes.get("SD_Preview") or bpy.data.scenes.new("SD_Preview")
    for o in list(scene.collection.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    _engine(scene)
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    world = bpy.data.worlds.get("SD_World") or bpy.data.worlds.new("SD_World")
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs[0].default_value = (0.03, 0.028, 0.04, 1)
    scene.world = world
    try:
        scene.view_settings.view_transform = "AgX"
    except TypeError:
        pass

    span = max(height, width or 0) * 1.3
    n = len(angles)
    for i, a in enumerate(angles):
        inst = bpy.data.objects.new(f"view{i}", None)
        inst.instance_type = "COLLECTION"
        inst.instance_collection = coll
        inst.location = ((i - (n - 1) / 2) * span, 0, 0)
        inst.rotation_euler = (0, 0, math.radians(a))
        scene.collection.objects.link(inst)

    target = Vector((0, 0, height * 0.45))

    def light(name, energy, loc, color, size_):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.color = color
        data.size = size_
        o = bpy.data.objects.new(name, data)
        o.location = loc
        o.rotation_euler = (target - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)

    k = span * n / 3
    light("key", 2600 * k * k, (-3 * k, -5 * k, 5 * k), (1.0, 0.9, 0.78), 4 * k)
    light("rim", 1800 * k * k, (2 * k, 6 * k, 4 * k), (0.62, 0.66, 1.0), 4 * k)
    light("fill", 500 * k * k, (4 * k, -6 * k, 1 * k), (0.85, 0.85, 1.0), 6 * k)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(span * n, height * 1.25 * size[0] / size[1])
    cam = bpy.data.objects.new("cam", cam_data)
    el = math.radians(elevation)
    dist = 30 * span
    cam.location = target + Vector((0, -math.cos(el) * dist, math.sin(el) * dist))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam_data.clip_end = dist * 3
    scene.collection.objects.link(cam)
    scene.camera = cam

    floor = bpy.data.meshes.new("floor")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=span * n)
    bm.to_mesh(floor)
    bm.free()
    floor_obj = bpy.data.objects.new("floor", floor)
    floor_obj.data.materials.append(material("preview_floor", "#17151c", 0.95))
    scene.collection.objects.link(floor_obj)

    bpy.ops.render.render(write_still=True, scene=scene.name)
    return path
