import { useEffect, useState } from 'react';
import type { ChainHistory } from '../../stellar/history';

/**
 * The vault's matches, refreshed while the component is on screen. The first
 * read waits `delayMs` so the menu paints before the Stellar chunk is fetched.
 */
export function useChainHistory(refreshMs: number, delayMs = 0) {
  const [history, setHistory] = useState<ChainHistory | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const load = async () => {
      try {
        const { recentMatches } = await import('../../stellar/chain');
        const next = await recentMatches();
        if (!alive) return;
        setHistory(next);
        setFailed(false);
      } catch (e) {
        console.warn('[stellar-dungeon] history:', e);
        if (alive) setFailed(true);
      }
      if (alive) timer = window.setTimeout(load, refreshMs);
    };
    timer = window.setTimeout(load, delayMs);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [refreshMs, delayMs]);

  return { history, failed };
}
