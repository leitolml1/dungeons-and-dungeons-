import mainnetDeploy from './deployments.mainnet.json';
import testnetDeploy from './deployments.testnet.json';

/**
 * Network selection.
 *
 * - **testnet**: our faucet tokens (tUSDC / tUSDT0), Friendbot, quick wallets and bots.
 * - **mainnet**: real Circle USDC (Stellar Asset Contract) and, when configured,
 *   USDT0. No faucet, no quick wallet, no bots (they would need real money).
 *
 * The choice is stored in localStorage; switching reloads the page so every
 * module (wallet kit, RPC clients, explorer links) starts on the new network.
 */
export type NetworkId = 'testnet' | 'mainnet';
/** Token slots: slot "tUSDC" is USDC and slot "tUSDT0" is USDT0 on either network. */
export type TokenKey = 'tUSDC' | 'tUSDT0';

// `import.meta.env` is Vite-only; scripts run under tsx/node fall back to `{}`.
const env: Record<string, string | undefined> = (import.meta as { env?: Record<string, string> }).env ?? {};
const NETWORK_KEY = 'stellar-dungeon:network';

function initialNetwork(): NetworkId {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(NETWORK_KEY) : null;
    if (stored === 'testnet' || stored === 'mainnet') return stored;
  } catch {
    /* ignore */
  }
  return env.VITE_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
}

const pick = (v: string | undefined, fallback: string) => (v && v.trim() ? v.trim() : fallback);

const CONFIGS = {
  testnet: {
    id: 'testnet' as NetworkId,
    label: 'Testnet',
    rpcUrl: pick(env.VITE_RPC_URL, testnetDeploy.rpcUrl),
    networkPassphrase: pick(env.VITE_NETWORK_PASSPHRASE, testnetDeploy.networkPassphrase),
    vault: pick(env.VITE_VAULT_CONTRACT_ID, testnetDeploy.vault),
    tokens: {
      tUSDC: pick(env.VITE_TUSDC_CONTRACT_ID, testnetDeploy.tokens.tUSDC),
      tUSDT0: pick(env.VITE_TUSDT0_CONTRACT_ID, testnetDeploy.tokens.tUSDT0),
    } as Record<TokenKey, string>,
    explorer: 'https://stellar.expert/explorer/testnet',
    /** test tokens expose `faucet()`, accounts can be created with Friendbot */
    testFunds: true,
  },
  mainnet: {
    id: 'mainnet' as NetworkId,
    label: 'Mainnet',
    rpcUrl: pick(env.VITE_MAINNET_RPC_URL, mainnetDeploy.rpcUrl),
    networkPassphrase: mainnetDeploy.networkPassphrase,
    vault: pick(env.VITE_MAINNET_VAULT_CONTRACT_ID, mainnetDeploy.vault),
    tokens: {
      tUSDC: pick(env.VITE_MAINNET_USDC_CONTRACT_ID, mainnetDeploy.tokens.tUSDC),
      tUSDT0: pick(env.VITE_MAINNET_USDT0_CONTRACT_ID, mainnetDeploy.tokens.tUSDT0),
    } as Record<TokenKey, string>,
    explorer: 'https://stellar.expert/explorer/public',
    testFunds: false,
  },
};

/** Is the DungeonVault deployed on that network (so it can be selected)? */
export const networkReady = (id: NetworkId) => !!CONFIGS[id].vault;

// A stored choice is only honoured while that network has a deployed vault.
const wanted = initialNetwork();
const NETWORK_ID: NetworkId = networkReady(wanted) ? wanted : 'testnet';

export const STELLAR = { ...CONFIGS[NETWORK_ID], decimals: 7 };

export function setNetwork(id: NetworkId) {
  if (id === STELLAR.id) return;
  localStorage.setItem(NETWORK_KEY, id);
  location.reload();
}

/** Tokens with a contract on the active network. */
export const AVAILABLE_TOKENS = (Object.keys(STELLAR.tokens) as TokenKey[]).filter((k) => !!STELLAR.tokens[k]);

/** Entry stakes the match creator can pick (in USD-pegged tokens). */
export const STAKE_OPTIONS = ['1', '5', '10'] as const;

const SYMBOLS: Record<NetworkId, Record<TokenKey, string>> = {
  testnet: { tUSDC: 'tUSDC', tUSDT0: 'tUSDT0' },
  mainnet: { tUSDC: 'USDC', tUSDT0: 'USDT0' },
};
/** Ticker shown in the UI for a token slot on the active network. */
export const sym = (k: TokenKey) => SYMBOLS[STELLAR.id][k];

export const TOKEN_LABEL: Record<TokenKey, string> =
  STELLAR.id === 'testnet' ? { tUSDC: 'USDC (testnet)', tUSDT0: 'USDT0 (testnet)' } : { tUSDC: 'USDC (Circle)', tUSDT0: 'USDT0' };

export const txUrl = (hash: string) => `${STELLAR.explorer}/tx/${hash}`;
export const contractUrl = (id: string) => `${STELLAR.explorer}/contract/${id}`;
export const accountUrl = (id: string) => `${STELLAR.explorer}/account/${id}`;

export function toUnits(amount: string | number): bigint {
  const [whole, frac = ''] = String(amount).trim().split('.');
  const f = (frac + '0'.repeat(STELLAR.decimals)).slice(0, STELLAR.decimals);
  return BigInt(whole || '0') * 10n ** BigInt(STELLAR.decimals) + BigInt(f || '0');
}

export function fromUnits(units: bigint, digits = 2): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const base = 10n ** BigInt(STELLAR.decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(STELLAR.decimals, '0').slice(0, digits);
  return `${neg ? '-' : ''}${whole}${digits ? `.${frac}` : ''}`;
}

export const shortAddr = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

/** Symbol of a token contract on the active network (its short address if unknown). */
export const tokenLabel = (address: string) => {
  const key = (Object.keys(STELLAR.tokens) as TokenKey[]).find((k) => STELLAR.tokens[k] === address);
  return key ? sym(key) : shortAddr(address);
};
