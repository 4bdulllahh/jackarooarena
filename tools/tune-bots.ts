// Self-play tuning for the bots' weights (src/domain/bot.ts WEIGHTS). Bots with nudged weights
// play whole games against the current best; a nudge that wins clearly more often is kept.
//   npx tsx tools/tune-bots.ts [generations=30] [games=80]
// Prints the best weights as code to paste into WEIGHTS, and how they do against the old ones.
import { type Weights, WEIGHTS, botPlay } from '../src/domain/bot';
import { type Game, applyPlay, newGame } from '../src/domain/game';
import type { Player } from '../src/domain/board';

const [generations = 30, games = 80] = process.argv.slice(2).map(Number);
// How big a nudge is for each weight (weights at 0 can only start moving by adding).
const SCALE: Weights = {
  progress: 0.3,
  partner: 0.3,
  home: 8,
  out: 8,
  danger: 0.6,
  threat: 0.6,
  block: 2,
  keep: 0.5,
  burn: 4,
};

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Team 0 (seats 0 and 2) plays with `a`, team 1 with `b`. Returns the winning team. */
function play(a: Weights, b: Weights): 0 | 1 {
  let g: Game = newGame(Math.random);
  for (let turn = 0; turn < 3000 && g.winner === null; turn++) {
    const p = (g.pending?.kind === 'pick' ? g.pending.by : g.turn) as Player;
    g = applyPlay(
      g,
      p,
      botPlay(g, p, Math.random, 'hard', undefined, undefined, p % 2 ? b : a),
      Math.random,
    )!;
  }
  return g.winner ?? (Math.random() < 0.5 ? 0 : 1); // a stuck game (never seen) counts as a coin toss
}

/** How often `a` beats `b` over `n` games, playing both sides equally. */
function winRate(a: Weights, b: Weights, n: number): number {
  let wins = 0;
  for (let i = 0; i < n; i++) wins += i % 2 ? Number(play(b, a) === 1) : Number(play(a, b) === 0);
  return wins / n;
}

let best = { ...WEIGHTS };
for (let gen = 1; gen <= generations; gen++) {
  const next = { ...best };
  for (const key of Object.keys(SCALE) as (keyof Weights)[])
    if (Math.random() < 0.5) next[key] = Math.max(0, best[key] + gauss() * SCALE[key]);
  const rate = winRate(next, best, games);
  const kept = rate >= 0.57;
  if (kept) best = next;
  console.log(`gen ${gen}: ${(rate * 100).toFixed(0)}% ${kept ? 'kept' : ''}`);
}
const round = (v: number) => Math.round(v * 100) / 100;
console.log('\nexport const WEIGHTS: Weights = {');
for (const [k, v] of Object.entries(best)) console.log(`  ${k}: ${round(v)},`);
console.log('};');
console.log(`\nAgainst the old weights: ${(winRate(best, WEIGHTS, 200) * 100).toFixed(0)}% of 200 games`);
