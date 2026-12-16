"""
Builds the game's .glb models from the scripts in models/.

    blender --background --factory-startup --python art/blender/build.py -- chest lich
    blender ... -- all --preview        # every model, plus a preview render each

Each model module has `build(root)` (it adds joints and parts to the root
node, see kit.py) and `HEIGHT` (game units, for framing the preview).
Models go to frontend/public/models/<name>.glb, previews to art/previews/.
"""

import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import kit  # noqa: E402

MODELS_DIR = os.path.join(HERE, "models")
OUT_DIR = os.path.join(REPO, "frontend", "public", "models")
PREVIEW_DIR = os.environ.get("SD_PREVIEW_DIR", os.path.join(REPO, "art", "previews"))


def available():
    return sorted(f[:-3] for f in os.listdir(MODELS_DIR) if f.endswith(".py") and not f.startswith("_"))


def build_one(name, preview):
    started = time.time()
    module = importlib.import_module(f"models.{name}")
    importlib.reload(module)
    root = kit.reset()
    module.build(root)
    parts = kit.finish()
    tris = kit.stats()
    size = kit.export_glb(os.path.join(OUT_DIR, f"{name}.glb"))
    line = f"{name}: {parts} parts, {tris} triangles, {size / 1024:.0f} KB"
    if preview:
        if hasattr(module, "arrange"):
            module.arrange()  # spread out parts that share the origin, for the picture only
        kit.preview(
            os.path.join(PREVIEW_DIR, f"{name}.png"),
            angles=getattr(module, "ANGLES", (-30, 60, 200)),
            height=module.HEIGHT,
            width=getattr(module, "WIDTH", None),
        )
        line += ", preview saved"
    print(f"SD_BUILD {line} ({time.time() - started:.1f} s)")


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    preview = "--preview" in args
    names = [a for a in args if not a.startswith("--")]
    if not names or names == ["all"]:
        names = available()
    unknown = [n for n in names if n not in available()]
    if unknown:
        print(f"SD_BUILD unknown model(s): {', '.join(unknown)}; available: {', '.join(available())}")
        sys.exit(1)
    for name in names:
        build_one(name, preview)


main()
