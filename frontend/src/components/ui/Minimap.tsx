/**
 * Roguelike floor map: explored rooms are filled, rooms seen through an open
 * door are outlined (the guardian's lair too, once it is in sight). Dots show
 * the heroes.
 */
import { tr } from '../../core/i18n';
import { useMemo } from 'react';
import { CLASSES, THEMES } from '../../core/classes';
import { tileCell } from '../../core/dungeonGen';
import { ROOM_GRID, type GameState, type Vec2 } from '../../core/types';
import { useGameStore, useSceneState } from '../../store/useGameStore';

const CELL = 16;
const GAP = 4;
const PITCH = CELL + GAP;

export function Minimap() {
  const g = useSceneState();
  const localSeats = useGameStore((s) => s.localSeats);
  // The layout depends on the map alone; `g` changes every action.
  // oxlint-disable-next-line react/memo-dependencies, react-hooks/exhaustive-deps
  const layout = useMemo(() => (g ? buildLayout(g) : null), [g?.map]);
  if (!g || !layout) return null;

  const known = new Set<number>();
  g.map.rooms.forEach((r) => {
    if (g.explored[r.id]) {
      known.add(r.id);
      for (const n of layout.links.get(r.id) ?? []) known.add(n);
    }
  });
  const size = ROOM_GRID * PITCH - GAP;

  return (
    <div className="panel p-2">
      <div className="label mb-1 flex justify-between">
        <span>
          {tr('Mapa', 'Map')} · <span style={{ color: THEMES[g.map.theme].color }}>{tr('piso', 'floor')} {g.floor + 1}</span>
        </span>
        <span className="text-slate-500">{g.explored.filter(Boolean).length}/{g.map.rooms.length}</span>
      </div>
      <svg width={size} height={size} className="block">
        {/* door links */}
        {layout.doorSegs.map((d, i) =>
          known.has(d.a) && known.has(d.b) && (g.explored[d.a] || g.explored[d.b]) ? (
            <line key={i} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke="#64748b" strokeWidth={3} />
          ) : null,
        )}
        {g.map.rooms.map((r) => {
          if (!known.has(r.id)) return null;
          const seen = g.explored[r.id];
          const xs = r.cells.map((c) => c.x);
          const ys = r.cells.map((c) => c.y);
          const x = Math.min(...xs) * PITCH;
          const y = Math.min(...ys) * PITCH;
          const w = (Math.max(...xs) - Math.min(...xs) + 1) * PITCH - GAP;
          const h = (Math.max(...ys) - Math.min(...ys) + 1) * PITCH - GAP;
          const fill =
            r.kind === 'boss' && seen
              ? g.stairs
                ? '#6b21a8'
                : '#4c1d95'
              : !seen
                ? 'transparent'
                : r.kind === 'treasure'
                  ? '#78501a'
                  : r.kind === 'start'
                    ? '#1e3a8a'
                    : r.kind === 'elite'
                      ? '#5b2135'
                      : '#334155';
          const icon = r.kind === 'boss' ? (g.stairs ? '⬇' : '☠') : r.kind === 'treasure' ? '♛' : r.kind === 'elite' ? '★' : null;
          const iconColor = r.kind === 'boss' ? '#e9d5ff' : r.kind === 'elite' ? '#fcd34d' : '#fde68a';
          return (
            <g key={r.id}>
              <rect x={x} y={y} width={w} height={h} rx={3} fill={fill} stroke={seen ? '#94a3b8' : '#475569'} strokeWidth={seen ? 1 : 1.5} strokeDasharray={seen ? undefined : '3 2'} />
              {icon && (seen || r.kind === 'boss') && (
                <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={11} fill={iconColor}>
                  {icon}
                </text>
              )}
            </g>
          );
        })}
        {g.players.map((p, i) => {
          if (p.dead) return null;
          const c = tileCell(p.pos);
          const jitter = [
            [-4, -4],
            [4, 4],
            [4, -4],
            [-4, 4],
          ][i];
          const mine = localSeats.includes(p.idx);
          return (
            <circle
              key={p.id}
              cx={c.x * PITCH + CELL / 2 + jitter[0]}
              cy={c.y * PITCH + CELL / 2 + jitter[1]}
              r={mine ? 3.6 : 3}
              fill={CLASSES[p.classId].color}
              stroke={mine ? '#fff' : '#0f172a'}
              strokeWidth={mine ? 1.4 : 1}
            />
          );
        })}
      </svg>
    </div>
  );
}

function buildLayout(g: GameState) {
  const { rooms, roomOf, doors, width } = g.map;
  const links = new Map<number, number[]>();
  const doorSegs: { a: number; b: number; x1: number; y1: number; x2: number; y2: number }[] = [];
  const centre = (c: Vec2) => ({ x: c.x * PITCH + CELL / 2, y: c.y * PITCH + CELL / 2 });
  for (const d of doors) {
    const horizontal = roomOf[d.y * width + d.x - 1] >= 0 && roomOf[d.y * width + d.x + 1] >= 0;
    const pa = horizontal ? { x: d.x - 1, y: d.y } : { x: d.x, y: d.y - 1 };
    const pb = horizontal ? { x: d.x + 1, y: d.y } : { x: d.x, y: d.y + 1 };
    const a = roomOf[pa.y * width + pa.x];
    const b = roomOf[pb.y * width + pb.x];
    if (a < 0 || b < 0) continue;
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
    const ca = centre(tileCell(pa));
    const cb = centre(tileCell(pb));
    doorSegs.push({ a, b, x1: ca.x, y1: ca.y, x2: cb.x, y2: cb.y });
  }
  void rooms;
  return { links, doorSegs };
}
