/**
 * Blender-made .glb models shipped in `public/models` (built by art/blender,
 * see its README). The game asks the server only for the names listed here;
 * every other model renders its procedural version.
 */
const BUILT: readonly string[] = ['chest', 'lich', 'skeleton', 'goblin', 'slime', 'imp', 'wraith', 'spiderling', 'knight', 'spider', 'golem', 'wyrm', 'props', 'warrior', 'mage', 'rogue', 'bard'];

/** Dev: `?procedural` shows the code-built models instead, to compare. */
const FORCE_PROCEDURAL = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('procedural');

export const SHIPPED_MODELS: readonly string[] = FORCE_PROCEDURAL ? [] : BUILT;

/** Is `/models/<name>.glb` part of this build? */
export const hasModel = (name: string, shipped: readonly string[] = SHIPPED_MODELS): boolean => shipped.includes(name);
