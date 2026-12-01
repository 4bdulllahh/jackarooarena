import { expect, test } from 'vitest';
import { type Player } from './board';
import { botPlay } from './bot';
import { applyPlay, legalPlays, newGame } from './game';
import { leader, mvpScore } from './stats';
import { animationMs } from './timing';

test('40 full bot games finish with sane stats', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const turns: number[] = [];
  for (let n = 0; n < 40; n++) {
    let game = newGame(random, (n % 4) as Player);
    let t = 0;
    while (game.winner === null && t < 5000) {
      const actor = (game.pending?.kind === 'pick' ? game.pending.by : game.turn) as Player;
      expect(legalPlays(game, actor).length).toBeGreaterThan(0);
      const next = applyPlay(game, actor, botPlay(game, actor, random), random)!;
      expect(animationMs(game.marbles, next.marbles)).toBeLessThan(20_000);
      game = next;
      t++;
    }
    expect(game.winner).not.toBeNull();
    const s = game.stats!;
    expect(s.home[0]! + s.home[1]! + s.home[2]! + s.home[3]!).toBeGreaterThanOrEqual(8);
    expect(Math.max(...s.longest)).toBeLessThanOrEqual(13);
    expect(
      leader(
        [0, 1, 2, 3].map((p) => mvpScore(s, p)),
        game.winner,
      ),
    ).not.toBeNull();
    turns.push(t);
  }
  turns.sort((a, b) => a - b);
  console.log('turns per game: median', turns[20], 'max', turns[39]);
}, 60_000);
