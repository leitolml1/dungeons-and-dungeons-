#!/usr/bin/env node
/**
 * Builds a model inside the Blender window that is open right now, through
 * the "MCP for Blender" add-on (it listens on 127.0.0.1:9876 while Blender
 * runs), so you can watch it, orbit it and tweak it by hand.
 *
 *   node art/blender/live.mjs chest            build models/chest.py live
 *   node art/blender/live.mjs chest --shot     ...and save a viewport capture
 *                                              (Blender must be on screen: a
 *                                              minimised window keeps its old view)
 *
 * The same scripts build the .glb files headless with build.py; this only
 * shows them. Nothing is exported from here.
 */
import { Socket } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.BLENDER_MCP_PORT ?? 9876);

function send(command, timeoutMs = 120_000) {
  return new Promise((ok, fail) => {
    const socket = new Socket();
    let buffer = '';
    const timer = setTimeout(() => {
      socket.destroy();
      fail(new Error('Blender did not answer in time'));
    }, timeoutMs);
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      try {
        const reply = JSON.parse(buffer);
        clearTimeout(timer);
        socket.end();
        ok(reply);
      } catch {
        // not the whole reply yet
      }
    });
    socket.on('error', (err) => {
      clearTimeout(timer);
      fail(new Error(`Cannot reach Blender on port ${PORT}: is it open with the MCP add-on enabled? (${err.message})`));
    });
    socket.connect(PORT, '127.0.0.1', () => socket.write(JSON.stringify(command)));
  });
}

function liveScript(name) {
  const dir = JSON.stringify(HERE.replaceAll('\\', '/'));
  return `
import sys, importlib, bpy
if ${dir} not in sys.path:
    sys.path.insert(0, ${dir})
import kit
importlib.reload(kit)
module = importlib.import_module("models.${name}")
importlib.reload(module)
# our own scene, so whatever the user has open stays as it was
scene = bpy.data.scenes.get("Stellar Dungeon") or bpy.data.scenes.new("Stellar Dungeon")
for window in bpy.context.window_manager.windows:
    window.scene = scene
root = kit.reset(live=True, scene=scene)
module.build(root)
print("parts", kit.finish(), "triangles", kit.stats())
# frame the model: a three-quarter view from the front, slightly above
from mathutils import Vector, Euler
coll = scene.collection.children[kit.COLLECTION]
corners = [o.matrix_world @ Vector(c) for o in coll.objects if o.type == "MESH" for c in o.bound_box]
low = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
high = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.shading.type = "MATERIAL"
        view = space.region_3d
        view.view_perspective = "PERSP"
        view.view_location = (low + high) / 2
        view.view_rotation = Euler((1.22, 0, -0.55)).to_quaternion()
        view.view_distance = max((high - low).length * 1.6, 0.5)
        area.tag_redraw()
`;
}

async function main() {
  const [name, ...flags] = process.argv.slice(2);
  if (!name || !/^[a-z0-9_]+$/.test(name)) {
    console.error('usage: node art/blender/live.mjs <model> [--shot]');
    process.exit(1);
  }
  const reply = await send({ type: 'execute_code', params: { code: liveScript(name) } });
  if (reply.status !== 'success') {
    console.error('Blender error:', reply.message ?? JSON.stringify(reply));
    process.exit(1);
  }
  console.warn(`${name} built in Blender: ${String(reply.result?.result ?? '').trim()}`);
  if (flags.includes('--shot')) {
    const file = resolve(HERE, '..', 'previews', `live-${name}.png`);
    const shot = await send({ type: 'get_viewport_screenshot', params: { max_size: 1400, filepath: file, format: 'png' } });
    console.warn(shot.status === 'success' ? `viewport saved to ${file}` : `screenshot failed: ${shot.message}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
