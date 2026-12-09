import { expect, test } from 'vitest';
import { freshRead, judge, observe, skillOf } from './adaptive';
import { botPlay } from './bot';
import { cardOf } from './cards';
import { type Game, applyPlay, legalPlays, newGame } from './game';
import { newMarbles } from './move';

function seeded(seed: number): () => number {
  return () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
}
function game(hands: number[][], placed: Record<number, number>): Game {
  const marbles = newMarbles();
  for (const [m, pos] of Object.entries(placed)) marbles[Number(m)] = pos;
  return { marbles, hands, deck: [], discard: [], dealer: 3, deal: 0, turn: 0, pending: null, winner: null };
}
const THREE = cardOf(3, 'clubs');

test('taking the kill is the best play with that card, ignoring it the worst', () => {
  // Marble 0 can kill blue (marble 4) three ahead, or marble 1 can step 3 somewhere empty.
  const g = game([[THREE, cardOf(9, 'clubs')], [], [], []], { 0: 10, 4: 13, 1: 30 });
  const kill = judge(g, 0, { kind: 'move', card: THREE, marble: 0, steps: 3 })!;
  const miss = judge(g, 0, { kind: 'move', card: THREE, marble: 1, steps: 3 })!;
  expect(kill.quality).toBe(1);
  expect(miss.quality).toBe(0);
});

test('nothing to judge without a choice: a burn, or one move only', () => {
  const g = game([[THREE], [], [], []], { 0: 10 });
  expect(judge(g, 0, { kind: 'burn', card: THREE })).toBeNull();
  expect(judge(g, 0, { kind: 'move', card: THREE, marble: 0, steps: 3 })).toBeNull();
});

test('the read climbs for a strong player and sinks for a careless one', () => {
  const random = seeded(4);
  let good = freshRead();
  let bad = freshRead();
  for (let n = 0; n < 6; n++) {
    let g = newGame(random);
    for (let i = 0; i < 300 && g.winner === null; i++) {
      const actor = g.pending?.kind === 'pick' ? g.pending.by : g.turn;
      const plays = legalPlays(g, actor);
      const play =
        actor === 0
          ? botPlay(g, actor, random, 'hard')
          : actor === 2
            ? plays[Math.floor(random() * plays.length)]!
            : botPlay(g, actor, random, 'medium');
      if (actor === 0) good = observe(good, g, 0, play);
      if (actor === 2) bad = observe(bad, g, 2, play);
      g = applyPlay(g, actor, play, random)!;
    }
  }
  expect(good.plays).toBeGreaterThan(20);
  expect(skillOf(good)).toBeGreaterThan(0.7);
  expect(skillOf(bad)).toBeLessThan(0.55);
  expect(skillOf(good) - skillOf(bad)).toBeGreaterThan(0.25);
});
