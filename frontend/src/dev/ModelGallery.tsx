/**
 * Dev-only model gallery: `/?gallery` in `npm run dev`.
 *
 * Every hero, monster and chest in the game's own lights and post effects,
 * with buttons to make them attack, flinch, walk and open. Add `&procedural`
 * to see the code-built models instead of the Blender ones, `&only=lich,chest`
 * to show some of them, and `&weapon=3&armor=3` for upgraded heroes.
 */
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, Vignette } from '@react-three/postprocessing';
import { useMemo, useState } from 'react';
import { CharacterMesh } from '../components/3d/CharacterMesh';
import { SceneEnvironment, ThemeLights } from '../components/3d/DungeonScene';
import { ChestMesh, EnemyMesh } from '../components/3d/EnemyMesh';
import { animNow } from '../store/animClock';
import { anim, tileToWorld } from '../store/fxStore';
import type { ChestState, ClassId, EnemyKind, EnemyState, PlayerState, Vec2 } from '../core/types';
import { BOARD_CENTER } from '../core/types';

const params = new URLSearchParams(window.location.search);
const ONLY = params.get('only')?.split(',').filter(Boolean) ?? null;
const WEAPON = Number(params.get('weapon') ?? 0);
const ARMOR = Number(params.get('armor') ?? 0);

const HEROES: { name: string; classId: ClassId }[] = [
  { name: 'warrior', classId: 0 },
  { name: 'mage', classId: 1 },
  { name: 'rogue', classId: 2 },
  { name: 'bard', classId: 3 },
];
const MINIONS: EnemyKind[] = ['skeleton', 'goblin', 'slime', 'imp', 'wraith', 'spiderling'];
const GUARDIANS: EnemyKind[] = ['knight', 'spider', 'golem', 'wyrm', 'lich'];

const shown = (name: string) => !ONLY || ONLY.includes(name);
const at = (x: number, y: number): Vec2 => ({ x: BOARD_CENTER + x, y: BOARD_CENTER + y });

function hero(name: string, classId: ClassId, pos: Vec2): PlayerState {
  return { id: `g-${name}`, idx: classId, name, classId, pos, hp: 10, maxHp: 10, dead: false, weapon: WEAPON, armor: ARMOR } as unknown as PlayerState;
}

function enemy(kind: EnemyKind, pos: Vec2, guardian: boolean): EnemyState {
  const size = guardian ? 3 : 1;
  return { id: `g-${kind}`, kind, role: guardian ? 'guardian' : 'normal', pos, size, hp: 10, maxHp: 10, stunned: 0, alive: true } as unknown as EnemyState;
}

interface Cast {
  heroes: PlayerState[];
  enemies: EnemyState[];
  chests: ChestState[];
}

/** Heroes in front, then the chest and the minions, the guardians at the back. */
function castFor(open: boolean): Cast {
  const heroes = HEROES.filter((h) => shown(h.name)).map((h, i, all) => hero(h.name, h.classId, at((i - (all.length - 1) / 2) * 2, 4)));
  const small = [...(shown('chest') ? ['chest'] : []), ...MINIONS.filter(shown)];
  const chests: ChestState[] = [];
  const enemies: EnemyState[] = [];
  small.forEach((name, i) => {
    const pos = at((i - (small.length - 1) / 2) * 2, 1);
    if (name === 'chest') chests.push({ id: 'g-chest', pos, item: 'gem', opened: open } as ChestState);
    else enemies.push(enemy(name as EnemyKind, pos, false));
  });
  const big = GUARDIANS.filter(shown);
  big.forEach((kind, i) => enemies.push(enemy(kind, at(Math.round((i - (big.length - 1) / 2) * 4) - 1, -4), true)));
  return { heroes, enemies, chests };
}

function act(ids: string[], what: 'attack' | 'hit') {
  const now = animNow();
  for (const id of ids) {
    if (what === 'attack') anim.lunges.set(id, { dir: { x: 0, y: 1 }, at: now });
    else anim.hits.set(id, now);
  }
}

