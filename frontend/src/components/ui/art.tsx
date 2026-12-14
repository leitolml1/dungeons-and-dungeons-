/**
 * Hand-drawn SVG art for the UI: class crests, mode icons, the rune sigil and
 * the animated menu backdrop (stars + embers). No image assets needed.
 */
import { tr } from '../../core/i18n';
import { useId, useMemo, type ReactNode } from 'react';
import { CLASSES } from '../../core/classes';
import type { ClassId } from '../../core/types';

/** Deterministic pseudo-random numbers so decorative layouts never jump between renders. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Class crests
// ---------------------------------------------------------------------------

const INK = '#fff4d6';
const SHIELD = 'M32 3 L59 11 V34 C59 52 46 63 32 69 C18 63 5 52 5 34 V11 Z';

function Emblem({ id }: { id: ClassId }): ReactNode {
  switch (id) {
    case 0: // Espadachín: a raised sword between sparks
      return (
        <g fill={INK}>
          <path d="M32 13 L35.2 18 V43 H28.8 V18 Z" />
          <path d="M32 16 V41" stroke="#00000040" strokeWidth={1.2} />
          <rect x={21} y={43} width={22} height={4} rx={2} />
          <rect x={30} y={47} width={4} height={8} rx={1} />
          <circle cx={32} cy={57.5} r={3} />
          <path d="M18 22 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6Z" opacity={0.75} />
          <path d="M46 26 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2Z" opacity={0.6} />
        </g>
      );
    case 1: // Mago: staff with a glowing orb and stars
      return (
        <g>
          <path d="M22 59 L39 25" stroke={INK} strokeWidth={3.6} strokeLinecap="round" />
          <path d="M36 29 l-5 -3 M38 25 l2 -6" stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <circle cx={42} cy={19} r={8.5} fill="#ffffff" opacity={0.25} />
          <circle cx={42} cy={19} r={6} fill={INK} />
          <circle cx={40} cy={17} r={2} fill="#ffffff" />
          <path d="M20 22 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4Z" fill={INK} opacity={0.8} />
          <path d="M47 41 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1Z" fill={INK} opacity={0.65} />
        </g>
      );
    case 2: // Pícaro: crossed daggers under a crescent moon
      return (
        <g fill={INK}>
          <path d="M40 13 a10 10 0 1 0 6 17 a8 8 0 1 1 -6 -17Z" opacity={0.85} />
          {[-38, 38].map((a) => (
            <g key={a} transform={`rotate(${a} 32 42)`}>
              <path d="M32 22 L34.6 27 V42 H29.4 V27 Z" />
              <rect x={26} y={42} width={12} height={3} rx={1.5} />
              <rect x={30.6} y={45} width={2.8} height={7} rx={1} />
              <circle cx={32} cy={54} r={2.2} />
            </g>
          ))}
        </g>
      );
    case 3: // Bardo: lute and a floating note
      return (
        <g>
          <g transform="rotate(-32 30 42)">
            <rect x={28.3} y={14} width={3.4} height={22} rx={1.2} fill={INK} />
            <rect x={27} y={11} width={6} height={5} rx={1.5} fill={INK} />
            <ellipse cx={30} cy={45} rx={10} ry={12} fill={INK} />
            <circle cx={30} cy={43} r={3.2} fill="#00000055" />
            <path d="M29 22 V52 M31 22 V52" stroke="#00000040" strokeWidth={0.6} />
          </g>
          <path d="M45 20 V33" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
          <path d="M45 20 Q50 21 51 26" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
          <ellipse cx={42.5} cy={34} rx={3.4} ry={2.6} fill={INK} transform="rotate(-20 42.5 34)" />
        </g>
      );
  }
}

/** Heraldic shield for a hero class. */
export function ClassCrest({ id, size = 48, glow = false, className = '' }: { id: ClassId; size?: number; glow?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const color = CLASSES[id].color;
  return (
    <svg
      width={size}
      height={size * 1.125}
      viewBox="0 0 64 72"
      className={className}
      style={glow ? { filter: `drop-shadow(0 0 ${size / 6}px ${color}aa)` } : undefined}
      aria-hidden
    >
      <defs>
        <linearGradient id={`f${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} />
          <stop offset="0.55" stopColor={color} stopOpacity={0.55} />
          <stop offset="1" stopColor="#0b0c14" />
        </linearGradient>
        <linearGradient id={`r${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.45" stopColor="#d9a54b" />
          <stop offset="0.6" stopColor="#7a5520" />
          <stop offset="1" stopColor="#f0cd7c" />
        </linearGradient>
      </defs>
      <path d={SHIELD} fill="#0b0c14" />
      <path d={SHIELD} fill={`url(#f${uid})`} />
      <path d="M32 3 L59 11 V34 C59 40 57 45 54 49 Q36 30 9 22 L5 11Z" fill="#ffffff" opacity={0.08} />
      <Emblem id={id} />
      <path d={SHIELD} fill="none" stroke={`url(#r${uid})`} strokeWidth={3} strokeLinejoin="round" />
      <path d="M32 7.5 L55 14.3 V34 C55 49.5 44 59 32 64.5 C20 59 9 49.5 9 34 V14.3 Z" fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={1} />
    </svg>
  );
}

/** Tag line under each class name in the hero picker. */
export const CLASS_ROLE: Record<ClassId, () => string> = {
  0: () => tr('Vanguardia · cazajefes', 'Vanguard · boss hunter'),
  1: () => tr('Artillería arcana', 'Arcane artillery'),
  2: () => tr('Saqueador de sombras', 'Shadow looter'),
  3: () => tr('Apoyo y fortuna', 'Support and fortune'),
};

// ---------------------------------------------------------------------------
// Mode icons
// ---------------------------------------------------------------------------

export function ModeIcon({ mode, size = 34 }: { mode: 'bot' | 'p2p' | 'practice'; size?: number }) {
  const stroke = '#f0cd7c';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {mode === 'bot' && (
        <>
          <path d="M10 17 a10 10 0 0 1 20 0 V27 l-3 3 H13 l-3 -3 Z" fill="#f0cd7c14" />
          <path d="M14 20 h4 M22 20 h4" stroke="#5ee0f5" strokeWidth={2.6} />
          <path d="M16 26 h8 M18 26 v2 M22 26 v2" />
          <path d="M20 7 V4 M20 4 l-2 -2 M20 4 l2 -2" />
          <path d="M8 18 H6 M32 18 h2" />
        </>
      )}
      {mode === 'p2p' && (
        <>
          <path d="M20 8 L31 28 H9 Z" strokeOpacity={0.55} />
          <circle cx={20} cy={8} r={4} fill="#11131d" />
          <circle cx={31} cy={28} r={4} fill="#11131d" />
          <circle cx={9} cy={28} r={4} fill="#11131d" />
          <path d="M20 17 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2Z" fill="#5ee0f5" stroke="none" />
        </>
      )}
      {mode === 'practice' && (
        <>
          <circle cx={19} cy={21} r={12} />
          <circle cx={19} cy={21} r={7} strokeOpacity={0.7} />
          <circle cx={19} cy={21} r={2.2} fill={stroke} />
          <path d="M33 7 L21 19" stroke="#5ee0f5" />
          <path d="M33 7 l-1 4.5 M33 7 l-4.5 1" stroke="#5ee0f5" />
        </>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Rune sigil
// ---------------------------------------------------------------------------

const RUNE_SEGS: [number, number, number, number][] = [
  [0, -5, 4, -1],
  [0, -1, 4, -5],
  [0, 0, -4, 4],
  [0, -5, -4, -1],
  [0, 2, 4, 5],
  [0, 5, -3, 2],
  [0, -2, 3, 1],
  [-3, -5, 3, -5],
  [0, 1, -4, -2],
];

function runePath(i: number) {
  const r = rng(i * 977 + 13);
  let d = 'M0 -6 V6';
  const n = 1 + Math.floor(r() * 2.4);
  for (let k = 0; k < n; k++) {
    const [x1, y1, x2, y2] = RUNE_SEGS[Math.floor(r() * RUNE_SEGS.length)];
    d += ` M${x1} ${y1} L${x2} ${y2}`;
  }
  return d;
}

/** Rotating arcane circle (stroke follows `currentColor`). */
export function Sigil({ className = '', runes = 40, spin = true }: { className?: string; runes?: number; spin?: boolean }) {
  const glyphs = useMemo(() => Array.from({ length: runes }, (_, i) => runePath(i)), [runes]);
  const star = useMemo(() => {
    const pts = Array.from({ length: 7 }, (_, i) => {
      const a = (i * 3 * Math.PI * 2) / 7 - Math.PI / 2;
      return `${(Math.cos(a) * 58).toFixed(2)},${(Math.sin(a) * 58).toFixed(2)}`;
    });
    return pts.join(' ');
  }, []);
  return (
    <svg viewBox="-100 -100 200 200" className={className} fill="none" stroke="currentColor" aria-hidden>
      <g className={spin ? 'spin-slow' : ''} style={{ transformOrigin: 'center', transformBox: 'fill-box' }}>
        <circle r={97} strokeWidth={0.6} opacity={0.7} />
        <circle r={93} strokeWidth={1.6} strokeDasharray="1 5" opacity={0.6} />
        {glyphs.map((d, i) => (
          <g key={i} transform={`rotate(${(i * 360) / runes}) translate(0 -85) scale(0.75)`}>
            <path d={d} strokeWidth={1.4} strokeLinecap="round" opacity={0.85} />
          </g>
        ))}
        <circle r={76} strokeWidth={0.8} opacity={0.75} />
      </g>
      <g className={spin ? 'spin-slow-rev' : ''} style={{ transformOrigin: 'center', transformBox: 'fill-box' }}>
        <polygon points={star} strokeWidth={0.8} opacity={0.55} />
        <circle r={58} strokeWidth={0.5} opacity={0.5} />
        {Array.from({ length: 7 }, (_, i) => {
          const a = (i * Math.PI * 2) / 7 - Math.PI / 2;
          return <circle key={i} cx={Math.cos(a) * 58} cy={Math.sin(a) * 58} r={3.2} strokeWidth={0.9} />;
        })}
        <circle r={34} strokeWidth={0.8} strokeDasharray="8 3 1 3" opacity={0.7} />
        <path d="M0 -14 L4 -4 L14 0 L4 4 L0 14 L-4 4 L-14 0 L-4 -4 Z" strokeWidth={0.9} opacity={0.8} />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------

export function Starfield({ count = 140, seed = 7 }: { count?: number; seed?: number }) {
  const stars = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, () => ({
      left: r() * 100,
      top: r() * 100,
      size: r() < 0.85 ? 1 : 2,
      tw: 2.5 + r() * 5,
      td: -r() * 6,
      to: 0.25 + r() * 0.6,
    }));
  }, [count, seed]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {stars.map((s, i) => (
        <span
          key={i}
          className="star"
          style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, ['--tw' as string]: `${s.tw}s`, ['--td' as string]: `${s.td}s`, ['--to' as string]: s.to }}
        />
      ))}
    </div>
  );
}

export function Embers({ count = 26, seed = 3 }: { count?: number; seed?: number }) {
  const embers = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, () => ({
      left: r() * 100,
      size: 2 + r() * 4,
      ed: 9 + r() * 10,
      edl: -r() * 18,
      dx: (r() - 0.5) * 160,
    }));
  }, [count, seed]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {embers.map((e, i) => (
        <span
          key={i}
          className="ember"
          style={{ left: `${e.left}%`, width: e.size, height: e.size, ['--ed' as string]: `${e.ed}s`, ['--edl' as string]: `${e.edl}s`, ['--dx' as string]: `${e.dx}px` }}
        />
      ))}
    </div>
  );
}

