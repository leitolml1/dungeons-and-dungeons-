/** Rooms waiting for players, read from the chain; only those whose host is still there. */
import { useEffect, useState } from 'react';
import { tr } from '../../core/i18n';
import { useGameStore } from '../../store/useGameStore';
import { openRooms } from '../../store/records';
import { fromUnits, shortAddr, tokenLabel } from '../../stellar/config';
import type { HostState } from '../../stellar/p2pSync';
import { useChainHistory } from './useChainHistory';

const SHOWN = 6;
const REFRESH_MS = 10_000;

/** Asks the signalling server about each listed room, then again every half minute. */
function useHosts(ids: string[]) {
  const [hosts, setHosts] = useState<Record<string, HostState>>({});
  const key = ids.join(',');

  useEffect(() => {
    let alive = true;
    const probeAll = async () => {
      const { probeHost } = await import('../../stellar/chain');
      for (const id of key ? key.split(',') : [])
        void probeHost(BigInt(id)).then((state) => alive && setHosts((h) => ({ ...h, [id]: state })));
    };
    void probeAll();
    const timer = window.setInterval(probeAll, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [key]);

  return hosts;
}

export function OpenRooms() {
  const previewMatch = useGameStore((s) => s.previewMatch);
  const cancelRoom = useGameStore((s) => s.cancelRoom);
  const mine = useGameStore((s) => s.wallet?.address);
  const busy = useGameStore((s) => s.busy);
  const { history, failed } = useChainHistory(REFRESH_MS);
  // My own rooms come first: they are the ones I can take my deposit back from.
  const all = history ? openRooms(history.matches) : [];
  const rooms = [...all.filter(({ info }) => info.creator === mine), ...all.filter(({ info }) => info.creator !== mine)].slice(0, SHOWN);
  const hosts = useHosts(rooms.map(({ info }) => info.id.toString()));
  const listed = rooms.filter(({ info }) => info.creator === mine || hosts[info.id.toString()] !== 'offline');
  const gone = rooms.length - listed.length;

  return (
    <div className="rounded-xl border border-gold-700/30 bg-obsidian-900/60 p-3">
      <div className="label">{tr('Salas abiertas', 'Open rooms')}</div>
      {!history && <p className="text-[11px] text-slate-500">{failed ? tr('No se pudo leer la blockchain; reintentando…', 'Could not read the chain; retrying…') : tr('Leyendo la blockchain…', 'Reading the chain…')}</p>}
      {history && !listed.length && <p className="text-[11px] text-slate-500">{tr('No hay salas abiertas ahora. Creá una y pasá el link.', 'No open rooms right now. Create one and share the link.')}</p>}
      <ul className="space-y-1.5">
        {listed.map(({ info }) => {
          const id = info.id.toString();
          const online = hosts[id] === 'online';
          return (
            <li key={id} className="flex items-center gap-2 rounded-lg border border-slate-700/60 bg-obsidian-800/60 px-2.5 py-1.5 text-xs">
              <span className={`h-2 w-2 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'animate-pulse bg-slate-500'}`} title={online ? tr('Anfitrión conectado', 'Host online') : tr('Comprobando…', 'Checking…')} />
              <b className="font-display text-gold-200">#{id}</b>
              <span className="min-w-0 flex-1 truncate text-slate-400">
                <b className="text-gold-300">
                  {fromUnits(info.entry_fee)} {tokenLabel(info.token)}
                </b>{' '}
                · {info.floors} {info.floors === 1 ? tr('piso', 'floor') : tr('pisos', 'floors')} · {info.player_count}/{info.max_players} · <span className="font-mono">{shortAddr(info.creator)}</span>
              </span>
              {info.creator === mine ? (
                <button className="btn-ghost !px-2.5 !py-1 text-xs" disabled={!!busy} onClick={() => cancelRoom(info.id)} title={tr('Tu sala: cancelarla devuelve las entradas', 'Your room: cancelling refunds the entries')}>
                  {tr('Recuperar', 'Refund')}
                </button>
              ) : (
                <button className="btn-ghost !px-2.5 !py-1 text-xs" disabled={!!busy} onClick={() => previewMatch(id)}>
                  {tr('Ver', 'View')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {gone > 0 && (
        <p className="mt-1.5 text-[10px] text-slate-600">
          {gone === 1 ? tr('1 sala oculta: su anfitrión se fue', '1 room hidden: its host left') : tr(`${gone} salas ocultas: sus anfitriones se fueron`, `${gone} rooms hidden: their hosts left`)}
        </p>
      )}
    </div>
  );
}
