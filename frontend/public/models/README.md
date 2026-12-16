# 3D models

Built from code in Blender: the scripts and how they plug into the game are in
[`art/README.md`](../../../art/README.md). Do not edit these files by hand;
change the script and run `npm run models`.

A model is used only when its name is listed in
`src/components/3d/modelList.ts`; anything else renders the procedural
fallback in the `.tsx` files, so the game always looks complete.

| File | Used for |
| --- | --- |
| `warrior.glb`, `mage.glb`, `rogue.glb`, `bard.glb` | The four heroes, with every weapon and armour tier |
| `skeleton.glb`, `goblin.glb`, `slime.glb`, `imp.glb`, `wraith.glb`, `spiderling.glb` | Common monsters |
| `knight.glb`, `spider.glb`, `golem.glb`, `wyrm.glb`, `lich.glb` | Floor guardians (the Lich King on the last floor) |
| `chest.glb` | Treasure chest (the lid opens on its hinge) |
| `props.glb` | Shapes of the instanced dungeon props (doors, traps, boulders, braziers, torches, candles…) |
