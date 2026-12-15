/* oxlint-disable no-console -- a CLI report: printing is its output */
/**
 * Plays many bot-only matches and reports how often each class and each seat
 * wins. Every class sits in every seat on the same seeds, so neither the map
 * nor the turn order favours one of them.
 *
 *   npm run balance            # 10 seeds per line-up, about 10 minutes
 *   npm run balance -- 40      # more seeds, slower and steadier
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chooseBotAction } from '../frontend/src/core/botAI';
import { applyAction, createGame, finalStandings } from '../frontend/src/core/combatEngine';
import type { ClassId } from '../frontend/src/core/types';

const NAMES = ['Espadachín', 'Mago', 'Pícaro', 'Bardo'];
const CLASS_IDS: ClassId[] = [0, 1, 2, 3];
const DEPTHS = [1, 3, 5];
const DEFAULT_SEEDS = 10;

interface Job {
  classes: ClassId[];
  floors: number;
  seed: string;
}

interface HeroResult {
  classId: ClassId;
  score: number;
  won: boolean;
  deaths: number;
  kills: number;
  chests: number;
  elites: number;
  boss: boolean;
  abilities: number;
}

interface MatchResult {
  players: number;
  floors: number;
  heroes: HeroResult[];
}

/** Every ordering of `size` distinct classes. */
function lineups(size: number, taken: ClassId[] = []): ClassId[][] {
  if (taken.length === size) return [taken];
  return CLASS_IDS.filter((c) => !taken.includes(c)).flatMap((c) => lineups(size, [...taken, c]));
}

function jobs(seeds: number): Job[] {
  const out: Job[] = [];
  for (let i = 1; i <= seeds; i++) {
    const seed = String(BigInt.asUintN(64, BigInt(i) * 0x9e3779b97f4a7c15n));
    for (const floors of DEPTHS) for (const classes of [...lineups(2), ...lineups(4)]) out.push({ classes, floors, seed });
  }
  return out;
}

function play({ classes, floors, seed }: Job): MatchResult {
  const setups = classes.map((classId, i) => ({ id: `p${i}`, name: `p${i}`, classId, isBot: true }));
  let state = createGame(seed, setups, floors);
  const abilities = classes.map(() => 0);
  while (state.phase === 'playing') {
    const action = chooseBotAction(state);
    if (action.type === 'ability') abilities[state.current]++;
    state = applyAction(state, action).state;
  }
  const standings = finalStandings(state);
  const heroes = state.players.map((p) => ({
    classId: p.classId,
    score: standings.find((s) => s.idx === p.idx)!.finalScore,
    won: standings[0].idx === p.idx,
    deaths: p.deaths,
    kills: p.kills,
    chests: p.chests,
    elites: p.elites,
    boss: p.bossKill,
    abilities: abilities[p.idx],
  }));
  return { players: classes.length, floors, heroes };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const pct = (xs: boolean[]) => `${(100 * mean(xs.map(Number))).toFixed(1)}%`;

function report(results: MatchResult[]) {
  for (const players of [2, 4]) {
    const matches = results.filter((r) => r.players === players);
    const heroes = matches.flatMap((r) => r.heroes.map((h) => ({ ...h, floors: r.floors })));
    console.log(`\n=== ${players} players · ${matches.length} matches · fair share ${100 / players}% ===`);
    console.table(
      CLASS_IDS.map((c) => {
        const mine = heroes.filter((h) => h.classId === c);
        const at = (floors: number) => pct(mine.filter((h) => h.floors === floors).map((h) => h.won));
        return {
          class: NAMES[c],
          wins: pct(mine.map((h) => h.won)),
          ...Object.fromEntries(DEPTHS.map((f) => [`${f} floor`, at(f)])),
          score: Math.round(mean(mine.map((h) => h.score))),
          kills: mean(mine.map((h) => h.kills)).toFixed(1),
          chests: mean(mine.map((h) => h.chests)).toFixed(1),
          bosses: mean(mine.map((h) => h.elites)).toFixed(2),
          lich: pct(mine.map((h) => h.boss)),
          deaths: mean(mine.map((h) => h.deaths)).toFixed(2),
          ability: mean(mine.map((h) => h.abilities)).toFixed(1),
        };
      }),
    );
    console.log(
      'wins by seat:',
      Array.from({ length: players }, (_, seat) => `${seat + 1}º ${pct(matches.map((r) => r.heroes[seat].won))}`).join(' · '),
    );
  }
}

/** Plays one share of the matches in a child process. */
function runShard(index: number, count: number, seeds: number): Promise<MatchResult[]> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, BALANCE_SHARD: `${index}/${count}/${seeds}` };
    const child = fork(fileURLToPath(import.meta.url), [], { env });
    child.once('message', (m) => resolve(m as MatchResult[]));
    child.once('exit', (code) => code !== 0 && reject(new Error(`shard ${index} exited with ${code}`)));
  });
}

async function main() {
  const seeds = Number(process.argv[2]) || DEFAULT_SEEDS;
  const count = availableParallelism();
  const started = Date.now();
  console.log(`${jobs(seeds).length} matches on ${count} processes…`);
  const parts = await Promise.all(Array.from({ length: count }, (_, i) => runShard(i, count, seeds)));
  report(parts.flat());
  console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s`);
}

const shard = process.env.BALANCE_SHARD;
if (shard) {
  const [index, count, seeds] = shard.split('/').map(Number);
  process.send!(jobs(seeds).filter((_, i) => i % count === index).map(play), () => process.exit(0));
} else {
  void main();
}