/** Full-screen animated background used by the menu and the P2P lobby. */
export function MenuBackdrop() {
  return (
    <div className="menu-bg pointer-events-none fixed inset-0" aria-hidden>
      <Starfield />
      <Sigil className="absolute left-[-18vmin] top-[-22vmin] h-[95vmin] w-[95vmin] text-gold-300/[0.13]" />
      <Sigil className="absolute bottom-[-30vmin] right-[-24vmin] h-[70vmin] w-[70vmin] text-arcane-300/[0.07]" runes={28} />
      <Embers />
      <div className="vignette absolute inset-0" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small icons
// ---------------------------------------------------------------------------

export function CoinStack({ size = 56 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const coin = (y: number, k: number) => (
    <g key={k}>
      <ellipse cx={28} cy={y + 3} rx={17} ry={6} fill="#6b4512" />
      <ellipse cx={28} cy={y} rx={17} ry={6} fill={`url(#c${uid})`} stroke="#fff0c2" strokeOpacity={0.6} strokeWidth={0.8} />
    </g>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden className="drop-shadow-[0_0_14px_rgba(240,190,90,0.55)]">
      <defs>
        <linearGradient id={`c${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.5" stopColor="#e7b04f" />
          <stop offset="1" stopColor="#9b6a22" />
        </linearGradient>
      </defs>
      {[44, 37, 30, 23].map((y, k) => coin(y, k))}
      <ellipse cx={28} cy={23} rx={10} ry={3.2} fill="none" stroke="#7a5520" strokeOpacity={0.6} />
      <path d="M28 20.5 l1 1.6 1.8 .9 -1.8 .9 -1 1.6 -1 -1.6 -1.8 -.9 1.8 -.9Z" fill="#7a5520" />
      <path d="M44 9 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2Z" fill="#fff4d6" />
    </svg>
  );
}

export function CrownIcon({ size = 64, color = '#f0cd7c' }: { size?: number; color?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 80 64" aria-hidden>
      <defs>
        <linearGradient id={`k${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6d0" />
          <stop offset="0.5" stopColor={color} />
          <stop offset="1" stopColor="#8a5a1c" />
        </linearGradient>
      </defs>
      <path d="M8 22 L22 38 L40 10 L58 38 L72 22 L66 52 H14 Z" fill={`url(#k${uid})`} stroke="#3b2809" strokeWidth={2} strokeLinejoin="round" />
      <rect x={13} y={50} width={54} height={9} rx={2} fill={`url(#k${uid})`} stroke="#3b2809" strokeWidth={2} />
      <circle cx={40} cy={10} r={4.5} fill="#ff6b8a" stroke="#3b2809" strokeWidth={1.5} />
      <circle cx={8} cy={22} r={3.5} fill="#5ee0f5" stroke="#3b2809" strokeWidth={1.5} />
      <circle cx={72} cy={22} r={3.5} fill="#5ee0f5" stroke="#3b2809" strokeWidth={1.5} />
      <circle cx={40} cy={36} r={5} fill="#a78bfa" stroke="#3b2809" strokeWidth={1.5} />
      <path d="M20 54.5 H60" stroke="#fff6d0" strokeOpacity={0.6} />
    </svg>
  );
}
