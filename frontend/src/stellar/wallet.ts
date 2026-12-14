/**
 * Wallet layer.
 *
 * - Browser wallets through Stellar Wallets Kit: Varial (ex-Freighter), MetaMask
 *   (Stellar Snap), xBull, Lobstr, Albedo, Hana…
 * - "Burner" wallets: a throw-away Testnet keypair stored in localStorage and
 *   funded by Friendbot. Used for one-click demos and for the AI bot's seat.
 */
import { Keypair, contract, rpc } from '@stellar/stellar-sdk';
import { tr } from '../core/i18n';
import { STELLAR } from './config';

type SignTransaction = NonNullable<contract.ClientOptions['signTransaction']>;
type SignAuthEntry = NonNullable<contract.ClientOptions['signAuthEntry']>;

export interface WalletSigner {
  address: string;
  kind: 'kit' | 'burner';
  label: string;
  signTransaction: SignTransaction;
  signAuthEntry?: SignAuthEntry;
}

let kitReady: Promise<typeof import('@creit.tech/stellar-wallets-kit/sdk')> | null = null;

async function loadKit() {
  kitReady ??= (async () => {
    const sdk = await import('@creit.tech/stellar-wallets-kit/sdk');
    const { defaultModules } = await import('@creit.tech/stellar-wallets-kit/modules/utils');
    const { Networks } = await import('@creit.tech/stellar-wallets-kit/types');
    // MetaMask's Stellar connector only supports Mainnet ("Unknown network passphrase" on Testnet),
    // so it is only offered when the game runs on Mainnet.
    const modules = defaultModules().filter((m) => STELLAR.id === 'mainnet' || m.productId !== 'metamask');
    sdk.StellarWalletsKit.init({ modules, network: STELLAR.id === 'mainnet' ? Networks.PUBLIC : Networks.TESTNET });
    return sdk;
  })();
  return kitReady;
}

/** Opens the Stellar Wallets Kit modal (Varial/Freighter, MetaMask, xBull…). */
export async function connectBrowserWallet(): Promise<WalletSigner> {
  const { StellarWalletsKit } = await loadKit();
  const { address } = await StellarWalletsKit.authModal();
  let label = 'Wallet';
  try {
    label = StellarWalletsKit.selectedModule.productName;
  } catch {
    /* ignore */
  }
  return {
    address,
    kind: 'kit',
    label,
    signTransaction: (xdr, opts) =>
      StellarWalletsKit.signTransaction(xdr, {
        networkPassphrase: opts?.networkPassphrase ?? STELLAR.networkPassphrase,
        address,
      }),
    signAuthEntry: async (entry, opts) => {
      const r = await StellarWalletsKit.signAuthEntry(entry, {
        networkPassphrase: opts?.networkPassphrase ?? STELLAR.networkPassphrase,
        address,
      });
      return { signedAuthEntry: r.signedAuthEntry, signerAddress: r.signerAddress };
    },
  };
}

export async function disconnectBrowserWallet() {
  if (!kitReady) return;
  const { StellarWalletsKit } = await kitReady;
  await StellarWalletsKit.disconnect().catch(() => undefined);
}

const BURNER_PREFIX = 'stellar-dungeon:burner:';

/** Loads (or creates) a persistent Testnet keypair under `slot`. */
export function loadBurnerKeypair(slot: string): Keypair {
  const key = BURNER_PREFIX + slot;
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  if (stored) {
    try {
      return Keypair.fromSecret(stored);
    } catch {
      /* regenerate */
    }
  }
  const kp = Keypair.random();
  if (typeof localStorage !== 'undefined') localStorage.setItem(key, kp.secret());
  return kp;
}

export function keypairSigner(kp: Keypair, label: string): WalletSigner {
  const signer = contract.basicNodeSigner(kp, STELLAR.networkPassphrase);
  return {
    address: kp.publicKey(),
    kind: 'burner',
    label,
    signTransaction: signer.signTransaction,
    signAuthEntry: signer.signAuthEntry,
  };
}

export const rpcServer = () => new rpc.Server(STELLAR.rpcUrl);

/** Creates the account with Friendbot if it does not exist yet (Testnet only). */
export async function ensureFunded(address: string): Promise<boolean> {
  const server = rpcServer();
  try {
    await server.getAccount(address);
    return false;
  } catch {
    if (!STELLAR.testFunds) throw new Error(
        tr(
          'Tu cuenta aún no existe en Mainnet: envíale XLM (mínimo ~2 XLM) desde un exchange o tu wallet',
          'Your account does not exist on Mainnet yet: send it XLM (at least ~2 XLM) from an exchange or your wallet',
        ),
      );
    const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`);
    if (!res.ok && res.status !== 400) throw new Error(`Friendbot failed (${res.status})`);
    // Wait until the RPC sees the new account.
    for (let i = 0; i < 20; i++) {
      try {
        await server.getAccount(address);
        return true;
      } catch {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    throw new Error('Friendbot funding timed out');
  }
}
