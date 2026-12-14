/**
 * Player-facing error messages for contract, wallet and RPC failures.
 * SDK-free: the store reports errors without loading the Stellar SDK.
 */
import { tr } from '../core/i18n';
import { STELLAR } from './config';

const VAULT_ERRORS: Record<number, [string, string]> = {
  1: ['La sala no existe', 'That room does not exist'],
  2: ['Número de jugadores inválido (2-4)', 'Invalid number of players (2-4)'],
  3: ['Entrada inválida', 'Invalid entry fee'],
  4: ['Clase inválida', 'Invalid class'],
  5: ['La sala ya no acepta jugadores', 'The room no longer accepts players'],
  6: ['La sala está llena', 'The room is full'],
  7: ['Ya estás en esta sala', 'You are already in this room'],
  8: ['Se necesitan al menos 2 jugadores', 'At least 2 players are needed'],
  9: ['La partida no está en curso', 'The match is not in progress'],
  10: ['No eres jugador de esta sala', 'You are not a player in this room'],
  11: ['Ya enviaste tu resultado', 'You already sent your result'],
  12: ['La partida aún no terminó', 'The match has not finished yet'],
  13: ['El premio ya fue pagado', 'The prize was already paid'],
  14: ['No autorizado', 'Not authorized'],
  15: ['La ventana de resultados sigue abierta', 'The result window is still open'],
  16: ['No hay ganador', 'There is no winner'],
  17: ['Profundidad inválida (1-5 pisos)', 'Invalid depth (1-5 floors)'],
  18: ['Este jugador entró sin llave de sesión: firma con tu wallet', 'This player joined without a session key: sign with your wallet'],
  19: ['El resultado no tiene un puntaje por jugador', 'The result does not have one score per player'],
  20: ['El árbitro no pudo re-jugar ese registro', 'The referee could not replay that log'],
  21: ['Ningún otro jugador avaló ese registro', 'No other player vouched for that log'],
  22: ['Faltan firmas de jugadas', 'Some actions are not signed'],
};

const TOKEN_ERRORS: Record<number, [string, string]> = {
  2: ['Saldo insuficiente — usa el faucet', 'Insufficient balance — use the faucet'],
  4: ['Faucet en enfriamiento (~10 min por dirección)', 'Faucet cooling down (~10 min per address)'],
};

/** Text of any thrown value: Error, wallet-kit `{ code, message }` objects, strings… */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const o = err as { message?: unknown; error?: unknown; code?: unknown };
    if (typeof o.message === 'string') return o.message;
    if (typeof o.error === 'string') return o.error;
    if (o.error && typeof o.error === 'object') return errorText(o.error);
    try {
      return JSON.stringify(err);
    } catch {
      /* fallthrough */
    }
  }
  return String(err);
}

/** True when the user just closed the wallet selector (not an error). */
export const isModalClosed = (err: unknown) => /closed the modal/i.test(errorText(err));

/** Turns raw RPC/simulation errors into something a player can read (in the active language). */
export function friendlyError(err: unknown, scope: 'vault' | 'token' = 'vault'): string {
  const msg = errorText(err);
  const m = msg.match(/Error\(Contract, #(\d+)\)/);
  if (m) {
    const code = Number(m[1]);
    const pair = (scope === 'token' ? TOKEN_ERRORS[code] : VAULT_ERRORS[code]) ?? VAULT_ERRORS[code];
    return pair ? tr(pair[0], pair[1]) : tr(`Error de contrato #${code}`, `Contract error #${code}`);
  }
  if (/balance is not sufficient|InsufficientBalance|resulting balance/i.test(msg))
    return STELLAR.testFunds ? tr('Saldo insuficiente — usa el faucet', 'Insufficient balance — use the faucet') : tr('Saldo insuficiente para la apuesta', 'Insufficient balance for the stake');
  if (/Unknown network passphrase/i.test(msg))
    return tr(
      'MetaMask (Stellar) solo funciona en Mainnet. En Testnet usa Varial/Freighter, xBull, Albedo o la wallet rápida',
      'MetaMask (Stellar) only works on Mainnet. On Testnet use Varial/Freighter, xBull, Albedo or the quick wallet',
    );
  if (/rejected|declined|denied|cancel/i.test(msg)) return tr('Firma rechazada en la wallet', 'Signature rejected in the wallet');
  if (/network|passphrase/i.test(msg) && /mismatch|wrong|different|invalid/i.test(msg))
    return tr(`Tu wallet está en otra red: cámbiala a ${STELLAR.label} y vuelve a intentar`, `Your wallet is on another network: switch it to ${STELLAR.label} and try again`);
  if (/not (installed|available)|is not connected|no wallet/i.test(msg))
    return tr('No se encontró la extensión de la wallet en este navegador', 'No wallet extension was found in this browser');
  if (/Account not found/i.test(msg))
    return STELLAR.testFunds ? tr('Cuenta sin fondos en Testnet (usa Friendbot)', 'Unfunded Testnet account (use Friendbot)') : tr('Tu cuenta no existe en Mainnet: necesita XLM', 'Your account does not exist on Mainnet: it needs XLM');
  return msg.length > 220 ? `${msg.slice(0, 220)}…` : msg;
}
