# Art: the 3D models, made in Blender from code

Every hero, monster, the chest and the dungeon props are built by Python
scripts that drive Blender, and exported as `.glb` files to
`frontend/public/models/`. Nothing is hand-sculpted or downloaded: rebuild
them all with one command, change a number and rebuild.

```bash
npm run models                      # every model (Blender found via $BLENDER or the usual install folders)
npm run models -- lich chest        # just these
npm run models -- all --preview     # + a 3-angle render of each in art/previews/ (git-ignored)
SD_TIER=3 npm run models -- warrior --preview   # preview a hero's top-tier gear
```

| Script | What it builds |
| --- | --- |
| `blender/kit.py` | The modelling kit: three.js-style primitives (cylinder, sphere, torus, lathe, tube, extrude, parametric cloth) in *game space*, materials, joints, glTF export, preview renders |
| `blender/shapes.py` | Shared pieces: bones, skulls, horns, claws, wing membranes, chains, gems |
| `blender/hero.py` | The heroes' shared body, cape, pauldrons and gear tiers |
| `blender/models/*.py` | One file per model (`warrior`, `mage`, `rogue`, `bard`, `skeleton`, `goblin`, `slime`, `imp`, `wraith`, `spiderling`, `knight`, `spider`, `golem`, `wyrm`, `lich`, `chest`, `props`) |
| `blender/build.py` | Runs the scripts headless and writes the `.glb` files (and previews) |
| `blender/live.mjs` | Builds a model inside an open Blender window, to watch it and tweak it by hand (see below) |

## How the models plug into the game

The game already animated its procedural models through named joints
(`lArm`, `head`, `lid`…). Each `.glb` carries **the same joints, at the same
positions**, flagged `joint` in their glTF extras, so:

* the existing animation code drives the Blender models unchanged;
* `<Bake>` (`frontend/src/components/3d/bake.tsx`) still merges every rigid
  part into one mesh per joint, so a model costs a handful of draw calls;
* a model is used only when it is listed in `modelList.ts`; anything else
  falls back to the procedural version (`<ModelOr>` in `ModelLoader.tsx`).

Conventions the scripts follow:

* **Game space.** x right, y up, z towards the viewer (faces look at +z).
  Positions and Euler rotations can be copied from the `.tsx` files; the kit
  turns them into Blender's z-up space and the exporter turns them back.
* **Glow.** Materials named `glow_*` become unlit HDR colours in the game, so
  eyes, runes and orbs bloom like the procedural ones.
* **Gear tiers.** A hero holds every weapon and armour tier as nodes named
  `weapon_t0…3`, `offhand_t0…3`, `armor_t0…3`; the game shows the equipped
  one (`modelVariants.ts`).
* **Props** are instanced, one draw call per kind: `props.glb` holds one mesh
  per prop, named like its batch in `BoardProps.tsx` and centred like the
  primitive it replaces. The game keeps its own materials, so props still
  follow each floor's palette.
* **One-sided by default.** Only cloth sheets (capes, hoods, wings) are
  two-sided, since the game doubles those triangles.

## Looking at them

* `npm run dev`, then **`/?gallery`**: every model in the game's own lights and
  post effects, with buttons to attack, flinch, walk and open the chest.
  `&procedural` shows the old code-built models, `&only=lich,chest` filters,
  `&weapon=3&armor=3` upgrades the heroes, and *Snapshot* saves a full-size
  PNG to `art/previews/`. Dev server only: none of it ships.
* **Live in Blender.** With the free *MCP for Blender* add-on enabled
  (<https://github.com/ahujasid/mcp-for-blender>, it listens on
  127.0.0.1:9876), `node art/blender/live.mjs lich` builds the model in a
  scene of its own inside the open Blender window, leaving yours untouched.
  The same add-on lets an AI assistant drive Blender through MCP.

## Budget

17 files, 4.3 MB in all (about a third of that gzipped). Heroes are 15–21k
triangles with every gear tier included (only one tier is drawn), monsters
2–10k, guardians up to 22k. The floor guardians load when their floor starts;
everything else is fetched while the player is still in the lobby.

## License

Made for this project; MIT like the rest of the repository.
