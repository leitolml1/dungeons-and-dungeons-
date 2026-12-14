/* oxlint-disable no-console -- a CLI demo: printing is its output */
/**
 * End-to-end on-chain demo: two AI bots play a full Stellar Dungeon match on
 * Testnet using the real DungeonVault contract and tUSDC stakes, with the same
 * one-signature flow as the game: each player signs only its deposit, results
 * are signed by session keys and relayed by a third account, and the contract
 * pays the winner automatically with the last result — only if every player
 * signed the same scoreboard.
 *
 *   npm run bot                 # 2 bots, 5 tUSDC entry, 3 floors
 *   npm run bot -- 3 10         # 3 bots, 10 tUSDC entry
 *   npm run bot -- 2 5 5        # 2 bots, 5 tUSDC entry, full 5-floor raid
 *   npm run bot -- 2 5 1 liar   # the last bot inflates its score: the referee settles it
 *
 * Prints every transaction hash with a stellar.expert link — handy to paste
 * into the README as proof of a working deployment.
 */
import { Keypair } from '@stellar/stellar-sdk';
import { chooseBotAction } from '../frontend/src/core/botAI';
import { CLASSES } from '../frontend/src/core/classes';
import { applyAction, createGame, finalStandings, hashActions, toHex } from '../frontend/src/core/combatEngine';
import { encodeLog } from '../frontend/src/core/log';
import { MAX_FLOORS, type ClassId, type LoggedAction, type PlayerSetup } from '../frontend/src/core/types';
import { STELLAR, fromUnits, toUnits, txUrl } from '../frontend/src/stellar/config';
import { MatchStatus, friendlyError, token, vault } from '../frontend/src/stellar/contractClient';
import { scoreboard } from '../frontend/src/store/settlement';
import { newSessionKey, resultMessage, sealLog, signWith } from '../frontend/src/stellar/session';
import { ensureFunded, keypairSigner } from '../frontend/src/stellar/wallet';

const liar = process.argv[5] === 'liar';
const nBots = Math.min(4, Math.max(2, Number(process.argv[2] ?? 2)));
const fee = toUnits(process.argv[3] ?? '5');
const floors = Math.min(MAX_FLOORS, Math.max(1, Number(process.argv[4] ?? 3)));
const tokenId = STELLAR.tokens.tUSDC;
const txs: { label: string; hash: string }[] = [];
const log = (label: string, hash: string) => {
  txs.push({ label, hash });
  console.log(`  ✔ ${label.padEnd(28)} ${txUrl(hash)}`);
};

async function main() {
  console.log(`\n⚔  Stellar Dungeon — on-chain bot match (${nBots} bots, ${fromUnits(fee)} tUSDC each, ${floors} floors)`);
  console.log(`   Vault ${STELLAR.vault}\n`);

  const signers = Array.from({ length: nBots }, (_, i) => keypairSigner(Keypair.random(), `Bot ${i + 1}`));
  // A relayer that holds no authority over any player: it only pays fees.
  const relayer = keypairSigner(Keypair.random(), 'Relayer');
  await ensureFunded(relayer.address);
  const f = await token.faucet(relayer, tokenId);
  log(`Relayer faucet ${fromUnits(f.value)} tUSDC`, f.hash);
  for (const s of signers) {
    await ensureFunded(s.address);
    // Stake handed over by the relayer (what the game does for browser wallets).
    const r = await token.transfer(relayer, tokenId, s.address, fee);
    log(`${s.label} +${fromUnits(fee)} tUSDC`, r.hash);
  }

  const sessions = signers.map(() => newSessionKey());
  const classes: ClassId[] = [0, 1, 2, 3];
  const host = signers[0];
  const created = await vault.openMatch(host, tokenId, fee, nBots, floors, classes[0], sessions[0].publicKey);
  const matchId = created.value;
  log(`open_match #${matchId} (+deposit)`, created.hash);

  let seed = 0n;
  for (const [i, s] of signers.entries()) {
    if (i === 0) continue;
    const r = await vault.joinWithSession(s, matchId, classes[i], sessions[i].publicKey);
    log(`${s.label} join (${CLASSES[classes[i]].name})${r.value ? ' → starts' : ''}`, r.hash);
    if (r.value) seed = r.value;
  }
  if (!seed) throw new Error('the last seat should have started the match');
  console.log(`   seed = ${seed} (match started by the last deposit)`);

  // Play the match off-chain with the deterministic engine.
  const setups: PlayerSetup[] = signers.map((s, i) => ({ id: s.address, name: s.label, classId: classes[i], isBot: true }));
  let state = createGame(seed, setups, floors);
  const actions: LoggedAction[] = [];
  /** Log length after each seat's last move: what its seal has to cover. */
  const ends = signers.map(() => 0);
  while (state.phase === 'playing') {
    const a = chooseBotAction(state);
    actions.push({ p: state.current, a });
    ends[state.current] = actions.length;
    state = applyAction(state, a).state;
  }
  const standings = finalStandings(state);
  const hash = await hashActions(seed, actions, floors);
  console.log(`\n   Match over after ${state.round} rounds, ${actions.length} actions, reached floor ${state.floor + 1}/${floors}.`);
  console.log(`   actions_hash = ${toHex(hash)}`);
  for (const st of standings) console.log(`   ${st.name.padEnd(6)} ${CLASSES[st.classId].name.padEnd(11)} ${st.finalScore} pts`);
  console.log();

  const before = new Map<string, bigint>();
  for (const s of signers) before.set(s.address, await token.balance(tokenId, s.address));
  // Every player signs the same scoreboard: one score per seat.
  const scores = scoreboard(await vault.getPlayers(matchId), standings);
  for (const [i, s] of signers.entries()) {
    const lying = liar && i === signers.length - 1;
    const claim = lying ? scores.with(i, Math.max(...scores) + 1_000) : scores;
    const sig = signWith(sessions[i], resultMessage(matchId, s.address, claim, hash));
    const r = await vault.submitSigned(relayer, matchId, s.address, claim, hash, sig);
    log(`${s.label} signs [${claim.join(', ')}]${lying ? ' (lie)' : ''}`, r.hash);
  }

  let info = await vault.getMatch(matchId);
  if (liar) {
    if (info.status !== MatchStatus.Disputed) throw new Error('a forged scoreboard should have disputed the match');
    console.log('\n🛡  The results differ, so nobody is paid yet. Asking the referee…\n');
    // Each player sealed their own moves while playing; anyone may now submit them.
    const seals = signers.map((s, i) => sealLog(sessions[i], matchId, s.address, encodeLog(seed, actions.slice(0, ends[i]), floors)));
    const r = await vault.resolve(relayer, matchId, encodeLog(seed, actions, floors), seals);
    log('resolve (the referee replays)', r.hash);
    info = await vault.getMatch(matchId);
  }
  if (!info.prize_claimed) throw new Error('the pool should have been paid with the last result');
  const winnerBal = await token.balance(tokenId, info.winner!);
  const gained = winnerBal - (before.get(info.winner!) ?? 0n);
  console.log(`\n🏆 Winner ${info.winner} — paid automatically +${fromUnits(gained)} tUSDC (now ${fromUnits(winnerBal)})\n`);
}

main().catch((e) => {
  console.error('\n✖', friendlyError(e));
  process.exit(1);
});