/** Saves the canvas, full size, as art/previews/game-<name>.png (dev server only). */
async function snapshot(name: string): Promise<string> {
  const canvas = document.querySelector('canvas');
  if (!canvas) return 'no canvas';
  const res = await fetch(`/__gallery-shot?name=${encodeURIComponent(name)}`, { method: 'POST', body: canvas.toDataURL('image/png') });
  return res.text();
}
Object.assign(window, { __sd_snap: snapshot });

const BUTTON = 'rounded border border-amber-700/60 bg-black/70 px-3 py-1.5 text-sm text-amber-100 hover:bg-amber-900/40';

export default function ModelGallery() {
  const [open, setOpen] = useState(false);
  const cast = useMemo(() => castFor(open), [open]);
  const ids = [...cast.heroes.map((h) => h.id), ...cast.enemies.map((e) => e.id)];
  const walk = () => {
    // a quick hop out and back: the entities walk home on their own
    const now = animNow();
    for (const h of cast.heroes) anim.queueMove(h.id, [{ x: h.pos.x, y: h.pos.y + 1 }], now);
    for (const e of cast.enemies) anim.queueMove(e.id, [{ x: e.pos.x, y: e.pos.y + 1 }], now);
  };
  // frame what is shown: the middle of the cast, from far enough to see all of it
  const spots = [...cast.heroes.map((h) => h.pos), ...cast.chests.map((c) => c.pos), ...cast.enemies.map((e) => ({ x: e.pos.x + (e.size - 1) / 2, y: e.pos.y + (e.size - 1) / 2 }))];
  const xs = spots.map((p) => p.x);
  const ys = spots.map((p) => p.y);
  const [cx, , cz] = tileToWorld({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  const big = cast.enemies.some((e) => e.size > 1);
  const reach = Math.max(big ? 2.6 : 0.9, (Math.max(...xs) - Math.min(...xs)) / 2.4, (Math.max(...ys) - Math.min(...ys)) / 1.6);
  const lookY = big ? 1.2 : 0.45;
  return (
    <div className="fixed inset-0 bg-black">
      <Canvas
        shadows="percentage"
        dpr={Math.min(1.5, window.devicePixelRatio || 1)}
        gl={{ preserveDrawingBuffer: true }} camera={{ position: [cx, lookY + reach * 1.6, cz + reach * 2.6], fov: 40, near: 0.05, far: 140 }}>
        <ThemeLights />
        <SceneEnvironment />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#2a2733" roughness={0.9} />
        </mesh>
        {cast.chests.map((c) => (
          <ChestMesh key={`${c.id}-${c.opened}`} chest={c} />
        ))}
        {cast.enemies.map((e) => (
          <EnemyMesh key={e.id} enemy={e} />
        ))}
        {cast.heroes.map((h) => (
          <CharacterMesh key={h.id} player={h} active={false} />
        ))}
        <OrbitControls makeDefault target={[cx, lookY, cz]} />
        <EffectComposer multisampling={4}>
          <N8AO halfRes quality="performance" aoRadius={0.55} distanceFalloff={0.6} intensity={2.4} color="#05040a" />
          <Bloom luminanceThreshold={0.8} intensity={0.6} mipmapBlur />
          <Vignette eskil={false} offset={0.25} darkness={0.7} />
        </EffectComposer>
      </Canvas>
      <div className="absolute top-3 left-3 flex gap-2">
        <button type="button" className={BUTTON} onClick={() => act(ids, 'attack')}>
          Attack
        </button>
        <button type="button" className={BUTTON} onClick={() => act(ids, 'hit')}>
          Hit
        </button>
        <button type="button" className={BUTTON} onClick={walk}>
          Walk
        </button>
        <button type="button" className={BUTTON} onClick={() => setOpen((o) => !o)}>
          {open ? 'Close chest' : 'Open chest'}
        </button>
        <button type="button" className={BUTTON} onClick={() => void snapshot(ONLY?.join('-') ?? 'all')}>
          Snapshot
        </button>
      </div>
    </div>
  );
}
