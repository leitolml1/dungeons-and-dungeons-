/**
 * Everything that needs @stellar/stellar-sdk or PeerJS, loaded with ONE
 * dynamic import (`loadChain`). The menu, practice mode and the 3D scene never
 * wait for it; the first wallet or on-chain action fetches this chunk.
 */
// Must run before the SDK evaluates: it expects a Node-style global Buffer.
import '../polyfills';

export { token, vault } from './contractClient';
export { recentMatches } from './history';
export { P2PRoom, probeHost } from './p2pSync';
export { isSealValid, newSessionKey, resultMessage, sealLog, signWith, startMessage } from './session';
export { connectBrowserWallet, disconnectBrowserWallet, ensureFunded, keypairSigner, loadBurnerKeypair } from './wallet';
