# Optional 3D models

The game ships with **procedural low-poly fallbacks** for every character, so it
looks complete without any download. To replace one, drop its `.glb` file here
**and** add its name to `SHIPPED_MODELS` in `src/components/3d/modelList.ts`
(the game only asks for listed models, so a build without them makes no
requests):

| File            | Used for                 |
| --------------- | ------------------------ |
| `warrior.glb`   | Espadachín               |
| `mage.glb`      | Mago                     |
| `rogue.glb`     | Pícaro                   |
| `bard.glb`      | Bardo                    |
| `skeleton.glb`  | Esqueleto                |
| `goblin.glb`    | Goblin                   |
| `boss.glb`      | Boss Final (Rey Liche)   |
| `chest.glb`     | Cofre                    |

Compatible packs (CC0): **KayKit Dungeon Remastered / Adventurers** (Kay Lousberg)
and **Quaternius Ultimate Monsters / RPG Characters**. Models should be ~1 unit
tall with their origin at the feet; they are auto-scaled to fit a tile.
