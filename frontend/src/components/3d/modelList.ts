/**
 * Optional .glb models shipped in `public/models` (see its README). The game
 * asks the server only for the names listed here, so a build without models
 * makes no requests and leaves no "not found" errors in the console.
 */
export const SHIPPED_MODELS: readonly string[] = [];

/** Is `/models/<name>.glb` part of this build? */
export const hasModel = (name: string, shipped: readonly string[] = SHIPPED_MODELS): boolean => shipped.includes(name);
