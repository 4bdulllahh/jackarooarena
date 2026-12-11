// Times botPlay per move and plays full bot games: `npx tsx tools/bench-bots.ts`.
import { botPlay } from '../src/domain/bot';
import { type Game, applyPlay, newGame } from '../src/domain/game';
import type { Player } from '../src/domain/board';

const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const random = seeded(42);
let moves = 0;
let ms = 0;
let worst = 0;
const all: number[] = [];
for (let i = 0; i < 20; i++) {
  let g: Game = newGame(random);
  for (let turn = 0; turn < 2000 && g.winner === null; turn++) {
    const p = (g.pending?.kind === 'pick' ? g.pending.by : g.turn) as Player;
    const t = performance.now();
    const play = botPlay(g, p, random, 'hard');
    const dt = performance.now() - t;
    ms += dt;
    worst = Math.max(worst, dt);
    all.push(dt);
    moves++;
    g = applyPlay(g, p, play, random)!;
  }
}
all.sort((a, b) => a - b);
console.log(
  `p99 ${all[Math.floor(all.length * 0.99)]!.toFixed(2)} ms, p99.9 ${all[Math.floor(all.length * 0.999)]!.toFixed(2)} ms`,
);
console.log(`moves ${moves}, avg ${(ms / moves).toFixed(2)} ms, worst ${worst.toFixed(1)} ms`);
