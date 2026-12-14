/**
 * Serverless multiplayer over WebRTC (PeerJS).
 *
 * Star topology: the room creator is the hub and relays every message to the
 * other peers. Nobody is trusted with game logic: each client runs the same
 * deterministic engine on the same on-chain seed and the same ordered action
 * stream, and every player posts the hash of that stream on-chain at the end.
 */
import { Peer, type DataConnection } from 'peerjs';
import type { Action, ClassId } from '../core/types';
import { STELLAR } from './config';

export type P2PMessage =
  | { t: 'hello'; address: string; name: string; classId: ClassId }
  | { t: 'roster'; players: { address: string; name: string; classId: ClassId }[] }
  | { t: 'start'; seed: string; matchId: string }
  /** `sig`: the mover's seal over the log including this action (absent on an AFK skip by the host). */
  | { t: 'action'; n: number; p: number; a: Action; sig?: string }
  /** A skipped player sealing the skip after the fact. */
  | { t: 'seal'; p: number; len: number; sig: string }
  | { t: 'ping' };

export const roomPeerId = (matchId: bigint | string) =>
  `stellar-dungeon-${STELLAR.vault.slice(0, 8).toLowerCase()}-${matchId}`;

export class P2PRoom {
  private peer: Peer;
  private conns = new Map<string, DataConnection>();
  private listeners = new Set<(msg: P2PMessage, from: string) => void>();
  readonly isHost: boolean;

  private constructor(peer: Peer, isHost: boolean) {
    this.peer = peer;
    this.isHost = isHost;
  }

  /** Opens the hub for `matchId`. */
  static host(matchId: bigint | string): Promise<P2PRoom> {
    return new Promise((resolve, reject) => {
      const peer = new Peer(roomPeerId(matchId));
      const room = new P2PRoom(peer, true);
      peer.on('open', () => resolve(room));
      peer.on('error', (e) => reject(e));
      peer.on('connection', (conn) => room.attach(conn));
    });
  }

  /** Connects to the hub of `matchId`. */
  static join(matchId: bigint | string): Promise<P2PRoom> {
    return new Promise((resolve, reject) => {
      const peer = new Peer();
      const room = new P2PRoom(peer, false);
      peer.on('error', (e) => reject(e));
      peer.on('open', () => {
        const conn = peer.connect(roomPeerId(matchId), { reliable: true });
        conn.on('open', () => resolve(room));
        room.attach(conn);
      });
    });
  }

  private attach(conn: DataConnection) {
    this.conns.set(conn.peer, conn);
    conn.on('data', (raw) => {
      const msg = raw as P2PMessage;
      // Hub relays to everyone else.
      if (this.isHost) for (const [id, c] of this.conns) if (id !== conn.peer && c.open) c.send(msg);
      for (const l of this.listeners) l(msg, conn.peer);
    });
    conn.on('close', () => this.conns.delete(conn.peer));
  }

  send(msg: P2PMessage) {
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }

  onMessage(cb: (msg: P2PMessage, from: string) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  get peerCount() {
    return [...this.conns.values()].filter((c) => c.open).length;
  }

  close() {
    this.listeners.clear();
    this.peer.destroy();
  }
}

export type HostState = 'online' | 'offline' | 'unknown';

/**
 * Whether the creator of `matchId` still has the room open, asked before anyone
 * pays to join. The signalling server answers "peer unavailable" within a few
 * seconds for a room nobody is hosting.
 */
export function probeHost(matchId: bigint | string, timeoutMs = 9000): Promise<HostState> {
  return new Promise((resolve) => {
    const peer = new Peer();
    let signalled = false;
    const finish = (state: HostState) => {
      clearTimeout(timer);
      peer.destroy();
      resolve(state);
    };
    // Silence from a reachable server means the host is registered.
    const timer = setTimeout(() => finish(signalled ? 'online' : 'unknown'), timeoutMs);
    peer.on('open', () => {
      signalled = true;
      peer.connect(roomPeerId(matchId)).on('open', () => finish('online'));
    });
    peer.on('error', (e) => finish((e as { type?: string }).type === 'peer-unavailable' ? 'offline' : 'unknown'));
  });
}
